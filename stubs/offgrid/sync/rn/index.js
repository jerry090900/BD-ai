// Standalone implementation for @offgrid/sync/rn.
// BD-ai ships without the private `shared` monorepo, so this package is the
// app-local stand-in resolved by metro.config.js.
// Exports are inert but type-correct: importing this module never throws, and
// call sites get the shape they read (array / object / string / number).
// Behaviour that lived in the shared package is deliberately NOT reimplemented.
// See stubs/offgrid/README.md for what each package stands in for.
// The React Native TCP transport is not bundled. The class exists so native wiring
// can construct it; it performs no I/O and reports the gap when used.
class RnTcpTransport {
  async connect() { throw new Error('Sync transport is not available in this build'); }
  async close() { return undefined; }
  on() { return undefined; }
}
module.exports = { RnTcpTransport };

// ── Generated fallbacks for exports this app imports ──
if (module.exports.RnTcpTransport === undefined) module.exports.RnTcpTransport = function () { return undefined; };
