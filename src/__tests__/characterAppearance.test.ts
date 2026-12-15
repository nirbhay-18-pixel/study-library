import { describe, expect, it, beforeEach } from 'vitest';
import { db } from '../db/database';
import { useAuthStore } from '../stores/useAuthStore';
import { useStudyStore } from '../stores/useStudyStore';
import {
  DEFAULT_CHARACTER_APPEARANCE,
  HAIR_STYLES,
  MOOD_EXPRESSIONS,
  getMoodMeta,
  sanitizeCharacterAppearance,
} from '../utils/characterAppearance';
import schemaSql from '../../supabase/schema.sql?raw';

describe('Character Mood Expressions & Avatar Customization', () => {
  beforeEach(async () => {
    await db.preferences.clear();
    await useStudyStore.getState().switchUser('guest-character-test');
    await useAuthStore.getState().initializeAuth();
  });

  it('defaults to a happy expression and classic study look', () => {
    const profile = useAuthStore.getState().profile;
    expect(profile).not.toBeNull();
    expect(profile?.avatarAppearance?.expression).toBe('happy');
    expect(DEFAULT_CHARACTER_APPEARANCE.expression).toBe('happy');
    expect(MOOD_EXPRESSIONS.map((m) => m.id)).toContain('tough');
    expect(HAIR_STYLES.length).toBeGreaterThanOrEqual(7);
    expect(getMoodMeta('tough').label).toContain('Tough');
  });

  it('sanitizes untrusted appearance payloads safely back to valid options', () => {
    const clean = sanitizeCharacterAppearance({
      expression: 'tough',
      skinTone: '#6A402A',
      hairStyle: 'ponytail',
      hairColor: 'not-a-hex',
      eyeStyle: 'almond',
      glasses: 'round',
      headwear: 'headphones',
      facialHair: 'goatee',
      trouserColor: '#2B303A',
    });

    expect(clean.expression).toBe('tough');
    expect(clean.skinTone).toBe('#6A402A');
    expect(clean.hairStyle).toBe('ponytail');
    expect(clean.hairColor).toBe(DEFAULT_CHARACTER_APPEARANCE.hairColor);
    expect(clean.eyeStyle).toBe('almond');
    expect(clean.glasses).toBe('round');
    expect(clean.headwear).toBe('headphones');
    expect(clean.facialHair).toBe('goatee');
    expect(clean.trouserColor).toBe('#2B303A');

    const bogus = sanitizeCharacterAppearance({ expression: 'invalid_mood' });
    expect(bogus.expression).toBe('happy');
  });

  it('persists tough expression and character options in IndexedDB and SQL schema', async () => {
    await useAuthStore.getState().updateProfile({
      avatarAppearance: {
        ...DEFAULT_CHARACTER_APPEARANCE,
        expression: 'tough',
        hairStyle: 'spiky',
        glasses: 'square',
        headwear: 'headband',
        facialHair: 'stubble',
      },
    });

    const saved = useAuthStore.getState().profile;
    expect(saved?.avatarAppearance?.expression).toBe('tough');
    expect(saved?.avatarAppearance?.hairStyle).toBe('spiky');
    expect(saved?.avatarAppearance?.glasses).toBe('square');
    expect(saved?.avatarAppearance?.headwear).toBe('headband');
    expect(saved?.avatarAppearance?.facialHair).toBe('stubble');

    expect(schemaSql).toContain('avatar_appearance');
    expect(schemaSql).toContain('p_avatar_appearance');
  });
});
