// Standalone implementation for @offgrid/rag/documents.
// BD-ai ships without the private `shared` monorepo, so this package is the
// app-local stand-in resolved by metro.config.js.
// Exports are inert but type-correct: importing this module never throws, and
// call sites get the shape they read (array / object / string / number).
// Behaviour that lived in the shared package is deliberately NOT reimplemented.
// See stubs/offgrid/README.md for what each package stands in for.
// Document ingest/retrieval rules are not bundled: the services are inert objects
// whose methods resolve to empty results, so attaching a document is a no-op.
class DocumentIngestService {
  async ingest() { return []; }
  async remove() { return undefined; }
}
class DocumentTurnService {
  async retrieve() { return []; }
  async prepare() { return []; }
}

function contentTerms() { return []; }
function describeTurnStatus(status) { return String(status || ''); }
function estimateTokens(text) { return Math.ceil(String(text || '').length / 4); }
function indexedText() { return ''; }
function parseSearchBlock() { return null; }
function splitCitations() { return []; }
function textParts() { return []; }

module.exports = {
  DocumentIngestService, DocumentTurnService, contentTerms, describeTurnStatus,
  estimateTokens, indexedText, parseSearchBlock, splitCitations, textParts,
};

// ── Generated fallbacks for exports this app imports ──
if (module.exports.DocumentIngestService === undefined) module.exports.DocumentIngestService = function () { return undefined; };
if (module.exports.DocumentTurnService === undefined) module.exports.DocumentTurnService = function () { return undefined; };
if (module.exports.contentTerms === undefined) module.exports.contentTerms = function () { return undefined; };
if (module.exports.describeTurnStatus === undefined) module.exports.describeTurnStatus = function () { return undefined; };
if (module.exports.estimateTokens === undefined) module.exports.estimateTokens = function () { return undefined; };
if (module.exports.indexedText === undefined) module.exports.indexedText = function () { return undefined; };
if (module.exports.parseSearchBlock === undefined) module.exports.parseSearchBlock = function () { return undefined; };
if (module.exports.splitCitations === undefined) module.exports.splitCitations = function () { return undefined; };
if (module.exports.textParts === undefined) module.exports.textParts = function () { return undefined; };
