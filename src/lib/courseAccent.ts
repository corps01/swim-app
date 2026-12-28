/** Google Courseroom–style accents (demo / marketing palette). */
export type CourseAccentKey = 'primary' | 'secondary' | 'tertiary' | 'blue' | 'yellow' | 'purple'

export interface CourseAccentStyle {
  gradient: string
  /** Flat marker color for lists and cards. */
  solid: string
  pillBg: string
  pillText: string
  detailIconClass: string
  /** Layered wave fills for card header backgrounds (back → front). */
  waveLayers: [string, string, string]
}

export const COURSE_ACCENT_STYLES: Record<CourseAccentKey, CourseAccentStyle> = {
  primary: {
    gradient: 'linear-gradient(135deg, #0B2545 0%, #075985 55%, #0369A1 100%)',
    solid: '#0369A1',
    pillBg: 'rgba(0, 0, 0, 0.25)',
    pillText: '#ffffff',
    detailIconClass: 'text-[#0284C7]',
    waveLayers: ['#0284C7', '#0284C7', '#0284C7'],
  },
  secondary: {
    gradient: 'linear-gradient(135deg, #064E3B 0%, #065F46 55%, #047857 100%)',
    solid: '#047857',
    pillBg: 'rgba(0, 0, 0, 0.25)',
    pillText: '#ffffff',
    detailIconClass: 'text-[#34D399]',
    waveLayers: ['#0284C7', '#0284C7', '#0284C7'],
  },
  tertiary: {
    gradient: 'linear-gradient(135deg, #881337 0%, #9F1239 55%, #BE123C 100%)',
    solid: '#BE123C',
    pillBg: 'rgba(0, 0, 0, 0.25)',
    pillText: '#ffffff',
    detailIconClass: 'text-[#F43F5E]',
    waveLayers: ['#9f1239', '#be123c', '#e11d48'],
  },
  blue: {
    gradient: 'linear-gradient(135deg, #1E3A8A 0%, #1E40AF 55%, #1D4ED8 100%)',
    solid: '#1D4ED8',
    pillBg: 'rgba(0, 0, 0, 0.25)',
    pillText: '#ffffff',
    detailIconClass: 'text-[#2563EB]',
    waveLayers: ['#1e3a8a', '#1d4ed8', '#2563EB'],
  },
  yellow: {
    gradient: 'linear-gradient(135deg, #78350F 0%, #92400E 55%, #B45309 100%)',
    solid: '#B45309',
    pillBg: 'rgba(0, 0, 0, 0.25)',
    pillText: '#ffffff',
    detailIconClass: 'text-[#D97706]',
    waveLayers: ['#92400e', '#b45309', '#d97706'],
  },
  purple: {
    gradient: 'linear-gradient(135deg, #4C1D95 0%, #5B21B6 55%, #6D28D9 100%)',
    solid: '#6D28D9',
    pillBg: 'rgba(0, 0, 0, 0.25)',
    pillText: '#ffffff',
    detailIconClass: 'text-[#7C3AED]',
    waveLayers: ['#4c1d95', '#6d28d9', '#7C3AED'],
  },
}

const ACCENT_ORDER: CourseAccentKey[] = ['secondary', 'tertiary', 'blue', 'yellow', 'purple']

/** Stable accent per course so colors don’t jump between renders. */
export function accentForCourse(courseId: string | null | undefined, listIndex = 0): CourseAccentKey {
  if (courseId) {
    let hash = 0
    for (let i = 0; i < courseId.length; i++) {
      hash = (hash + courseId.charCodeAt(i) * (i + 1)) % ACCENT_ORDER.length
    }
    return ACCENT_ORDER[hash]
  }
  return ACCENT_ORDER[listIndex % ACCENT_ORDER.length]
}
