/**
 * AA contrast regression for the theme palettes.
 *
 * The same pairs are listed in replica/design/tokens.json and checked by the replica-design
 * contrast.py; this test keeps them from drifting back below 4.5:1 in either theme.
 */
import { COLORS_DARK, COLORS_LIGHT } from '../../../src/theme/palettes';

/** WCAG relative luminance of a #RRGGBB colour. */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const [r, g, b] = channels.map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two #RRGGBB colours. */
function contrast(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const AA = 4.5;

describe('theme contrast (AA)', () => {
  const light = COLORS_LIGHT;
  const dark = COLORS_DARK;

  it.each([
    ['light text', light.text, light.background],
    ['light text on surface', light.text, light.surface],
    ['light secondary on surface', light.textSecondary, light.surface],
    ['light muted on background', light.textMuted, light.background],
    ['light muted on surface', light.textMuted, light.surface],
    ['light muted on surfaceLight', light.textMuted, light.surfaceLight],
    ['light onPrimary on primary', light.onPrimary, light.primary],
    ['light primary on surface', light.primary, light.surface],
    ['light error on surface', light.error, light.surface],
    ['light warning on surface', light.warning, light.surface],
    ['dark text on surface', dark.text, dark.surface],
    ['dark secondary on surface', dark.textSecondary, dark.surface],
    ['dark muted on background', dark.textMuted, dark.background],
    ['dark muted on surface', dark.textMuted, dark.surface],
    ['dark muted on surfaceLight', dark.textMuted, dark.surfaceLight],
    ['dark onPrimary on primary', dark.onPrimary, dark.primary],
    ['dark onPrimary on primaryDark', dark.onPrimary, dark.primaryDark],
    ['dark primary on background', dark.primary, dark.background],
    ['dark error on surface', dark.error, dark.surface],
  ])('%s passes AA', (_label, foreground, background) => {
    expect(contrast(foreground as string, background as string)).toBeGreaterThanOrEqual(AA);
  });
});
