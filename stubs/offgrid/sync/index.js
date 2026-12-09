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
const XML_TOOL_CALL_FUNCTION_MARKER = 'function';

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
function stripChatControlTokens(text) { return text; }
function preprocessChatMarkdown(text) { return text; }
function splitInlineReasoning(text) { return { content: text, reasoning: '' }; }
function parseChatThinkingContent(text) {
  // The shape call sites read: the visible content, the reasoning, and the raw text.
  const raw = text == null ? '' : String(text);
  return { content: raw, thinking: '', text: raw, answer: raw, reasoning: null, isReasoningComplete: true };
}
function parseChatModelOutput(text, reasoning) {
  // The shape call sites read: the clean answer, the reasoning channel, and any tool calls.
  const raw = text == null ? '' : String(text);
  const reason = reasoning == null || reasoning === '' ? null : String(reasoning);
  return { text: raw, answer: raw, reasoning: reason, isReasoningComplete: true, toolCalls: [] };
}
function safeChatExternalUrl(url) { return typeof url === 'string' ? url : null; }
function maxPartialTagSuffix() { return 0; }
function partialTagSuffix() { return ''; }
function isRuntimeOnlyMessage() { return false; }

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

class SyncEngine {
  async start() { return undefined; }
  async stop() { return undefined; }
  on() { return undefined; }
  off() { return undefined; }
}
class CompositeDiscoveryService {}
class DiscoveryOrchestrator {}
class MultiTransportBridge {}
class IncrementalChecksum {}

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
if (module.exports.ogamModelTransferBlocker === undefined) module.exports.ogamModelTransferBlocker = function () { return undefined; };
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
