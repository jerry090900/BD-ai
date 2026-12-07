// Standalone implementation for @offgrid/models.
// BD-ai ships without the private `shared` monorepo, so this package is the
// app-local stand-in resolved by metro.config.js.
// Exports are inert but type-correct: importing this module never throws, and
// call sites get the shape they read (array / object / string / number).
// Behaviour that lived in the shared package is deliberately NOT reimplemented.
// See stubs/offgrid/README.md for what each package stands in for.
// The shared model catalog is NOT bundled with BD-ai, so CATALOG is EMPTY: screens
// render, but no chat/vision/whisper model is offered until a catalog is supplied.
// This is the most visible consequence of going standalone (see stubs/offgrid/README.md).

const CATALOG = [];
const REASONING_BUDGET_OPTIONS = [];
const VIDEO_SETTING_KEYS = [];
const WEB_SEARCH_PROVIDERS = [];
const MOBILE_DEVICE_ROWS = [];
const MOBILE_GUIDE_GROUPS = [];
const MOBILE_BACKEND_ROWS = [];
const IMAGE_STYLES = [];
const VIDEO_STYLES = [];
const GUIDE_STARTERS = [];

const DEFAULT_MAX_TOOL_CALLS = 8;
const MIN_MAX_TOOL_CALLS = 0;
const MAX_MAX_TOOL_CALLS = 64;
const MAX_TOOL_RESULT_CHARS = 12000;
const NEXT_MESSAGE_MAX_TOKENS = 2048;
const MOBILE_MTP_DRAFT_TOKENS = 3;
const IPHONE_INFERENCE_THREADS = 4;
const PHONE_FIT_BUDGET = { soft: 0.55, hard: 0.8 };
const MOBILE_CATALOG_URL = '';
const DEFAULT_WEB_SEARCH_SETTINGS = { provider: 'none' };
const THINKING_EFFORT_HINTS = {};
const REASONING_BUDGET_AUTO = { mode: 'auto' };

function mobileCatalogKey(section) { return 'mobile:' + String(section); }
function normalizeMaxToolCalls(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return DEFAULT_MAX_TOOL_CALLS;
  return Math.min(MAX_MAX_TOOL_CALLS, Math.max(MIN_MAX_TOOL_CALLS, Math.round(n)));
}
async function loadCachedCatalog() { return null; }
async function refreshRemoteCatalog() { return null; }
function parseMobileCatalogSections() { return {}; }
function diffMergedCatalog() { return { added: [], removed: [] }; }
function mergeCatalogEntries(entries) { return entries; }
function isLoadableOnDevice() { return false; }
function pickModelsForDevice() { return []; }
// The guide's topic list: callers do guideTopicsFor('mobile').map(...), so the shape is an array.
function guideTopicsFor() { return []; }

module.exports = {
  CATALOG, REASONING_BUDGET_OPTIONS, VIDEO_SETTING_KEYS, WEB_SEARCH_PROVIDERS,
  MOBILE_DEVICE_ROWS, MOBILE_GUIDE_GROUPS, MOBILE_BACKEND_ROWS, IMAGE_STYLES,
  VIDEO_STYLES, GUIDE_STARTERS, DEFAULT_MAX_TOOL_CALLS, MIN_MAX_TOOL_CALLS,
  MAX_MAX_TOOL_CALLS, MAX_TOOL_RESULT_CHARS, NEXT_MESSAGE_MAX_TOKENS,
  MOBILE_MTP_DRAFT_TOKENS, IPHONE_INFERENCE_THREADS, PHONE_FIT_BUDGET,
  MOBILE_CATALOG_URL, DEFAULT_WEB_SEARCH_SETTINGS, THINKING_EFFORT_HINTS,
  REASONING_BUDGET_AUTO, mobileCatalogKey, normalizeMaxToolCalls,
  loadCachedCatalog, refreshRemoteCatalog, parseMobileCatalogSections,
  diffMergedCatalog, mergeCatalogEntries, isLoadableOnDevice, pickModelsForDevice,
  guideTopicsFor,
};

// ── Generated fallbacks for exports this app imports ──
if (module.exports.CATALOG === undefined) module.exports.CATALOG = [];
if (module.exports.DEFAULT_MAX_TOOL_CALLS === undefined) module.exports.DEFAULT_MAX_TOOL_CALLS = 0;
if (module.exports.DEFAULT_WEB_SEARCH_SETTINGS === undefined) module.exports.DEFAULT_WEB_SEARCH_SETTINGS = 0;
if (module.exports.GUIDE_FIRST_LOOK === undefined) module.exports.GUIDE_FIRST_LOOK = {};
if (module.exports.GUIDE_KB_VECTOR_MODEL === undefined) module.exports.GUIDE_KB_VECTOR_MODEL = [];
if (module.exports.GUIDE_STARTERS === undefined) module.exports.GUIDE_STARTERS = {};
if (module.exports.IMAGE_STYLES === undefined) module.exports.IMAGE_STYLES = [];
if (module.exports.IPHONE_INFERENCE_THREADS === undefined) module.exports.IPHONE_INFERENCE_THREADS = 0;
if (module.exports.MAX_MAX_TOOL_CALLS === undefined) module.exports.MAX_MAX_TOOL_CALLS = 0;
if (module.exports.MAX_TOOL_RESULT_CHARS === undefined) module.exports.MAX_TOOL_RESULT_CHARS = 0;
if (module.exports.MIN_MAX_TOOL_CALLS === undefined) module.exports.MIN_MAX_TOOL_CALLS = 0;
if (module.exports.MOBILE_BACKEND_ROWS === undefined) module.exports.MOBILE_BACKEND_ROWS = {};
if (module.exports.MOBILE_CATALOG_URL === undefined) module.exports.MOBILE_CATALOG_URL = [];
if (module.exports.MOBILE_DEVICE_ROWS === undefined) module.exports.MOBILE_DEVICE_ROWS = [];
if (module.exports.MOBILE_GUIDE_GROUPS === undefined) module.exports.MOBILE_GUIDE_GROUPS = [];
if (module.exports.MOBILE_MTP_DRAFT_TOKENS === undefined) module.exports.MOBILE_MTP_DRAFT_TOKENS = [];
if (module.exports.NEXT_MESSAGE_MAX_TOKENS === undefined) module.exports.NEXT_MESSAGE_MAX_TOKENS = 0;
if (module.exports.PHONE_FIT_BUDGET === undefined) module.exports.PHONE_FIT_BUDGET = 0;
if (module.exports.QWEN_IMAGE_21_WEIGHT === undefined) module.exports.QWEN_IMAGE_21_WEIGHT = 0;
if (module.exports.REASONING_BUDGET_AUTO === undefined) module.exports.REASONING_BUDGET_AUTO = function () { return undefined; };
if (module.exports.REASONING_BUDGET_OPTIONS === undefined) module.exports.REASONING_BUDGET_OPTIONS = [];
if (module.exports.SD_CHECKPOINT_HEADER_BYTES === undefined) module.exports.SD_CHECKPOINT_HEADER_BYTES = 0;
if (module.exports.THINKING_EFFORT_HINTS === undefined) module.exports.THINKING_EFFORT_HINTS = [];
if (module.exports.VIDEO_SETTING_KEYS === undefined) module.exports.VIDEO_SETTING_KEYS = [];
if (module.exports.VIDEO_STYLES === undefined) module.exports.VIDEO_STYLES = [];
if (module.exports.WEB_SEARCH_COPY === undefined) module.exports.WEB_SEARCH_COPY = {};
if (module.exports.WEB_SEARCH_PROVIDERS === undefined) module.exports.WEB_SEARCH_PROVIDERS = [];
if (module.exports.acceptsVideoSetting === undefined) module.exports.acceptsVideoSetting = function () { return false; };
if (module.exports.admissionBudgetMB === undefined) module.exports.admissionBudgetMB = function () { return undefined; };
if (module.exports.androidInferenceThreads === undefined) module.exports.androidInferenceThreads = function () { return undefined; };
if (module.exports.baseModelKey === undefined) module.exports.baseModelKey = function () { return undefined; };
if (module.exports.boundToolResult === undefined) module.exports.boundToolResult = function () { return undefined; };
if (module.exports.callsWithinToolBudget === undefined) module.exports.callsWithinToolBudget = function () { return undefined; };
if (module.exports.classifyMobileDevice === undefined) module.exports.classifyMobileDevice = function () { return undefined; };
if (module.exports.cleanModelName === undefined) module.exports.cleanModelName = function () { return undefined; };
if (module.exports.cleanSuggestion === undefined) module.exports.cleanSuggestion = function () { return undefined; };
if (module.exports.collapseSplitGgufParts === undefined) module.exports.collapseSplitGgufParts = function () { return undefined; };
if (module.exports.determineCredibility === undefined) module.exports.determineCredibility = function () { return undefined; };
if (module.exports.diffMergedCatalog === undefined) module.exports.diffMergedCatalog = function () { return undefined; };
if (module.exports.dirtyHeadroomMB === undefined) module.exports.dirtyHeadroomMB = function () { return undefined; };
if (module.exports.effectiveImageParameter === undefined) module.exports.effectiveImageParameter = function () { return undefined; };
if (module.exports.estimateTextTokens === undefined) module.exports.estimateTextTokens = function () { return undefined; };
if (module.exports.exceedsDirtyCeiling === undefined) module.exports.exceedsDirtyCeiling = function () { return false; };
if (module.exports.extractQuantization === undefined) module.exports.extractQuantization = function () { return undefined; };
if (module.exports.fastestBenchedBackend === undefined) module.exports.fastestBenchedBackend = function () { return undefined; };
if (module.exports.finalResponseFromToolResults === undefined) module.exports.finalResponseFromToolResults = function () { return undefined; };
if (module.exports.fitLabel === undefined) module.exports.fitLabel = function () { return undefined; };
if (module.exports.fitTier === undefined) module.exports.fitTier = function () { return undefined; };
if (module.exports.fitsWithoutEviction === undefined) module.exports.fitsWithoutEviction = function () { return false; };
if (module.exports.formatFileSize === undefined) module.exports.formatFileSize = function () { return undefined; };
if (module.exports.formatWebSearchResults === undefined) module.exports.formatWebSearchResults = function () { return undefined; };
if (module.exports.freesIdleSpeechForGeneration === undefined) module.exports.freesIdleSpeechForGeneration = function () { return undefined; };
if (module.exports.getModelFiles === undefined) module.exports.getModelFiles = function () { return undefined; };
if (module.exports.getModelType === undefined) module.exports.getModelType = function () { return undefined; };
if (module.exports.guideAnswerBlocks === undefined) module.exports.guideAnswerBlocks = function () { return undefined; };
if (module.exports.guideAnswerLength === undefined) module.exports.guideAnswerLength = function () { return undefined; };
if (module.exports.guideAnswerParts === undefined) module.exports.guideAnswerParts = function () { return undefined; };
if (module.exports.guideAnswerReveal === undefined) module.exports.guideAnswerReveal = function () { return undefined; };
if (module.exports.guideFlowAnswer === undefined) module.exports.guideFlowAnswer = function () { return undefined; };
if (module.exports.guideFlowAnswerById === undefined) module.exports.guideFlowAnswerById = function () { return undefined; };
if (module.exports.guideGrounding === undefined) module.exports.guideGrounding = function () { return undefined; };
if (module.exports.guideLastFlowId === undefined) module.exports.guideLastFlowId = function () { return undefined; };
if (module.exports.guideStarterAnswer === undefined) module.exports.guideStarterAnswer = function () { return undefined; };
if (module.exports.guideTopicsFor === undefined) module.exports.guideTopicsFor = function () { return undefined; };
if (module.exports.guideTurnsToSend === undefined) module.exports.guideTurnsToSend = function () { return undefined; };
if (module.exports.guideTypingMs === undefined) module.exports.guideTypingMs = function () { return undefined; };
if (module.exports.guideWhereLabel === undefined) module.exports.guideWhereLabel = function () { return undefined; };
if (module.exports.hasDirtyPressure === undefined) module.exports.hasDirtyPressure = function () { return false; };
if (module.exports.imageEngineSettings === undefined) module.exports.imageEngineSettings = function () { return undefined; };
if (module.exports.isCompanionFile === undefined) module.exports.isCompanionFile = function () { return false; };
if (module.exports.isCompleteSDCheckpointHeader === undefined) module.exports.isCompleteSDCheckpointHeader = function () { return false; };
if (module.exports.isDraftModelFile === undefined) module.exports.isDraftModelFile = function () { return false; };
if (module.exports.isImageWeightAvailableOn === undefined) module.exports.isImageWeightAvailableOn = function () { return false; };
if (module.exports.isImatrixFile === undefined) module.exports.isImatrixFile = function () { return false; };
if (module.exports.isLoadableOnDevice === undefined) module.exports.isLoadableOnDevice = function () { return false; };
if (module.exports.isMtpHeadFile === undefined) module.exports.isMtpHeadFile = function () { return false; };
if (module.exports.isOffGridHfRepo === undefined) module.exports.isOffGridHfRepo = function () { return false; };
if (module.exports.isRawModelName === undefined) module.exports.isRawModelName = function () { return false; };
if (module.exports.isSDImageWeight === undefined) module.exports.isSDImageWeight = function () { return false; };
if (module.exports.isTranscriptionEngineAvailableOn === undefined) module.exports.isTranscriptionEngineAvailableOn = function () { return false; };
if (module.exports.isVideoWeightAvailableOn === undefined) module.exports.isVideoWeightAvailableOn = function () { return false; };
if (module.exports.loadCachedCatalog === undefined) module.exports.loadCachedCatalog = function () { return undefined; };
if (module.exports.mediaStyle === undefined) module.exports.mediaStyle = function () { return undefined; };
if (module.exports.memoryWarningVictims === undefined) module.exports.memoryWarningVictims = function () { return undefined; };
if (module.exports.mergeCatalogEntries === undefined) module.exports.mergeCatalogEntries = function () { return undefined; };
if (module.exports.mobileCatalogKey === undefined) module.exports.mobileCatalogKey = function (s) { return "mobile:" + String(s); };
if (module.exports.mobileUseMmap === undefined) module.exports.mobileUseMmap = function () { return undefined; };
if (module.exports.modelCardDeniesReasoning === undefined) module.exports.modelCardDeniesReasoning = function () { return undefined; };
if (module.exports.modelCardUrl === undefined) module.exports.modelCardUrl = function () { return undefined; };
if (module.exports.modelDisplayName === undefined) module.exports.modelDisplayName = function () { return undefined; };
if (module.exports.modelIdentityStem === undefined) module.exports.modelIdentityStem = function () { return undefined; };
if (module.exports.modelThinkingOf === undefined) module.exports.modelThinkingOf = function () { return undefined; };
if (module.exports.mtpHeadForModel === undefined) module.exports.mtpHeadForModel = function () { return undefined; };
if (module.exports.mtpHeadForPrimaryFile === undefined) module.exports.mtpHeadForPrimaryFile = function () { return undefined; };
if (module.exports.normalizeMaxToolCalls === undefined) module.exports.normalizeMaxToolCalls = function () { return undefined; };
if (module.exports.normalizeSearxngUrl === undefined) module.exports.normalizeSearxngUrl = function () { return undefined; };
if (module.exports.openRouterReasoningPayload === undefined) module.exports.openRouterReasoningPayload = function () { return undefined; };
if (module.exports.parseLenientJson === undefined) module.exports.parseLenientJson = function () { return undefined; };
if (module.exports.parseMobileCatalogSections === undefined) module.exports.parseMobileCatalogSections = function () { return undefined; };
if (module.exports.parseMoeParams === undefined) module.exports.parseMoeParams = function () { return undefined; };
if (module.exports.parseToolArguments === undefined) module.exports.parseToolArguments = function () { return undefined; };
if (module.exports.phoneFitBudget === undefined) module.exports.phoneFitBudget = function () { return undefined; };
if (module.exports.phoneLoaderShare === undefined) module.exports.phoneLoaderShare = function () { return undefined; };
if (module.exports.pickModelsForDevice === undefined) module.exports.pickModelsForDevice = function () { return undefined; };
if (module.exports.planEviction === undefined) module.exports.planEviction = function () { return undefined; };
if (module.exports.planMobileFastestSettings === undefined) module.exports.planMobileFastestSettings = function () { return undefined; };
if (module.exports.prefersQ4_0 === undefined) module.exports.prefersQ4_0 = function () { return false; };
if (module.exports.projectorsFor === undefined) module.exports.projectorsFor = function () { return undefined; };
if (module.exports.promptBreakdown === undefined) module.exports.promptBreakdown = function () { return undefined; };
if (module.exports.reasoningBudgetLabel === undefined) module.exports.reasoningBudgetLabel = function () { return undefined; };
if (module.exports.reasoningBudgetPayload === undefined) module.exports.reasoningBudgetPayload = function () { return undefined; };
if (module.exports.refreshRemoteCatalog === undefined) module.exports.refreshRemoteCatalog = function () { return undefined; };
if (module.exports.repeatedToolCallDecision === undefined) module.exports.repeatedToolCallDecision = function () { return undefined; };
if (module.exports.repeatedToolCallFinalAnswerInstruction === undefined) module.exports.repeatedToolCallFinalAnswerInstruction = function () { return undefined; };
if (module.exports.resolveHuggingFaceModel === undefined) module.exports.resolveHuggingFaceModel = function () { return undefined; };
if (module.exports.resolveImageParameters === undefined) module.exports.resolveImageParameters = function () { return undefined; };
if (module.exports.sdImagePackFor === undefined) module.exports.sdImagePackFor = function () { return undefined; };
if (module.exports.searchHuggingFace === undefined) module.exports.searchHuggingFace = function () { return undefined; };
if (module.exports.searchWeb === undefined) module.exports.searchWeb = function () { return undefined; };
if (module.exports.setImageParameterOverride === undefined) module.exports.setImageParameterOverride = function () { return undefined; };
if (module.exports.splitGgufModelName === undefined) module.exports.splitGgufModelName = function () { return undefined; };
if (module.exports.splitGgufPartNames === undefined) module.exports.splitGgufPartNames = function () { return undefined; };
if (module.exports.standardImageModelDefaults === undefined) module.exports.standardImageModelDefaults = function () { return undefined; };
if (module.exports.stateCacheBudgetMb === undefined) module.exports.stateCacheBudgetMb = function () { return undefined; };
if (module.exports.suggestionAfterThought === undefined) module.exports.suggestionAfterThought = function () { return undefined; };
if (module.exports.suggestionMessages === undefined) module.exports.suggestionMessages = function () { return undefined; };
if (module.exports.testWebSearchProvider === undefined) module.exports.testWebSearchProvider = function () { return undefined; };
if (module.exports.thinkingBudgetPayload === undefined) module.exports.thinkingBudgetPayload = function () { return undefined; };
if (module.exports.thinkingEffortOf === undefined) module.exports.thinkingEffortOf = function () { return undefined; };
if (module.exports.thinkingEffortsFor === undefined) module.exports.thinkingEffortsFor = function () { return undefined; };
if (module.exports.thinkingSupportOf === undefined) module.exports.thinkingSupportOf = function () { return undefined; };
if (module.exports.toolArgumentsDecision === undefined) module.exports.toolArgumentsDecision = function () { return undefined; };
if (module.exports.toolCallKey === undefined) module.exports.toolCallKey = function () { return undefined; };
if (module.exports.toolLimitFinalAnswerInstruction === undefined) module.exports.toolLimitFinalAnswerInstruction = function () { return undefined; };
if (module.exports.toolPromptChars === undefined) module.exports.toolPromptChars = function () { return undefined; };
if (module.exports.toolResultCharBudget === undefined) module.exports.toolResultCharBudget = function () { return undefined; };
if (module.exports.transcriptionEngineOf === undefined) module.exports.transcriptionEngineOf = function () { return undefined; };
if (module.exports.videoArchitecture === undefined) module.exports.videoArchitecture = function () { return undefined; };
if (module.exports.videoModelDefaults === undefined) module.exports.videoModelDefaults = function () { return undefined; };
if (module.exports.videoPackError === undefined) module.exports.videoPackError = function () { return undefined; };
if (module.exports.videoTakesStartImage === undefined) module.exports.videoTakesStartImage = function () { return undefined; };
if (module.exports.webSearchKeyName === undefined) module.exports.webSearchKeyName = function () { return undefined; };
if (module.exports.webSearchNeeds === undefined) module.exports.webSearchNeeds = function () { return false; };
if (module.exports.withModelThinking === undefined) module.exports.withModelThinking = function () { return undefined; };
