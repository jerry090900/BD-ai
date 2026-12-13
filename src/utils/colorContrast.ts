/** Black or white text, whichever stays readable on `hex` (a highlight's own color). */
export function readableTextOn(hex: string): string {
  const value = hex.replace('#', '');
  if (value.length < 6) return '#FFFFFF';
  const [r, g, b] = [0, 2, 4].map(index => Number.parseInt(value.slice(index, index + 2), 16) || 0);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? '#111111' : '#FFFFFF';
}
