// Standalone implementation for @offgrid/sync/rn-discovery.
// BD-ai ships without the private `shared` monorepo, so this package is the
// app-local stand-in resolved by metro.config.js.
// Exports are inert but type-correct: importing this module never throws, and
// call sites get the shape they read (array / object / string / number).
// Behaviour that lived in the shared package is deliberately NOT reimplemented.
// See stubs/offgrid/README.md for what each package stands in for.
class RnDiscovery {
  async start() { return undefined; }
  async stop() { return undefined; }
  on() { return undefined; }
}
module.exports = { RnDiscovery };

// ── Generated fallbacks for exports this app imports ──
if (module.exports.RnDiscovery === undefined) module.exports.RnDiscovery = function () { return undefined; };
