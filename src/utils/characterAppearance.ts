export type MoodExpression =
  | 'happy'
  | 'tough'
  | 'focused'
  | 'calm'
  | 'excited'
  | 'tired';

export type HairStyle =
  | 'classic'
  | 'spiky'
  | 'parted'
  | 'ponytail'
  | 'bob'
  | 'bun'
  | 'curly';

export type EyeStyle = 'round' | 'almond' | 'wide';
export type GlassesStyle = 'none' | 'round' | 'square';
export type HeadwearStyle = 'none' | 'headphones' | 'headband' | 'cap';
export type FacialHairStyle = 'none' | 'stubble' | 'goatee' | 'beard';

export interface CharacterAppearance {
  expression: MoodExpression;
  skinTone: string;
  hairStyle: HairStyle;
  hairColor: string;
  eyeStyle: EyeStyle;
  glasses: GlassesStyle;
  headwear: HeadwearStyle;
  facialHair: FacialHairStyle;
  trouserColor: string;
}

export const MOOD_EXPRESSIONS: ReadonlyArray<{
  id: MoodExpression;
  label: string;
  shortLabel: string;
  hint: string;
  badge: string;
}> = [
  { id: 'happy', label: 'Happy', shortLabel: 'Happy', hint: 'Bright default study smile', badge: '😊' },
  { id: 'tough', label: 'Tough (Heavy Work)', shortLabel: 'Tough', hint: 'Locked-in heavy grind mode', badge: '😤' },
  { id: 'focused', label: 'Focused', shortLabel: 'Focused', hint: 'Steady deep concentration', badge: '🧐' },
  { id: 'excited', label: 'Excited', shortLabel: 'Excited', hint: 'High-energy & pumped', badge: '🤩' },
  { id: 'calm', label: 'Calm', shortLabel: 'Calm', hint: 'Peaceful reading flow', badge: '😌' },
  { id: 'tired', label: 'Tired', shortLabel: 'Tired', hint: 'Late-night study fatigue', badge: '😴' },
];

export const HAIR_STYLES: ReadonlyArray<{ id: HairStyle; label: string }> = [
  { id: 'classic', label: 'Classic' },
  { id: 'spiky', label: 'Spiky' },
  { id: 'parted', label: 'Side Part' },
  { id: 'ponytail', label: 'Ponytail' },
  { id: 'bob', label: 'Bob Cut' },
  { id: 'bun', label: 'Top Bun' },
  { id: 'curly', label: 'Curly' },
];

export const EYE_STYLES: ReadonlyArray<{ id: EyeStyle; label: string }> = [
  { id: 'round', label: 'Classic' },
  { id: 'almond', label: 'Sharp' },
  { id: 'wide', label: 'Bright' },
];

export const GLASSES_STYLES: ReadonlyArray<{ id: GlassesStyle; label: string }> = [
  { id: 'none', label: 'No Glasses' },
  { id: 'round', label: 'Round' },
  { id: 'square', label: 'Square' },
];

export const HEADWEAR_STYLES: ReadonlyArray<{ id: HeadwearStyle; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'headphones', label: 'Headphones' },
  { id: 'headband', label: 'Focus Band' },
  { id: 'cap', label: 'Study Cap' },
];

export const FACIAL_HAIR_STYLES: ReadonlyArray<{ id: FacialHairStyle; label: string }> = [
  { id: 'none', label: 'Clean' },
  { id: 'stubble', label: 'Stubble' },
  { id: 'goatee', label: 'Goatee' },
  { id: 'beard', label: 'Full Beard' },
];

export const SKIN_TONES = [
  { hex: '#F5D0B5', label: 'Fair' },
  { hex: '#E8B896', label: 'Warm Light' },
  { hex: '#DDA982', label: 'Medium' },
  { hex: '#C6885E', label: 'Olive Tan' },
  { hex: '#9C6140', label: 'Rich Brown' },
  { hex: '#6A402A', label: 'Deep Espresso' },
] as const;

export const HAIR_COLORS = [
  { hex: '#30251F', label: 'Dark Brown' },
  { hex: '#1A181A', label: 'Jet Black' },
  { hex: '#6B3E26', label: 'Chestnut' },
  { hex: '#C79447', label: 'Golden Blonde' },
  { hex: '#8C3B2B', label: 'Auburn' },
  { hex: '#8D99AE', label: 'Silver' },
  { hex: '#223654', label: 'Midnight Blue' },
] as const;

export const TROUSER_COLORS = [
  { hex: '#344456', label: 'Slate Navy' },
  { hex: '#2B303A', label: 'Charcoal' },
  { hex: '#8C7355', label: 'Khaki' },
  { hex: '#4A5D4E', label: 'Olive' },
  { hex: '#2C4C7E', label: 'Denim' },
] as const;

export const DEFAULT_CHARACTER_APPEARANCE: CharacterAppearance = {
  expression: 'happy',
  skinTone: '#DDA982',
  hairStyle: 'classic',
  hairColor: '#30251F',
  eyeStyle: 'round',
  glasses: 'none',
  headwear: 'none',
  facialHair: 'none',
  trouserColor: '#344456',
};

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;
const VALID_EXPRESSIONS = new Set<MoodExpression>(MOOD_EXPRESSIONS.map((e) => e.id));
const VALID_HAIR_STYLES = new Set<HairStyle>(HAIR_STYLES.map((h) => h.id));
const VALID_EYE_STYLES = new Set<EyeStyle>(EYE_STYLES.map((e) => e.id));
const VALID_GLASSES = new Set<GlassesStyle>(GLASSES_STYLES.map((g) => g.id));
const VALID_HEADWEAR = new Set<HeadwearStyle>(HEADWEAR_STYLES.map((h) => h.id));
const VALID_FACIAL_HAIR = new Set<FacialHairStyle>(FACIAL_HAIR_STYLES.map((f) => f.id));

function sanitizeHexColor(value: unknown, fallback: string): string {
  const s = typeof value === 'string' ? value.trim() : '';
  return HEX_COLOR_RE.test(s) ? s : fallback;
}

export function sanitizeCharacterAppearance(raw?: unknown): CharacterAppearance {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_CHARACTER_APPEARANCE };
  }
  const obj = raw as Record<string, unknown>;
  return {
    expression: VALID_EXPRESSIONS.has(obj.expression as MoodExpression)
      ? (obj.expression as MoodExpression)
      : DEFAULT_CHARACTER_APPEARANCE.expression,
    skinTone: sanitizeHexColor(obj.skinTone, DEFAULT_CHARACTER_APPEARANCE.skinTone),
    hairStyle: VALID_HAIR_STYLES.has(obj.hairStyle as HairStyle)
      ? (obj.hairStyle as HairStyle)
      : DEFAULT_CHARACTER_APPEARANCE.hairStyle,
    hairColor: sanitizeHexColor(obj.hairColor, DEFAULT_CHARACTER_APPEARANCE.hairColor),
    eyeStyle: VALID_EYE_STYLES.has(obj.eyeStyle as EyeStyle)
      ? (obj.eyeStyle as EyeStyle)
      : DEFAULT_CHARACTER_APPEARANCE.eyeStyle,
    glasses: VALID_GLASSES.has(obj.glasses as GlassesStyle)
      ? (obj.glasses as GlassesStyle)
      : DEFAULT_CHARACTER_APPEARANCE.glasses,
    headwear: VALID_HEADWEAR.has(obj.headwear as HeadwearStyle)
      ? (obj.headwear as HeadwearStyle)
      : DEFAULT_CHARACTER_APPEARANCE.headwear,
    facialHair: VALID_FACIAL_HAIR.has(obj.facialHair as FacialHairStyle)
      ? (obj.facialHair as FacialHairStyle)
      : DEFAULT_CHARACTER_APPEARANCE.facialHair,
    trouserColor: sanitizeHexColor(obj.trouserColor, DEFAULT_CHARACTER_APPEARANCE.trouserColor),
  };
}

export function getMoodMeta(expression: MoodExpression) {
  return MOOD_EXPRESSIONS.find((m) => m.id === expression) ?? MOOD_EXPRESSIONS[0];
}
