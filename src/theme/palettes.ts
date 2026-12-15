// Colours come from @offgrid/design, the one token source desktop also reads; shadows are
// React Native's form of the same look and stay here. BD keeps the light/dark structure and
// overrides only the accent, so the product reads as its own app rather than a reskin.
import {
  COLORS_LIGHT as BASE_COLORS_LIGHT,
  COLORS_DARK as BASE_COLORS_DARK,
  type ThemeColors,
} from '@offgrid/design';

/** BD's accent: a deep indigo that stays legible on both surfaces. */
const BRAND = {
  primary: '#4F6BFF',
  primaryDark: '#3450CC',
  onPrimary: '#FFFFFF',
  trending: '#F0A43A',
} as const;

export const COLORS_LIGHT: ThemeColors = {
  ...BASE_COLORS_LIGHT,
  ...BRAND,
  // AA fixes, checked by replica/design/contrast-report.md and the palette contrast test:
  // the old textMuted was 3.21:1 on surface, primary 4.02:1, error 4.46:1, warning 3.96:1.
  primary: '#445FEF',
  textMuted: '#6B6B70',
  error: '#C0271D',
  warning: '#9A5B00',
};

export const COLORS_DARK: ThemeColors = {
  ...BASE_COLORS_DARK,
  ...BRAND,
  primary: '#7D93FF',
  primaryDark: '#4F6BFF',
  // White on the dark-mode accent was 2.80:1; ink on the same accent is 7.06:1.
  onPrimary: '#0A0A0A',
};

export type { ThemeColors };

interface ShadowStyle {
  boxShadow: string;
}

export type ThemeShadows = {
  small: ShadowStyle;
  medium: ShadowStyle;
  large: ShadowStyle;
  glow: ShadowStyle;
  /** A shadow along the bottom edge only: a fixed bar that content scrolls under. */
  edge: ShadowStyle;
};



// ── Light shadows ────────────────────────────────────────────────────
// Uses CSS boxShadow (RN 0.76+ with New Architecture) for cross-platform
// shadow rendering. Works identically on iOS and Android.
export const SHADOWS_LIGHT: ThemeShadows = {
  small: {
    boxShadow: '0px 1px 8px 0px rgba(0,0,0,0.18)',
  },
  medium: {
    boxShadow: '0px 2px 10px 0px rgba(0,0,0,0.22)',
  },
  large: {
    boxShadow: '0px 4px 18px 0px rgba(0,0,0,0.35)',
  },
  glow: {
    boxShadow: '0px 0px 12px 0px rgba(79,107,255,0.28)',
  },
  edge: {
    boxShadow: '0px 6px 6px -6px rgba(0,0,0,0.22)',
  },
};

// ── Dark shadows (crisp white glow for depth) ───────────────────────
export const SHADOWS_DARK: ThemeShadows = {
  small: {
    boxShadow: '0px 0px 6px 0px rgba(255,255,255,0.18)',
  },
  medium: {
    boxShadow: '0px 0px 6px 0px rgba(255,255,255,0.20)',
  },
  large: {
    boxShadow: '0px 0px 10px 0px rgba(255,255,255,0.25)',
  },
  glow: {
    boxShadow: '0px 0px 8px 0px rgba(125,147,255,0.34)',
  },
  edge: {
    boxShadow: '0px 6px 6px -6px rgba(0,0,0,0.6)',
  },
};

// ── Elevation factory ──────────────────────────────────────────────
export function createElevation(colors: ThemeColors) {
  return {
    level0: {
      backgroundColor: colors.background,
      borderWidth: 0,
      borderColor: 'transparent',
    },
    level1: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    level2: {
      backgroundColor: colors.surfaceLight,
      borderWidth: 1,
      borderColor: colors.borderLight,
    },
    // Sheets are solid: a see-through sheet let the page behind read through its rows.
    level3: {
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderColor: colors.borderLight,
      borderRadius: 16,
      blur: {
        ios: { blurAmount: 10, blurType: colors.background === '#0A0A0A' ? 'dark' : 'light' },
        android: { overlayColor: colors.overlay },
      },
    },
    level4: {
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderColor: colors.borderLight,
      borderRadius: 16,
      blur: {
        ios: { blurAmount: 15, blurType: colors.background === '#0A0A0A' ? 'dark' : 'light' },
        android: { overlayColor: colors.overlay },
      },
    },
    handle: {
      width: 40,
      height: 4,
      backgroundColor: colors.textMuted,
      borderRadius: 2,
      alignSelf: 'center' as const,
    },
  } as const;
}
