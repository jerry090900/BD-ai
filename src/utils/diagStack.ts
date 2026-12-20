/**
 * A compact one-line call stack for the `[DIAG]` traces. The in-app Debug Logs viewer keeps only
 * the newest 500 entries and the log file is grepped line by line, so a stack must fit on ONE
 * line: the top frames, joined by ` <- `, capped in both frame count and length. Never throws.
 */
export function compactStack(limit = 8): string {
  try {
    const lines = (new Error().stack ?? '').split('\n').slice(1);
    const frames = lines
      .map(line => line.trim().replace(/^at\s+/, ''))
      .filter(Boolean)
      .slice(0, limit);
    const text = frames.join(' <- ');
    return text.length > 700 ? `${text.slice(0, 697)}…` : text;
  } catch {
    return '';
  }
}
