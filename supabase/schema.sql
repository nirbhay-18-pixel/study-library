-- StudyHub database schema and security policies.
-- This script is designed to be safe and idempotent to re-run in Supabase SQL Editor.
-- All timestamps stored by the application are Unix milliseconds.

-- Remove legacy RPC overloads and old permissive policies from previous releases.
-- The schema below recreates only the current, identity-bound RPCs and least-privilege policies.
do $$
declare
  r record;
begin
  for r in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename::text = any (array['profiles', 'study_sessions', 'library_desks']::text[])
  loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;

  for r in
    select p.oid::regprocedure as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind = 'f'
      and p.proname::text = any (array[
        'upsert_profile_if_newer', 'upsert_study_session_if_newer',
        'delete_study_session_if_owned', 'reserve_library_desk',
        'renew_library_desk', 'release_library_desk',
        'redact_library_desk_subject', 'get_public_study_analytics'
      ]::text[])
  loop
    execute format('drop function if exists %s', r.signature);
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. Private user profiles
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Student',
  avatar_color text not null default '#10b981',
  avatar_appearance jsonb not null default '{"expression":"happy"}'::jsonb,
  reduced_graphics boolean not null default false,
  disable_3d boolean not null default false,
  leaderboard_opt_in boolean not null default true,
  share_display_name boolean not null default true,
  share_subject_topic boolean not null default false,
  class_name text not null default '',
  academic_year text not null default '',
  institution_name text not null default '',
  course_name text not null default '',
  profile_bio text not null default '',
  share_profile_details boolean not null default false,
  share_live_status boolean not null default false,
  share_study_timer boolean not null default true,
  share_weekly_stats boolean not null default false,
  share_monthly_stats boolean not null default false,
  share_study_stats boolean not null default false,
  share_subject_breakdown boolean not null default false,
  share_topic_breakdown boolean not null default false,
  theme text not null default 'system' check (theme in ('light', 'dark', 'system')),
  created_at bigint not null,
  updated_at bigint not null
);

-- Additive migrations for existing deployments. All study/analytics sharing defaults remain OFF.
alter table public.profiles add column if not exists share_display_name boolean not null default true;
alter table public.profiles add column if not exists avatar_appearance jsonb not null default '{"expression":"happy"}'::jsonb;
alter table public.profiles add column if not exists share_subject_topic boolean not null default false;
alter table public.profiles add column if not exists class_name text not null default '';
alter table public.profiles add column if not exists academic_year text not null default '';
alter table public.profiles add column if not exists institution_name text not null default '';
alter table public.profiles add column if not exists course_name text not null default '';
alter table public.profiles add column if not exists profile_bio text not null default '';
alter table public.profiles add column if not exists share_profile_details boolean not null default false;
alter table public.profiles add column if not exists share_live_status boolean not null default false;
alter table public.profiles add column if not exists share_study_timer boolean not null default true;
alter table public.profiles add column if not exists share_weekly_stats boolean not null default false;
alter table public.profiles add column if not exists share_monthly_stats boolean not null default false;
alter table public.profiles add column if not exists share_study_stats boolean not null default false;
alter table public.profiles add column if not exists share_subject_breakdown boolean not null default false;
alter table public.profiles add column if not exists share_topic_breakdown boolean not null default false;

-- Preserve explicit opt-ins from deployments that previously only had share_study_stats / share_subject_breakdown,
-- reset legacy implicit TRUE defaults on share_subject_topic to OFF,
-- and upgrade legacy FALSE defaults on share_study_timer to public-by-default ON once.
do $$
declare
  v_subject_default text;
  v_timer_default text;
begin
  select column_default into v_subject_default
    from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'share_subject_topic';
  if v_subject_default is not null and v_subject_default ilike '%true%' then
    update public.profiles set share_subject_topic = false;
  end if;

  select column_default into v_timer_default
    from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'share_study_timer';
  if v_timer_default is not null and v_timer_default ilike '%false%' then
    update public.profiles set share_study_timer = true;
  end if;

  update public.profiles
  set share_weekly_stats = coalesce(share_study_stats, false)
  where share_weekly_stats = false and coalesce(share_study_stats, false) = true;

  update public.profiles
  set share_monthly_stats = coalesce(share_study_stats, false)
  where share_monthly_stats = false and coalesce(share_study_stats, false) = true;

  update public.profiles
  set share_topic_breakdown = coalesce(share_subject_breakdown, false) and coalesce(share_study_stats, false)
  where share_topic_breakdown = false and coalesce(share_subject_breakdown, false) = true and coalesce(share_study_stats, false) = true;
end;
$$;
alter table public.profiles alter column share_subject_topic set default false;
alter table public.profiles alter column share_study_timer set default true;

alter table public.profiles enable row level security;
create policy "Users can view their own profile"
  on public.profiles for select to authenticated using (auth.uid() = id);
revoke all on public.profiles from public, anon, authenticated;
grant select on public.profiles to authenticated;

create or replace function public.upsert_profile_if_newer(
  p_expected_user_id uuid,
  p_display_name text,
  p_avatar_color text,
  p_reduced_graphics boolean,
  p_disable_3d boolean,
  p_leaderboard_opt_in boolean,
  p_share_display_name boolean,
  p_share_subject_topic boolean,
  p_class_name text,
  p_academic_year text,
  p_institution_name text,
  p_course_name text,
  p_profile_bio text,
  p_share_profile_details boolean,
  p_share_live_status boolean,
  p_share_study_timer boolean,
  p_share_weekly_stats boolean,
  p_share_monthly_stats boolean,
  p_share_study_stats boolean,
  p_share_subject_breakdown boolean,
  p_share_topic_breakdown boolean,
  p_theme text,
  p_created_at bigint,
  p_updated_at bigint,
  p_avatar_appearance jsonb default '{"expression":"happy"}'::jsonb
)
returns table (applied boolean, remote_updated_at bigint)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_updated bigint;
  v_weekly boolean := coalesce(p_share_weekly_stats, false);
  v_monthly boolean := coalesce(p_share_monthly_stats, false);
  v_any_stats boolean := v_weekly or v_monthly or coalesce(p_share_study_stats, false);
  v_appearance jsonb := case when jsonb_typeof(coalesce(p_avatar_appearance, '{}'::jsonb)) = 'object' then coalesce(p_avatar_appearance, '{"expression":"happy"}'::jsonb) else '{"expression":"happy"}'::jsonb end;
begin
  if p_expected_user_id is null or v_uid is null or v_uid <> p_expected_user_id then raise exception 'Account changed; sign in again.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('studyhub-user:' || v_uid::text, 0));
  if p_theme not in ('light', 'dark', 'system') then raise exception 'Invalid theme'; end if;
  if length(coalesce(p_display_name, '')) > 60 then raise exception 'Display name is too long'; end if;
  if coalesce(p_avatar_color, '') !~ '^#[0-9A-Fa-f]{6}$' then raise exception 'Invalid avatar color'; end if;
  if length(coalesce(v_appearance::text, '')) > 1024 then raise exception 'Avatar appearance payload is too large'; end if;
  if length(coalesce(p_class_name, '')) > 80 then raise exception 'Class is too long'; end if;
  if length(coalesce(p_academic_year, '')) > 40 then raise exception 'Academic year is too long'; end if;
  if length(coalesce(p_institution_name, '')) > 120 then raise exception 'Institution name is too long'; end if;
  if length(coalesce(p_course_name, '')) > 100 then raise exception 'Course name is too long'; end if;
  if length(coalesce(p_profile_bio, '')) > 180 then raise exception 'Profile introduction is too long'; end if;
  if p_updated_at is null or p_updated_at <= 0 then raise exception 'Invalid profile timestamp'; end if;

  if not v_weekly and not v_monthly and coalesce(p_share_study_stats, false) then
    v_weekly := true;
    v_monthly := true;
  end if;
  v_any_stats := v_weekly or v_monthly;

  insert into public.profiles (
    id, display_name, avatar_color, avatar_appearance, reduced_graphics, disable_3d,
    leaderboard_opt_in, share_display_name, share_subject_topic,
    class_name, academic_year, institution_name, course_name, profile_bio,
    share_profile_details, share_live_status, share_study_timer,
    share_weekly_stats, share_monthly_stats, share_study_stats,
    share_subject_breakdown, share_topic_breakdown,
    theme, created_at, updated_at
  ) values (
    v_uid, coalesce(nullif(trim(p_display_name), ''), 'Student'),
    coalesce(nullif(trim(p_avatar_color), ''), '#10b981'),
    v_appearance,
    coalesce(p_reduced_graphics, false), coalesce(p_disable_3d, false),
    coalesce(p_leaderboard_opt_in, true), coalesce(p_share_display_name, true),
    coalesce(p_share_subject_topic, false),
    left(coalesce(trim(p_class_name), ''), 80),
    left(coalesce(trim(p_academic_year), ''), 40),
    left(coalesce(trim(p_institution_name), ''), 120),
    left(coalesce(trim(p_course_name), ''), 100),
    left(coalesce(trim(p_profile_bio), ''), 180),
    coalesce(p_share_profile_details, false),
    coalesce(p_share_live_status, false),
    coalesce(p_share_study_timer, true),
    v_weekly,
    v_monthly,
    v_any_stats,
    coalesce(p_share_subject_breakdown, false) and v_any_stats,
    coalesce(p_share_topic_breakdown, false) and v_any_stats,
    p_theme, coalesce(p_created_at, floor(extract(epoch from now()) * 1000)::bigint),
    coalesce(p_updated_at, floor(extract(epoch from now()) * 1000)::bigint)
  )
  on conflict (id) do update set
    display_name = excluded.display_name,
    avatar_color = excluded.avatar_color,
    avatar_appearance = excluded.avatar_appearance,
    reduced_graphics = excluded.reduced_graphics,
    disable_3d = excluded.disable_3d,
    leaderboard_opt_in = excluded.leaderboard_opt_in,
    share_display_name = excluded.share_display_name,
    share_subject_topic = excluded.share_subject_topic,
    class_name = excluded.class_name,
    academic_year = excluded.academic_year,
    institution_name = excluded.institution_name,
    course_name = excluded.course_name,
    profile_bio = excluded.profile_bio,
    share_profile_details = excluded.share_profile_details,
    share_live_status = excluded.share_live_status,
    share_study_timer = excluded.share_study_timer,
    share_weekly_stats = excluded.share_weekly_stats,
    share_monthly_stats = excluded.share_monthly_stats,
    share_study_stats = excluded.share_study_stats,
    share_subject_breakdown = excluded.share_subject_breakdown,
    share_topic_breakdown = excluded.share_topic_breakdown,
    theme = excluded.theme,
    updated_at = excluded.updated_at
  where public.profiles.updated_at < excluded.updated_at
  returning public.profiles.updated_at into v_updated;

  if found then
    return query select true, v_updated;
    return;
  end if;

  select p.updated_at into v_updated from public.profiles p where p.id = v_uid;
  return query select false, v_updated;
end;
$$;
revoke all on function public.upsert_profile_if_newer(uuid, text, text, boolean, boolean, boolean, boolean, boolean, text, text, text, text, text, boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean, text, bigint, bigint, jsonb) from public;
grant execute on function public.upsert_profile_if_newer(uuid, text, text, boolean, boolean, boolean, boolean, boolean, text, text, text, text, text, boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean, text, bigint, bigint, jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Private study sessions
-- -----------------------------------------------------------------------------
create table if not exists public.study_sessions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null default '',
  topic text not null default '',
  start_time bigint not null,
  end_time bigint,
  last_pause_time bigint,
  resume_timestamps jsonb not null default '[]'::jsonb,
  pause_timestamps jsonb not null default '[]'::jsonb,
  total_active_duration bigint not null default 0 check (total_active_duration >= 0),
  status text not null check (status in ('active', 'paused', 'completed', 'abandoned')),
  created_at bigint not null,
  updated_at bigint not null
);

create index if not exists idx_study_sessions_user_start
  on public.study_sessions (user_id, start_time desc);

alter table public.study_sessions enable row level security;
create policy "Users can view their own study sessions"
  on public.study_sessions for select to authenticated using (auth.uid() = user_id);
revoke all on public.study_sessions from public, anon, authenticated;
grant select on public.study_sessions to authenticated;

create or replace function public.upsert_study_session_if_newer(
  p_expected_user_id uuid,
  p_id uuid,
  p_subject text,
  p_topic text,
  p_start_time bigint,
  p_end_time bigint,
  p_last_pause_time bigint,
  p_resume_timestamps jsonb,
  p_pause_timestamps jsonb,
  p_total_active_duration bigint,
  p_status text,
  p_created_at bigint,
  p_updated_at bigint
)
returns table (applied boolean, remote_updated_at bigint)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_updated bigint;
begin
  if p_expected_user_id is null or v_uid is null or v_uid <> p_expected_user_id then raise exception 'Account changed; sign in again.'; end if;
  if p_status not in ('active', 'paused', 'completed', 'abandoned') then raise exception 'Invalid session status'; end if;
  if p_total_active_duration is null or p_total_active_duration < 0 then raise exception 'Invalid active duration'; end if;
  if p_start_time is null or p_start_time <= 0 or p_updated_at is null or p_updated_at < p_start_time then
    raise exception 'Missing or invalid session timestamp';
  end if;
  if p_total_active_duration > (p_updated_at - p_start_time) + 60000 then
    raise exception 'Active duration exceeds elapsed session span';
  end if;
  if p_created_at is not null and (p_created_at <= 0 or p_created_at > p_updated_at) then
    raise exception 'Invalid session creation timestamp';
  end if;
  if p_end_time is not null and (p_end_time < p_start_time or p_end_time > p_updated_at) then
    raise exception 'Session end must be within the session timestamp range';
  end if;
  if p_last_pause_time is not null and (p_last_pause_time < p_start_time or p_last_pause_time > p_updated_at) then
    raise exception 'Last pause must be within the session timestamp range';
  end if;
  if length(coalesce(p_subject, '')) > 120 or length(coalesce(p_topic, '')) > 160 then
    raise exception 'Subject or topic is too long';
  end if;
  if jsonb_typeof(coalesce(p_resume_timestamps, '[]'::jsonb)) <> 'array'
     or jsonb_typeof(coalesce(p_pause_timestamps, '[]'::jsonb)) <> 'array' then
    raise exception 'Session interval timestamps must be arrays';
  end if;
  if jsonb_array_length(coalesce(p_resume_timestamps, '[]'::jsonb)) > 1000
     or jsonb_array_length(coalesce(p_pause_timestamps, '[]'::jsonb)) > 1000 then
    raise exception 'Too many pause/resume intervals';
  end if;
  if exists (
    select 1 from jsonb_array_elements_text(coalesce(p_resume_timestamps, '[]'::jsonb)) as stamp(value)
    where stamp.value !~ '^[0-9]{1,16}$'
  ) or exists (
    select 1 from jsonb_array_elements_text(coalesce(p_pause_timestamps, '[]'::jsonb)) as stamp(value)
    where stamp.value !~ '^[0-9]{1,16}$'
  ) then
    raise exception 'Pause/resume timestamps must be integer milliseconds';
  end if;
  if exists (
    select 1 from jsonb_array_elements_text(coalesce(p_resume_timestamps, '[]'::jsonb)) as stamp(value)
    where stamp.value::bigint < p_start_time or stamp.value::bigint > p_updated_at
  ) or exists (
    select 1 from jsonb_array_elements_text(coalesce(p_pause_timestamps, '[]'::jsonb)) as stamp(value)
    where stamp.value::bigint < p_start_time or stamp.value::bigint > p_updated_at
  ) then
    raise exception 'Pause/resume timestamps are outside the session range';
  end if;
  if jsonb_array_length(coalesce(p_resume_timestamps, '[]'::jsonb)) < jsonb_array_length(coalesce(p_pause_timestamps, '[]'::jsonb))
     or jsonb_array_length(coalesce(p_resume_timestamps, '[]'::jsonb)) > jsonb_array_length(coalesce(p_pause_timestamps, '[]'::jsonb)) + 1 then
    raise exception 'Pause/resume interval counts do not match';
  end if;
  if p_status = 'active' and
     jsonb_array_length(coalesce(p_resume_timestamps, '[]'::jsonb)) <> jsonb_array_length(coalesce(p_pause_timestamps, '[]'::jsonb)) + 1 then
    raise exception 'An active session must have one open active interval';
  end if;
  if p_status = 'paused' and
     jsonb_array_length(coalesce(p_resume_timestamps, '[]'::jsonb)) <> jsonb_array_length(coalesce(p_pause_timestamps, '[]'::jsonb)) then
    raise exception 'A paused session must have no open active interval';
  end if;
  if jsonb_array_length(coalesce(p_resume_timestamps, '[]'::jsonb)) > 0 and
     (p_resume_timestamps ->> 0)::bigint <> p_start_time then
    raise exception 'The first active interval must begin at the session start';
  end if;
  if exists (
    select 1 from (
      select stamp.value::bigint as at_ms,
             lag(stamp.value::bigint) over (order by stamp.ordinality) as previous_ms
      from jsonb_array_elements_text(coalesce(p_resume_timestamps, '[]'::jsonb)) with ordinality as stamp(value, ordinality)
    ) ordered_stamps where previous_ms is not null and at_ms < previous_ms
  ) or exists (
    select 1 from (
      select stamp.value::bigint as at_ms,
             lag(stamp.value::bigint) over (order by stamp.ordinality) as previous_ms
      from jsonb_array_elements_text(coalesce(p_pause_timestamps, '[]'::jsonb)) with ordinality as stamp(value, ordinality)
    ) ordered_stamps where previous_ms is not null and at_ms < previous_ms
  ) or exists (
    select 1
    from jsonb_array_elements_text(coalesce(p_resume_timestamps, '[]'::jsonb)) with ordinality as resume_item(value, ordinality)
    join jsonb_array_elements_text(coalesce(p_pause_timestamps, '[]'::jsonb)) with ordinality as pause_item(value, ordinality)
      using (ordinality)
    where pause_item.value::bigint < resume_item.value::bigint
  ) or exists (
    select 1
    from jsonb_array_elements_text(coalesce(p_pause_timestamps, '[]'::jsonb)) with ordinality as pause_item(value, ordinality)
    join jsonb_array_elements_text(coalesce(p_resume_timestamps, '[]'::jsonb)) with ordinality as resume_item(value, ordinality)
      on resume_item.ordinality = pause_item.ordinality + 1
    where resume_item.value::bigint < pause_item.value::bigint
  ) then
    raise exception 'Pause/resume timestamps must be strictly chronological active intervals';
  end if;

  insert into public.study_sessions (
    id, user_id, subject, topic, start_time, end_time, last_pause_time,
    resume_timestamps, pause_timestamps, total_active_duration, status, created_at, updated_at
  ) values (
    p_id, v_uid, coalesce(p_subject, ''), coalesce(p_topic, ''), p_start_time,
    p_end_time, p_last_pause_time, coalesce(p_resume_timestamps, '[]'::jsonb),
    coalesce(p_pause_timestamps, '[]'::jsonb), p_total_active_duration, p_status,
    coalesce(p_created_at, p_start_time), p_updated_at
  )
  on conflict (id) do update set
    subject = excluded.subject,
    topic = excluded.topic,
    start_time = excluded.start_time,
    end_time = excluded.end_time,
    last_pause_time = excluded.last_pause_time,
    resume_timestamps = excluded.resume_timestamps,
    pause_timestamps = excluded.pause_timestamps,
    total_active_duration = excluded.total_active_duration,
    status = excluded.status,
    updated_at = excluded.updated_at
  where public.study_sessions.user_id = v_uid
    and public.study_sessions.updated_at < excluded.updated_at
  returning public.study_sessions.updated_at into v_updated;

  if found then
    return query select true, v_updated;
    return;
  end if;

  select s.updated_at into v_updated from public.study_sessions s where s.id = p_id and s.user_id = v_uid;
  return query select false, v_updated;
end;
$$;
revoke all on function public.upsert_study_session_if_newer(uuid, uuid, text, text, bigint, bigint, bigint, jsonb, jsonb, bigint, text, bigint, bigint) from public;
grant execute on function public.upsert_study_session_if_newer(uuid, uuid, text, text, bigint, bigint, bigint, jsonb, jsonb, bigint, text, bigint, bigint) to authenticated;

create or replace function public.delete_study_session_if_owned(
  p_expected_user_id uuid,
  p_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if p_expected_user_id is null or v_uid is null or v_uid <> p_expected_user_id then raise exception 'Account changed; sign in again.'; end if;
  delete from public.study_sessions where id = p_id and user_id = v_uid;
  return found;
end;
$$;
revoke all on function public.delete_study_session_if_owned(uuid, uuid) from public;
grant execute on function public.delete_study_session_if_owned(uuid, uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Publicly visible, privacy-filtered shared library seats
-- -----------------------------------------------------------------------------
create table if not exists public.library_desks (
  desk_index integer primary key check (desk_index >= 0 and desk_index < 160),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  display_name text not null,
  avatar_color text not null,
  avatar_appearance jsonb not null default '{"expression":"happy"}'::jsonb,
  study_mode text not null default 'book' check (study_mode in ('book', 'lecture')),
  subject text not null default '',
  topic text not null default '',
  class_name text not null default '',
  academic_year text not null default '',
  institution_name text not null default '',
  course_name text not null default '',
  profile_bio text not null default '',
  share_display_name boolean not null default true,
  share_profile_details boolean not null default false,
  share_live_status boolean not null default false,
  share_study_timer boolean not null default true,
  share_weekly_stats boolean not null default false,
  share_monthly_stats boolean not null default false,
  share_study_stats boolean not null default false,
  share_subject_breakdown boolean not null default false,
  share_topic_breakdown boolean not null default false,
  is_studying boolean not null default false,
  is_paused boolean not null default false,
  accumulated_ms bigint not null default 0 check (accumulated_ms >= 0),
  last_resume_at bigint,
  joined_at timestamptz not null default now(),
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);

alter table public.library_desks add column if not exists study_mode text not null default 'book';
alter table public.library_desks add column if not exists avatar_appearance jsonb not null default '{"expression":"happy"}'::jsonb;
alter table public.library_desks add column if not exists academic_year text not null default '';
alter table public.library_desks add column if not exists share_display_name boolean not null default true;
alter table public.library_desks add column if not exists share_profile_details boolean not null default false;
alter table public.library_desks add column if not exists share_live_status boolean not null default false;
alter table public.library_desks add column if not exists share_study_timer boolean not null default true;
alter table public.library_desks add column if not exists share_weekly_stats boolean not null default false;
alter table public.library_desks add column if not exists share_monthly_stats boolean not null default false;
alter table public.library_desks add column if not exists share_study_stats boolean not null default false;
alter table public.library_desks add column if not exists share_subject_breakdown boolean not null default false;
alter table public.library_desks add column if not exists share_topic_breakdown boolean not null default false;

alter table public.library_desks drop constraint if exists library_desks_study_mode_check;
alter table public.library_desks add constraint library_desks_study_mode_check check (study_mode in ('book', 'lecture'));
alter table public.library_desks alter column share_study_timer set default true;
alter table public.library_desks drop constraint if exists library_desks_desk_index_check;
alter table public.library_desks add constraint library_desks_desk_index_check check (desk_index >= 0 and desk_index < 160);

-- Apply privacy changes to an existing shared seat in the same database transaction.
create or replace function public.enforce_library_profile_privacy()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_any_stats boolean := coalesce(new.share_weekly_stats, false) or coalesce(new.share_monthly_stats, false) or coalesce(new.share_study_stats, false);
begin
  perform pg_advisory_xact_lock(hashtextextended('studyhub-user:' || new.id::text, 0));
  if not coalesce(new.leaderboard_opt_in, false) then
    delete from public.library_desks where user_id = new.id;
  else
    update public.library_desks
    set display_name = case when coalesce(new.share_display_name, true) then coalesce(nullif(trim(new.display_name), ''), 'Student') else 'Anonymous Student' end,
        avatar_color = case when coalesce(new.share_display_name, true) then coalesce(nullif(trim(new.avatar_color), ''), '#10b981') else '#64748b' end,
        avatar_appearance = case when coalesce(new.share_display_name, true) then coalesce(new.avatar_appearance, '{"expression":"happy"}'::jsonb) else '{"expression":"happy"}'::jsonb end,
        share_display_name = coalesce(new.share_display_name, true),
        subject = case when coalesce(new.share_subject_topic, false) then subject else '' end,
        topic = case when coalesce(new.share_subject_topic, false) then topic else '' end,
        class_name = case when coalesce(new.share_profile_details, false) then left(coalesce(new.class_name, ''), 80) else '' end,
        academic_year = case when coalesce(new.share_profile_details, false) then left(coalesce(new.academic_year, ''), 40) else '' end,
        institution_name = case when coalesce(new.share_profile_details, false) then left(coalesce(new.institution_name, ''), 120) else '' end,
        course_name = case when coalesce(new.share_profile_details, false) then left(coalesce(new.course_name, ''), 100) else '' end,
        profile_bio = case when coalesce(new.share_profile_details, false) then left(coalesce(new.profile_bio, ''), 180) else '' end,
        share_profile_details = coalesce(new.share_profile_details, false),
        share_live_status = coalesce(new.share_live_status, false),
        share_study_timer = coalesce(new.share_study_timer, true),
        share_weekly_stats = coalesce(new.share_weekly_stats, false),
        share_monthly_stats = coalesce(new.share_monthly_stats, false),
        share_study_stats = v_any_stats,
        share_subject_breakdown = v_any_stats and coalesce(new.share_subject_breakdown, false),
        share_topic_breakdown = v_any_stats and coalesce(new.share_topic_breakdown, false),
        is_studying = case when coalesce(new.share_live_status, false) then is_studying else false end,
        is_paused = case when coalesce(new.share_live_status, false) then is_paused else false end,
        accumulated_ms = case when coalesce(new.share_study_timer, true) then accumulated_ms else 0 end,
        last_resume_at = case when coalesce(new.share_study_timer, true) then last_resume_at else null end,
        updated_at = now()
    where user_id = new.id;
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_library_profile_privacy() from public;

drop trigger if exists trg_enforce_library_profile_privacy on public.profiles;
create trigger trg_enforce_library_profile_privacy
after insert or update on public.profiles
for each row execute function public.enforce_library_profile_privacy();

-- Backfill existing desk rows strictly according to current profile consent flags.
update public.library_desks d
set display_name = case when coalesce(p.share_display_name, true) then coalesce(nullif(trim(p.display_name), ''), 'Student') else 'Anonymous Student' end,
    avatar_color = case when coalesce(p.share_display_name, true) then coalesce(nullif(trim(p.avatar_color), ''), '#10b981') else '#64748b' end,
    share_display_name = coalesce(p.share_display_name, true),
    subject = case when coalesce(p.share_subject_topic, false) then d.subject else '' end,
    topic = case when coalesce(p.share_subject_topic, false) then d.topic else '' end,
    class_name = case when coalesce(p.share_profile_details, false) then left(coalesce(p.class_name, ''), 80) else '' end,
    academic_year = case when coalesce(p.share_profile_details, false) then left(coalesce(p.academic_year, ''), 40) else '' end,
    institution_name = case when coalesce(p.share_profile_details, false) then left(coalesce(p.institution_name, ''), 120) else '' end,
    course_name = case when coalesce(p.share_profile_details, false) then left(coalesce(p.course_name, ''), 100) else '' end,
    profile_bio = case when coalesce(p.share_profile_details, false) then left(coalesce(p.profile_bio, ''), 180) else '' end,
    share_profile_details = coalesce(p.share_profile_details, false),
    share_live_status = coalesce(p.share_live_status, false),
    share_study_timer = coalesce(p.share_study_timer, true),
    share_weekly_stats = coalesce(p.share_weekly_stats, false),
    share_monthly_stats = coalesce(p.share_monthly_stats, false),
    share_study_stats = coalesce(p.share_weekly_stats, false) or coalesce(p.share_monthly_stats, false) or coalesce(p.share_study_stats, false),
    share_subject_breakdown = (coalesce(p.share_weekly_stats, false) or coalesce(p.share_monthly_stats, false) or coalesce(p.share_study_stats, false)) and coalesce(p.share_subject_breakdown, false),
    share_topic_breakdown = (coalesce(p.share_weekly_stats, false) or coalesce(p.share_monthly_stats, false) or coalesce(p.share_study_stats, false)) and coalesce(p.share_topic_breakdown, false),
    is_studying = case when coalesce(p.share_live_status, false) then d.is_studying else false end,
    is_paused = case when coalesce(p.share_live_status, false) then d.is_paused else false end,
    accumulated_ms = case when coalesce(p.share_study_timer, true) then d.accumulated_ms else 0 end,
    last_resume_at = case when coalesce(p.share_study_timer, true) then d.last_resume_at else null end,
    updated_at = now()
from public.profiles p
where p.id = d.user_id;

delete from public.library_desks d
where not exists (
  select 1 from public.profiles p
  where p.id = d.user_id and coalesce(p.leaderboard_opt_in, true)
);

alter table public.library_desks replica identity full;
alter table public.library_desks enable row level security;
create policy "Authenticated users can view active library desks"
  on public.library_desks for select to authenticated using (expires_at > now());

revoke all on public.library_desks from public, anon, authenticated;
grant select on public.library_desks to authenticated;

-- Atomic, deadlock-free desk reservation using a room-wide desk lock.
create or replace function public.reserve_library_desk(
  p_expected_user_id uuid,
  p_desk_index integer,
  p_study_mode text default 'book',
  p_subject text default '',
  p_topic text default '',
  p_is_studying boolean default false,
  p_is_paused boolean default false,
  p_accumulated_ms bigint default 0,
  p_last_resume_at bigint default null
)
returns table (acquired boolean, desk_index integer, expires_at timestamptz)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_target_user uuid;
  v_expiry timestamptz := now() + interval '45 seconds';
  v_mode text := case when p_study_mode = 'lecture' then 'lecture' else 'book' end;
  v_any_stats boolean := false;
begin
  if p_expected_user_id is null or v_uid is null or v_uid <> p_expected_user_id then raise exception 'Account changed; sign in again.'; end if;
  if p_desk_index is null or p_desk_index < 0 or p_desk_index >= 160 then raise exception 'Invalid desk index'; end if;

  -- Acquire room-wide desk lock + user lock in fixed order to prevent seat-swap deadlocks.
  perform pg_advisory_xact_lock(hashtextextended('studyhub-room:desks', 0));
  perform pg_advisory_xact_lock(hashtextextended('studyhub-user:' || v_uid::text, 0));

  select * into v_profile from public.profiles where id = v_uid for share;
  if found and not coalesce(v_profile.leaderboard_opt_in, true) then
    delete from public.library_desks where user_id = v_uid;
    return query select false, p_desk_index, now();
    return;
  end if;

  delete from public.library_desks where library_desks.expires_at <= now();

  select d.user_id into v_target_user
    from public.library_desks d
    where d.desk_index = p_desk_index and d.expires_at > now();

  if found and v_target_user <> v_uid then
    return query select false, p_desk_index, now();
    return;
  end if;

  delete from public.library_desks where user_id = v_uid;

  v_any_stats := coalesce(v_profile.share_weekly_stats, false) or coalesce(v_profile.share_monthly_stats, false) or coalesce(v_profile.share_study_stats, false);

  insert into public.library_desks (
    desk_index, user_id, display_name, avatar_color, avatar_appearance, study_mode, subject, topic,
    class_name, academic_year, institution_name, course_name, profile_bio,
    share_display_name, share_profile_details, share_live_status, share_study_timer,
    share_weekly_stats, share_monthly_stats, share_study_stats,
    share_subject_breakdown, share_topic_breakdown,
    is_studying, is_paused, accumulated_ms, last_resume_at, expires_at, updated_at
  ) values (
    p_desk_index, v_uid,
    case when coalesce(v_profile.share_display_name, true) then coalesce(nullif(trim(v_profile.display_name), ''), 'Student') else 'Anonymous Student' end,
    case when coalesce(v_profile.share_display_name, true) then coalesce(nullif(trim(v_profile.avatar_color), ''), '#10b981') else '#64748b' end,
    case when coalesce(v_profile.share_display_name, true) then coalesce(v_profile.avatar_appearance, '{"expression":"happy"}'::jsonb) else '{"expression":"happy"}'::jsonb end,
    v_mode,
    case when coalesce(v_profile.share_subject_topic, false) then left(coalesce(trim(p_subject), ''), 80) else '' end,
    case when coalesce(v_profile.share_subject_topic, false) then left(coalesce(trim(p_topic), ''), 80) else '' end,
    case when coalesce(v_profile.share_profile_details, false) then left(coalesce(v_profile.class_name, ''), 80) else '' end,
    case when coalesce(v_profile.share_profile_details, false) then left(coalesce(v_profile.academic_year, ''), 40) else '' end,
    case when coalesce(v_profile.share_profile_details, false) then left(coalesce(v_profile.institution_name, ''), 120) else '' end,
    case when coalesce(v_profile.share_profile_details, false) then left(coalesce(v_profile.course_name, ''), 100) else '' end,
    case when coalesce(v_profile.share_profile_details, false) then left(coalesce(v_profile.profile_bio, ''), 180) else '' end,
    coalesce(v_profile.share_display_name, true),
    coalesce(v_profile.share_profile_details, false),
    coalesce(v_profile.share_live_status, false),
    coalesce(v_profile.share_study_timer, true),
    coalesce(v_profile.share_weekly_stats, false),
    coalesce(v_profile.share_monthly_stats, false),
    v_any_stats,
    v_any_stats and coalesce(v_profile.share_subject_breakdown, false),
    v_any_stats and coalesce(v_profile.share_topic_breakdown, false),
    case when coalesce(v_profile.share_live_status, false) then coalesce(p_is_studying, false) else false end,
    case when coalesce(v_profile.share_live_status, false) then coalesce(p_is_paused, false) else false end,
    case when coalesce(v_profile.share_study_timer, true) then greatest(0, coalesce(p_accumulated_ms, 0)) else 0 end,
    case when coalesce(v_profile.share_study_timer, true) then p_last_resume_at else null end,
    v_expiry, now()
  )
  on conflict on constraint library_desks_pkey do update set
    user_id = excluded.user_id,
    display_name = excluded.display_name,
    avatar_color = excluded.avatar_color,
    avatar_appearance = excluded.avatar_appearance,
    study_mode = excluded.study_mode,
    subject = excluded.subject,
    topic = excluded.topic,
    class_name = excluded.class_name,
    academic_year = excluded.academic_year,
    institution_name = excluded.institution_name,
    course_name = excluded.course_name,
    profile_bio = excluded.profile_bio,
    share_display_name = excluded.share_display_name,
    share_profile_details = excluded.share_profile_details,
    share_live_status = excluded.share_live_status,
    share_study_timer = excluded.share_study_timer,
    share_weekly_stats = excluded.share_weekly_stats,
    share_monthly_stats = excluded.share_monthly_stats,
    share_study_stats = excluded.share_study_stats,
    share_subject_breakdown = excluded.share_subject_breakdown,
    share_topic_breakdown = excluded.share_topic_breakdown,
    is_studying = excluded.is_studying,
    is_paused = excluded.is_paused,
    accumulated_ms = excluded.accumulated_ms,
    last_resume_at = excluded.last_resume_at,
    expires_at = excluded.expires_at,
    updated_at = now()
  where public.library_desks.user_id = v_uid
    and public.library_desks.expires_at > now();

  if found then
    return query select true, p_desk_index, v_expiry;
  else
    return query select false, p_desk_index, now();
  end if;
end;
$$;

create or replace function public.renew_library_desk(
  p_expected_user_id uuid,
  p_desk_index integer,
  p_study_mode text default 'book',
  p_subject text default '',
  p_topic text default '',
  p_is_studying boolean default false,
  p_is_paused boolean default false,
  p_accumulated_ms bigint default 0,
  p_last_resume_at bigint default null
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_mode text := case when p_study_mode = 'lecture' then 'lecture' else 'book' end;
  v_any_stats boolean := false;
begin
  if p_expected_user_id is null or v_uid is null or v_uid <> p_expected_user_id then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('studyhub-user:' || v_uid::text, 0));
  select * into v_profile from public.profiles where id = v_uid;

  if found and not coalesce(v_profile.leaderboard_opt_in, true) then
    delete from public.library_desks where user_id = v_uid;
    return false;
  end if;

  v_any_stats := coalesce(v_profile.share_weekly_stats, false) or coalesce(v_profile.share_monthly_stats, false) or coalesce(v_profile.share_study_stats, false);

  update public.library_desks d
  set display_name = case when coalesce(v_profile.share_display_name, true) then coalesce(nullif(trim(v_profile.display_name), ''), 'Student') else 'Anonymous Student' end,
      avatar_color = case when coalesce(v_profile.share_display_name, true) then coalesce(nullif(trim(v_profile.avatar_color), ''), '#10b981') else '#64748b' end,
      avatar_appearance = case when coalesce(v_profile.share_display_name, true) then coalesce(v_profile.avatar_appearance, '{"expression":"happy"}'::jsonb) else '{"expression":"happy"}'::jsonb end,
      study_mode = v_mode,
      subject = case when coalesce(v_profile.share_subject_topic, false) then left(coalesce(trim(p_subject), ''), 80) else '' end,
      topic = case when coalesce(v_profile.share_subject_topic, false) then left(coalesce(trim(p_topic), ''), 80) else '' end,
      class_name = case when coalesce(v_profile.share_profile_details, false) then left(coalesce(v_profile.class_name, ''), 80) else '' end,
      academic_year = case when coalesce(v_profile.share_profile_details, false) then left(coalesce(v_profile.academic_year, ''), 40) else '' end,
      institution_name = case when coalesce(v_profile.share_profile_details, false) then left(coalesce(v_profile.institution_name, ''), 120) else '' end,
      course_name = case when coalesce(v_profile.share_profile_details, false) then left(coalesce(v_profile.course_name, ''), 100) else '' end,
      profile_bio = case when coalesce(v_profile.share_profile_details, false) then left(coalesce(v_profile.profile_bio, ''), 180) else '' end,
      share_display_name = coalesce(v_profile.share_display_name, true),
      share_profile_details = coalesce(v_profile.share_profile_details, false),
      share_live_status = coalesce(v_profile.share_live_status, false),
      share_study_timer = coalesce(v_profile.share_study_timer, true),
      share_weekly_stats = coalesce(v_profile.share_weekly_stats, false),
      share_monthly_stats = coalesce(v_profile.share_monthly_stats, false),
      share_study_stats = v_any_stats,
      share_subject_breakdown = v_any_stats and coalesce(v_profile.share_subject_breakdown, false),
      share_topic_breakdown = v_any_stats and coalesce(v_profile.share_topic_breakdown, false),
      is_studying = case when coalesce(v_profile.share_live_status, false) then coalesce(p_is_studying, false) else false end,
      is_paused = case when coalesce(v_profile.share_live_status, false) then coalesce(p_is_paused, false) else false end,
      accumulated_ms = case when coalesce(v_profile.share_study_timer, true) then greatest(0, coalesce(p_accumulated_ms, 0)) else 0 end,
      last_resume_at = case when coalesce(v_profile.share_study_timer, true) then p_last_resume_at else null end,
      expires_at = now() + interval '45 seconds',
      updated_at = now()
  where d.desk_index = p_desk_index and d.user_id = v_uid and d.expires_at > now();

  return found;
end;
$$;

create or replace function public.redact_library_desk_subject(
  p_expected_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if p_expected_user_id is null or v_uid is null or v_uid <> p_expected_user_id then raise exception 'Account changed; sign in again.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('studyhub-user:' || v_uid::text, 0));
  update public.library_desks
    set subject = '', topic = '', updated_at = now()
    where user_id = v_uid;
end;
$$;
revoke all on function public.redact_library_desk_subject(uuid) from public;
grant execute on function public.redact_library_desk_subject(uuid) to authenticated;

create or replace function public.release_library_desk(
  p_expected_user_id uuid,
  p_desk_index integer default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if p_expected_user_id is null or v_uid is null or v_uid <> p_expected_user_id then raise exception 'Account changed; sign in again.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('studyhub-user:' || v_uid::text, 0));
  delete from public.library_desks d
  where d.user_id = v_uid and (p_desk_index is null or d.desk_index = p_desk_index);
end;
$$;

revoke all on function public.reserve_library_desk(uuid, integer, text, text, text, boolean, boolean, bigint, bigint) from public;
revoke all on function public.renew_library_desk(uuid, integer, text, text, text, boolean, boolean, bigint, bigint) from public;
revoke all on function public.release_library_desk(uuid, integer) from public;
grant execute on function public.reserve_library_desk(uuid, integer, text, text, text, boolean, boolean, bigint, bigint) to authenticated;
grant execute on function public.renew_library_desk(uuid, integer, text, text, text, boolean, boolean, bigint, bigint) to authenticated;
grant execute on function public.release_library_desk(uuid, integer) to authenticated;

-- Public analytics are aggregate-only and require live desk presence plus explicit consent.
-- Computes Today, Last 7 days, Current month, Previous month, and Total in validated timezone.
create or replace function public.get_public_study_analytics(
  p_target_user_id uuid,
  p_timezone text default 'UTC'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_weekly boolean := false;
  v_monthly boolean := false;
  v_subject_breakdown boolean := false;
  v_topic_breakdown boolean := false;
  v_tz text := 'UTC';
  v_now timestamptz := clock_timestamp();
  v_now_ms bigint := floor(extract(epoch from v_now) * 1000)::bigint;
  v_local_now timestamp;
  v_today_start bigint;
  v_week_start bigint;
  v_month_start bigint;
  v_prev_month_start bigint;
  v_prev_month_end bigint;
  v_result jsonb;
begin
  if v_uid is null then raise exception 'Sign in to view shared study statistics.'; end if;
  if p_target_user_id is null then raise exception 'Student profile is required.'; end if;

  select
    coalesce(p.share_weekly_stats, false) or coalesce(p.share_study_stats, false),
    coalesce(p.share_monthly_stats, false) or coalesce(p.share_study_stats, false),
    coalesce(p.share_subject_breakdown, false),
    coalesce(p.share_topic_breakdown, false)
    into v_weekly, v_monthly, v_subject_breakdown, v_topic_breakdown
    from public.profiles p where p.id = p_target_user_id;

  if not found or (not v_weekly and not v_monthly) then
    return jsonb_build_object('allowed', false);
  end if;
  if not exists (
    select 1 from public.library_desks d
    where d.user_id = p_target_user_id and d.expires_at > now()
  ) then
    return jsonb_build_object('allowed', false);
  end if;

  if exists (select 1 from pg_timezone_names where name = p_timezone) then
    v_tz := p_timezone;
  end if;

  v_local_now := v_now at time zone v_tz;
  v_today_start := floor(extract(epoch from (date_trunc('day', v_local_now) at time zone v_tz)) * 1000)::bigint;
  v_week_start := floor(extract(epoch from ((date_trunc('day', v_local_now) - interval '6 days') at time zone v_tz)) * 1000)::bigint;
  v_month_start := floor(extract(epoch from (date_trunc('month', v_local_now) at time zone v_tz)) * 1000)::bigint;
  v_prev_month_start := floor(extract(epoch from ((date_trunc('month', v_local_now) - interval '1 month') at time zone v_tz)) * 1000)::bigint;
  v_prev_month_end := v_month_start;

  with periods(period_key, start_ms, end_ms, permitted) as (
    select 'today'::text, v_today_start, v_now_ms, v_weekly
    union all
    select 'week'::text, v_week_start, v_now_ms, v_weekly
    union all
    select 'month'::text, v_month_start, v_now_ms, v_monthly
    union all
    select 'previous_month'::text, v_prev_month_start, v_prev_month_end, v_monthly
    union all
    select 'total'::text, 0::bigint, v_now_ms, (v_weekly or v_monthly)
  ), intervals as (
    select
      s.id as session_id,
      coalesce(nullif(trim(s.subject), ''), 'General Study') as subject_name,
      coalesce(nullif(trim(s.topic), ''), 'Unspecified topic') as topic_name,
      r.resume_ms as interval_start,
      greatest(r.resume_ms, least(v_now_ms, coalesce(
        r.pause_ms,
        case
          when s.status = 'active' then v_now_ms
          when s.end_time is not null then s.end_time
          when s.last_pause_time is not null then s.last_pause_time
          else r.resume_ms
        end
      ))) as interval_end
    from public.study_sessions s
    cross join lateral (
      select (resume_item.value)::bigint as resume_ms, resume_item.ordinality
      from jsonb_array_elements_text(
        case
          when jsonb_typeof(s.resume_timestamps) = 'array' and jsonb_array_length(s.resume_timestamps) > 0
            then s.resume_timestamps
          else jsonb_build_array(s.start_time)
        end
      ) with ordinality as resume_item(value, ordinality)
    ) r
    left join lateral (
      select (pause_item.value)::bigint as pause_ms
      from jsonb_array_elements_text(
        case when jsonb_typeof(s.pause_timestamps) = 'array' then s.pause_timestamps else '[]'::jsonb end
      ) with ordinality as pause_item(value, ordinality)
      where pause_item.ordinality = r.ordinality
      limit 1
    ) p on true
    where s.user_id = p_target_user_id
  ), clipped as (
    select
      w.period_key, i.session_id, i.subject_name, i.topic_name,
      greatest(0::bigint, least(i.interval_end, w.end_ms) - greatest(i.interval_start, w.start_ms)) as clipped_ms
    from periods w
    join intervals i on w.permitted and i.interval_end > w.start_ms and i.interval_start < w.end_ms
  ), totals as (
    select period_key, coalesce(sum(clipped_ms), 0)::bigint as total_ms,
      (count(distinct session_id) filter (where clipped_ms > 0))::integer as session_count
    from clipped group by period_key
  ), subjects as (
    select period_key, subject_name as name, sum(clipped_ms)::bigint as total_ms
    from clipped where clipped_ms > 0 group by period_key, subject_name
  ), topics as (
    select period_key, subject_name as subject, topic_name as topic, sum(clipped_ms)::bigint as total_ms
    from clipped where clipped_ms > 0 group by period_key, subject_name, topic_name
  ), period_json as (
    select
      w.period_key,
      jsonb_build_object(
        'total_ms', case when w.permitted then coalesce((select t.total_ms from totals t where t.period_key = w.period_key), 0) else 0 end,
        'session_count', case when w.permitted then coalesce((select t.session_count from totals t where t.period_key = w.period_key), 0) else 0 end,
        'subjects', case when w.permitted and v_subject_breakdown then coalesce((
          select jsonb_agg(jsonb_build_object('name', limited.name, 'total_ms', limited.total_ms) order by limited.total_ms desc)
          from (select name, total_ms from subjects s where s.period_key = w.period_key order by total_ms desc limit 40) limited
        ), '[]'::jsonb) else '[]'::jsonb end,
        'topics', case when w.permitted and v_topic_breakdown then coalesce((
          select jsonb_agg(jsonb_build_object('subject', limited.subject, 'topic', limited.topic, 'total_ms', limited.total_ms) order by limited.total_ms desc)
          from (select subject, topic, total_ms from topics tp where tp.period_key = w.period_key order by total_ms desc limit 80) limited
        ), '[]'::jsonb) else '[]'::jsonb end
      ) as payload
    from periods w
  )
  select jsonb_build_object(
    'allowed', true,
    'weekly_allowed', v_weekly,
    'monthly_allowed', v_monthly,
    'subject_breakdown_allowed', v_subject_breakdown,
    'topic_breakdown_allowed', v_topic_breakdown,
    'breakdown_allowed', (v_subject_breakdown or v_topic_breakdown),
    'today', (select payload from period_json where period_key = 'today'),
    'week', (select payload from period_json where period_key = 'week'),
    'month', (select payload from period_json where period_key = 'month'),
    'previous_month', (select payload from period_json where period_key = 'previous_month'),
    'total', (select payload from period_json where period_key = 'total')
  ) into v_result;

  return v_result;
end;
$$;
revoke all on function public.get_public_study_analytics(uuid, text) from public;
grant execute on function public.get_public_study_analytics(uuid, text) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'library_desks'
  ) then
    execute 'alter publication supabase_realtime add table public.library_desks';
  end if;
end;
$$;
