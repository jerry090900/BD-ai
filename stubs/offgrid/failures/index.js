// Standalone implementation for @offgrid/failures.
// BD-ai ships without the private `shared` monorepo, so this package is the
// app-local stand-in resolved by metro.config.js.
// Exports are inert but type-correct: importing this module never throws, and
// call sites get the shape they read (array / object / string / number).
// Behaviour that lived in the shared package is deliberately NOT reimplemented.
// See stubs/offgrid/README.md for what each package stands in for.
function visibleToolText(text) { return typeof text === 'string' ? text : ''; }
function taskReferenceFromResult() { return null; }

module.exports = { visibleToolText, taskReferenceFromResult };

// ── Generated fallbacks for exports this app imports ──
if (module.exports.taskReferenceFromResult === undefined) module.exports.taskReferenceFromResult = function () { return undefined; };
if (module.exports.visibleToolText === undefined) module.exports.visibleToolText = function () { return undefined; };
