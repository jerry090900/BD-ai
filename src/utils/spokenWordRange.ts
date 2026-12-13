/**
 * Where a spoken word sits in the message text as it is displayed.
 *
 * The engine reports words from the NORMALIZED text (Markdown removed, acronyms expanded,
 * URLs replaced), so its indices drift from the raw Markdown a person reads. Searching for
 * the word's core forward from the last match keeps the highlight on the right occurrence
 * without matching a repeated word earlier in the message.
 */

export interface CharRange {
  start: number;
  end: number;
}

/** The part of a word the voice actually says: letters and digits, no punctuation or markers. */
export function coreWord(word: string): string {
  return word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
}

/**
 * The range of `word` in `text`, at or after `cursor`.
 * Falls back to the first occurrence when the cursor has moved past it (a seek, or the
 * engine skipping a word), and returns null when the word is not in the text at all.
 */
export function spokenWordRange(text: string, word: string, cursor: number): CharRange | null {
  const needle = coreWord(word);
  if (!needle) return null;
  const haystack = text.toLowerCase();
  const from = Math.max(0, Math.min(cursor, text.length));
  let index = haystack.indexOf(needle.toLowerCase(), from);
  if (index < 0) index = haystack.indexOf(needle.toLowerCase());
  if (index < 0) return null;
  return { start: index, end: index + needle.length };
}
