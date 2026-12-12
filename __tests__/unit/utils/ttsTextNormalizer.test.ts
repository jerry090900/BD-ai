/**
 * TTS text normalizer: Markdown is stripped and acronyms are spelled out, but code never
 * reaches the voice.
 */
import { normalizeTtsText } from '../../../src/utils/ttsTextNormalizer';

describe('normalizeTtsText', () => {
  it('keeps plain prose as it is', () => {
    expect(normalizeTtsText('Hello there.')).toBe('Hello there.');
  });

  it('drops fenced code blocks entirely', () => {
    const text = 'Before\n```ts\nconst secret = "x";\n```\nAfter';
    const result = normalizeTtsText(text);
    expect(result).not.toContain('secret');
    expect(result).toContain('Before');
    expect(result).toContain('After');
  });

  it('drops tilde-fenced code blocks too', () => {
    expect(normalizeTtsText('A\n~~~\nrm -rf /\n~~~\nB')).not.toContain('rm -rf');
  });

  it('strips headings and blockquote markers but keeps the words', () => {
    expect(normalizeTtsText('## Title')).toBe('Title');
    expect(normalizeTtsText('> quoted words')).toBe('quoted words');
  });

  it('strips bold, italic, underline-style italics and strikethrough', () => {
    expect(normalizeTtsText('**bold** and *italic* and _also italic_ and ~~gone~~')).toBe(
      'bold and italic and also italic and gone',
    );
  });

  it('keeps link text and drops the URL', () => {
    expect(normalizeTtsText('See [the docs](https://example.test/x) now')).toBe('See the docs now');
  });

  it('replaces a bare URL with the word link', () => {
    expect(normalizeTtsText('Go to https://example.test/path now')).toBe('Go to link now');
  });

  it('spells out known acronyms', () => {
    expect(normalizeTtsText('The API uses JSON')).toBe('The A P I uses J S O N');
  });

  it('collapses extra spaces and newlines', () => {
    expect(normalizeTtsText('a    b\n\n\n\nc')).toBe('a b\n\nc');
  });
});
