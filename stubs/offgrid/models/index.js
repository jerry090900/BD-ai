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

// BD's own curated catalog, bundled with the app. It is the same file the remote
// "check for new models" reads, so a fresh install and a later check agree.
const CATALOG = require('../../../catalog/models.json').sections.models;
const REASONING_BUDGET_OPTIONS = [];
const VIDEO_SETTING_KEYS = [];
const WEB_SEARCH_PROVIDERS = [
  { id: 'builtin', label: 'Built-in search', does: 'Free. Uses the search this app ships with.' },
  { id: 'searxng', label: 'SearXNG', does: 'Your own SearXNG server.' },
  { id: 'brave', label: 'Brave Search', does: 'Your own Brave Search API key.' },
  { id: 'tavily', label: 'Tavily', does: 'Your own Tavily API key.' },
];
const MOBILE_DEVICE_ROWS = {
  ios: { defaultBackend: 'metal', benchBackends: ['metal', 'cpu'] },
  'android-npu': { defaultBackend: 'htp', benchBackends: ['htp', 'opencl', 'cpu'] },
  'android-gpu': { defaultBackend: 'opencl', benchBackends: ['opencl', 'cpu'] },
  android: { defaultBackend: 'cpu', benchBackends: ['cpu'] },
};
const MOBILE_BACKEND_ROWS = {
  cpu: { batch: 512, sessionSave: true, quantizedKv: true },
  opencl: { batch: 512, sessionSave: true, quantizedKv: false },
  metal: { batch: 512, sessionSave: true, quantizedKv: true },
  // HTP keeps its smaller batch; guarded backends stay on f16 without saving a session.
  htp: { batch: 128, sessionSave: false, quantizedKv: false },
};
// The styles a picture or clip can take. Ids match the phone's preview images
// (src/components/MediaStyles), names are what the row shows, and `words` is what
// the style adds to the prompt.
const IMAGE_STYLES = [
  { id: 'photoreal', name: 'Photorealistic', words: 'photorealistic, natural lighting, true-to-life detail' },
  { id: 'cinematic', name: 'Cinematic', words: 'cinematic composition, dramatic lighting, film still' },
  { id: 'anime', name: 'Anime', words: 'anime style, clean line art, vibrant colors' },
  { id: 'sketch', name: 'Pencil Sketch', words: 'pencil sketch, hand-drawn lines, cross-hatching' },
  { id: 'watercolor', name: 'Watercolor', words: 'watercolor painting, soft washes, visible paper texture' },
  { id: 'oil-painting', name: 'Oil Painting', words: 'oil painting, expressive brush strokes, rich texture' },
  { id: 'monochrome', name: 'Monochrome', words: 'black and white, monochrome, high contrast' },
  { id: 'neon', name: 'Cyberpunk', words: 'cyberpunk, neon lights, glowing edges' },
  { id: '3d-render', name: '3D Render', words: '3D render, volumetric lighting, polished surfaces' },
  { id: 'steampunk', name: 'Steampunk', words: 'steampunk, brass and gears, Victorian machinery' },
  { id: 'surreal', name: 'Surreal', words: 'surreal, dreamlike, impossible geometry' },
  { id: 'vintage-film', name: 'Vintage Film', words: 'vintage film photograph, grain, warm faded tones' },
  { id: 'minimal', name: 'Minimal', words: 'minimal, flat composition, generous negative space' },
  { id: 'risograph', name: 'Risograph', words: 'risograph print, limited spot colors, ink texture' },
  { id: 'fantasy-art', name: 'Fantasy', words: 'fantasy art, epic scale, painterly detail' },
  { id: 'studio-portrait', name: 'Studio Portrait', words: 'studio portrait, soft key light, shallow depth of field' },
];
const VIDEO_STYLES = [
  { id: 'talking-head', name: 'Talking Head', words: 'talking head, centered speaker, shallow depth of field' },
  { id: 'cinematic', name: 'Cinematic', words: 'cinematic camera move, dramatic light' },
  { id: 'product', name: 'Product', words: 'product shot, clean background, slow orbit' },
  { id: 'nature', name: 'Nature', words: 'nature documentary, golden hour' },
  { id: 'animation', name: 'Animation', words: '2D animation, expressive motion' },
  { id: 'vintage', name: 'Vintage', words: 'vintage footage, film grain, faded color' },
];

/** The style `id` of `kind` (image or video), or undefined when it is not one. */
function mediaStyle(kind, id) {
  const list = kind === 'video' ? VIDEO_STYLES : IMAGE_STYLES;
  return list.find(style => style.id === id);
}

/** Which table row a phone's facts select: iOS, Android with a Hexagon NPU, with an Adreno, or CPU-only. */
function classifyMobileDevice(device) {
  const facts = device || {};
  if (facts.platform === 'ios') return 'ios';
  if (facts.hasNpu) return 'android-npu';
  if (facts.hasAdreno) return 'android-gpu';
  return 'android';
}

/** The measured backend with the highest speed, else the device row's default. */
function fastestBenchedBackend(results, fallback) {
  const measured = (Array.isArray(results) ? results : [])
    .filter(result => result && typeof result.tokensPerSecond === 'number' && result.tokensPerSecond > 0)
    .sort((a, b) => b.tokensPerSecond - a.tokensPerSecond)[0];
  return measured ? measured.backend : fallback;
}

/** The settings "use fastest" writes: the chosen backend and the guarded-backend rules that follow it. */
function planMobileFastestSettings(options) {
  const opts = options || {};
  const device = classifyMobileDevice(opts.device);
  const row = MOBILE_DEVICE_ROWS[device] || MOBILE_DEVICE_ROWS.android;
  const backend = opts.benchedBackend || row.defaultBackend;
  const guarded = backend === 'htp' || backend === 'opencl';
  return {
    backend,
    flashAttn: !guarded,
    kvCacheType: guarded ? 'f16' : 'q8_0',
    mtp: false,
    mtpDraftTokens: MOBILE_MTP_DRAFT_TOKENS,
  };
}

// ── The phone's guide ("What it does for you") ──────────────────────────────
// The words lived in `shared`; the standalone app keeps its own page list. The
// ids are the ones GuideScreen/guideTopics.ts already gives an icon, a picture
// and a screen to open.
const MOBILE_GUIDE_GROUPS = [
  { id: 'talk', title: 'Talk and listen' },
  { id: 'create', title: 'Make pictures and videos' },
  { id: 'keep', title: 'Notes, files and privacy' },
  { id: 'work', title: 'Work faster' },
  { id: 'devices', title: 'Your computer and browser' },
];

const GUIDE_TOPICS = [
  {
    id: 'phone-chat', label: 'Chat', tagline: 'A model on your phone, offline.',
    description: 'Ask anything and get an answer from a model running here. No account, and nothing you type leaves the phone.',
    highlights: ['Works with no Wi-Fi', 'Pick a model that fits your phone', 'Switch models any time'],
    where: 'phone', group: 'talk',
  },
  {
    id: 'phone-images', label: 'Make pictures', tagline: 'Describe it, get it, here.',
    description: 'Turn a sentence into a picture. The image model runs on the phone, so the prompt stays on it too.',
    highlights: ['Choose a style and a size', 'Runs on the phone\'s graphics chip', 'Saved to your gallery'],
    where: 'phone', group: 'create',
  },
  {
    id: 'phone-vision', label: 'Ask about a photo', tagline: 'Point the camera and ask.',
    description: 'Show it a picture and ask what is in it, or ask it to read the text in a screenshot, receipt or sign.',
    highlights: ['Read text in a picture', 'Describe what it sees', 'Works offline with a vision model'],
    where: 'phone', group: 'talk',
  },
  {
    id: 'phone-speech', label: 'Dictation', tagline: 'Speak, get clean text.',
    description: 'Talk instead of typing. Speech is transcribed on the phone, so it works in a lift, on a plane, anywhere.',
    highlights: ['Whisper runs on the phone', 'Works in any text field', 'Your voice stays here'],
    where: 'phone', group: 'talk',
  },
  {
    id: 'phone-documents', label: 'Ask your documents', tagline: 'A long file, answered.',
    description: 'Attach a PDF, a contract or a manual and ask it questions. BD finds the passage and answers from it.',
    highlights: ['Attach a PDF or a long text', 'Answers point to the page', 'Files stay on the device'],
    where: 'phone', group: 'work',
  },
  {
    id: 'phone-voice', label: 'Voice mode', tagline: 'Talk, and hear it back.',
    description: 'A hands-free conversation: speak your question and the answer is read aloud, without leaving the screen.',
    highlights: ['Hands-free chat', 'Kokoro speaks on the phone', 'Interrupt it any time'],
    where: 'phone', group: 'talk',
  },
  {
    id: 'phone-video', label: 'Video Studio', tagline: 'A sentence becomes a clip.',
    description: 'Describe a moment and get a short clip. It needs a phone with plenty of memory, and it runs entirely here.',
    highlights: ['Short clips from text', 'Start from a picture', 'Runs on a powerful phone'],
    where: 'phone', group: 'create',
  },
  {
    id: 'phone-notes', label: 'Notes', tagline: 'Write it down and ask later.',
    description: 'Plain notes and to-do lists that stay on the phone. Later, ask them a question and get the answer from your own words.',
    highlights: ['Notes and checkable to-dos', 'Search across all of them', 'Ask a note a question'],
    where: 'phone', group: 'keep',
  },
  {
    id: 'phone-improve', label: 'Scribe', tagline: 'Fix and improve your writing.',
    description: 'Select any text and have it rewritten: shorter, clearer, warmer, or in another language.',
    highlights: ['Rewrite in a tone you choose', 'Fix grammar in place', 'Works in any app'],
    where: 'phone', group: 'work',
  },
  {
    id: 'phone-vault', label: 'Vault', tagline: 'Files only you can open.',
    description: 'Put private files in the Vault and they are encrypted on the phone. Ask about them without anything going online.',
    highlights: ['Encrypted on the phone', 'Ask the files questions', 'No cloud copy'],
    where: 'phone', group: 'keep',
  },
  {
    id: 'phone-clipboard', label: 'Clipboard', tagline: 'Catch what you copy.',
    description: 'Copied a link, an address or a paragraph? BD catches it so you can clean it, keep it or turn it into a task.',
    highlights: ['Clean up a copied link', 'Keep a short history', 'Turn a copy into a to-do'],
    where: 'phone', group: 'keep',
  },
  {
    id: 'phone-sync', label: 'Sync to your computer', tagline: 'The same chats on both.',
    description: 'Pair with your own computer over your own Wi-Fi. Chats and files follow you, with no account and no server in between.',
    highlights: ['Pair over your own network', 'Carry models too', 'Nothing goes through a server'],
    where: 'phone', group: 'devices',
  },
  {
    id: 'phone-tools', label: 'Tools', tagline: 'Let it do a step, not just talk.',
    description: 'The model can search the web, run a command or call a tool, and check the result before it answers.',
    highlights: ['Web search with a real page', 'Run a tool and read the result', 'You approve each step'],
    where: 'phone', group: 'work',
  },
  {
    id: 'phone-models', label: 'Models', tagline: 'Pick what runs here.',
    description: 'Download a model sized for this phone. Fast, Balanced and Best are chosen from what fits, and you can pick your own.',
    highlights: ['Fast, Balanced or Best', 'Sizes for your memory', 'Download once, keep offline'],
    where: 'phone', group: 'work',
  },
  {
    id: 'computer', label: 'Your computer', tagline: 'Use a bigger model from the phone.',
    description: 'Run a large model on your own computer and use it from the phone, over your own network. Nothing leaves the two devices.',
    highlights: ['No second copy on the phone', 'The same app on both', 'Works over your own Wi-Fi'],
    where: 'computer', group: 'devices',
  },
  {
    id: 'extension', label: 'In your browser', tagline: 'Bring BD to the page you are on.',
    description: 'The browser extension sums up a page, answers about a selection, and keeps the page to itself.',
    highlights: ['Sum up a long page', 'Ask about a selection', 'Runs in Chrome and Edge'],
    where: 'browser', group: 'devices',
  },
];

/** The topics the guide shows first, under the Ask box: the ones with a picture. */
const GUIDE_FIRST_LOOK = { mobile: ['phone-chat', 'phone-images', 'phone-voice', 'phone-video', 'computer', 'extension'] };

/** Ready-made questions under the Ask box, answered from the guide itself. */
const GUIDE_STARTERS = {
  mobile: [
    'What can it do offline?',
    'How do I make a picture?',
    'Can I use my computer?',
    'Where do my files go?',
  ],
};

/** The built-in search model the guide's question vectors come from. */
const GUIDE_KB_VECTOR_MODEL = 'all-MiniLM-L6-v2';

const GUIDE_WHERE = {
  phone: 'On your phone',
  computer: 'On your computer',
  browser: 'In your browser',
};

function guideWhereLabel(_platform, where) {
  return GUIDE_WHERE[where] || '';
}

const DEFAULT_MAX_TOOL_CALLS = 8;
const MIN_MAX_TOOL_CALLS = 0;
const MAX_MAX_TOOL_CALLS = 64;
const MAX_TOOL_RESULT_CHARS = 12000;
const NEXT_MESSAGE_MAX_TOKENS = 2048;
const MOBILE_MTP_DRAFT_TOKENS = 3;
const IPHONE_INFERENCE_THREADS = 4;
// The fit rule's thresholds as fractions of total RAM: `soft` is where a model starts
// to be a tight fit, `ceil` is the hard ceiling past which it is not offered.
const PHONE_FIT_BUDGET = { soft: 0.45, hard: 0.5, ceil: 0.5 };
const MOBILE_CATALOG_URL = '';
const DEFAULT_WEB_SEARCH_SETTINGS = { provider: 'none' };
const THINKING_EFFORT_HINTS = {
  off: 'answers straight away, without thinking first.',
  low: 'thinks briefly before answering.',
  medium: 'thinks before answering.',
  high: 'thinks carefully before answering.',
  on: 'thinks before answering.',
};
const REASONING_BUDGET_AUTO = { mode: 'auto' };

function mobileCatalogKey(section) { return `mobile:${String(section)}`; }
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
// The guide's topic list: callers do guideTopicsFor('mobile').map(...), so the shape is an array.
// The phone's guide includes the topics about the computer and the browser: they are all reachable
// from the phone.
function guideTopicsFor(_platform) { return GUIDE_TOPICS; }

const GUIDE_WORDS = new Set(['a', 'an', 'and', 'are', 'can', 'do', 'does', 'how', 'i', 'in', 'is', 'it', 'my', 'of', 'on', 'or', 'the', 'to', 'what', 'where', 'with', 'you', 'your']);

/** The words of a question that carry meaning ("how do I make a picture?" → make, picture). */
function guideWords(text) {
  return String(text || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(word => word.length > 2 && !GUIDE_WORDS.has(word));
}

/**
 * A ready-made question answered from the guide itself: the topic whose words the question shares
 * most. That makes the starters instant, with no model loaded.
 */
function guideStarterAnswer(_platform, question, topics) {
  const words = guideWords(question);
  if (!words.length) return undefined;
  const list = Array.isArray(topics) ? topics : GUIDE_TOPICS;
  let best = null;
  let bestScore = 0;
  for (const topic of list) {
    const text = [topic.label, topic.tagline, topic.description, ...(topic.highlights || [])].join(' ');
    const said = new Set(guideWords(text));
    const score = words.filter(word => said.has(word)).length;
    if (score > bestScore) { best = topic; bestScore = score; }
  }
  if (!best) return undefined;
  return `${best.description}\n\n• ${(best.highlights || []).join('\n• ')}`;
}

/** What the model is told about the guide: one line of facts per topic it may be asked about. */
function guideGrounding(_platform, topics, _history, _options) {
  const list = Array.isArray(topics) && topics.length ? topics : GUIDE_TOPICS;
  return [
    'You are BD\'s own guide. Answer only from these features, in the same words, and say so when one is not here.',
    ...list.map(topic =>
      `${topic.label} (${topic.where}): ${topic.tagline} ${topic.description} ${(topic.highlights || []).join(' ')}`),
  ].join('\n');
}

// ── Image parameters (the shared per-model policy) ──

/** A stored per-model value wins; otherwise a fast 4-step build gets 4 steps, everything else 20. */
function resolveImageParameters(model, overrides) {
  const id = String((model && model.id) || '');
  const entry =
    overrides && typeof overrides === 'object' ? overrides[id] : undefined;
  const positive = value => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined);
  const fast = /turbo|lightning|klein|light|hyper/i.test(id);
  return {
    steps: positive(entry && entry.steps) ?? (fast ? 4 : 20),
    cfgScale: positive(entry && entry.cfgScale) ?? 6,
    size: positive(entry && entry.size) ?? 512,
  };
}

/** The requested value when it is usable, else the model's own. */
function effectiveImageParameter(request, fallback) {
  return typeof request === 'number' && Number.isFinite(request) ? request : fallback;
}

/** Remember one model's override without touching the others. */
function setImageParameterOverride(store, modelId, key, value) {
  const current = store && typeof store === 'object' ? store : {};
  const id = String(modelId);
  return { ...current, [id]: { ...(current[id] || {}), [key]: value } };
}

// ── Display names (Downloads and Models rows call these) ──

/** A quant tag (`Q4_K_M`, `IQ4_XS`, `F16`) — a build detail, never part of the name. */
const QUANT_TOKEN = /(?:^|[-_.])(?:I?Q\d+(?:_[A-Z0-9]+)*|BF16|F16|F32|FP16|FP32)(?=$|[-_.])/i;

let catalogNames;
/** Every name a row can carry (repo id, source id, each file) → the catalog's display name. */
function nameIndex() {
  if (catalogNames) return catalogNames;
  catalogNames = new Map();
  for (const model of CATALOG) {
    if (!model || !model.name) continue;
    for (const key of [model.id, model.sourceModelId]) {
      if (key) catalogNames.set(String(key).toLowerCase(), model.name);
    }
    for (const file of model.files || []) {
      if (file && file.name) catalogNames.set(String(file.name).toLowerCase(), model.name);
    }
  }
  return catalogNames;
}

function catalogNameFor(key) {
  const text = String(key || '').trim();
  return text ? nameIndex().get(text.toLowerCase()) : undefined;
}

/** The name this app gives a model, or undefined when it is not one the catalog knows. */
function modelDisplayName(name) {
  const text = String(name || '').trim();
  if (!text) return undefined;
  const base = text.split('/').pop() || text;
  return (
    catalogNameFor(text) ??
    catalogNameFor(base) ??
    catalogNameFor(base.replace(/\.(gguf|bin|onnx|pte)$/i, ''))
  );
}

/** True while a name is still a file or repo id, so something has to make it readable first. */
function isRawModelName(name) {
  const text = String(name || '').trim();
  if (!text) return false;
  return text.includes('/') || /\.(gguf|bin|onnx|pte|safetensors)$/i.test(text) || QUANT_TOKEN.test(text);
}

/**
 * The name a GGUF file goes by: no folder, extension or split-part marker, but the quant kept -
 * a size list names each file by it ("Qwen3-1.7B-Q4_K_M"), so the sizes stay apart.
 */
function splitGgufModelName(file) {
  const name = String(file || '').trim().split('/').pop() || '';
  return name
    .replace(/\.(gguf|bin|onnx|pte)$/i, '')
    .replace(/-\d{5}-of-\d{5}$/i, '');
}

// ── Model-file listing (import and download paths call these) ──

/**
 * The files that make up one GGUF: a single file is itself, and a split build
 * (`model-00001-of-00003.gguf`) is every part beside it. Callers sum these sizes.
 */
function splitGgufPartNames(path) {
  const name = String(path || '');
  const match = name.match(/^(.*)-(\d{5})-of-(\d{5})\.gguf$/i);
  if (!match) return [name];
  const [, stem, , total] = match;
  return Array.from({ length: Number(total) }, (_, i) =>
    `${stem}-${String(i + 1).padStart(5, '0')}-of-${total}.gguf`);
}

/**
 * One entry per model: a build split into parts is listed as its first part, sized as the
 * whole, with every part in `parts`. `variants` are the shared ModelFile shapes.
 */
function collapseSplitGgufParts(variants) {
  const files = Array.isArray(variants) ? variants : [];
  const groups = new Map();
  const out = [];
  for (const file of files) {
    const match = String((file && file.name) || '').match(/^(.*)-(\d{5})-of-(\d{5})\.gguf$/i);
    if (!match) { out.push(file); continue; }
    const key = `${match[1]}|${match[3]}`;
    const group = groups.get(key);
    if (group) group.push(file);
    else groups.set(key, [file]);
  }
  for (const parts of groups.values()) {
    parts.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    out.push({
      ...parts[0],
      size: parts.reduce((sum, file) => sum + (file.size || 0), 0),
      parts,
    });
  }
  return out;
}

/** 'image-gen' for a generator, else 'text'; search uses it to keep generators out of chat. */
function getModelType(name) {
  return /(sdxl|stable[-_ ]?diffusion|sd3|flux|realvis|juggernaut|dreamshaper|animagine|illustrious|z[-_ ]?image|text[-_ ]to[-_ ]image)/i
    .test(String(name || '')) ? 'image-gen' : 'text';
}

/**
 * Hugging Face GGUF search, in the shared HFSearchResult shape the phone reads. A failed
 * request is an empty result, never a throw: search must not take the screen down.
 */
async function searchHuggingFace(query, options) {
  const opts = options || {};
  const kind = opts.kind;
  const params = new URLSearchParams({
    search: String(query || ''),
    limit: String(opts.limit || 30),
    sort: opts.sort || 'downloads',
    direction: String(opts.direction || -1),
    filter: 'gguf',
  });
  try {
    const response = await fetch(`https://huggingface.co/api/models?${params.toString()}`);
    if (!response || !response.ok) return [];
    const rows = await response.json();
    if (!Array.isArray(rows)) return [];
    const isVision = row => row.pipeline_tag === 'image-text-to-text' ||
      (Array.isArray(row.tags) && row.tags.includes('image-text-to-text'));
    const notChat = new Set(['text-to-image', 'text-to-video', 'text-to-speech', 'automatic-speech-recognition']);
    return rows
      .filter(row => row && row.id && !notChat.has(row.pipeline_tag))
      .filter(row => kind !== 'vision' || isVision(row))
      .map(row => {
        const totalParams = row.safetensors ? Number(row.safetensors.total) : NaN;
        return {
          id: row.id,
          name: row.id.split('/').pop() || row.id,
          org: row.id.split('/')[0],
          downloads: row.downloads || 0,
          likes: row.likes || 0,
          lastModified: row.lastModified || '',
          params: Number.isFinite(totalParams)
            ? Math.round((totalParams / 1e9) * 100) / 100
            : undefined,
          readsImages: isVision(row),
        };
      });
  } catch {
    return [];
  }
}

// ── Device fit and the Fast / Balanced / Best picking rule ──

/** Whether a download of `bytesGB` loads on a phone with `ramGB`, by the phone's hard share. */
function isLoadableOnDevice(bytesGB, ramGB, budget) {
  const b = budget || PHONE_FIT_BUDGET;
  const size = Number(bytesGB);
  const ram = Number(ramGB);
  const hard = Number(b && b.hard) || 0.8;
  if (!Number.isFinite(size) || !Number.isFinite(ram) || ram <= 0) return false;
  return size <= ram * hard;
}

/**
 * Fast, Balanced and Best for this phone from the candidates. `fast` is the least work per
 * token (MoE active parameters first), `best` the highest catalog quality, and `balanced`
 * the quality closest to the median. Only candidates that fit the phone are considered.
 */
function pickModelsForDevice(candidates, ramGB, budget, _profile, minLlamaBuild) {
  const list = Array.isArray(candidates) ? candidates : [];
  const ram = Number(ramGB);
  const engine = Number(minLlamaBuild) || 0;
  const fits = list.filter(c =>
    c && c.id &&
    Number.isFinite(Number(c.sizeBytes)) &&
    !c.supersededBy &&
    (!c.minLlamaBuild || !engine || c.minLlamaBuild <= engine) &&
    isLoadableOnDevice(Number(c.sizeBytes) / 1e9, ram, budget));
  if (!fits.length) return {};
  const speed = c => Number(c.activeParams || c.params || 0) || Number.MAX_SAFE_INTEGER;
  const quality = c => Number(c.quality || 0);
  const fast = [...fits].sort((a, b) => speed(a) - speed(b) || quality(b) - quality(a))[0];
  const best = [...fits].sort((a, b) => quality(b) - quality(a) || speed(a) - speed(b))[0];
  const qualities = fits.map(quality).sort((a, b) => a - b);
  const median = qualities[Math.floor(qualities.length / 2)];
  const balanced = [...fits].sort((a, b) =>
    Math.abs(quality(a) - median) - Math.abs(quality(b) - median) ||
    speed(a) - speed(b))[0];
  const picked = {};
  if (fast) picked.fast = fast.id;
  if (balanced) picked.balanced = balanced.id;
  if (best) picked.best = best.id;
  return picked;
}

// ── Image and video model support on a phone ──

/** sd.cpp loads single-file GGUF checkpoints and safetensors on both phones. */
function isImageWeightAvailableOn(weight) {
  return /\.(gguf|safetensors|ckpt|sft)$/i.test(String(weight || ''));
}

/** A video (diffusion) weight runs on a phone only as GGUF. */
function isVideoWeightAvailableOn(weight) {
  return /\.gguf$/i.test(String(weight || ''));
}

/** The companion pack family a diffusion-transformer weight belongs to, if any. */
function sdImagePackFor(weight) {
  const w = String(weight || '').toLowerCase();
  if (/flux[-_.]?2[-_.]?klein/.test(w)) return { family: 'flux2-klein' };
  if (/z[-_]?image[-_]?turbo/.test(w)) return { family: 'z-image' };
  if (/qwen[-_]?image/.test(w)) return { family: 'qwen-image-2.1' };
  return undefined;
}

function videoPackError() { return undefined; }

function videoArchitecture(weight) {
  const w = String(weight || '').toLowerCase();
  if (/wan2[._]2/.test(w)) return 'wan22';
  if (/wan2[._]1/.test(w)) return 'wan21';
  return undefined;
}

function videoModelDefaults() { return { width: 832, height: 480, frames: 81, fps: 16 }; }

function videoTakesStartImage(weight) {
  return /ti2v|i2v/i.test(String(weight || ''));
}

// ── Per-model thinking settings ──────────────────────────────────────────────
// The app keeps each model's thinking switch and budget under a key in
// settings.thinkingByModel. These two helpers are the only way it reads and writes
// that map, so they must return the shapes it destructures ({ thinking, budget }).

/** The thinking settings for `key`: its own saved entry over the fallback, or the fallback. */
function modelThinkingOf(byModel, key, fallback) {
  const base = fallback || {};
  if (key == null) return base;
  const saved = (byModel || {})[key];
  return saved ? Object.assign({}, base, saved) : base;
}

/** A copy of the map with `patch` merged into `key`'s entry; the same map when there is no key. */
function withModelThinking(byModel, key, patch) {
  const map = byModel || {};
  if (key == null) return map;
  return Object.assign({}, map, {
    [key]: Object.assign({}, map[key] || {}, patch || {}),
  });
}

// ── Thinking support ────────────────────────────────────────────────────────
// The shared level table is not bundled: a supported model reports its support
// shape, and the level list stays empty, which call sites render as "off".

/** How a model kind takes thinking: the channel's kind plus what it accepts. */
function thinkingSupportOf(kind, options) {
  const o = options || {};
  return {
    kind: kind || 'none',
    tokenBudget: !!o.tokenBudget,
    mandatory: !!o.mandatory,
  };
}

/**
 * The effort levels a reasoning model offers: Off/Fast first (no thinking tokens at all, the
 * quickest reply on a CPU), then Low, Medium and High mapped to the thinking budgets this reply
 * can actually use. Models that take only a switch get Off and On.
 */
function thinkingEffortsFor(support, steps) {
  if (!support || !support.kind || support.kind === 'none') return [];
  const levels = [];
  if (!support.mandatory) levels.push({ effort: 'off', label: 'Off / Fast', thinking: false, budget: 0 });
  if (!support.tokenBudget) {
    levels.push({ effort: 'on', label: 'On', thinking: true, budget: null });
    return levels;
  }
  const offered = (Array.isArray(steps) ? steps : []).filter(n => typeof n === 'number' && n > 0);
  const nearest = wanted => offered.filter(n => n <= wanted).sort((a, b) => b - a)[0];
  for (const level of [
    { effort: 'low', label: 'Low', budget: 256 },
    { effort: 'medium', label: 'Medium', budget: 1024 },
    { effort: 'high', label: 'High', budget: 4096 },
  ]) {
    const budget = nearest(level.budget);
    if (budget && !levels.some(existing => existing.budget === budget)) {
      levels.push({ ...level, thinking: true, budget });
    }
  }
  return levels;
}

/** Which effort level the current switch and budget are on, or undefined when none fits. */
function thinkingEffortOf(levels, thinking, budget) {
  if (!thinking || !Array.isArray(levels)) return undefined;
  const match = levels.find(level => level && level.thinking && (level.budget == null || level.budget === budget));
  return match ? match.effort : undefined;
}

/** The completion payload a thinking budget rides (llama.rn's thinking_budget_tokens). */
function thinkingBudgetPayload(enabled, budget) {
  if (!enabled || typeof budget !== 'number' || budget <= 0) return {};
  return { thinking_budget_tokens: budget };
}

// ── Residency planning ──────────────────────────────────────────────────────
// The app asks these before loading a model. Each returns the shape it reads:
// an eviction plan is { fits, evict }, a budget is a number of MB.

const mb = value => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
const evictable = resident =>
  !!resident && resident.pinned !== true &&
  (typeof resident.canEvict !== 'function' || !!resident.canEvict());

/**
 * The eviction plan for admitting `spec` under `budgetMB`: which residents to unload,
 * and whether it fits once they are gone. `singleModel` evicts every evictable
 * resident (one model at a time). The incoming model replaces a resident with its
 * own key, so it is charged nothing extra.
 */
function planEviction(residents, spec, budgetMB, options) {
  const list = Array.isArray(residents) ? residents.filter(Boolean) : [];
  const incoming = spec || {};
  const singleModel = !!(options && options.singleModel);
  const budget = mb(budgetMB);
  const alreadyResident = list.some(r => r.key === incoming.key);
  const incomingMB = alreadyResident ? 0 : mb(incoming.sizeMB);
  const residentMB = list.reduce((sum, r) => sum + mb(r.sizeMB), 0);
  // Oldest-used first: the model idle longest is the one worth unloading.
  const candidates = list
    .filter(evictable)
    .sort((a, b) => mb(a.lastUsedAt) - mb(b.lastUsedAt));
  const evict = [];
  let freedMB = 0;
  for (const resident of candidates) {
    const fitsNow = residentMB - freedMB + incomingMB <= budget;
    if (fitsNow && !singleModel) break;
    evict.push(resident);
    freedMB += mb(resident.sizeMB);
  }
  return { fits: residentMB - freedMB + incomingMB <= budget, evict };
}

/** The MB a load may occupy: the physical cap, or under dirty pressure also real free
 *  RAM plus what evicting our residents frees, less the dirty headroom; never past the floor. */
function admissionBudgetMB(args) {
  const o = args || {};
  const physical = mb(o.physicalCapMB);
  const floor = mb(o.floorMB);
  if (!o.dirtyPressure) return Math.max(floor, physical);
  const real = mb(o.availableMB) + mb(o.residentMB) - mb(o.headroomMB);
  return Math.max(floor, Math.min(physical, real));
}

/** Reserve kept free for the OS during a dirty (GPU/anonymous) load; aggressive holds less. */
function dirtyHeadroomMB(totalMB, policy, _platform) {
  const total = mb(totalMB);
  return Math.max(256, total * (policy === 'aggressive' ? 0.1 : 0.15));
}

/** Whether `spec` fits beside every resident without evicting anything. */
function fitsWithoutEviction(residents, spec, budgetMB) {
  const list = Array.isArray(residents) ? residents.filter(Boolean) : [];
  const incoming = spec || {};
  const alreadyResident = list.some(r => r.key === incoming.key);
  const usedMB = list.reduce((sum, r) => sum + mb(r.sizeMB), 0);
  return usedMB + (alreadyResident ? 0 : mb(incoming.sizeMB)) <= mb(budgetMB);
}

/** Residents to unload on an OS memory warning: pinned and in-use ones stay, oldest-used first. */
function memoryWarningVictims(residents) {
  return (Array.isArray(residents) ? residents.filter(Boolean) : [])
    .filter(evictable)
    .sort((a, b) => mb(a.lastUsedAt) - mb(b.lastUsedAt));
}

// ── The tool loop's small rules ─────────────────────────────────────────────
// Called on every tool turn: they must answer with the shape the loop reads.

/** Rough token count for a string: ~4 characters per token. */
function estimateTextTokens(text) {
  return Math.ceil(String(text == null ? '' : text).length / 4);
}

/** JSON.parse, also recovering the unquoted object keys small models emit. Throws when unreadable. */
function parseLenientJson(text) {
  const s = String(text);
  try {
    return JSON.parse(s);
  } catch (_) {
    // {expression: "2+2"} → {"expression": "2+2"}
    return JSON.parse(s.replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g, '$1"$2":'));
  }
}

/** A tool call's arguments as an object; a JSON string is parsed, unreadable ones report `error`. */
function parseToolArguments(args) {
  if (args && typeof args === 'object' && !Array.isArray(args)) return { args };
  if (typeof args === 'string') {
    try {
      const parsed = JSON.parse(args);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return { args: parsed };
      return { args: {}, error: 'tool arguments must be a JSON object' };
    } catch (e) {
      return { args: {}, error: e.message };
    }
  }
  return { args: {}, error: 'tool arguments are missing' };
}

/** The stable identity of a call: its tool plus its arguments. */
function toolCallKey(name, args) {
  return `${String(name)}:${JSON.stringify(args == null ? {} : args)}`;
}

/** Whether one call may run: repair once for bad arguments, then end tool use with an answer. */
function toolArgumentsDecision(input) {
  const o = input || {};
  const args = o.args && typeof o.args === 'object' ? o.args : {};
  const repair = message =>
    (o.invalidSoFar || 0) >= 1
      ? { action: 'stop', message, instruction: `Answer the request without calling ${o.name} again.` }
      : { action: 'repair', message };
  if (o.parseError) {
    return repair(`The arguments for ${o.name} could not be read (${o.parseError}). Call it again with a JSON object of arguments.`);
  }
  const tools = Array.isArray(o.tools) ? o.tools : [];
  const schema = tools
    .map(tool => tool && tool.function)
    .find(fn => fn && fn.name === o.name);
  const required = (schema && schema.parameters && Array.isArray(schema.parameters.required))
    ? schema.parameters.required
    : [];
  const missing = required.filter(field => !(field in args));
  if (missing.length > 0) {
    return repair(`${o.name} is missing ${missing.join(', ')}. Call it again with every required argument.`);
  }
  return { action: 'run', args };
}

/** Whether a call repeats one already made: the one just before is skipped, a third ends tool use. */
function repeatedToolCallDecision(records, name, key) {
  const list = Array.isArray(records) ? records.filter(Boolean) : [];
  const same = list.filter(record => record.key === key).length;
  if (same >= 2) return { action: 'stop' };
  if (same === 1) {
    return {
      action: 'skip',
      note: `${name} was just called with these same arguments. Change them, or answer without it.`,
    };
  }
  return { action: 'run' };
}

/** The closing instruction when the same call kept repeating. */
function repeatedToolCallFinalAnswerInstruction(name) {
  return `Answer the request now with what you already have. Do not call ${name} again.`;
}

/** The closing instruction when the turn used every tool step. */
function toolLimitFinalAnswerInstruction(maxSteps) {
  return `You used all ${maxSteps} tool steps this turn. Answer the request from the tool results you already have, without calling more tools.`;
}

/** The characters a prompt (messages + tool schemas) takes. */
function toolPromptChars(messages, tools) {
  const text = (Array.isArray(messages) ? messages : []).reduce(
    (sum, message) => sum + String((message && message.content) || '').length,
    0,
  );
  return text + JSON.stringify(Array.isArray(tools) ? tools : []).length;
}

/** The characters one tool result may take: what is left of the context after the prompt and the reply. */
function toolResultCharBudget(input) {
  const o = input || {};
  const contextChars = Math.max(0, (Number(o.contextLength) || 0) * 4);
  const usedChars = Math.max(0, Number(o.promptChars) || 0);
  const replyChars = Math.max(0, Number(o.replyReserveTokens) || 0) * 4;
  return Math.max(2000, contextChars - usedChars - replyChars);
}

/** The calls that fit the turn's remaining tool budget. */
function callsWithinToolBudget(toolCalls, totalCalls, maxSteps) {
  const calls = Array.isArray(toolCalls) ? toolCalls : [];
  const used = Number(totalCalls) || 0;
  const max = Number(maxSteps) || 0;
  return calls.slice(0, Math.max(0, max - used));
}

/** A prompt section from completed tool results, for the final answer after tool use ends. */
function finalResponseFromToolResults(response, results) {
  const head = response == null ? '' : String(response).trim();
  const body = (Array.isArray(results) ? results : [])
    .filter(result => result != null && String(result).trim())
    .map((result, index) => `Result ${index + 1}:\n${String(result).trim()}`)
    .join('\n\n');
  return [head, body].filter(Boolean).join('\n\n');
}

/** Where a prompt's tokens go, as the log line names them. The split is display-only. */
function promptBreakdown(parts) {
  return parts || {};
}

// ═══ Filled-in behaviour for the standalone build ═══════════════════════════
// The private shared package is not bundled with BD-ai. Each function below is
// the documented rule its call sites (and this repo's own tests) read, kept
// small and dependency-free.

// ── File names: what a file is ──────────────────────────────────────────────

const fileBaseName = file => String(file || '').split('/').pop().toLowerCase();
const withoutFileExt = name => name.replace(/\.(gguf|litertlm|bin|safetensors|ckpt|sft)$/i, '');

/** An MTP head carries only the extra draft layers ("mtp-…" or "…-MTP-ONLY-…"), never a model of its own. */
function isMtpHeadFile(file) {
  return /(^|[-_.])mtp([-_.]|$)/.test(withoutFileExt(fileBaseName(file)));
}

/** A draft model speeds another up ("…-DFlash-…" or "…-draft-…") and cannot run alone. */
function isDraftModelFile(file) {
  return /(^|[-_.])(dflash|draft)([-_.]|$)/.test(withoutFileExt(fileBaseName(file)));
}

/** Importance matrices are the quantizer's calibration data, not weights. */
function isImatrixFile(file) {
  const name = fileBaseName(file);
  return name.includes('imatrix') || name.endsWith('.imatrix');
}

/** A multimodal projector file (mmproj/projector/clip weights). */
function isMMProjName(file) {
  const name = fileBaseName(file);
  return name.endsWith('.gguf') && /mmproj|projector|(^|[-_.])clip([-_.]|$)/.test(name);
}

/** A file that only serves another model: projector, MTP head, draft model, importance matrix. */
function isCompanionFile(file) {
  return isMMProjName(file) || isMtpHeadFile(file) || isDraftModelFile(file) || isImatrixFile(file);
}

// ── Model identity: which model a file is ──────────────────────────────────

// Quantization and packaging words name HOW a model was made, not WHICH model it
// is: one projector serves every quant of its model.
const QUANT_WORD = /(^|[-_.])(q\d+(_[a-z0-9]+)*|iq\d+(_[a-z0-9]+)*|bf16|fp16|f16|fp32|f32|f64|int[48]|qad|ud|kquant)(?=$|[-_.])/g;
const PACKAGING_WORD = /(^|[-_.])(mmproj|projector|clip|ggml|model|text)(?=$|[-_.])/g;

/** The name+variant a model and its projectors share: no quant, extension, split suffix or packaging word. */
function modelIdentityStem(fileName) {
  let name = withoutFileExt(fileBaseName(fileName));
  name = name.replace(/-\d{5}-of-\d{5}$/, '');
  name = name.replace(QUANT_WORD, '$1');
  name = name.replace(PACKAGING_WORD, '$1');
  return name.replace(/[-_.]{2,}/g, '-').replace(/^[-_.]+|[-_.]+$/g, '');
}

/** The projectors that may pair with a model: its own name+variant match, else the repo's generic ones
 *  (a projector naming no model). Another model's projector is never returned. */
function projectorsFor(modelFileName, files) {
  const list = Array.isArray(files) ? files : [];
  const modelStem = modelIdentityStem(modelFileName);
  const projectors = list.filter(file => file && isMMProjName(file.rfilename));
  const exact = modelStem
    ? projectors.filter(file => modelIdentityStem(file.rfilename) === modelStem)
    : [];
  if (exact.length > 0) return exact;
  return projectors.filter(file => modelIdentityStem(file.rfilename) === '');
}

/** The published MTP head for a model, when the catalog carries one (this build's catalog does not). */
function mtpHeadForModel(_model) {
  return null;
}

/** The published MTP head for a model's primary file, when the catalog carries one. */
function mtpHeadForPrimaryFile(_fileName) {
  return null;
}

/** The model a repo id names, for matching a catalog model across uploaders: "org/Name-GGUF" → "name". */
function baseModelKey(repoId) {
  return String(repoId || '').split('/').pop().toLowerCase().replace(/-gguf$/, '');
}

/** The model card's URL on Hugging Face. */
function modelCardUrl(repoId, revision) {
  return `https://huggingface.co/${String(repoId)}/raw/${revision || 'main'}/README.md`;
}

/** Whether a model card says the model does not reason (so the Thinking toggle stays off). */
function modelCardDeniesReasoning(card) {
  return /non[- ]?reasoning|not a reasoning model|does not (?:reason|think|support reasoning)/i.test(String(card || ''));
}

/** Whether a Hugging Face repo belongs to this app's maker. */
function isOffGridHfRepo(repoId) {
  const owner = String(repoId || '').split('/')[0].toLowerCase();
  return ['offgridai', 'offgrid', 'off-grid-ai', 'jerry090900'].includes(owner);
}

/** Q4_0 on Android's CPU or NPU: llama.cpp repacks it for ARM and HTP runs it natively. */
function prefersQ4_0(platform, backend) {
  return platform === 'android' && (backend === 'cpu' || backend === 'htp');
}

/** The parameter counts a MoE model's name carries ("35B-A3B" → total 35B, active 3B). */
function parseMoeParams(name) {
  const match = String(name || '').match(/(\d+(?:\.\d+)?)\s*B[-_ ]?A(\d+(?:\.\d+)?)\s*B/i);
  if (!match) return undefined;
  return { totalParams: `${match[1]}B`, activeParams: `${match[2]}B` };
}

/** How many cores inference should thread: the phones' performance cluster(s), from capacity or frequency. */
function androidInferenceThreads(coreValues) {
  const values = (Array.isArray(coreValues) ? coreValues : [])
    .filter(value => typeof value === 'number' && Number.isFinite(value) && value > 0);
  if (values.length === 0) return 0;
  const best = Math.max(...values);
  // One cluster: every core whose rating is within a tenth of the best.
  return values.filter(value => value >= best * 0.9).length;
}

// ── Memory fit ──────────────────────────────────────────────────────────────

/** The share of RAM the native loader can use: lower on small phones, higher on iOS (entitlement). */
function phoneLoaderShare(ramGB, platform) {
  const gb = Number(ramGB);
  if (!Number.isFinite(gb) || gb <= 0) return 0.5;
  if (gb <= 4) return 0.5;
  if (gb <= 8) return 0.6;
  return platform === 'ios' ? 0.78 : 0.7;
}

/** The fit budget for a model on this phone: the shared base budget, never past what the loader gives. */
function phoneFitBudget(platform, ramGB) {
  // An iPhone maps chat weights under its own 70% chat ceiling.
  if (platform === 'ios') return { soft: 0.55, hard: 0.7, ceil: 0.7 };
  const gb = Number(ramGB);
  if (!Number.isFinite(gb) || gb <= 0) return PHONE_FIT_BUDGET;
  const share = phoneLoaderShare(gb, 'android');
  return {
    soft: Math.min(PHONE_FIT_BUDGET.soft, share),
    hard: Math.min(PHONE_FIT_BUDGET.hard, share),
    ceil: Math.min(PHONE_FIT_BUDGET.ceil, share),
  };
}

/** The fit verdict for a model of `sizeGB` on a phone with `ramGB`: fits, tight, or will not fit. */
function fitTier(sizeGB, ramGB, budget) {
  const b = budget || PHONE_FIT_BUDGET;
  const ram = Number(ramGB);
  const size = Number(sizeGB);
  if (!Number.isFinite(ram) || ram <= 0 || !Number.isFinite(size)) return 'wontFit';
  const ratio = size / ram;
  // Exactly AT the ceiling is already too big: the boundary belongs to "won't fit".
  const ceiling = Number(b.ceil ?? b.hard ?? 0.5);
  if (ratio >= ceiling) return 'wontFit';
  const soft = Number(b.soft ?? 0.45);
  if (ratio > soft) return 'tight';
  return 'fits';
}

/** The short label a card shows for a fit tier. */
function fitLabel(tier) {
  return { tight: 'Tight fit', fits: 'Fits well', wontFit: 'Won\'t fit' }[String(tier)] || '';
}

/** Whether the incoming or a resident model holds dirty (unjetsam-able) memory right now. */
function hasDirtyPressure(residents, spec) {
  if (spec && spec.dirtyMemory) return true;
  return (Array.isArray(residents) ? residents : []).some(resident => resident && resident.dirtyMemory);
}

/** Whether the dirty footprint left after the plan's evictions is past the physical ceiling. */
function exceedsDirtyCeiling(residents, spec, plan, ceilingMB) {
  const list = Array.isArray(residents) ? residents : [];
  const evicted = new Set((plan && Array.isArray(plan.evict) ? plan.evict : []).map(resident => resident && resident.key));
  const stayingDirtyMB = list
    .filter(resident => resident && resident.dirtyMemory && !evicted.has(resident.key) && resident.key !== (spec && spec.key))
    .reduce((sum, resident) => sum + (Number(resident.sizeMB) || 0), 0);
  const incomingMB = spec && spec.dirtyMemory ? Number(spec.sizeMB) || 0 : 0;
  const ceiling = Number(ceilingMB);
  return Number.isFinite(ceiling) ? stayingDirtyMB + incomingMB > ceiling : false;
}

/** Map the weights from the file: pages are clean and shared, so loading never duplicates the model in RAM. */
function mobileUseMmap(_platform, _fileType, _totalRamGb) {
  return true;
}

/** The cross-turn KV/state cache budget, sized by free RAM (undefined: let the engine keep its default). */
function stateCacheBudgetMb(freeRamMB) {
  const free = Number(freeRamMB);
  if (!Number.isFinite(free) || free <= 0) return undefined;
  return Math.max(0, Math.min(512, Math.floor(free * 0.1)));
}

/** On a tight phone, free the idle speech model before a text generation needs its memory. */
function freesIdleSpeechForGeneration(totalRamMB) {
  const total = Number(totalRamMB);
  return Number.isFinite(total) && total > 0 && total <= 6 * 1024;
}

/** How a reasoning budget reads: Auto, or the token cap. */
function reasoningBudgetLabel(budget) {
  if (budget == null || budget === REASONING_BUDGET_AUTO || (typeof budget === 'object' && budget.mode === 'auto')) return 'Auto';
  const tokens = Number(budget);
  return Number.isFinite(tokens) && tokens > 0 ? `${tokens} tokens` : 'Auto';
}

/** The reasoning cap for an OpenAI-compatible request (empty when off or Auto). */
function reasoningBudgetPayload(enabled, budget) {
  const tokens = Number(budget);
  if (!enabled || !Number.isFinite(tokens) || tokens <= 0) return {};
  return { reasoning: { max_tokens: tokens } };
}

/** The reasoning fields OpenRouter takes (empty when off). */
function openRouterReasoningPayload(enabled, budget) {
  if (!enabled) return {};
  const tokens = Number(budget);
  return Number.isFinite(tokens) && tokens > 0
    ? { reasoning: { max_tokens: tokens } }
    : { reasoning: { enabled: true } };
}

// ── Web search ─────────────────────────────────────────────────────────────

/** What a provider needs before it can answer: its own key, or nothing. */
function webSearchNeeds(provider) {
  return provider === 'brave' || provider === 'tavily' ? 'key' : 'none';
}

/** The KDF label a provider's key is stored under. */
function webSearchKeyName(provider) {
  return provider === 'brave' ? 'Brave Search key' : provider === 'tavily' ? 'Tavily key' : '';
}

/** A SearXNG address as a base URL: a scheme, no trailing slash. */
function normalizeSearxngUrl(url) {
  let out = String(url || '').trim();
  if (!out) return '';
  if (!/^https?:\/\//i.test(out)) out = `https://${out}`;
  return out.replace(/\/+$/, '');
}

const searchResult = (title, url, snippet) => ({
  title: String(title || '').slice(0, 200),
  url: String(url || ''),
  snippet: String(snippet || '').slice(0, 500),
});

/** Run one search: { results, sources }. A provider that cannot answer gives none, never throws. */
async function searchWeb(query, options) {
  const o = options || {};
  const settings = o.settings || {};
  const provider = settings.provider || 'none';
  const doFetch = o.fetch || (typeof fetch === 'function' ? fetch : null);
  const refused = reason => { if (typeof o.onRefused === 'function') o.onRefused(provider, reason); };
  if (!doFetch || provider === 'none') return { results: [], sources: [] };
  try {
    let url;
    let init = { headers: { Accept: 'application/json' } };
    if (provider === 'brave') {
      if (!o.apiKey) { refused('no key'); return { results: [], sources: [] }; }
      url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}`;
      init = { headers: { Accept: 'application/json', 'X-Subscription-Token': o.apiKey } };
    } else if (provider === 'tavily') {
      if (!o.apiKey) { refused('no key'); return { results: [], sources: [] }; }
      url = 'https://api.tavily.com/search';
      init = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, api_key: o.apiKey }),
      };
    } else if (provider === 'searxng' && settings.searxngUrl) {
      url = `${normalizeSearxngUrl(settings.searxngUrl)}/search?q=${encodeURIComponent(query)}&format=json`;
    } else {
      // The built-in search has no backend bundled with this build.
      return { results: [], sources: [] };
    }
    const response = await doFetch(url, init);
    if (!response || !response.ok) { refused(`status ${response && response.status}`); return { results: [], sources: [] }; }
    const data = await response.json();
    const raw = provider === 'brave' ? (data.web && data.web.results) || [] : data.results || [];
    const results = raw.map(row => searchResult(row.title, row.url, row.description || row.content));
    return { results, sources: results.map(row => row.url) };
  } catch (error) {
    refused(error && error.message ? error.message : String(error));
    return { results: [], sources: [] };
  }
}

/** A search's results as the tool message shows them. */
function formatWebSearchResults(query, results) {
  const list = Array.isArray(results) ? results : [];
  if (list.length === 0) return `No results found for "${query}".`;
  const rows = list.map((row, index) =>
    `${index + 1}. ${row.title || row.url}\n${row.url}${row.snippet ? `\n${row.snippet}` : ''}`);
  return `Search results for "${query}":\n\n${rows.join('\n\n')}`;
}

/** Ask one provider a test question, for the settings screen's Test button. */
async function testWebSearchProvider(provider, options) {
  const { results } = await searchWeb('test query', { ...(options || {}), settings: { ...(options && options.settings), provider } });
  return { ok: true, count: results.length };
}

/** The credibility a model's author is shown with: this app's maker, LM Studio, or the community. */
function determineCredibility(owner) {
  const name = String(owner || '').toLowerCase();
  if (isOffGridHfRepo(`${name}/x`)) return 'offgrid';
  if (name.startsWith('lmstudio')) return 'lmstudio';
  return 'community';
}

/** A tool result cut to fit the prompt budget. */
function boundToolResult(result, budget) {
  const text = typeof result === 'string' ? result : String(result == null ? '' : result);
  const max = Number.isFinite(budget) && budget > 0 ? Math.min(budget, MAX_TOOL_RESULT_CHARS) : MAX_TOOL_RESULT_CHARS;
  if (text.length <= max) return text;
  const note = '\n…[shortened]';
  return text.slice(0, Math.max(0, max - note.length)) + note;
}

// ── Image and speech ────────────────────────────────────────────────────────

/** Sampler, scheduler and step count for the kind of image model a name describes. */
function standardImageModelDefaults(displayName) {
  const name = String(displayName || '').toLowerCase();
  if (/flux/.test(name)) return { defaultSteps: 4, sampler: 'euler', scheduler: 'simple' };
  if (/sdxl|sd ?3|turbo|lightning|hyper/.test(name)) return { defaultSteps: 8, sampler: 'dpm++2m', scheduler: 'karras' };
  return { defaultSteps: 20, sampler: 'dpm++2m', scheduler: 'karras' };
}

/** Which engine runs a transcription model: Qwen3-ASR on llama.rn, else whisper.rn. */
function transcriptionEngineOf(model) {
  const entry = model || {};
  const name = `${entry.id || ''} ${entry.name || ''} ${entry.fileName || ''}`.toLowerCase();
  return /qwen.*asr|asr.*qwen/.test(name) ? 'qwen3-asr' : 'whisper';
}

/** Whether a transcription engine runs on this platform. */
function isTranscriptionEngineAvailableOn(engine, platform) {
  if (engine === 'qwen3-asr') return platform === 'android' || platform === 'ios';
  return platform === 'android' || platform === 'ios';
}

/** Whether this build takes a video setting (none are bundled). */
function acceptsVideoSetting(setting) {
  return VIDEO_SETTING_KEYS.includes(setting);
}

/** The default steps for an image model, for the time-per-image estimate. */
function defaultImageStepsOf(displayName) {
  return standardImageModelDefaults(displayName).defaultSteps;
}

// ── Catalog browsing helpers ───────────────────────────────────────────────

/** The name a person reads for a file: no folder, extension or quant, words spaced. */
function cleanModelName(fileName) {
  const base = String(fileName || '').split('/').pop().replace(/\.(gguf|safetensors|bin|ckpt|sft)$/i, '');
  const noQuant = base.replace(/(^|[-_.])(q\d+(_[a-z0-9]+)*|iq\d+(_[a-z0-9]+)*|bf16|fp16|f16|fp32|f32)(?=$|[-_.])/gi, ' ');
  return noQuant.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim() || base;
}

/** The quantization token a file name carries ("Q4_K_M"), or 'Unknown'. */
function extractQuantization(fileName) {
  const match = String(fileName || '').match(/(^|[-_.])((?:i?q\d+(?:_[a-z0-9]+)*)|bf16|fp16|f16|fp32|f32)(?=$|[-_.])/i);
  return match ? match[2].toUpperCase() : 'Unknown';
}

/** A HF repo resolved to a model the app can run; null when this build cannot list its files. */
function resolveHuggingFaceModel(_repoId, _options) {
  return null;
}

/** Whether a file name is image-model weight (a checkpoint or a diffusion weight). */
function isSDImageWeight(fileName) {
  return /\.(gguf|safetensors|ckpt|sft)$/i.test(String(fileName || ''));
}

/** Whether a checkpoint header names the pieces an image model needs: the diffusion model, its text
 *  encoder and its VAE. Conservative: a header it cannot read is refused. */
function isCompleteSDCheckpointHeader(header) {
  const bytes = header && (header.length !== undefined) ? header : null;
  if (!bytes || bytes.length < 4) return false;
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  // Safetensors: a JSON header naming the tensors. GGUF: tensor names sit after the magic.
  const text = Buffer.from(bytes).toString('latin1');
  const looksJson = magic.trimStart().startsWith('{') || text.includes('"__metadata__"');
  const isGguf = magic === 'GGUF';
  if (!looksJson && !isGguf) return false;
  const has = pattern => pattern.test(text);
  const diffusion = has(/diffusion|unet|model\.diffusion_model|double_blocks|single_blocks/i);
  const encoder = has(/text_encoder|cond_stage|clip|\bte\b|t5|llm/i);
  const vae = has(/vae|first_stage/i);
  return diffusion && encoder && vae;
}

/** Sampler/scheduler defaults for an image weight file. */
function imageEngineSettings(weight) {
  return standardImageModelDefaults(String(weight || ''));
}

/** Bytes as a person reads them ("1.2 GB", "940 MB", "0 B"). */
function formatFileSize(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return '0 B';
  if (value >= 1024 ** 4) return `${(value / 1024 ** 4).toFixed(1)} TB`;
  if (value >= 1024 ** 3) return `${(value / 1024 ** 3).toFixed(1)} GB`;
  if (value >= 1024 ** 2) return `${(value / 1024 ** 2).toFixed(0)} MB`;
  if (value >= 1024) return `${(value / 1024).toFixed(0)} KB`;
  return `${Math.round(value)} B`;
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

// ── Guide screen ──────────────────────────────────────────────────────────

// No guide flows are bundled in this build: the flows table is empty and every
// flow lookup answers null, so questions fall through to the guide's own topics.

/** The guide's "how do I…" flows, with the files that implement them (none bundled here). */
const GUIDE_FLOWS = [];
/** Flows whose feature this build does not have. */
const GUIDE_NOT_SUPPORTED = [];

/** The labels a flow's answer shows (none: the flow table is not bundled). */
function guideFlowLabels(_flow) {
  return [];
}

/** The flow id a starter or pick maps to, if any. */
function guideFlowForId(_flowId) {
  return null;
}

/** The id of the flow the last answer came from, so a follow-up is read against it. */
function guideLastFlowId(_answers) {
  return null;
}

/** The steps of a picked flow, or null when no flow fits. */
function guideFlowAnswer(_platform, _question, _topics, _options) {
  return null;
}

/** The steps of a flow by id, or null. */
function guideFlowAnswerById(_platform, _flowId, _topics, _platform2) {
  return null;
}

/** A guide answer split into text and pick parts, naming the topics it mentions. */
function guideAnswerParts(content, topics) {
  const text = String(content || '');
  const list = Array.isArray(topics) ? topics : [];
  const mentioned = list.filter(topic => topic && topic.name &&
    text.toLowerCase().includes(String(topic.name).toLowerCase()));
  const parts = [];
  if (text.trim()) parts.push({ kind: 'text', text });
  if (mentioned.length > 0) {
    parts.push({ kind: 'picks', picks: mentioned.map(topic => ({ id: topic.id, label: topic.name })) });
  }
  return parts;
}

/** Parts as render blocks (the same kinds the screen draws). */
function guideAnswerBlocks(parts) {
  return (Array.isArray(parts) ? parts : []).filter(Boolean);
}

/** The length a typed answer reveals over: its text characters. */
function guideAnswerLength(blocks) {
  return (Array.isArray(blocks) ? blocks : []).reduce(
    (sum, block) => sum + (block && block.kind === 'text' ? String(block.text || '').length : 0),
    0,
  );
}

/** The blocks as far as `shown` characters reaches. */
function guideAnswerReveal(blocks, shown) {
  const limit = Math.max(0, Number(shown) || 0);
  let left = limit;
  const out = [];
  for (const block of Array.isArray(blocks) ? blocks : []) {
    if (!block) continue;
    if (block.kind !== 'text') {
      if (left > 0) out.push(block);
      continue;
    }
    const text = String(block.text || '');
    if (left <= 0) break;
    out.push(left >= text.length ? block : { ...block, text: text.slice(0, left) });
    left -= text.length;
  }
  return out;
}

/** How long typing an answer of `total` characters takes: quick, under a second. */
function guideTypingMs(total) {
  const length = Math.max(0, Number(total) || 0);
  return Math.min(900, Math.max(200, length * 8));
}

/** How many turns of the conversation to send the small answering model. */
function guideTurnsToSend(history) {
  const turns = Array.isArray(history) ? history : [];
  return Math.min(8, Math.max(1, turns.length));
}

// ── Remaining small rules ─────────────────────────────────────────────────

/** Why a web search did not answer, as the settings screen names it. */
const WEB_SEARCH_REASONS = {
  refused: 'refused',
  timeout: 'timeout',
  network: 'network',
  error: 'error',
};

/** Whether a message asks for a video (a clip) rather than text or a picture. */
function isVideoRequest(text) {
  const t = String(text || '').toLowerCase();
  if (!/\b(video|clip|animation|animate|movie|film|reel)\b/.test(t)) return false;
  return /\b(make|create|generate|draw|render|animate|produce|shoot|record)\b/.test(t) ||
    /\b(video|clip)\s+(of|about|showing|with)\b/.test(t);
}

/** What a video catalog entry says about one model id. */
function videoModelInfo(id) {
  const key = String(id || '');
  return { id: key, object: 'model', name: key };
}

/** A storyboard prompt built from a sentence (the template table is not bundled). */
function templateStoryboard(sentence) {
  return { prompt: String(sentence || '') };
}

module.exports = {
  CATALOG, REASONING_BUDGET_OPTIONS, VIDEO_SETTING_KEYS, WEB_SEARCH_PROVIDERS,
  MOBILE_DEVICE_ROWS, MOBILE_GUIDE_GROUPS, MOBILE_BACKEND_ROWS, IMAGE_STYLES,
  classifyMobileDevice, fastestBenchedBackend, planMobileFastestSettings,
  VIDEO_STYLES, GUIDE_STARTERS, DEFAULT_MAX_TOOL_CALLS, MIN_MAX_TOOL_CALLS,
  MAX_MAX_TOOL_CALLS, MAX_TOOL_RESULT_CHARS, NEXT_MESSAGE_MAX_TOKENS,
  MOBILE_MTP_DRAFT_TOKENS, IPHONE_INFERENCE_THREADS, PHONE_FIT_BUDGET,
  MOBILE_CATALOG_URL, DEFAULT_WEB_SEARCH_SETTINGS, THINKING_EFFORT_HINTS,
  REASONING_BUDGET_AUTO, mobileCatalogKey, normalizeMaxToolCalls,
  loadCachedCatalog, refreshRemoteCatalog, parseMobileCatalogSections,
  diffMergedCatalog, mergeCatalogEntries, isLoadableOnDevice, pickModelsForDevice,
  guideTopicsFor, GUIDE_FIRST_LOOK, GUIDE_KB_VECTOR_MODEL, guideWhereLabel,
  guideStarterAnswer, guideGrounding,
  splitGgufPartNames, collapseSplitGgufParts, getModelType,
  modelDisplayName, splitGgufModelName, isRawModelName,
  resolveImageParameters, effectiveImageParameter, setImageParameterOverride,
  searchHuggingFace, isImageWeightAvailableOn, isVideoWeightAvailableOn,
  sdImagePackFor, videoPackError, videoArchitecture, videoModelDefaults,
  videoTakesStartImage,
  modelThinkingOf, withModelThinking, thinkingSupportOf, thinkingEffortsFor,
  thinkingEffortOf, thinkingBudgetPayload,
  planEviction, admissionBudgetMB, dirtyHeadroomMB, fitsWithoutEviction,
  memoryWarningVictims,
  estimateTextTokens, parseLenientJson, parseToolArguments, toolCallKey,
  toolArgumentsDecision, repeatedToolCallDecision, repeatedToolCallFinalAnswerInstruction,
  toolLimitFinalAnswerInstruction, toolPromptChars, toolResultCharBudget,
  callsWithinToolBudget, finalResponseFromToolResults, promptBreakdown,
  mediaStyle,
  isMtpHeadFile, isDraftModelFile, isImatrixFile, isCompanionFile, isMMProjName,
  modelIdentityStem, projectorsFor, mtpHeadForModel, mtpHeadForPrimaryFile,
  baseModelKey, modelCardUrl, modelCardDeniesReasoning, isOffGridHfRepo,
  prefersQ4_0, parseMoeParams, androidInferenceThreads,
  phoneLoaderShare, phoneFitBudget, fitTier, fitLabel, hasDirtyPressure,
  exceedsDirtyCeiling, mobileUseMmap, stateCacheBudgetMb,
  freesIdleSpeechForGeneration, reasoningBudgetLabel, reasoningBudgetPayload,
  openRouterReasoningPayload,
  webSearchNeeds, webSearchKeyName, normalizeSearxngUrl, searchWeb,
  formatWebSearchResults, testWebSearchProvider, determineCredibility, boundToolResult,
  standardImageModelDefaults, transcriptionEngineOf, isTranscriptionEngineAvailableOn,
  acceptsVideoSetting, defaultImageStepsOf,
  cleanModelName, extractQuantization, resolveHuggingFaceModel, isSDImageWeight,
  isCompleteSDCheckpointHeader, imageEngineSettings, formatFileSize,
  suggestionMessages, suggestionAfterThought, cleanSuggestion,
  guideFlowForId, guideLastFlowId, guideFlowAnswer, guideFlowAnswerById,
  guideAnswerParts, guideAnswerBlocks, guideAnswerLength, guideAnswerReveal,
  guideTypingMs, guideTurnsToSend,
  GUIDE_FLOWS, GUIDE_NOT_SUPPORTED, guideFlowLabels, WEB_SEARCH_REASONS,
  isVideoRequest, videoModelInfo, templateStoryboard,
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
if (module.exports.mobileCatalogKey === undefined) module.exports.mobileCatalogKey = function (s) { return `mobile:${String(s)}`; };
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
