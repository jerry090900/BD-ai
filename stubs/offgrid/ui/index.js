// Standalone implementation for @offgrid/ui.
// BD-ai ships without the private `shared` monorepo, so this package is the
// app-local stand-in resolved by metro.config.js.
// Exports are inert but type-correct: importing this module never throws, and
// call sites get the shape they read (array / object / string / number).
// Behaviour that lived in the shared package is deliberately NOT reimplemented.
// See stubs/offgrid/README.md for what each package stands in for.
const progressNumber = value =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

/** One rate sample: the bytes now against the last sample, as bytes per second. */
function sampleProgressRate(previous, input) {
  const now = input || {};
  const currentBytes = progressNumber(now.currentBytes) ?? 0;
  const sampledAtMs = progressNumber(now.sampledAtMs) ?? 0;
  const sample = { bytes: currentBytes, sampledAtMs };
  const lastBytes = progressNumber((previous || {}).bytes);
  const lastAt = progressNumber((previous || {}).sampledAtMs);
  if (lastBytes === undefined || lastAt === undefined || sampledAtMs <= lastAt) {
    return { sample, bytesPerSecond: undefined };
  }
  const seconds = (sampledAtMs - lastAt) / 1000;
  return {
    sample,
    bytesPerSecond: Math.max(0, (currentBytes - lastBytes) / seconds),
  };
}

/** The shared progress contract: one safe shape for every progress view.
 *  Sources report bytes (`bytesDownloaded`/`totalBytes`) and a 0..1 `progress`;
 *  views read `currentBytes`, `totalBytes`, a 0..100 `percentage` and `bytesPerSecond`. */
function projectProgress(sample) {
  const s = sample || {};
  const totalBytes = progressNumber(s.totalBytes);
  const currentBytes = progressNumber(s.bytesDownloaded) ?? progressNumber(s.currentBytes) ?? 0;
  const fraction = progressNumber(s.progress);
  const measured = totalBytes !== undefined && totalBytes > 0 ? currentBytes / totalBytes : undefined;
  const value = measured ?? fraction;
  const percentage = value === undefined
    ? undefined
    : Math.min(100, Math.max(0, value * 100));
  return {
    currentBytes,
    totalBytes,
    percentage,
    bytesPerSecond: progressNumber(s.bytesPerSecond),
    status: s.status,
  };
}

module.exports = { sampleProgressRate, projectProgress };

// ── Generated fallbacks for exports this app imports ──
if (module.exports.projectProgress === undefined) module.exports.projectProgress = function () { return undefined; };
if (module.exports.sampleProgressRate === undefined) module.exports.sampleProgressRate = function () { return undefined; };
