/** The palette, matched to the painted art: warm cream panels, terracotta buttons, brown ink. */
export const colors = {
  /** Shown behind the street until its art has loaded. */
  sky: '#F6D9A8',
  ring: '#5C9E5A',
  ringTrack: 'rgba(255,255,255,0.7)',
  ink: '#3D2A1E',
  inkSoft: '#6F5646',
  inkOnDark: '#FFF8EE',
  /** The screen behind everything. */
  page: '#FFF4E2',
  panel: '#FFF8EE',
  panelEdge: '#E4C9A2',
  card: '#FBE9CC',
  cardEdge: '#C98A4B',
  well: '#F3DDBB',
  primary: '#B8452A',
  primaryEdge: '#8F3519',
  secondary: '#F7DFB6',
  secondaryEdge: '#B5762F',
  disabled: '#DCCBB4',
  disabledEdge: '#BBA78C',
  good: '#2F6B2E',
  bad: '#B23A2A',
  accent: '#E08A2E',
  backdrop: 'rgba(40,25,15,0.45)',
  toast: '#3D2A1E',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
export const radius = { sm: 10, md: 14, lg: 20, pill: 999 };
export const fonts = {
  display: 'Fraunces_700Bold',
  displayHeavy: 'Fraunces_800ExtraBold',
  body: 'Nunito_600SemiBold',
  bodyBold: 'Nunito_700Bold',
  label: 'Nunito_800ExtraBold',
} as const;
/** The smallest tap target, in points. */
export const TAP = 44;
/** Text grows with the system setting up to this, so layouts hold together. */
export const MAX_FONT_SCALE = 1.3;
