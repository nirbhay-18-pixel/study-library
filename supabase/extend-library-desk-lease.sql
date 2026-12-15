-- StudyHub: make desk reservations resilient to browser background-tab throttling.
-- This updates only the existing reserve/renew RPCs; tables and permissions are unchanged.
-- Lease duration is five minutes. The client renews regularly and attempts to reacquire
-- the same desk after returning from a suspended tab if the lease has already expired.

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
  v_expiry timestamptz := now() + interval '5 minutes';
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
      expires_at = now() + interval '5 minutes',
      updated_at = now()
  where d.desk_index = p_desk_index and d.user_id = v_uid and d.expires_at > now();

  return found;
end;
$$;

