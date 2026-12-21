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

  it('reads URL as its three letters, never as a swallowed "R L"', () => {
    expect(normalizeTtsText('Open the URL')).toBe('Open the U R L');
    expect(normalizeTtsText('Fetch [URL](https://example.test/x) now')).toBe('Fetch U R L now');
    expect(normalizeTtsText('A bare [URL] here')).toBe('A bare U R L here');
  });

  it('drops citation markers but keeps the words inside other brackets', () => {
    expect(normalizeTtsText('Claimed before [1] and [12].')).toBe('Claimed before and.');
    expect(normalizeTtsText('[note] kept')).toBe('note kept');
  });

  it('strips raw HTML tags so they are never read aloud', () => {
    expect(normalizeTtsText('Read <a href="https://example.test">this page</a> now')).toBe(
      'Read this page now',
    );
    expect(normalizeTtsText('<div class="x">Hello</div>')).toBe('Hello');
    expect(normalizeTtsText('A <iframe src="x"></iframe> B')).toBe('A B');
    expect(normalizeTtsText('done</context>')).toBe('done');
    expect(normalizeTtsText('<br/>line')).toBe('line');
  });

  it('drops script, style and context blocks with their content', () => {
    expect(normalizeTtsText('A<script>alert(1)</script>B')).toBe('AB');
    expect(normalizeTtsText('<context>private notes</context>Hello')).toBe('Hello');
    expect(normalizeTtsText('A<!-- hidden -->B')).toBe('AB');
  });

  it('keeps an autolink as its URL', () => {
    expect(normalizeTtsText('see <https://example.test/x>')).toBe('see link');
  });

  it('collapses extra spaces and newlines', () => {
    expect(normalizeTtsText('a    b\n\n\n\nc')).toBe('a b\n\nc');
  });

  it('drops a Markdown table separator row instead of reading dashes and pipes', () => {
    const table = 'Name | Age\n--- | :---:\nAda | 36';
    const result = normalizeTtsText(table);
    expect(result).not.toContain('---');
    expect(result).not.toContain('|');
    expect(result).toContain('Name');
    expect(result).toContain('Ada');
  });

  it('reads table cell pipes as pauses', () => {
    expect(normalizeTtsText('| Name | Age |\n| --- | --- |\n| Ada | 36 |')).toBe(
      'Name, Age\nAda, 36',
    );
  });

  it('reads <br> in a table cell as a pause, not as tag text', () => {
    const result = normalizeTtsText('| Step | Detail |\n| --- | --- |\n| 1 | Heat<br>then stir |');
    expect(result).not.toMatch(/br/i);
    expect(result).toContain('Heat');
    expect(result).toContain('then stir');
  });

  it('reads an image by its alt text, never as a bang', () => {
    expect(normalizeTtsText('Look ![a red car](https://example.test/car.png) here')).toBe(
      'Look a red car here',
    );
  });

  it('reads a bare URL as the word link, keeping the sentence punctuation', () => {
    expect(normalizeTtsText('Read https://example.test/a. Now')).toBe('Read link. Now');
  });

  it('never reads list markers, checkboxes or horizontal rules aloud', () => {
    // A bullet is a spoken sentence: a missing full stop is added so adjacent bullets do not
    // run together ("in projects make images") …
    expect(normalizeTtsText('- one\n* two\n+ three')).toBe('one.\ntwo.\nthree.');
    // … but an already-terminated bullet and a bare number are left as they are.
    expect(normalizeTtsText('- one.\n- 42\n- three:')).toBe('one.\n42\nthree:');
    expect(normalizeTtsText('[x] done\n[ ] todo')).toBe('done\ntodo');
    expect(normalizeTtsText('above\n\n---\n\nbelow')).toBe('above\n\nbelow');
  });

  it('does not stack punctuation: a bullet ending in a comma, or a period before <br>', () => {
    // A comma already ends the spoken phrase; adding a full stop made "- hello," read "hello,."
    expect(normalizeTtsText('- hello,\n- world')).toBe('hello,\nworld.');
    // <br> after a full stop used to make "First sentence.. Second one" (a double period).
    expect(normalizeTtsText('First sentence.<br>Second one')).toBe('First sentence. Second one');
    // An ellipsis is intentional and stays an ellipsis.
    expect(normalizeTtsText('Wait... then go')).toBe('Wait... then go');
  });
});
