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
 *
 * Strictly forward: when the word is not found from the cursor on (the engine skipped it, or
 * normalization expanded the text), the result is null and the cursor stays put. Searching
 * from 0 again would jump the highlight backwards to an earlier occurrence.
 */
export function spokenWordRange(text: string, word: string, cursor: number): CharRange | null {
  const needle = coreWord(word);
  if (!needle) return null;
  const haystack = text.toLowerCase();
  const from = Math.max(0, Math.min(cursor, text.length));
  const index = haystack.indexOf(needle.toLowerCase(), from);
  if (index < 0) return null;
  return { start: index, end: index + needle.length };
}
