import { useState } from 'react';
import { RotateCcw, Smile, Sparkles, User, Glasses } from 'lucide-react';
import { AVATAR_COLORS } from '../stores/useAuthStore';
import type { CharacterAppearance } from '../types';
import {
  DEFAULT_CHARACTER_APPEARANCE,
  EYE_STYLES,
  FACIAL_HAIR_STYLES,
  GLASSES_STYLES,
  HAIR_COLORS,
  HAIR_STYLES,
  HEADWEAR_STYLES,
  MOOD_EXPRESSIONS,
  SKIN_TONES,
  TROUSER_COLORS,
  getMoodMeta,
} from '../utils/characterAppearance';

interface CharacterCustomizerProps {
  appearance: CharacterAppearance;
  avatarColor: string;
  onChangeAppearance: (next: CharacterAppearance) => void;
  onChangeAvatarColor: (color: string) => void;
  compact?: boolean;
}

type StudioSection = 'mood' | 'face' | 'hair' | 'outfit';

function PortraitPreview({
  appearance,
  avatarColor,
  onReset,
}: {
  appearance: CharacterAppearance;
  avatarColor: string;
  onReset: () => void;
}) {
  const { expression, skinTone, hairStyle, hairColor, glasses, headwear, facialHair } =
    appearance;

  const browLeftPath =
    expression === 'tough'
      ? 'M33 40 L45 45'
      : expression === 'tired'
      ? 'M32 43 L44 39'
      : expression === 'focused'
      ? 'M33 41 L44 43'
      : expression === 'excited'
      ? 'M32 37 Q38 33 45 38'
      : 'M32 39 Q38 36 45 39';

  const browRightPath =
    expression === 'tough'
      ? 'M67 40 L55 45'
      : expression === 'tired'
      ? 'M68 43 L56 39'
      : expression === 'focused'
      ? 'M67 41 L56 43'
      : expression === 'excited'
      ? 'M68 37 Q62 33 55 38'
      : 'M68 39 Q62 36 55 39';

  const mouthPath =
    expression === 'tough'
      ? 'M41 64 L50 62 L59 64'
      : expression === 'excited'
      ? 'M39 59 Q50 70 61 59 Z'
      : expression === 'tired'
      ? 'M43 64 Q50 61 57 64'
      : expression === 'focused'
      ? 'M42 62 L58 62'
      : expression === 'calm'
      ? 'M42 61 Q50 65 58 61'
      : 'M40 60 Q50 68 60 60';

  const eyeHeight =
    expression === 'tired'
      ? 2.2
      : expression === 'tough'
      ? 3.1
      : expression === 'calm'
      ? 3
      : expression === 'excited'
      ? 4.8
      : 4;

  const moodMeta = getMoodMeta(expression);

  return (
    <div className="flex items-center gap-3 rounded-xl border border-gray-200/80 dark:border-gray-700 bg-gradient-to-r from-amber-50/70 to-emerald-50/60 dark:from-gray-800 dark:to-gray-800/70 p-2.5">
      <svg
        viewBox="0 0 100 100"
        className="w-14 h-14 rounded-xl bg-amber-100/70 dark:bg-gray-900 border border-amber-200/70 dark:border-gray-700 shrink-0"
        aria-label={`Character preview showing ${moodMeta.label} expression`}
      >
        {/* Shirt shoulders */}
        <path d="M22 96 C24 76 76 76 78 96 Z" fill={avatarColor} />
        {/* Hair behind for bob / ponytail */}
        {hairStyle === 'bob' && (
          <path d="M25 46 C23 68 30 74 34 74 L66 74 C70 74 77 68 75 46 Z" fill={hairColor} />
        )}
        {hairStyle === 'ponytail' && (
          <path d="M68 40 C82 42 84 62 74 72 C68 66 70 50 66 44 Z" fill={hairColor} />
        )}
        {hairStyle === 'bun' && <circle cx="50" cy="18" r="10" fill={hairColor} />}
        {/* Head */}
        <circle cx="50" cy="48" r="24" fill={skinTone} />
        {/* Ears */}
        <circle cx="26" cy="50" r="4.5" fill={skinTone} />
        <circle cx="74" cy="50" r="4.5" fill={skinTone} />
        {/* Top hair */}
        <path d="M26 45 C26 24 74 24 74 45 C68 36 32 36 26 45 Z" fill={hairColor} />
        {hairStyle === 'spiky' && (
          <path d="M30 33 L36 18 L44 29 L50 15 L57 29 L65 19 L70 33 Z" fill={hairColor} />
        )}
        {hairStyle === 'curly' && (
          <g fill={hairColor}>
            <circle cx="34" cy="27" r="7" />
            <circle cx="45" cy="23" r="8" />
            <circle cx="57" cy="24" r="8" />
            <circle cx="67" cy="28" r="7" />
          </g>
        )}
        {hairStyle === 'parted' && (
          <path d="M26 42 C34 26 62 24 73 41 C58 37 42 30 26 42 Z" fill={hairColor} />
        )}

        {/* Facial Hair */}
        {facialHair === 'stubble' && (
          <path d="M32 58 Q50 75 68 58 Q62 71 50 71 Q38 71 32 58 Z" fill={hairColor} opacity="0.35" />
        )}
        {facialHair === 'goatee' && (
          <path d="M42 64 Q50 74 58 64 Q55 73 50 73 Q45 73 42 64 Z" fill={hairColor} />
        )}
        {facialHair === 'beard' && (
          <path d="M29 52 C29 72 71 72 71 52 C66 63 34 63 29 52 Z" fill={hairColor} />
        )}

        {/* Cheek warmth on happy / excited */}
        {(expression === 'happy' || expression === 'excited') && (
          <>
            <circle cx="34" cy="56" r="3.4" fill="#f43f5e" opacity="0.25" />
            <circle cx="66" cy="56" r="3.4" fill="#f43f5e" opacity="0.25" />
          </>
        )}

        {/* Eyes & Eyebrows */}
        <ellipse cx="40" cy="49" rx="3.4" ry={eyeHeight} fill="#1f2937" />
        <ellipse cx="60" cy="49" rx="3.4" ry={eyeHeight} fill="#1f2937" />
        <path d={browLeftPath} stroke={hairColor} strokeWidth="2.8" strokeLinecap="round" fill="none" />
        <path d={browRightPath} stroke={hairColor} strokeWidth="2.8" strokeLinecap="round" fill="none" />

        {/* Nose & Mouth */}
        <circle cx="50" cy="54" r="1.8" fill="rgba(120,65,45,0.45)" />
        <path
          d={mouthPath}
          stroke="#6b2e26"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill={expression === 'excited' ? '#7f1d1d' : 'none'}
        />

        {/* Glasses */}
        {glasses === 'round' && (
          <g stroke="#1e293b" strokeWidth="2.1" fill="rgba(186,230,253,0.16)">
            <circle cx="40" cy="49" r="6.8" />
            <circle cx="60" cy="49" r="6.8" />
            <line x1="46.8" y1="49" x2="53.2" y2="49" />
          </g>
        )}
        {glasses === 'square' && (
          <g stroke="#1e293b" strokeWidth="2.1" fill="rgba(186,230,253,0.16)">
            <rect x="33" y="43" width="14" height="11" rx="2.5" />
            <rect x="53" y="43" width="14" height="11" rx="2.5" />
            <line x1="47" y1="48" x2="53" y2="48" />
          </g>
        )}

        {/* Headwear */}
        {headwear === 'headband' && (
          <rect x="25.5" y="31" width="49" height="6.5" rx="3" fill="#059669" />
        )}
        {headwear === 'cap' && (
          <g>
            <path d="M25 36 C25 18 75 18 75 36 Z" fill="#1d4ed8" />
            <rect x="24" y="33" width="58" height="4.5" rx="2" fill="#1e40af" />
          </g>
        )}
        {headwear === 'headphones' && (
          <g>
            <path d="M23 48 C23 16 77 16 77 48" stroke="#334155" strokeWidth="4.2" fill="none" />
            <rect x="19" y="42" width="7" height="15" rx="3.5" fill="#0f172a" />
            <rect x="74" y="42" width="7" height="15" rx="3.5" fill="#0f172a" />
          </g>
        )}
      </svg>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-semibold text-gray-800 dark:text-gray-100">
            {moodMeta.badge} {moodMeta.label}
          </span>
        </div>
        <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate mt-0.5">
          {moodMeta.hint}
        </p>
      </div>

      <button
        type="button"
        onClick={onReset}
        className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-2 py-1 text-[11px] font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
        title="Reset character to default happy student look"
      >
        <RotateCcw size={11} /> Reset
      </button>
    </div>
  );
}

export default function CharacterCustomizer({
  appearance,
  avatarColor,
  onChangeAppearance,
  onChangeAvatarColor,
  compact = false,
}: CharacterCustomizerProps) {
  const [section, setSection] = useState<StudioSection>('mood');

  const updateField = <K extends keyof CharacterAppearance>(
    key: K,
    value: CharacterAppearance[K]
  ) => {
    onChangeAppearance({ ...appearance, [key]: value });
  };

  const tabs: Array<{ id: StudioSection; label: string; icon: typeof Smile }> = [
    { id: 'mood', label: 'Mood', icon: Smile },
    { id: 'face', label: 'Face', icon: Glasses },
    { id: 'hair', label: 'Hair & Gear', icon: Sparkles },
    { id: 'outfit', label: 'Outfit', icon: User },
  ];

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-3'}>
      <PortraitPreview
        appearance={appearance}
        avatarColor={avatarColor}
        onReset={() => onChangeAppearance({ ...DEFAULT_CHARACTER_APPEARANCE })}
      />

      <div className="grid grid-cols-4 gap-1 rounded-xl bg-gray-100 dark:bg-gray-800 p-1">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={section === id}
            onClick={() => setSection(id)}
            className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 px-1.5 text-[11px] font-semibold transition ${
              section === id
                ? 'bg-white dark:bg-gray-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
            }`}
          >
            <Icon size={12} />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {section === 'mood' && (
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Facial mood expression">
          {MOOD_EXPRESSIONS.map((mood) => {
            const active = appearance.expression === mood.id;
            return (
              <button
                key={mood.id}
                type="button"
                aria-pressed={active}
                onClick={() => updateField('expression', mood.id)}
                className={`rounded-xl border px-2.5 py-2 text-left transition ${
                  active
                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-200'
                    : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900/60 text-gray-700 dark:text-gray-200 hover:border-emerald-300'
                }`}
              >
                <div className="text-xs font-semibold flex items-center gap-1.5">
                  <span>{mood.badge}</span>
                  <span>{mood.label}</span>
                </div>
                <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-0.5 truncate">
                  {mood.hint}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {section === 'face' && (
        <div className="space-y-2.5">
          <div>
            <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-1.5">
              Skin tone
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              {SKIN_TONES.map((tone) => (
                <button
                  key={tone.hex}
                  type="button"
                  aria-label={`Skin tone ${tone.label}`}
                  aria-pressed={appearance.skinTone === tone.hex}
                  onClick={() => updateField('skinTone', tone.hex)}
                  className={`w-7 h-7 rounded-full border transition-transform ${
                    appearance.skinTone === tone.hex
                      ? 'ring-2 ring-offset-2 ring-emerald-500 dark:ring-offset-gray-900 scale-110 border-white'
                      : 'border-black/15 hover:scale-105'
                  }`}
                  style={{ backgroundColor: tone.hex }}
                  title={tone.label}
                />
              ))}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-1.5">
              Eye shape
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {EYE_STYLES.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={appearance.eyeStyle === opt.id}
                  onClick={() => updateField('eyeStyle', opt.id)}
                  className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition ${
                    appearance.eyeStyle === opt.id
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300'
                      : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-1.5">
              Glasses
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {GLASSES_STYLES.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={appearance.glasses === opt.id}
                  onClick={() => updateField('glasses', opt.id)}
                  className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition ${
                    appearance.glasses === opt.id
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300'
                      : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-1.5">
              Facial hair
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {FACIAL_HAIR_STYLES.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={appearance.facialHair === opt.id}
                  onClick={() => updateField('facialHair', opt.id)}
                  className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition ${
                    appearance.facialHair === opt.id
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300'
                      : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === 'hair' && (
        <div className="space-y-2.5">
          <div>
            <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-1.5">
              Hair style
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {HAIR_STYLES.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={appearance.hairStyle === opt.id}
                  onClick={() => updateField('hairStyle', opt.id)}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border transition ${
                    appearance.hairStyle === opt.id
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300'
                      : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-1.5">
              Hair color
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              {HAIR_COLORS.map((color) => (
                <button
                  key={color.hex}
                  type="button"
                  aria-label={`Hair color ${color.label}`}
                  aria-pressed={appearance.hairColor === color.hex}
                  onClick={() => updateField('hairColor', color.hex)}
                  className={`w-7 h-7 rounded-full border transition-transform ${
                    appearance.hairColor === color.hex
                      ? 'ring-2 ring-offset-2 ring-emerald-500 dark:ring-offset-gray-900 scale-110 border-white'
                      : 'border-black/15 hover:scale-105'
                  }`}
                  style={{ backgroundColor: color.hex }}
                  title={color.label}
                />
              ))}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-1.5">
              Study headwear & headphones
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {HEADWEAR_STYLES.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={appearance.headwear === opt.id}
                  onClick={() => updateField('headwear', opt.id)}
                  className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition ${
                    appearance.headwear === opt.id
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300'
                      : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === 'outfit' && (
        <div className="space-y-3">
          <div>
            <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-1.5">
              Shirt & badge color
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              {AVATAR_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={`Select color ${color}`}
                  aria-pressed={avatarColor === color}
                  onClick={() => onChangeAvatarColor(color)}
                  className={`w-7 h-7 rounded-full transition-transform ${
                    avatarColor === color
                      ? 'ring-2 ring-offset-2 ring-gray-800 dark:ring-white dark:ring-offset-gray-900 scale-110'
                      : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400 mb-1.5">
              Pants color
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              {TROUSER_COLORS.map((color) => (
                <button
                  key={color.hex}
                  type="button"
                  aria-label={`Pants color ${color.label}`}
                  aria-pressed={appearance.trouserColor === color.hex}
                  onClick={() => updateField('trouserColor', color.hex)}
                  className={`w-7 h-7 rounded-full border transition-transform ${
                    appearance.trouserColor === color.hex
                      ? 'ring-2 ring-offset-2 ring-emerald-500 dark:ring-offset-gray-900 scale-110 border-white'
                      : 'border-black/15 hover:scale-105'
                  }`}
                  style={{ backgroundColor: color.hex }}
                  title={color.label}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
