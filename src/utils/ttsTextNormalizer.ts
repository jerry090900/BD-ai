/**
 * Text normalizer for TTS: strips HTML and Markdown, normalizes common emoji/acronym patterns,
 * and prepares text for natural neural voice synthesis.
 *
 * Nothing that is markup or a symbol may reach the voice: table rules are dropped, table pipes
 * and <br> become pauses, and a URL is read as "link" (or as a link's own label). Keeps
 * placeholders {…} intact. Uses simple regex-based normalization so there's no external
 * dependency and the result is deterministic.
 */

/** A pause the voice takes where a table cell or a line break used to be. */
const CELL_PAUSE = ', ';
const LINE_PAUSE = '. ';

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

/** True for a Markdown table's separator row: only pipes, dashes, colons and spaces, one dash. */
function isTableSeparatorRow(line: string): boolean {
  return /^\s*\|?[\s:|-]*\|[\s:|-]*$/.test(line) && /-/.test(line) && /\|/.test(line);
}

/**
 * Markdown tables as speech: the separator row is markup and is dropped, and the pipes between
 * cells become a short pause so "Name | Age" reads "Name, Age".
 */
function normalizeMarkdownTables(text: string): string {
  return text
    .split('\n')
    .filter(line => !isTableSeparatorRow(line))
    .map(line => {
      if (!line.includes('|')) return line;
      // The outer pipes are the table's edges, not pauses: drop them before the inner ones.
      const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '');
      return cells.replace(/\s*\|\s*/g, CELL_PAUSE).trim();
    })
    .join('\n');
}

/** A `<br>`, `<br/>` or `<br />` is a line break: the voice takes a sentence pause there. */
function normalizeLineBreaks(text: string): string {
  return text.replace(/<br\s*\/?>/gi, LINE_PAUSE);
}

export function normalizeTtsText(text: string): string {
  if (typeof text !== 'string') return String(text ?? '');

  // Before tags are stripped: <br> is a pause, not markup to delete silently.
  let result = normalizeLineBreaks(text);
  result = stripHtmlTags(result);

  // Markdown tables: drop the separator row, turn cell pipes into pauses.
  result = normalizeMarkdownTables(result);

  // Strip fenced code blocks (```...``` or ~~~...~~~) - remove entirely including content
  result = result.replace(/^```[\s\S]*?```/gm, '');
  result = result.replace(/^~~~[\s\S]*?~~~/gm, '');

  // Strip inline code blocks (`code`)
  result = result.replace(/`([^`]+)`/g, '$1');

  // Strip Markdown headings (#, ##, ###...) but keep the text content
  result = result.replace(/^#{1,6}\s+/gm, '');

  // Horizontal rules (---, ***, ___) are symbols, never words.
  result = result.replace(/^\s*([-*_])\s*\1\s*\1[ \t]*$/gm, '');

  // Strip blockquotes (> text) - remove the > prefix but keep content
  result = result.replace(/^>\s?/gm, '');

  // List markers (-, *, +) at the start of a line. A bullet is a spoken sentence: without an
  // ending punctuation the next bullet runs into it ("in projects make images"), so give it a
  // full stop. A bare number stays a number, and an already-terminated line is left alone.
  result = result.replace(/^\s*[-*+]\s+(.*)$/gm, (_line: string, content: string) => {
    const trimmed = content.trim();
    if (!trimmed || /[.!?…:;,]$/.test(trimmed) || /^\d+([.,]\d+)?$/.test(trimmed)) return content;
    return `${content}.`;
  });

  // Task-list checkboxes ([ ] / [x]) are not speech.
  result = result.replace(/\[[ xX]\]\s*/g, '');

  // Images before links, or ![alt](url) would leave its "!" behind.
  result = result.replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1');

  // Strip inline Markdown: **bold**, *italic*, _italic_, [link](url)
  result = result.replace(/\*\*([^*]+)\*\*/g, '$1');
  result = result.replace(/\*([^*]+)\*/g, '$1');
  result = result.replace(/_([^_]+)_/g, '$1');
  result = result.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  // What brackets are left are references, not links: a citation marker is dropped, and a
  // bracketed word keeps its word ([URL] reads as URL, then as its letters).
  result = result.replace(/\[\d+\]/g, '');
  result = result.replace(/\[([^\]]+)\]/g, '$1');

  // Strip strikethrough (~~text~~)
  result = result.replace(/~~([^~]+)~~/g, '$1');

  // Strip bare URLs (http://... or https://...) - replace with "link". Trailing sentence
  // punctuation stays with the sentence, not inside the address.
  result = result.replace(/\bhttps?:\/\/[^\s)]+/g, url => {
    const trailing = url.match(/[.,;:!?]+$/)?.[0] ?? '';
    return `link${trailing}`;
  });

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
    // Spoken as separate letters: "URL" alone came out as a swallowed "R L".
    'URL': 'U R L',
    'URI': 'U R I',
    'UUID': 'U U I D',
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

  // A line break after a full stop becomes "sentence.. Next": two dots are an accident, while
  // three or more are an intentional ellipsis and stay.
  result = result.replace(/\.{2,}/g, dots => (dots.length === 2 ? '.' : dots));

  // A removed token can leave a space before punctuation ("and ."): the voice should not
  // pause there.
  result = result.replace(/\s+([.,;:!?])/g, '$1');

  // A pause with nothing before it (a leading <br> or a table's edge pipe) is not a pause.
  result = result.replace(/^[.,;:]\s*/, '').replace(/\n[.,;:]\s*/g, '\n');

  // Collapse multiple newlines into one
  result = result.replace(/\n{3,}/g, '\n\n');

  // Trim leading/trailing whitespace
  result = result.trim();

  return result;
}
