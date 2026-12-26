import { IMAGES } from '@/data/mediaAssets'

/**
 * Bundled event cover presets stored in `events.cover_image_path` as stable
 * `preset:<id>` strings so no Vite hashed URLs ever enter PostgreSQL and no
 * extra schema migration is required during Module 03.
 */
export const COVER_PRESETS = [
  {
    id: 'sunset-terrace',
    label: 'Sunset Terrace',
    category: 'corporate',
    src: IMAGES.sunsetCover,
    alt: 'Friends gathered on a warm lit rooftop terrace at golden hour',
  },
  {
    id: 'wedding-haldi',
    label: 'Marigold Haldi',
    category: 'wedding',
    src: IMAGES.weddingHaldi1,
    alt: 'Joyful Indian wedding haldi ceremony with yellow marigold petals',
  },
  {
    id: 'wedding-sangeet',
    label: 'Sparkler Sangeet',
    category: 'wedding',
    src: IMAGES.weddingSangeet,
    alt: 'Couple dancing outdoors under fairy lights and sparklers',
  },
  {
    id: 'rooftop-cheers',
    label: 'Golden Hour Toast',
    category: 'birthday',
    src: IMAGES.rooftopCheers2,
    alt: 'Friends clinking citrus drinks under amber rooftop string lights',
  },
  {
    id: 'hackathon-studio',
    label: 'Builder Studio',
    category: 'hackathon',
    src: IMAGES.hackathonTeam,
    alt: 'Developers collaborating over laptops at a wooden studio table',
  },
  {
    id: 'college-fest',
    label: 'Campus Evening',
    category: 'college_festival',
    src: IMAGES.collegeFest1,
    alt: 'Students celebrating together under outdoor campus string lights',
  },
  {
    id: 'conference-stage',
    label: 'Keynote Stage',
    category: 'conference',
    src: IMAGES.conferenceKeynote,
    alt: 'Speaker presenting on a warm minimalist conference stage',
  },
  {
    id: 'acoustic-night',
    label: 'Acoustic Session',
    category: 'concert',
    src: IMAGES.rooftopAcoustic,
    alt: 'Acoustic guitarist performing on a rooftop terrace at sunset',
  },
  {
    id: 'ghats-sunrise',
    label: 'Misty Trail',
    category: 'trip',
    src: IMAGES.travelRoadtrip2,
    alt: 'Friends laughing together at a misty green mountain viewpoint at sunrise',
  },
]

export const EVENT_THEME_OPTIONS = [
  { id: 'violet', label: 'FingerSnap Violet', hex: '#6C47FF' },
  { id: 'indigo', label: 'Twilight Indigo', hex: '#4338CA' },
  { id: 'rose', label: 'Celebration Rose', hex: '#E11D48' },
  { id: 'amber', label: 'Marigold Amber', hex: '#D97706' },
  { id: 'emerald', label: 'Garden Emerald', hex: '#059669' },
  { id: 'slate', label: 'Editorial Slate', hex: '#334155' },
]

const CATEGORY_DEFAULT_PRESET_ID = {
  wedding: 'wedding-haldi',
  birthday: 'rooftop-cheers',
  hackathon: 'hackathon-studio',
  college_festival: 'college-fest',
  corporate: 'sunset-terrace',
  conference: 'conference-stage',
  concert: 'acoustic-night',
  trip: 'ghats-sunrise',
  other: 'sunset-terrace',
}

export function toPresetPath(presetId) {
  if (!presetId) return null
  return presetId.startsWith('preset:') ? presetId : `preset:${presetId}`
}

export function getDefaultPresetForCategory(eventType = 'other') {
  const targetId = CATEGORY_DEFAULT_PRESET_ID[eventType] || 'sunset-terrace'
  return COVER_PRESETS.find((item) => item.id === targetId) || COVER_PRESETS[0]
}

export function resolveEventCover(coverImagePath, eventType = 'other') {
  if (typeof coverImagePath === 'string' && coverImagePath.startsWith('preset:')) {
    const presetId = coverImagePath.slice('preset:'.length)
    const found = COVER_PRESETS.find((item) => item.id === presetId)
    if (found) {
      return { src: found.src, alt: found.alt, label: found.label, presetId: found.id, isPreset: true }
    }
  }
  const fallback = getDefaultPresetForCategory(eventType)
  return {
    src: fallback.src,
    alt: fallback.alt,
    label: fallback.label,
    presetId: fallback.id,
    isPreset: false,
  }
}
