/**
 * Mapping a spoken word back onto the raw Markdown a person sees: the engine reports words
 * from the normalized text, so the highlight searches forward for the word's core instead of
 * trusting a drifting character index.
 */
import { coreWord, spokenWordRange } from '../../../src/utils/spokenWordRange';

describe('coreWord', () => {
  it('keeps letters and digits, dropping punctuation and Markdown markers', () => {
    expect(coreWord('**Hello**,')).toBe('Hello');
    expect(coreWord('42.')).toBe('42');
    expect(coreWord('...')).toBe('');
  });
});

describe('spokenWordRange', () => {
  const text = 'The **API** is ready. The API is fast.';

  it('finds a word in the raw text even when Markdown sits around it', () => {
    expect(spokenWordRange(text, 'API', 0)).toEqual({ start: 6, end: 9 });
  });

  it('searches forward from the cursor, so a repeated word keeps its place', () => {
    expect(spokenWordRange(text, 'API', 9)).toEqual({ start: 26, end: 29 });
  });

  it('never jumps backwards when the cursor is past the word', () => {
    // It used to fall back to indexOf(..., 0): a skipped word dragged the highlight back.
    expect(spokenWordRange(text, 'The', text.length)).toBeNull();
  });

  it('keeps the cursor forward across an em-dash (BD—like)', () => {
    const dashed = 'BD—like this';
    expect(spokenWordRange(dashed, 'like', 3)).toEqual({ start: 3, end: 7 });
    // Once past it, the same word is not found again: no backward jump to the dash.
    expect(spokenWordRange(dashed, 'like', 7)).toBeNull();
    expect(spokenWordRange(dashed, 'BD', 3)).toBeNull();
  });

  it('returns null for a word that is not in the text', () => {
    expect(spokenWordRange(text, 'missing', 0)).toBeNull();
  });

  it('returns null for a word with nothing pronounceable', () => {
    expect(spokenWordRange(text, '***', 0)).toBeNull();
  });

  it('keeps punctuation outside the highlighted range', () => {
    expect(spokenWordRange('Done, at last.', 'Done,', 0)).toEqual({ start: 0, end: 4 });
  });
});
