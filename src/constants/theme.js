// NeoLedger design system — dark "neon HUD" theme
export const DarkColors = {
  primary: '#00E5FF',
  primaryLight: '#7DF3FF',
  secondary: '#8B5CF6',
  accent: '#FF3CAC',
  background: '#05070F',
  backgroundAlt: '#0A0E1F',
  card: '#0E1326',
  cardAlt: '#151B35',
  border: 'rgba(125, 145, 255, 0.14)',
  borderStrong: 'rgba(0, 229, 255, 0.35)',
  text: '#EAF0FF',
  textSecondary: '#8A94B8',
  textMuted: '#59628A',
  income: '#1EE8A0',
  expense: '#FF4D7E',
  warning: '#FFB547',
  error: '#FF4D7E',
  divider: 'rgba(255, 255, 255, 0.06)',
  overlay: 'rgba(2, 4, 12, 0.78)',
  track: 'rgba(255, 255, 255, 0.06)',
  chartGrid: 'rgba(255, 255, 255, 0.05)',
  heroPill: 'rgba(5, 7, 15, 0.45)',
  onAccent: '#FFFFFF',
  white: '#FFFFFF',
};

export const LightColors = {
  primary: '#0097B2',
  primaryLight: '#4FC9DE',
  secondary: '#6D3FE0',
  accent: '#D91A7F',
  background: '#F3F5FB',
  backgroundAlt: '#FFFFFF',
  card: '#FFFFFF',
  cardAlt: '#EEF1F9',
  border: 'rgba(30, 45, 110, 0.10)',
  borderStrong: 'rgba(0, 151, 178, 0.40)',
  text: '#0B1026',
  textSecondary: '#4A5578',
  textMuted: '#7C86A8',
  income: '#0B9E62',
  expense: '#E0345E',
  warning: '#C77F00',
  error: '#E0345E',
  divider: 'rgba(10, 20, 60, 0.07)',
  overlay: 'rgba(10, 14, 30, 0.45)',
  track: 'rgba(10, 20, 60, 0.08)',
  chartGrid: 'rgba(10, 20, 60, 0.07)',
  heroPill: 'rgba(255, 255, 255, 0.7)',
  onAccent: '#FFFFFF',
  white: '#FFFFFF',
};

export const DarkGradients = {
  primary: ['#00E5FF', '#7C4DFF'],
  hero: ['#1A1F5C', '#0C1030', '#070A1A'],
  income: ['#1EE8A0', '#00B3FF'],
  expense: ['#FF4D7E', '#FF8A3D'],
  violet: ['#8B5CF6', '#FF3CAC'],
  surface: ['#141A36', '#0C1124'],
  screen: ['#0B1030', '#05070F'],
};

export const LightGradients = {
  primary: ['#00B8D9', '#6D3FE0'],
  hero: ['#E3E9FF', '#EEF2FF', '#FFFFFF'],
  income: ['#10C47C', '#0097D6'],
  expense: ['#E8406A', '#F2803A'],
  violet: ['#7C4DFF', '#E0218A'],
  surface: ['#FFFFFF', '#F2F5FD'],
  screen: ['#E6ECFF', '#F3F5FB'],
};

// Default (dark) palette, used where no theme is available yet
export const Colors = DarkColors;
export const Gradients = DarkGradients;

// Palette used for charts when a category has no colour of its own
export const ChartPalette = [
  '#00E5FF', '#8B5CF6', '#FF3CAC', '#1EE8A0', '#FFB547',
  '#3D8BFF', '#FF6B3D', '#B7FF3D', '#FF4D7E', '#5CF2FF',
];

export const Spacing = {
  xs: 4,
  s: 8,
  m: 16,
  l: 24,
  xl: 32,
  xxl: 48,
};

export const Radius = {
  s: 10,
  m: 14,
  l: 20,
  xl: 28,
  pill: 999,
};

export const Typography = {
  h1: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  h2: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  h3: {
    fontSize: 18,
    fontWeight: '700',
  },
  h4: {
    fontSize: 17,
    fontWeight: '700',
  },
  body: {
    fontSize: 16,
  },
  body1: {
    fontSize: 15,
  },
  body2: {
    fontSize: 14,
  },
  caption: {
    fontSize: 12,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
  button: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
};

export const Shadows = {
  small: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 3,
  },
  medium: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 14,
    elevation: 6,
  },
  large: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
  },
  glow: {
    shadowColor: '#00E5FF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 16,
    elevation: 8,
  },
};

// Adds a two-digit alpha suffix to a #RRGGBB colour
export const withAlpha = (hex, alpha) => {
  if (typeof hex !== 'string' || !hex.startsWith('#') || hex.length !== 7) {
    return hex;
  }
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex}${a}`;
};
