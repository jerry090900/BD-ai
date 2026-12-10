// Standalone implementation for @offgrid/design.
// BD-ai ships without the private `shared` monorepo, so this package is the
// app-local stand-in resolved by metro.config.js.
// Exports are inert but type-correct: importing this module never throws, and
// call sites get the shape they read (array / object / string / number).
// Behaviour that lived in the shared package is deliberately NOT reimplemented.
// See stubs/offgrid/README.md for what each package stands in for.
// Font names are plain strings so this module has no import-time dependency;
// an unknown family falls back to the platform default in React Native.
let sans = 'System';
let mono = 'monospace';
try {
  const { Platform } = require('react-native');
  const picked = Platform.select({ ios: { sans: 'System', mono: 'Menlo' }, default: { sans: 'sans-serif', mono: 'monospace' } });
  if (picked) { sans = picked.sans; mono = picked.mono; }
} catch (_e) {
  // Outside React Native (tooling): keep the defaults above.
}

const COLORS_LIGHT = {
  background: '#FFFFFF', surface: '#F7F7F8', surfaceLight: '#EDEDF0',
  surfaceGlass: 'rgba(255,255,255,0.72)',
  text: '#0A0A0A', textSecondary: '#3C3C43', textMuted: '#8A8A8E',
  border: '#DCDCE0', borderLight: '#EAEAEE',
  primary: '#4F6BFF', primaryDark: '#3450CC', onPrimary: '#FFFFFF',
  trending: '#F0A43A', error: '#D93025', errorBackground: '#FDECEA',
  warning: '#B26A00', info: '#0B69C7', success: '#137A46',
  selectedFill: 'rgba(79,107,255,0.12)', heroBorder: '#C9D2FF',
  overlay: 'rgba(0,0,0,0.40)',
};

const COLORS_DARK = {
  background: '#0A0A0A', surface: '#17171A', surfaceLight: '#222226',
  surfaceGlass: 'rgba(24,24,28,0.72)',
  text: '#F2F2F5', textSecondary: '#C2C2CA', textMuted: '#8E8E96',
  border: '#2C2C33', borderLight: '#38383F',
  primary: '#7D93FF', primaryDark: '#4F6BFF', onPrimary: '#FFFFFF',
  trending: '#F0A43A', error: '#FF6B61', errorBackground: '#3A1512',
  warning: '#F0B95C', info: '#6FB3FF', success: '#57C98A',
  selectedFill: 'rgba(125,147,255,0.18)', heroBorder: '#2E3A6B',
  overlay: 'rgba(0,0,0,0.60)',
};

const SPACING = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 };
const RADIUS = { none: 0, sm: 6, md: 12, lg: 18, xl: 26, full: 999 };
const FONTS = { sans, mono };

const style = (fontSize, lineHeight, fontWeight) => ({ fontFamily: sans, fontSize, lineHeight, fontWeight });

const TYPOGRAPHY = {
  display: style(32, 38, '700'), h1: style(26, 32, '700'), h2: style(22, 28, '700'),
  h3: style(18, 24, '600'), body: style(16, 22, '400'), bodySmall: style(14, 20, '400'),
  label: style(14, 18, '600'), labelSmall: style(12, 16, '600'),
  meta: style(12, 16, '400'), metaSmall: style(11, 14, '400'),
};

const ALIVE = {
  holdAfterCancelMs: 180, lightInMs: 220, litAlphaLight: 0.18, litAlphaDark: 0.24,
  ringReach: 1.6, scrollDrift: 0.35, trailMs: 320, waveSpeed: 1.2,
};

const LIVING_FIELD = { breathMs: 4200, dotAlphaLight: 0.16, dotAlphaDark: 0.22 };

module.exports = {
  COLORS_LIGHT, COLORS_DARK, SPACING, RADIUS, FONTS, TYPOGRAPHY, ALIVE, LIVING_FIELD,
};

// ── Generated fallbacks for exports this app imports ──
if (module.exports.ALIVE === undefined) module.exports.ALIVE = {};
if (module.exports.COLORS_DARK === undefined) module.exports.COLORS_DARK = {};
if (module.exports.COLORS_LIGHT === undefined) module.exports.COLORS_LIGHT = {};
if (module.exports.FONTS === undefined) module.exports.FONTS = {};
if (module.exports.LIVING_FIELD === undefined) module.exports.LIVING_FIELD = {};
if (module.exports.RADIUS === undefined) module.exports.RADIUS = {};
if (module.exports.SPACING === undefined) module.exports.SPACING = {};
if (module.exports.TYPOGRAPHY === undefined) module.exports.TYPOGRAPHY = {};
