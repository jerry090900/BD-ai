// Standalone implementation for @offgrid/notes-editor/webview-html.
// BD-ai ships without the private `shared` monorepo, so this package is the
// app-local stand-in resolved by metro.config.js.
// Exports are inert but type-correct: importing this module never throws, and
// call sites get the shape they read (array / object / string / number).
// Behaviour that lived in the shared package is deliberately NOT reimplemented.
// See stubs/offgrid/README.md for what each package stands in for.
// The Notes page editor HTML is not bundled. A minimal document avoids a blank
// webview or a throw on require.
const WEBVIEW_HTML = '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head>'
  + '<body style="margin:0;font-family:sans-serif"><p style="padding:16px;color:#8A8A8E">'
  + 'Notes editor is not available in this build.</p></body></html>';
module.exports = { WEBVIEW_HTML };

// ── Generated fallbacks for exports this app imports ──

