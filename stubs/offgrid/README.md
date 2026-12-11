# Local implementations for `@offgrid/*`

`jerry090900/BD-ai` is **standalone**: it does not consume the private `shared`
monorepo, and there is no sibling `../shared` checkout to provision. Every
`@offgrid/*` import resolves into this directory instead. `metro.config.js` and
`jest.config.js` both map the packages and their subpaths here by absolute path,
so the JS graph and the test suites never reach outside the repository.

## What this gives you

The app bundles and boots. `npx react-native bundle --platform android` completes
with no unresolved module, and `AppRegistry.registerComponent("BD", …)` runs.

Each package is **inert but type-correct**: importing it never throws, and call
sites receive the shape they read (array, object, string, number, no-op function).
The exported surface covers every symbol this app imports, so a name that a
component destructures is always defined.

## What it does not give you

The behaviour behind those names lived in `shared` and is **not reimplemented
here**. Features that depended on it are present in the UI but do nothing:

| Package | Consequence |
| --- | --- |
| `@offgrid/models` | `CATALOG` is empty — no chat, vision or whisper model is offered until a real catalog is supplied in `stubs/offgrid/models/index.js`. Tool-calling budgets, the remote catalog and image/video defaults are inert. |
| `@offgrid/i18n` | Only English exists. Other languages fall back to English; `t()` returns the source string, so labels stay readable. Catalogs under `i18n/catalogs/*/mobile.json` are empty objects. |
| `@offgrid/features` | Feature switches default off; readiness checks report "not available". |
| `@offgrid/sync` | Device pairing, the mesh, shared files and the sync engine are inert. Constants keep their documented values; text helpers are pass-throughs. |
| `@offgrid/rag`, `rag/documents` | Document attach and retrieval return empty results. |
| `@offgrid/speech` | Voice-turn decisions return false; transcription offers list no models. |
| `@offgrid/design` | A self-contained token set (colours, spacing, type, motion). It approximates the shared tokens rather than copying them. |
| `@offgrid/notes`, `notes-editor`, `writing` | The Scribe engine, notes history rules and the Notes page editor are absent. The editor shows a "not available in this build" page. |

`@offgrid/pro` is not here: it resolves to `src/bootstrap/proStub.js`, which
exports `null`, and both call sites already handle that.

## Shape contract

Every entry point is CommonJS with explicit `module.exports`. A generated tail in
each `index.js` assigns any imported symbol the hand-written body did not define,
using a value chosen by symbol kind (function, array, object, string, number,
boolean).

## Restoring real behaviour

Drop a real implementation in place of a package's `index.js` — the Metro and Jest
mappings need no change, because they point at that file. The public surface each
package must keep is listed in its sibling `index.d.ts`.