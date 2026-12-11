// Standalone implementation for @offgrid/sync.
// BD-ai ships without the private `shared` monorepo, so this package is the
// app-local stand-in resolved by metro.config.js.
// Exports are inert but type-correct: importing this module never throws, and
// call sites get the shape they read (array / object / string / number).
// Behaviour that lived in the shared package is deliberately NOT reimplemented.
// See stubs/offgrid/README.md for what each package stands in for.
// Sync is not bundled. Constants keep their documented meaning; text helpers are
// pass-throughs so message rendering stays identical to what was stored.
const BLOB_FRAME_BYTES = 65536;
const BLOB_TOKEN_TTL_MS = 60000;
const CHUNK_SIZE = 65536;
const OFFGRID_SYNC_PORT = 47823;

const REASONING_DELIMITERS = [];
const TOOL_CALL_OPENERS = [];
const TOOL_CALL_CLOSERS = [];
// The `<function=NAME>` / `<parameter=KEY>VALUE` grammar models emit as text, shared by
// the tool-call extractor and the display stripper. Each marker is a regex fragment:
// the capture groups are the name and the parameter key.
const XML_TOOL_CALL_FUNCTION_MARKER = '<function=([^>]*)>';
const XML_TOOL_CALL_PARAMETER_MARKER = '<parameter=([^>]*)>';
// Pairing codes a person reads out and types: no ambiguous characters, short.
const PAIRING_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PAIRING_CODE_LENGTH = 6;

const KNOWLEDGE_DOCUMENT_ENTITY = 'knowledge_document';
const NOTE_FILE_ENTITY = 'note_file';
const SHARED_FILE_ENTITY = 'shared_file';
const TASK_CONTROL_ENTITY = 'task_control';
const TASK_LAUNCH_ENTITY = 'task_launch';
const TASK_RUN_ENTITY = 'task_run';
const WRITING_LEARNED_ENTITY = 'writing_learned';
const WRITING_PREFERENCE_ENTITY = 'writing_preference';
const WRITING_STYLE_GUIDE_ENTITY = 'writing_style_guide';
const PROMPT_ENHANCEMENT_STATUS = 'idle';
const PROMPT_ENHANCEMENT_REASONING_LABEL = 'reasoning';

function hasProAccess() { return false; }
function chatListPreviewLine(text) { return String(text || '').split('\n')[0]; }
/** Escape asterisks used as multiplication (digit*digit, chains included) so markdown keeps them
 *  literal: 5*5*5*5 reads as maths, not as emphasis. */
function preprocessChatMarkdown(text) {
  return String(text == null ? '' : text).replace(
    /(\d)((?:\*\d)+)/g,
    (_whole, digit, chain) => digit + chain.replace(/\*/g, '\\*'),
  );
}
/** Remove chat control tokens: <|im_end|>, <|channel|>, <|message|>, and a turn's role marker. */
function stripChatControlTokens(text) {
  return String(text == null ? '' : text)
    .replace(/<\|im_start\|>\s*(?:system|user|assistant)?\s*/g, '')
    .replace(/<\|[^|>]*\|>/g, '')
    .replace(/<\|[^>]*>/g, '')
    .trim();
}

function parseChatThinkingContent(text) {
  const parsed = parseChatModelOutput(text);
  return {
    content: parsed.answer,
    thinking: parsed.reasoning || '',
    text: parsed.text,
    answer: parsed.answer,
    reasoning: parsed.reasoning,
    ...(parsed.reasoningLabel ? { thinkingLabel: parsed.reasoningLabel } : {}),
    isReasoningComplete: parsed.isReasoningComplete,
  };
}

/**
 * Split raw model output into reasoning and a clean answer. Handles the formats this app's
 * models emit:  thinking…</think>, Gemma 4's <|channel>thought…<channel|> (closed or cut
 * off), Qwen's <|channel|>analysis<|message|>…<|channel|>final<|message|>, and a bare
 * closing </think> (Qwen3's template injects the opener). Control tokens never survive.
 */
function parseChatModelOutput(text, reasoning) {
  const raw = text == null ? '' : String(text);
  let answer = raw;
  const thoughts = [];
  if (reasoning != null && String(reasoning).trim()) thoughts.push(String(reasoning).trim());

  // Qwen channel format: analysis first, then the final answer.
  const qwenThought = answer.match(/<\|channel\|>analysis<\|message\|>([\s\S]*?)(?=<\|channel\|>|$)/);
  if (qwenThought) {
    thoughts.push(qwenThought[1].trim());
    answer = answer.replace(qwenThought[0], '');
  }
  const qwenFinal = answer.match(/<\|channel\|>final<\|message\|>([\s\S]*)$/);
  if (qwenFinal) answer = qwenFinal[1];

  // Gemma 4 channel: <|channel>thought … <channel|> answer; unclosed means all thought.
  const gemma = answer.match(/<\|channel>\s*thought\s*([\s\S]*?)(?:<channel\|>|$)/);
  if (gemma) {
    thoughts.push(gemma[1].trim());
    answer = answer.replace(gemma[0], '');
  }

  //  thinking…</think>, an unclosed opener, or only the closing tag.
  const openAt = answer.search(/<think[^>]*>/i);
  const closeAt = answer.search(/<\/think>/i);
  if (closeAt >= 0) {
    const insideFrom = openAt >= 0 ? answer.indexOf('>', openAt) + 1 : 0;
    thoughts.push(answer.slice(insideFrom, closeAt).trim());
    answer = (openAt >= 0 ? answer.slice(0, openAt) : '') + answer.slice(closeAt + '</think>'.length);
  } else if (openAt >= 0) {
    thoughts.push(answer.slice(answer.indexOf('>', openAt) + 1).trim());
    answer = answer.slice(0, openAt);
  }

  const cleaned = stripChatControlTokens(answer);
  let thought = stripChatControlTokens(thoughts.filter(Boolean).join('\n'));
  // A leading __LABEL:Name__ marker names the thinking step; it is not part of the text.
  let reasoningLabel;
  const label = thought.match(/^__LABEL:([\s\S]*?)__\s*/);
  if (label) {
    reasoningLabel = label[1].trim();
    thought = thought.slice(label[0].length).trim();
  }
  return {
    text: raw,
    answer: cleaned,
    reasoning: thought || null,
    ...(reasoningLabel ? { reasoningLabel } : {}),
    // An opener with no closer is a reply cut off mid-thought.
    isReasoningComplete: !(/<think[^>]*>/i.test(raw) && !/<\/think>/i.test(raw)),
    toolCalls: [],
  };
}
function safeChatExternalUrl(url) { return typeof url === 'string' ? url : null; }
function maxPartialTagSuffix() { return 0; }
function partialTagSuffix() { return ''; }
function isRuntimeOnlyMessage() { return false; }

/** Split an inline reasoning block from the answer:  thinking…</think> before the reply. */
function splitInlineReasoning(text) {
  const raw = text == null ? '' : String(text);
  const match = raw.match(/^\s*<(?:think|thought|reasoning)>([\s\S]*?)<\/(?:think|thought|reasoning)>\s*/i);
  if (!match) return { content: raw, answer: raw, reasoning: '', reasoningLabel: undefined };
  const reasoning = match[1].trim();
  const answer = raw.slice(match[0].length);
  return { content: answer, answer, reasoning, reasoningLabel: reasoning ? 'Thought' : undefined };
}

// ── Chat as a thread of versions ─────────────────────────────────────────────
// Each message follows a parent - the one stored on the row, or else the message before it,
// so a plain chat is one line; the first message follows the root. Messages with the same
// parent are versions of each other and the latest chosen one is shown, together with the
// turns that follow IT. Rows are { message, uuid, parent?, selectedAt? }.

const THREAD_ROOT = '__root__';

/** Each row with the parent it follows: its stored one, else the row before it (the root first). */
function threadEntries(rows) {
  const list = Array.isArray(rows) ? rows.filter(Boolean) : [];
  let previous = THREAD_ROOT;
  return list.map(row => {
    const parent = row.parent != null ? String(row.parent) : previous;
    previous = row.uuid;
    return { row, parent };
  });
}

/** The shown path from the root, and each uuid's place among its versions. */
function chatThread(rows) {
  const entries = threadEntries(rows);
  const children = new Map();
  for (const entry of entries) {
    if (!children.has(entry.parent)) children.set(entry.parent, []);
    children.get(entry.parent).push(entry);
  }
  const versions = new Map();
  const chosen = new Map();
  for (const [key, group] of children) {
    group.forEach((entry, index) => versions.set(entry.row.uuid, { index, count: group.length }));
    // The latest chosen version; a chat that never chose one shows the last appended.
    let pick = group[group.length - 1].row;
    for (const { row } of group) {
      if (row.selectedAt != null && (pick.selectedAt == null || row.selectedAt >= pick.selectedAt)) pick = row;
    }
    chosen.set(key, pick);
  }
  // Walk the shown path: at each message, the chosen version of its children.
  const messages = [];
  const seen = new Set();
  const walk = start => {
    let key = start;
    while (children.has(key)) {
      const pick = chosen.get(key);
      if (!pick || seen.has(pick.uuid)) return;
      seen.add(pick.uuid);
      messages.push(pick);
      key = pick.uuid;
    }
  };
  walk(THREAD_ROOT);
  // A chat stored without its first message still shows: start from the first row left behind.
  if (messages.length === 0 && entries.length > 0) walk(entries[0].row.uuid);
  return { messages, versions };
}

/** What a message appended at the end stores: its parent, only once the chat has versions. */
function appendPlace(rows) {
  const list = Array.isArray(rows) ? rows : [];
  if (list.length === 0) return {};
  const thread = chatThread(list);
  const hasVersions = Array.from(thread.versions.values()).some(v => v.count > 1);
  const last = thread.messages[thread.messages.length - 1];
  return hasVersions && last ? { parent: last.uuid } : {};
}

/** The parent a new version of `uuid` takes (the message it follows), or undefined when it is not in the chat. */
function parentOfVersion(rows, uuid) {
  const entry = threadEntries(rows).find(candidate => candidate.row.uuid === uuid);
  return entry ? entry.parent : undefined;
}

/** The uuid of the version `direction` steps from `uuid` (-1 older, +1 newer), if one is there. */
function neighbourVersion(rows, uuid, direction) {
  const entries = threadEntries(rows);
  const entry = entries.find(candidate => candidate.row.uuid === uuid);
  if (!entry) return undefined;
  const siblings = entries.filter(candidate => candidate.parent === entry.parent);
  const target = siblings[siblings.indexOf(entry) + direction];
  return target ? target.row.uuid : undefined;
}

// ── The chat queue ──────────────────────────────────────────────────────────
// Messages sent while a reply is being made wait in the queue. These are the
// rules for what goes next and when it is held.

/** Whether the queue waits: a Stop holds it (a send-now message still goes). */
function chatQueueHeld(hold, queue) {
  if (hold !== 'stop') return false;
  return !(Array.isArray(queue) && queue.some(entry => entry && entry.now));
}

/** The hold after a signal: Stop holds the queue, anything else (Resume) releases it. */
function chatQueueHoldAfter(signal) {
  return signal === 'stop' ? 'stop' : undefined;
}

/** The queue with `id` marked to go at once. */
function markQueuedSendNow(queue, id) {
  return (Array.isArray(queue) ? queue : []).map(entry =>
    entry && entry.id === id ? Object.assign({}, entry, { now: true }) : entry,
  );
}

/** The next turn: a send-now message goes first and on its own, else one chat's messages go together. */
function takeNextQueued(queue) {
  const list = Array.isArray(queue) ? queue : [];
  if (list.length === 0) return { batch: [], rest: [] };
  const next = list.find(entry => entry && entry.now) || list[0];
  const batch = next.now
    ? [next]
    : list.filter(entry => entry && entry.conversationId === next.conversationId);
  return { batch, rest: list.filter(entry => !batch.includes(entry)) };
}

// ── Streamed replies from paired devices ───────────────────────────────────
// A peer's preview is a status phase, a message body, or both. These rules say
// which, so the phone and the computer draw the same row.

const STATUS_PHASES = new Set(['waiting', 'loading', 'thinking', 'searching', 'ranking', 'opening']);

/** Whether a stream phase is a status (the work row), not the reply itself. */
function chatStreamPhaseIsStatus(phase) {
  return STATUS_PHASES.has(String(phase || ''));
}

/** The words a status phase shows. */
function chatStreamPhaseLabel(phase, progress) {
  const label = {
    waiting: 'Waiting…',
    loading: 'Loading model…',
    thinking: 'Thinking…',
    searching: 'Searching your documents…',
    ranking: 'Reading your documents…',
    opening: 'Opening documents…',
  }[String(phase || '')] || '';
  const p = progress && Number(progress.total) > 0
    ? ` ${Math.min(100, Math.round((Number(progress.done) / Number(progress.total)) * 100))}%`
    : '';
  return label ? label.replace('…', `${p}…`) : '';
}

/** Whether a preview already carries reply text (content or reasoning). */
function chatStreamPreviewHasMessageBody(preview) {
  return !!(preview && (String(preview.content || '').trim() || String(preview.reasoning || '').trim()));
}

/** Whether a message is the model's supporting context before an image result: reasoning only. */
function isSupportingChatContext(input) {
  const o = input || {};
  return !!o.reasoningLabel &&
    String(o.reasoning || '').trim().length > 0 &&
    String(o.answer || '').trim().length === 0;
}

/** The previews that belong to one conversation, in order, under a stable id. */
function chatStreamPreviewRows(previews, conversationId) {
  const list = Array.isArray(previews) ? previews.filter(Boolean) : [];
  if (!conversationId) return [];
  return list
    .filter(preview => preview.conversationId === undefined || preview.conversationId === conversationId)
    .map(preview => Object.assign({}, preview, {
      id: preview.id || `${preview.deviceId || 'peer'}:${preview.messageId || preview.seq || ''}`,
    }));
}

/** Start a tool row on a streamed reply: the row the peer's preview adds. */
function startChatStreamTool(tools, tool) {
  const list = Array.isArray(tools) ? tools : [];
  if (!tool) return list;
  return [...list, Object.assign({ status: 'running' }, tool, { id: tool.id || tool.name })];
}

/** Complete a tool row on a streamed reply. */
function completeChatStreamTool(tools, toolName, result) {
  const list = Array.isArray(tools) ? tools : [];
  return list.map(tool => tool && tool.name === toolName
    ? Object.assign({}, tool, { status: 'done', result: result == null ? '' : String(result) })
    : tool);
}

// ── Synced message context ─────────────────────────────────────────────────

/** A message's sync context as the wire string, or null when it carries none. */
function serializeSyncedMessageContext(context) {
  const c = context || {};
  const fields = {};
  for (const [key, value] of Object.entries(c)) {
    if (value !== undefined && value !== null) fields[key] = value;
  }
  if (Object.keys(fields).length === 0) return null;
  try {
    return JSON.stringify(fields);
  } catch (_) {
    return null;
  }
}

/** A synced turn as this device stores it (the fields a message keeps). */
function projectSyncedMessageTurn(input) {
  const i = input || {};
  return {
    id: i.id,
    role: i.role,
    content: String(i.content == null ? '' : i.content),
    reasoning: i.reasoning,
    timeline: i.timeline,
    notice: !!i.notice,
    toolsOffered: i.toolsOffered,
    toolArtifacts: i.toolArtifacts,
    turnKind: i.turnKind,
    videoStoryId: i.videoStoryId,
    parent: i.parent,
    selectedAt: i.selectedAt,
  };
}

/** The fields a knowledge document's sync record carries. */
function createKnowledgeDocumentStateFields(document) {
  const d = document || {};
  return Object.assign({}, d, { syncId: d.syncId });
}

/** The fields a shared file's sync record carries. */
function createSharedFileStateFields(file) {
  const f = file || {};
  return Object.assign({}, f, { syncId: f.syncId });
}

/** The id a writing-learned record syncs under. */
function writingLearnedEntityId(item) {
  const i = item || {};
  return `writing-learned:${i.id || i.key || i.learnedAt || ''}`;
}

/** The fields a writing-learned record carries, with when it was learned. */
function createWritingLearnedFields(item, learnedAt) {
  return Object.assign({}, item || {}, { learnedAt });
}

/** Why a transferred model manifest is blocked from registering, or null when it is fine. */
function bdModelTransferBlocker(manifest) {
  const m = manifest || {};
  if (!m.id || !m.name) return 'The transfer names no model.';
  if (!Array.isArray(m.files) || m.files.length === 0) return 'The transfer carries no files.';
  if (!m.files.some(file => file && (file.role === 'primary' || file.role === undefined))) {
    return 'The transfer has no primary model file.';
  }
  return null;
}

/** The computer id a BD Desktop's health answer names. */
function readGatewayComputerId(body) {
  const b = body || {};
  return String(b.computerId || b.deviceId || b.id || '');
}

/** Whether a peer's advertised address can be dialled: loopback only reaches this device. */
function isDialableAddress(host) {
  const h = String(host || '').trim();
  if (!h || h === 'localhost' || h === '::1') return false;
  return !/^127\./.test(h);
}

/** The TXT record a device advertises over mDNS: its identity as strings. */
function createTxtRecord(device) {
  const d = device || {};
  return {
    id: String(d.id || ''),
    name: String(d.name || ''),
    platform: String(d.platform || ''),
    version: String(d.version || ''),
    host: String(d.host || ''),
    port: String(d.port || ''),
  };
}

// ── Blob transfer and checksums ───────────────────────────────────────────

/** A short hex tag for a string (not cryptographic; the shared hash rule is not bundled). */
function hexTag(text) {
  let hash = 0x811c9dc5;
  const s = String(text || '');
  for (let i = 0; i < s.length; i++) {
    hash ^= s.charCodeAt(i) & 0xff;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** The base64 form of a blob key (opaque tag; the shared key rule is not bundled). */
function blobKeyBase64(key) {
  const text = hexTag(key);
  // Simple base64 of the hex tag, using the standard alphabet.
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < text.length; i += 3) {
    const chunk = text.slice(i, i + 3);
    const codes = [chunk.charCodeAt(0), chunk.charCodeAt(1) || 0, chunk.charCodeAt(2) || 0];
    const triple = (codes[0] << 16) | (codes[1] << 8) | codes[2];
    out += alphabet[(triple >> 18) & 63] + alphabet[(triple >> 12) & 63];
    out += chunk.length > 1 ? alphabet[(triple >> 6) & 63] : '=';
    out += chunk.length > 2 ? alphabet[triple & 63] : '=';
  }
  return out;
}

/** The token, key and nonce one blob transfer uses (derived tags; the shared crypto is not bundled). */
function createBlobMaterial(secret, requestId) {
  return {
    token: hexTag(`token|${requestId}`),
    keyBase64: blobKeyBase64(`key|${secret}|${requestId}`),
    nonceBase64: blobKeyBase64(`nonce|${requestId}`),
  };
}

/** The app checksum from a native SHA-512 hex digest: the digest itself, lowercased. */
function checksumFromSha512Hex(hex) {
  return String(hex || '').toLowerCase();
}

// ── Next-message suggestions ───────────────────────────────────────────────

/** The messages the suggestion request is made of: what was asked and answered. */
function suggestionMessages(input) {
  const o = input || {};
  const asked = String(o.asked || '').trim();
  const answer = String(o.answer || '').trim();
  return [
    { role: 'system', content: 'Write the short message the person would most likely send next. One line, no quotes.' },
    ...(asked ? [{ role: 'user', content: asked }] : []),
    ...(answer ? [{ role: 'assistant', content: answer }] : []),
  ];
}

/** The same request, with the model's own thought as the finished start of its reply. */
function suggestionAfterThought(messages, thought) {
  const list = Array.isArray(messages) ? messages : [];
  return [...list, { role: 'assistant', content: String(thought || '') }];
}

/** The suggestion text as one clean line: no quotes, label or extra lines. */
function cleanSuggestion(text) {
  let out = String(text == null ? '' : text).trim();
  out = out.replace(/^["'`]+|["'`]+$/g, '').trim();
  out = out.replace(/^(suggested (?:next )?(?:message|reply)|next message)\s*:\s*/i, '');
  return out.split('\n').map(line => line.trim()).find(Boolean) || '';
}

class SyncEngine {
  async start() { return undefined; }
  async stop() { return undefined; }
  on() { return () => {}; }
  off() { return undefined; }
  async pair(_device, _passphrase) { return undefined; }
  async pairWith(_device, _authenticator) { return undefined; }
  async cancelPairing(_deviceId) { return undefined; }
  async identify(_host, _port, _timeoutMs) { return undefined; }
  async listPairingAttempts() { return []; }
  async dismissPairingAttempt(_attemptId) { return undefined; }
  async forget(_deviceId, _expectedMembershipId) { return undefined; }
  async retryMembershipRevocation(_device) { return undefined; }
  async dismissMembershipRevocation(_revocationId) { return undefined; }
  async listMembershipRevocations() { return []; }
  async reconnect(_device, _sharedSecret, _membershipId) { return undefined; }
  async disconnect(_deviceId) { return undefined; }
  async send(_deviceId, _message) { return undefined; }
  async sendApp(_deviceId, _channel, _data) { return undefined; }
  isPaired(_deviceId) { return false; }
}
class CompositeDiscoveryService {
  constructor(_options) {}
  async start() { return undefined; }
  async stop() { return undefined; }
  on() { return () => {}; }
  off() { return undefined; }
}
class DiscoveryOrchestrator {
  constructor(_options) {}
  async start() { return undefined; }
  async stop() { return undefined; }
  async rescan() { return undefined; }
  async refreshAdvertisement() { return undefined; }
  async setDiscoverable(_on) { return undefined; }
  isDiscoverable() { return false; }
  async setBrowsing(_on) { return undefined; }
  isBrowsing() { return false; }
  handleDisconnected(_deviceId, _reason) { return undefined; }
  getDiscoveryHealthSnapshot() { return { ok: true, browsing: false, discoverable: false }; }
  getDiscoveryState() { return { devices: [], scanning: false }; }
  noteAnnounced(_device) { return undefined; }
  noteRoutes(_deviceId, _routes) { return undefined; }
  notePeerLink(_deviceId, _event) { return undefined; }
  noteRosterChanged() { return undefined; }
  peerLink(_deviceId) { return undefined; }
}
class MultiTransportBridge {
  constructor(_options) { this.boundPort = 0; }
  async start() { return undefined; }
  async stop() { return undefined; }
  getTransportHealthSnapshot() { return { routes: [] }; }
}
/** Incremental fallback checksum (FNV-1a): the shared cryptographic rule is not bundled. */
class IncrementalChecksum {
  constructor() { this.hash = 0x811c9dc5; this.length = 0; }
  update(chunk) {
    const bytes = chunk || [];
    for (let i = 0; i < bytes.length; i++) {
      this.hash ^= bytes[i] & 0xff;
      this.hash = Math.imul(this.hash, 0x01000193) >>> 0;
    }
    this.length += bytes.length;
    return this;
  }
  digest() {
    return `${this.hash.toString(16).padStart(8, '0')}${this.length.toString(16).padStart(8, '0')}`;
  }
}

module.exports = {
  BLOB_FRAME_BYTES, BLOB_TOKEN_TTL_MS, CHUNK_SIZE, OFFGRID_SYNC_PORT,
  REASONING_DELIMITERS, TOOL_CALL_OPENERS, TOOL_CALL_CLOSERS,
  XML_TOOL_CALL_FUNCTION_MARKER, KNOWLEDGE_DOCUMENT_ENTITY, NOTE_FILE_ENTITY,
  SHARED_FILE_ENTITY, TASK_CONTROL_ENTITY, TASK_LAUNCH_ENTITY, TASK_RUN_ENTITY,
  WRITING_LEARNED_ENTITY, WRITING_PREFERENCE_ENTITY, WRITING_STYLE_GUIDE_ENTITY,
  PROMPT_ENHANCEMENT_STATUS, PROMPT_ENHANCEMENT_REASONING_LABEL, hasProAccess,
  chatListPreviewLine, stripChatControlTokens, preprocessChatMarkdown,
  splitInlineReasoning, parseChatThinkingContent, parseChatModelOutput,
  safeChatExternalUrl, maxPartialTagSuffix, partialTagSuffix, isRuntimeOnlyMessage,
  chatThread, appendPlace, parentOfVersion, neighbourVersion,
  chatQueueHeld, chatQueueHoldAfter, markQueuedSendNow, takeNextQueued,
  chatStreamPhaseIsStatus, chatStreamPhaseLabel, chatStreamPreviewHasMessageBody,
  isSupportingChatContext, chatStreamPreviewRows, startChatStreamTool, completeChatStreamTool,
  serializeSyncedMessageContext, projectSyncedMessageTurn,
  createKnowledgeDocumentStateFields, createSharedFileStateFields,
  writingLearnedEntityId, createWritingLearnedFields, bdModelTransferBlocker,
  readGatewayComputerId, blobKeyBase64, createBlobMaterial, checksumFromSha512Hex,
  suggestionMessages, suggestionAfterThought, cleanSuggestion,
  XML_TOOL_CALL_PARAMETER_MARKER, PAIRING_CODE_ALPHABET, PAIRING_CODE_LENGTH,
  isDialableAddress, createTxtRecord,
  SyncEngine, CompositeDiscoveryService, DiscoveryOrchestrator,
  MultiTransportBridge, IncrementalChecksum,
};

// ── Generated fallbacks for exports this app imports ──
if (module.exports.BLOB_FRAME_BYTES === undefined) module.exports.BLOB_FRAME_BYTES = 0;
if (module.exports.BLOB_TOKEN_TTL_MS === undefined) module.exports.BLOB_TOKEN_TTL_MS = 0;
if (module.exports.CHUNK_SIZE === undefined) module.exports.CHUNK_SIZE = 0;
if (module.exports.CompositeDiscoveryService === undefined) module.exports.CompositeDiscoveryService = function () { return undefined; };
if (module.exports.DiscoveryOrchestrator === undefined) module.exports.DiscoveryOrchestrator = function () { return undefined; };
if (module.exports.IncrementalChecksum === undefined) module.exports.IncrementalChecksum = function () { return undefined; };
if (module.exports.KNOWLEDGE_DOCUMENT_ENTITY === undefined) module.exports.KNOWLEDGE_DOCUMENT_ENTITY = '';
if (module.exports.MultiTransportBridge === undefined) module.exports.MultiTransportBridge = function () { return undefined; };
if (module.exports.NOTE_FILE_ENTITY === undefined) module.exports.NOTE_FILE_ENTITY = '';
if (module.exports.OFFGRID_SYNC_PORT === undefined) module.exports.OFFGRID_SYNC_PORT = '';
if (module.exports.PROMPT_ENHANCEMENT_REASONING_LABEL === undefined) module.exports.PROMPT_ENHANCEMENT_REASONING_LABEL = '';
if (module.exports.PROMPT_ENHANCEMENT_STATUS === undefined) module.exports.PROMPT_ENHANCEMENT_STATUS = '';
if (module.exports.REASONING_DELIMITERS === undefined) module.exports.REASONING_DELIMITERS = [];
if (module.exports.SHARED_FILE_ENTITY === undefined) module.exports.SHARED_FILE_ENTITY = '';
if (module.exports.SyncEngine === undefined) module.exports.SyncEngine = function () { return undefined; };
if (module.exports.TASK_CONTROL_ENTITY === undefined) module.exports.TASK_CONTROL_ENTITY = '';
if (module.exports.TASK_LAUNCH_ENTITY === undefined) module.exports.TASK_LAUNCH_ENTITY = '';
if (module.exports.TASK_RUN_ENTITY === undefined) module.exports.TASK_RUN_ENTITY = '';
if (module.exports.TOOL_CALL_CLOSERS === undefined) module.exports.TOOL_CALL_CLOSERS = [];
if (module.exports.TOOL_CALL_OPENERS === undefined) module.exports.TOOL_CALL_OPENERS = [];
if (module.exports.WRITING_LEARNED_ENTITY === undefined) module.exports.WRITING_LEARNED_ENTITY = '';
if (module.exports.WRITING_PREFERENCE_ENTITY === undefined) module.exports.WRITING_PREFERENCE_ENTITY = '';
if (module.exports.WRITING_STYLE_GUIDE_ENTITY === undefined) module.exports.WRITING_STYLE_GUIDE_ENTITY = '';
if (module.exports.XML_TOOL_CALL_FUNCTION_MARKER === undefined) module.exports.XML_TOOL_CALL_FUNCTION_MARKER = '';
if (module.exports.appendPlace === undefined) module.exports.appendPlace = function () { return undefined; };
if (module.exports.blobKeyBase64 === undefined) module.exports.blobKeyBase64 = function () { return undefined; };
if (module.exports.chatListPreviewLine === undefined) module.exports.chatListPreviewLine = function () { return undefined; };
if (module.exports.chatQueueHeld === undefined) module.exports.chatQueueHeld = function () { return false; };
if (module.exports.chatQueueHoldAfter === undefined) module.exports.chatQueueHoldAfter = function () { return false; };
if (module.exports.chatStreamPhaseIsStatus === undefined) module.exports.chatStreamPhaseIsStatus = function () { return undefined; };
if (module.exports.chatStreamPhaseLabel === undefined) module.exports.chatStreamPhaseLabel = function () { return undefined; };
if (module.exports.chatStreamPreviewHasMessageBody === undefined) module.exports.chatStreamPreviewHasMessageBody = function () { return undefined; };
if (module.exports.chatStreamPreviewRows === undefined) module.exports.chatStreamPreviewRows = function () { return undefined; };
if (module.exports.chatThread === undefined) module.exports.chatThread = function () { return undefined; };
if (module.exports.checksumFromSha512Hex === undefined) module.exports.checksumFromSha512Hex = function () { return undefined; };
if (module.exports.completeChatStreamTool === undefined) module.exports.completeChatStreamTool = function () { return undefined; };
if (module.exports.createBlobMaterial === undefined) module.exports.createBlobMaterial = function () { return undefined; };
if (module.exports.createKnowledgeDocumentStateFields === undefined) module.exports.createKnowledgeDocumentStateFields = function () { return undefined; };
if (module.exports.createSharedFileStateFields === undefined) module.exports.createSharedFileStateFields = function () { return undefined; };
if (module.exports.createWritingLearnedFields === undefined) module.exports.createWritingLearnedFields = function () { return undefined; };
if (module.exports.hasProAccess === undefined) module.exports.hasProAccess = function () { return false; };
if (module.exports.isRuntimeOnlyMessage === undefined) module.exports.isRuntimeOnlyMessage = function () { return false; };
if (module.exports.isSupportingChatContext === undefined) module.exports.isSupportingChatContext = function () { return false; };
if (module.exports.markQueuedSendNow === undefined) module.exports.markQueuedSendNow = function () { return undefined; };
if (module.exports.maxPartialTagSuffix === undefined) module.exports.maxPartialTagSuffix = function () { return undefined; };
if (module.exports.neighbourVersion === undefined) module.exports.neighbourVersion = function () { return undefined; };
if (module.exports.bdModelTransferBlocker === undefined) module.exports.bdModelTransferBlocker = function () { return undefined; };
if (module.exports.parentOfVersion === undefined) module.exports.parentOfVersion = function () { return undefined; };
if (module.exports.parseChatModelOutput === undefined) module.exports.parseChatModelOutput = function () { return undefined; };
if (module.exports.parseChatThinkingContent === undefined) module.exports.parseChatThinkingContent = function () { return undefined; };
if (module.exports.partialTagSuffix === undefined) module.exports.partialTagSuffix = function () { return undefined; };
if (module.exports.preprocessChatMarkdown === undefined) module.exports.preprocessChatMarkdown = function () { return undefined; };
if (module.exports.projectSyncedMessageTurn === undefined) module.exports.projectSyncedMessageTurn = function () { return undefined; };
if (module.exports.readGatewayComputerId === undefined) module.exports.readGatewayComputerId = function () { return undefined; };
if (module.exports.safeChatExternalUrl === undefined) module.exports.safeChatExternalUrl = function () { return undefined; };
if (module.exports.serializeSyncedMessageContext === undefined) module.exports.serializeSyncedMessageContext = function () { return undefined; };
if (module.exports.splitInlineReasoning === undefined) module.exports.splitInlineReasoning = function () { return undefined; };
if (module.exports.startChatStreamTool === undefined) module.exports.startChatStreamTool = function () { return undefined; };
if (module.exports.stripChatControlTokens === undefined) module.exports.stripChatControlTokens = function () { return undefined; };
if (module.exports.takeNextQueued === undefined) module.exports.takeNextQueued = function () { return undefined; };
if (module.exports.writingLearnedEntityId === undefined) module.exports.writingLearnedEntityId = function () { return undefined; };
