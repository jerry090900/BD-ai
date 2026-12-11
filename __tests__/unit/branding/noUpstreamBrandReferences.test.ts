/**
 * BD AI is its own app: the upstream project's repository is never named in the
 * code or the package metadata.
 *
 * A leftover upstream link (about screen, share text, package metadata) sends
 * people to the wrong project, so this scans every source file and package.json
 * for the old name.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '../../..');
// The upstream project's name and repository, in any case.
const UPSTREAM = /ogam|off-grid-ai/i;

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return /\.(ts|tsx|js|json)$/.test(entry.name) ? [full] : [];
  });
}

it('names no upstream repository anywhere in src/ or package.json', () => {
  const files = [...walk(path.join(ROOT, 'src')), path.join(ROOT, 'package.json')];
  const offenders = files
    .filter(file => UPSTREAM.test(fs.readFileSync(file, 'utf8')))
    .map(file => path.relative(ROOT, file));
  expect(offenders).toEqual([]);
});
