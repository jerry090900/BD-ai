// Standalone implementation for @offgrid/writing.
// BD-ai ships without the private `shared` monorepo, so this package is the
// app-local stand-in resolved by metro.config.js.
// Exports are inert but type-correct: importing this module never throws, and
// call sites get the shape they read (array / object / string / number).
// Behaviour that lived in the shared package is deliberately NOT reimplemented.
// See stubs/offgrid/README.md for what each package stands in for.
// The Scribe writing engine is not bundled. Text passes through unchanged.
function normalizeText(text) { return text; }
function suggest() { return []; }
module.exports = { normalizeText, suggest };

// ── Generated fallbacks for exports this app imports ──

