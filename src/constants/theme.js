export const THEME = {
  colors: {
    // True Obsidian & Onyx Base
    bgPrimary: '#000000',
    bgSecondary: '#0C0C0F',
    bgTertiary: '#141418',
    bgCard: 'rgba(255, 255, 255, 0.04)',
    bgCardHover: 'rgba(255, 255, 255, 0.08)',
    bgGlass: 'rgba(12, 12, 15, 0.85)',
    bgGlassHeavy: 'rgba(0, 0, 0, 0.95)',
    bgGlassLight: 'rgba(255, 255, 255, 0.06)',
    bgGlassMedium: 'rgba(255, 255, 255, 0.12)',

    // Pure Clean Contrast Typography
    textPrimary: '#FFFFFF',
    textSecondary: 'rgba(255, 255, 255, 0.75)',
    textMuted: 'rgba(255, 255, 255, 0.45)',
    textDim: 'rgba(255, 255, 255, 0.22)',

    // Monochromatic Silver & Ice Accents
    accentPrimary: '#FFFFFF',
    accentSecondary: '#E4E4E7',
    accentNeon: '#FFFFFF',
    accentGradient: ['#FFFFFF', '#D4D4D8'],
    // Text/icon colour to use ON TOP of accentPrimary (white) buttons
    onAccent: '#000000',

    // Gradients
    warmGradient: ['rgba(255, 255, 255, 0.1)', 'transparent'],
    cinemaGradient: ['rgba(255, 255, 255, 0.03)', '#000000'],
    sunsetGradient: ['rgba(255, 255, 255, 0.15)', 'rgba(255, 255, 255, 0.05)', '#000000'],
    heroGradient: ['transparent', 'rgba(255, 255, 255, 0.08)', '#000000'],

    // System Indicators
    success: '#10B981',
    error: '#EF4444',
    warning: '#F59E0B',

    // Precision Borders
    borderSubtle: 'rgba(255, 255, 255, 0.07)',
    borderMedium: 'rgba(255, 255, 255, 0.14)',
    borderHighlight: 'rgba(255, 255, 255, 0.4)',
    borderWarm: 'rgba(255, 255, 255, 0.2)',
  },
  spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32, huge: 40 },
  fontSize: { xs: 10, sm: 12, md: 14, lg: 16, xl: 18, xxl: 22, xxxl: 28, hero: 36, display: 42 },
  radius: { sm: 8, md: 12, lg: 20, xl: 28, xxl: 32, full: 9999 },
  shadows: {
    glow: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.6,
      shadowRadius: 16,
      elevation: 10,
    },
    glowHeavy: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 12 },
      shadowOpacity: 0.8,
      shadowRadius: 28,
      elevation: 20,
    },
    glowSubtle: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.4,
      shadowRadius: 8,
      elevation: 4,
    },
  }
};
