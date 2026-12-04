// Standalone implementation for @offgrid/sync/portable.
// BD-ai ships without the private `shared` monorepo, so this package is the
// app-local stand-in resolved by metro.config.js.
// Exports are inert but type-correct: importing this module never throws, and
// call sites get the shape they read (array / object / string / number).
// Behaviour that lived in the shared package is deliberately NOT reimplemented.
// See stubs/offgrid/README.md for what each package stands in for.
module.exports = {};

// ── Generated fallbacks for exports this app imports ──

