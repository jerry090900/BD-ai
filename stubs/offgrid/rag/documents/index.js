// Standalone implementation for @offgrid/rag/documents.
// BD-ai ships without the private `shared` monorepo, so this package is the
// app-local stand-in resolved by metro.config.js.
// The document engine itself is not bundled: attaching a document stays a no-op,
// but the small text rules the chat screen reads (citations, search blocks, FTS
// terms, page splitting) are implemented so rows and tool messages render.

class DocumentIngestService {
  async ingest() { return []; }
  async remove() { return undefined; }
}

class DocumentTurnService {
  /** Nothing to retrieve: the document engine is not bundled. */
  async retrieve() { return { sources: [], stable: '', turn: '', usedKeys: [] }; }
  /** No document context to prepare; the caller handles null as "no documents". */
  async prepare() { return null; }
  /** A knowledge-base search with no matches: the tool message says so. */
  async searchForTool(_scope, query, _citationId, _options) {
    return { text: `No passages found for ${JSON.stringify(String(query || ''))}.`, sources: [] };
  }
}

/** The text an FTS row indexes for a chunk: its document name, heading and body. */
function indexedText(name, chunk) {
  const c = chunk || {};
  return [name, c.heading, c.text].filter(Boolean).join('\n');
}

const TERM_STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'is', 'are', 'was', 'were',
  'with', 'what', 'how', 'why', 'when', 'where', 'which', 'who', 'it', 'this', 'that',
  'these', 'those', 'i', 'you', 'we', 'they', 'my', 'your', 'our', 'their', 'be', 'can',
  'do', 'does', 'did', 'not', 'no', 'yes', 'from', 'by', 'as', 'at', 'if', 'then', 'than', 'so',
]);

/** The meaningful terms of a query, lowercased (FTS match terms). */
function contentTerms(text) {
  return String(text == null ? '' : text)
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(term => term.length > 1 && !TERM_STOPWORDS.has(term));
}

/** A document's text as pages: a form feed separates them (PDF extractors write one). */
function textParts(text) {
  return String(text == null ? '' : text)
    .split(/\f/)
    .map(part => part.trim())
    .filter(Boolean);
}

/** The [S#] citations in an answer, split into text and citation segments (a group like
 *  [S1, S2] gives one citation segment per number). */
function splitCitations(text) {
  const raw = String(text == null ? '' : text);
  const segments = [];
  const re = /\[S(\d+(?:\s*,\s*S\d+)*)\]/g;
  let last = 0;
  let match;
  while ((match = re.exec(raw))) {
    if (match.index > last) segments.push({ kind: 'text', text: raw.slice(last, match.index) });
    const numbers = match[1].split(',').map(part => Number(part.replace(/[^\d]/g, '')));
    numbers.forEach((index, i) => {
      if (i > 0) segments.push({ kind: 'text', text: ', ' });
      segments.push({ kind: 'citation', index });
    });
    last = match.index + match[0].length;
  }
  if (last < raw.length) segments.push({ kind: 'text', text: raw.slice(last) });
  return segments;
}

const escapeAttribute = value =>
  String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/**
 * The text a knowledge-base search hands the model: one <source> block per passage,
 * with the document it came from, its page and its [S#] number. `searchBlock` and
 * `parseSearchBlock` are the two ends of the same format.
 */
function searchBlock(query, passages, numbers) {
  const list = Array.isArray(passages) ? passages : [];
  if (list.length === 0) return { text: `No passages found for ${JSON.stringify(String(query || ''))}.` };
  const ids = Array.isArray(numbers) ? numbers : [];
  const text = list.map((passage, index) => {
    const p = passage || {};
    const attrs = [
      `document="${escapeAttribute(p.name || p.documentId || '')}"`,
      p.page == null ? '' : `page="${escapeAttribute(p.page)}"`,
      p.label == null ? '' : `label="${escapeAttribute(p.label)}"`,
      `id="${escapeAttribute(ids[index] ?? index + 1)}"`,
    ].filter(Boolean).join(' ');
    return `<source ${attrs}>\n${String(p.text == null ? '' : p.text).trim()}\n</source>`;
  }).join('\n\n');
  return { text };
}

/** The passages in a search_knowledge_base tool result (<source> blocks). */
function parseSearchBlock(content) {
  const raw = String(content == null ? '' : content);
  const passages = [];
  const re = /<source([^>]*)>([\s\S]*?)<\/source>/g;
  let match;
  while ((match = re.exec(raw))) {
    const attrs = {};
    for (const attr of match[1].matchAll(/(\w+)="([^"]*)"/g)) attrs[attr[1]] = attr[2];
    passages.push({
      document: attrs.document || '',
      page: attrs.page === undefined ? undefined : Number(attrs.page),
      label: attrs.label,
      text: match[2].trim(),
    });
  }
  return passages;
}

function describeTurnStatus(status) { return String(status || ''); }
function estimateTokens(text) { return Math.ceil(String(text || '').length / 4); }

module.exports = {
  DocumentIngestService, DocumentTurnService, contentTerms, describeTurnStatus,
  estimateTokens, indexedText, parseSearchBlock, splitCitations, textParts, searchBlock,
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
if (module.exports.searchBlock === undefined) module.exports.searchBlock = function () { return undefined; };
