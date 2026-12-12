/**
 * Text normalizer for TTS: strips HTML and Markdown, normalizes common emoji/acronym patterns,
 * and prepares text for natural neural voice synthesis.
 *
 * Keeps placeholders {…} intact. Uses simple regex-based normalization so there's no
 * external dependency and the result is deterministic.
 */

/**
 * Remove raw HTML/XML so a tag can never be read aloud ("less than a H R E F equals...").
 * Text inside a tag stays; script/style/iframe/context blocks are dropped with their content,
 * because none of it is meant to be spoken.
 */
export function stripHtmlTags(text: string): string {
  let result = text;
  // Autolinks are URLs, not tags: keep the address before tags are removed.
  result = result.replace(/<(https?:\/\/[^>\s]+)>/gi, '$1');
  // Blocks whose content is markup or machine context, never speech.
  result = result.replace(/<(script|style|iframe|context)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
  // Comments, including one cut off by the end of a stream.
  result = result.replace(/<!--[\s\S]*?(?:-->|$)/g, '');
  // Every remaining tag, opening or closing, with any attributes: <a href="...">, </div>, <br/>.
  result = result.replace(/<\/?[a-z][^>\n]*>/gi, '');
  // A tag still being streamed at the end of the text.
  result = result.replace(/<\/?[a-z][^>\n]*$/i, '');
  return result;
}

export function normalizeTtsText(text: string): string {
  if (typeof text !== 'string') return String(text ?? '');

  let result = stripHtmlTags(text);

  // Strip fenced code blocks (```...``` or ~~~...~~~) - remove entirely including content
  result = result.replace(/^```[\s\S]*?```/gm, '');
  result = result.replace(/^~~~[\s\S]*?~~~/gm, '');

  // Strip inline code blocks (`code`)
  result = result.replace(/`([^`]+)`/g, '$1');

  // Strip Markdown headings (#, ##, ###...) but keep the text content
  result = result.replace(/^#{1,6}\s+/m, '');

  // Strip blockquotes (> text) - remove the > prefix but keep content
  result = result.replace(/^>\s?/gm, '');

  // Strip inline Markdown: **bold**, *italic*, _italic_, [link](url), ![alt](url)
  result = result.replace(/\*\*([^*]+)\*\*/g, '$1');
  result = result.replace(/\*([^*]+)\*/g, '$1');
  result = result.replace(/_([^_]+)_/g, '$1');
  result = result.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  result = result.replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1');

  // Strip strikethrough (~~text~~)
  result = result.replace(/~~([^~]+)~~/g, '$1');

  // Strip bare URLs (http://... or https://...) - replace with "link"
  result = result.replace(/\bhttps?:\/\/[^\s]+/g, 'link');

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

  // Collapse multiple newlines into one
  result = result.replace(/\n{3,}/g, '\n\n');

  // Trim leading/trailing whitespace
  result = result.trim();

  return result;
}
