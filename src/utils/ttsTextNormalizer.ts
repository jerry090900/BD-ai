/**
 * Text normalizer for TTS: strips Markdown, normalizes common emoji/acronym patterns,
 * and prepares text for natural neural voice synthesis.
 *
 * Keeps placeholders {…} intact. Uses simple regex-based normalization so there's no
 * external dependency and the result is deterministic.
 */
export function normalizeTtsText(text: string): string {
  if (typeof text !== 'string') return String(text ?? '');

  let result = text;

  // Strip Markdown headings (#, ##, ###...) but keep the text content
  result = result.replace(/^#{1,6}\s+/m, '');

  // Strip inline Markdown: **bold**, *italic*, `code`, [link](url), ![alt](url)
  result = result.replace(/\*\*([^*]+)\*\*/g, '$1');
  result = result.replace(/\*([^*]+)\*/g, '$1');
  result = result.replace(/`([^`]+)`/g, '$1');
  result = result.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  result = result.replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1');

  // Normalize common acronyms/abbreviations for better TTS pronunciation
  const acronymMap: Record<string, string> = {
    // AI / LLM related
    'LLM': 'L L M',
    'GPU': 'G P U',
    'CPU': 'C P U',
    'API': 'A P I',
    'HTML': 'H T M L',
    'CSS': 'C S S',
    'JSON': 'J S O N',
    'HTTP': 'H T T P',
    'HTTPS': 'H T T P S',
    // Common tech
    'RAM': 'R A M',
    'SDK': 'S D K',
    'UI': 'U I',
    'UX': 'U X',
    'ISO': 'I S O',
    'UTC': 'U T C',
    // App-specific
    'BD': 'B D',
    'LL': 'L L',
    // General short forms
    'etc.': 'et cetera',
    'e.g.': 'for example',
    'i.e.': 'that is',
  };

  // Replace known acronyms (case-insensitive, word-boundary safe)
  for (const [acronym, expansion] of Object.entries(acronymMap)) {
    const regex = new RegExp(`\\b${acronym}\\b`, 'gi');
    result = result.replace(regex, expansion);
  }

  // Collapse multiple spaces into one
  result = result.replace(/  +/g, ' ');

  // Trim leading/trailing whitespace
  result = result.trim();

  return result;
}
