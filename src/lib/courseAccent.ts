/** Google Courseroom–style accents (demo / marketing palette). */
export type CourseAccentKey = 'primary' | 'secondary' | 'tertiary' | 'blue' | 'yellow' | 'purple'

export interface CourseAccentStyle {
  gradient: string
  pillBg: string
  pillText: string
  detailIconClass: string
  /** Layered wave fills for card header backgrounds (back → front). */
  waveLayers: [string, string, string]
}

export const COURSE_ACCENT_STYLES: Record<CourseAccentKey, CourseAccentStyle> = {
  primary: {
    gradient: 'linear-gradient(135deg, #0E7490 0%, #155E75 45%, #0E7490 100%)',
    pillBg: 'rgba(255, 255, 255, 0.22)',
    pillText: '#ffffff',
    detailIconClass: 'text-[#0E7490]',
    waveLayers: ['#155E75', '#0E7490', '#0891B2'],
  },
  secondary: {
    gradient: 'linear-gradient(135deg, #2DD4BF 0%, #5EEAD4 45%, #34D399 100%)',
    pillBg: 'rgba(255, 255, 255, 0.22)',
    pillText: '#ffffff',
    detailIconClass: 'text-[#34D399]',
    waveLayers: ['#0F766E', '#14B8A6', '#2DD4BF'],
  },
  tertiary: {
    gradient: 'linear-gradient(135deg, #F43F5E 0%, #fb7185 45%, #e11d48 100%)',
    pillBg: 'rgba(255, 255, 255, 0.22)',
    pillText: '#ffffff',
    detailIconClass: 'text-[#F43F5E]',
    waveLayers: ['#9f1239', '#be123c', '#e11d48'],
  },
  blue: {
    gradient: 'linear-gradient(135deg, #2563EB 0%, #60a5fa 45%, #1d4ed8 100%)',
    pillBg: 'rgba(255, 255, 255, 0.22)',
    pillText: '#ffffff',
    detailIconClass: 'text-[#2563EB]',
    waveLayers: ['#1e3a8a', '#1d4ed8', '#2563EB'],
  },
  yellow: {
    gradient: 'linear-gradient(135deg, #D97706 0%, #fbbf24 45%, #b45309 100%)',
    pillBg: 'rgba(255, 255, 255, 0.22)',
    pillText: '#ffffff',
    detailIconClass: 'text-[#D97706]',
    waveLayers: ['#92400e', '#b45309', '#d97706'],
  },
  purple: {
    gradient: 'linear-gradient(135deg, #7C3AED 0%, #a78bfa 45%, #6d28d9 100%)',
    pillBg: 'rgba(255, 255, 255, 0.22)',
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
