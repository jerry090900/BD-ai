// Standalone implementation for @offgrid/features.
// BD-ai ships without the private `shared` monorepo, so this package is the
// app-local stand-in resolved by metro.config.js.
//
// The real group/feature list lived in `shared`. It is re-created here from the
// ids the phone's screens already know (src/screens/OnboardingPicks/PickRow.tsx
// and src/screens/GuideScreen/guideTopics.ts), so onboarding, Settings → What you
// use, the Home picks and model setup all agree. Readiness rules are local too:
// every screen reads the same one-line explanation and its one next step.
// See stubs/offgrid/README.md for what each package stands in for.

// Each switch the Settings → Features section offers: the id kept in
// featureSwitches, and the title and one-line description the row shows.
const FEATURE_SWITCHES = [
  { id: 'vault', name: 'Vault', does: 'Fills your passwords and sign-ins for you.' },
  { id: 'scribe', name: 'Scribe', does: 'Improves text you select in other apps.' },
];
const DEFAULT_FEATURE_SWITCHES = { vault: false, scribe: false };
const extensionStores = {};

// ── Onboarding picks ─────────────────────────────────────────────────────────

/**
 * The things a person wants to do. `platforms` is where the group is offered:
 * the computer keeps Remember and Meetings; the phone has the rest.
 */
const ONBOARDING_GROUPS = [
  { id: 'chat', name: 'Chat', does: 'Ask anything. The answer stays on your phone.', platforms: ['mobile', 'computer'] },
  { id: 'create', name: 'Make pictures and videos', does: 'Turn a sentence into an image or a short clip.', platforms: ['mobile', 'computer'] },
  { id: 'write', name: 'Write and improve', does: 'Draft, fix and sum up what you write.', platforms: ['mobile', 'computer'] },
  { id: 'remember', name: 'Remember', does: 'Keep what you save and ask it again later.', platforms: ['computer'] },
  { id: 'meetings', name: 'Meetings and voice', does: 'Record, transcribe and speak.', platforms: ['computer'] },
  { id: 'work', name: 'Work and projects', does: 'Files, tasks and tools in one place.', platforms: ['mobile', 'computer'] },
  { id: 'private', name: 'Keep it private', does: 'Your own server, vault and clipboard.', platforms: ['mobile', 'computer'] },
];

/**
 * The parts inside each group. `kinds` are the models a part needs, `tier` what
 * it costs on the phone, and `default` whether picking the group picks it too.
 * `platforms[platform]` is 'large' when the phone needs a lot of memory for it.
 */
const ONBOARDING_PARTS = [
  { id: 'chat', name: 'Chat', does: 'Text back and forth with a model on this phone.', group: 'chat', kinds: ['chat'], tier: 'free', default: true, platforms: { mobile: 'ok', computer: 'ok' } },
  { id: 'ask-photo', name: 'Ask about a photo', does: 'Point the camera or pick a picture, then ask.', group: 'chat', kinds: ['vision'], tier: 'free', platforms: { mobile: 'ok', computer: 'ok' } },
  { id: 'voice-mode', name: 'Voice mode', does: 'Talk to it and hear the answer.', group: 'chat', kinds: ['chat'], tier: 'free', platforms: { mobile: 'ok', computer: 'ok' } },
  { id: 'web-search', name: 'Web search', does: 'Give an answer a page to stand on.', group: 'chat', kinds: ['chat'], tier: 'free', platforms: { mobile: 'ok', computer: 'ok' } },
  { id: 'images', name: 'Make pictures', does: 'Describe a picture and get it here.', group: 'create', kinds: ['image'], tier: 'free', default: true, platforms: { mobile: 'ok', computer: 'ok' } },
  { id: 'video-studio', name: 'Video Studio', does: 'Make a short clip from a sentence.', group: 'create', kinds: ['video'], tier: 'free', platforms: { mobile: 'large', computer: 'ok' } },
  { id: 'animate-photo', name: 'Animate a photo', does: 'Give one still picture movement.', group: 'create', kinds: ['video'], tier: 'free', platforms: { mobile: 'large', computer: 'ok' } },
  { id: 'scribe', name: 'Scribe', does: 'Fix and improve what you wrote.', group: 'write', kinds: [], tier: 'free', default: true, platforms: { mobile: 'ok', computer: 'ok' } },
  { id: 'notes', name: 'Notes', does: 'Write notes and ask them later.', group: 'write', kinds: [], tier: 'free', platforms: { mobile: 'ok', computer: 'ok' } },
  { id: 'dictation', name: 'Dictation', does: 'Speak and get clean text in any app.', group: 'write', kinds: ['speech'], tier: 'free', platforms: { mobile: 'ok', computer: 'ok' } },
  { id: 'ask-documents', name: 'Ask your documents', does: 'Ask a PDF or a long file a question.', group: 'write', kinds: ['chat'], tier: 'free', platforms: { mobile: 'ok', computer: 'ok' } },
  { id: 'assistant', name: 'Assistant', does: 'Let it run tools and finish a task.', group: 'work', kinds: ['chat'], tier: 'free', default: true, platforms: { mobile: 'ok', computer: 'ok' } },
  { id: 'todos', name: 'To-dos', does: 'Turn a message into a task list.', group: 'work', kinds: [], tier: 'free', platforms: { mobile: 'ok', computer: 'ok' } },
  { id: 'integrations', name: 'Integrations', does: 'Connect the tools you already use.', group: 'work', kinds: [], tier: 'free', platforms: { mobile: 'ok', computer: 'ok' } },
  { id: 'vault', name: 'Vault', does: 'Encrypted files only it can read.', group: 'private', kinds: [], tier: 'free', default: true, platforms: { mobile: 'ok', computer: 'ok' } },
  { id: 'clipboard', name: 'Clipboard', does: 'Catch what you copy and clean it.', group: 'private', kinds: [], tier: 'free', platforms: { mobile: 'ok', computer: 'ok' } },
  { id: 'sync', name: 'Sync to your computer', does: 'Carry chats and files across devices.', group: 'private', kinds: [], tier: 'free', platforms: { mobile: 'ok', computer: 'ok' } },
  { id: 'own-server', name: 'Your own server', does: 'Use a computer or server you run yourself.', group: 'private', kinds: ['chat'], tier: 'pro', platforms: { mobile: 'ok', computer: 'ok' } },
];

/** The guide topic each part opens, so onboarding can show the same pages. */
const PART_TOPICS = {
  chat: 'phone-chat',
  'ask-photo': 'phone-vision',
  'voice-mode': 'phone-voice',
  'web-search': 'phone-tools',
  images: 'phone-images',
  'video-studio': 'phone-video',
  'animate-photo': 'phone-video',
  scribe: 'phone-improve',
  notes: 'phone-notes',
  dictation: 'phone-speech',
  'ask-documents': 'phone-documents',
  assistant: 'phone-tools',
  todos: 'phone-notes',
  integrations: 'extension',
  vault: 'phone-vault',
  clipboard: 'phone-clipboard',
  sync: 'phone-sync',
  'own-server': 'computer',
};

const DEFAULT_PICKS = { groups: ['chat'], parts: ['chat'] };

const partById = id => ONBOARDING_PARTS.find(p => p.id === id);
const groupById = id => ONBOARDING_GROUPS.find(g => g.id === id);

/** Where a part is offered: 'ok', 'large' or off this platform. */
function partPlatform(part, platform) {
  return (part.platforms && part.platforms[platform]) || 'none';
}

function partAvailableOn(part, platform) {
  return partPlatform(part, platform) !== 'none';
}

/** A group is offered where at least one of its parts is. */
function onboardingGroups(platform = 'mobile') {
  return ONBOARDING_GROUPS.filter(g =>
    ONBOARDING_PARTS.some(p => p.group === g.id && partAvailableOn(p, platform)));
}

/** The available parts of these groups, in list order, each once. */
function partsFor(groupIds, platform = 'mobile') {
  const wanted = Array.isArray(groupIds) ? groupIds : [];
  return ONBOARDING_PARTS.filter(p =>
    wanted.includes(p.group) && partAvailableOn(p, platform));
}

/** What a part costs on a platform. Pro parts are Pro; everything else is free. */
function tierOf(part, _platform) {
  return (part && part.tier) || 'free';
}

const kindsOf = parts => [...new Set(parts.flatMap(p => p.kinds || []))];

/** The distinct parts in `ids`, in list order. */
function pickedParts(ids, platform) {
  const wanted = Array.isArray(ids) ? ids : [];
  return ONBOARDING_PARTS.filter(p => wanted.includes(p.id) && partAvailableOn(p, platform));
}

/** The kinds of model the picked parts need (Pro ones only with Pro). */
function modelKindsFor(partIds, platform = 'mobile', pro = false) {
  const usable = pickedParts(partIds, platform)
    .filter(p => pro || tierOf(p, platform) !== 'pro');
  return kindsOf(usable);
}

/** The guide topics the picked parts show, in pick order, each once. */
function guideTopicsFor(partIds, platform = 'mobile') {
  const wanted = Array.isArray(partIds) ? partIds : [];
  const topics = ONBOARDING_PARTS
    .filter(p => wanted.includes(p.id) && partAvailableOn(p, platform))
    .map(p => PART_TOPICS[p.id])
    .filter(Boolean);
  return [...new Set(topics)];
}

function pick(picks) {
  return {
    groups: Array.isArray(picks && picks.groups) ? [...picks.groups] : [],
    parts: Array.isArray(picks && picks.parts) ? [...picks.parts] : [],
  };
}

/** Group on: its default parts join. Group off: its parts leave with it. */
function toggleGroupPick(picks, groupId, platform = 'mobile') {
  const next = pick(picks);
  if (next.groups.includes(groupId)) {
    next.groups = next.groups.filter(id => id !== groupId);
    const stillPicked = new Set(
      next.parts.filter(id => {
        const part = partById(id);
        return part && part.group !== groupId;
      }),
    );
    next.parts = next.parts.filter(id => stillPicked.has(id));
    return next;
  }
  next.groups.push(groupId);
  for (const part of partsFor([groupId], platform)) {
    if (part.default && !next.parts.includes(part.id)) next.parts.push(part.id);
  }
  return next;
}

/** One detail turned on or off; the group stays as it is. */
function togglePartPick(picks, partId, platform = 'mobile') {
  const next = pick(picks);
  const part = partById(partId);
  if (!part || !partAvailableOn(part, platform)) return next;
  if (next.parts.includes(partId)) {
    next.parts = next.parts.filter(id => id !== partId);
  } else {
    next.parts.push(partId);
  }
  return next;
}

/** One detail turned on or off from any list: its group follows, and leaves when empty. */
function togglePartAnywhere(picks, partId, platform = 'mobile') {
  const next = togglePartPick(picks, partId, platform);
  const part = partById(partId);
  if (!part) return next;
  if (next.parts.includes(partId)) {
    const group = groupById(part.group);
    if (group && !next.groups.includes(group.id)) next.groups.push(group.id);
    return next;
  }
  const left = next.parts.some(id => {
    const p = partById(id);
    return p && p.group === part.group;
  });
  if (!left) next.groups = next.groups.filter(id => id !== part.group);
  return next;
}

// ── Feature switches ─────────────────────────────────────────────────────────

function parseFeatureSwitches(raw) {
  return raw && typeof raw === 'object' ? { ...DEFAULT_FEATURE_SWITCHES, ...raw } : { ...DEFAULT_FEATURE_SWITCHES };
}
function withFeatureSwitch(map, key, value) {
  return Object.assign({}, map || {}, { [key]: value });
}

// ── Readiness: why it cannot run, and the one next step ──────────────────────

const MODEL_TAB = {
  chat: 'text', vision: 'text', image: 'image', video: 'video', voice: 'voice', speech: 'transcription',
};

const ready = () => ({ ready: true, status: 'ready', line: '', lineArgs: [], action: null, also: null });

function notReady(line, lineArgs, action, also) {
  return {
    ready: false,
    status: 'unavailable',
    line,
    lineArgs: lineArgs || [],
    action: action || null,
    also: also || null,
  };
}

/** Why the model a feature needs cannot run, with Get a model or Choose a model. */
function modelReadiness(options) {
  const o = options || {};
  if (o.ready) return ready();
  const need = o.need || 'chat';
  const tab = MODEL_TAB[need] || 'text';
  const getModel = { kind: 'get-model', tab, label: 'Get a model' };
  const chooseModel = { kind: 'choose-model', label: 'Choose a model' };
  const next = o.canChoose ? chooseModel : getModel;
  if (o.offlineComputer) {
    return notReady(
      'Your computer {0} is offline. Start it, or use a model on this phone.',
      [o.offlineComputer],
      { kind: 'retry', label: 'Try again' },
      o.canChoose ? { kind: 'get-model', tab, label: 'Use a model here' } : null,
    );
  }
  const line = {
    chat: 'Needs a chat model.',
    vision: 'Needs a model that can see pictures.',
    image: 'Needs an image model.',
    video: 'Needs a video model.',
    voice: 'Needs a voice model.',
    speech: 'Needs a speech model.',
  }[need] || 'Needs a model.';
  return notReady(line, [], next, null);
}

/** Why a permission blocks a feature, with Allow or Open Settings. */
function permissionReadiness(permission, status) {
  const name = permission || 'this';
  const label = name === 'camera' ? 'camera' : name === 'microphone' ? 'microphone' : 'permission';
  if (status === 'granted') return ready();
  if (status === 'blocked') {
    return notReady(
      'Allow {0} access in Settings to use this.',
      [label],
      { kind: 'open-settings', label: 'Open Settings' },
    );
  }
  return notReady(
    'Allow {0} access to use this.',
    [label],
    { kind: 'allow', permission: name, label: 'Allow' },
  );
}

/** Why a computer cannot be found, when Wi-Fi is off. */
function wifiReadiness(on) {
  if (on) return ready();
  return notReady('Turn on Wi-Fi to find your computer.', [], null);
}

/** A Pro product's next step, when this build has no Pro. */
function productAction() {
  return null;
}

module.exports = {
  FEATURE_SWITCHES, DEFAULT_FEATURE_SWITCHES, DEFAULT_PICKS, onboardingGroups,
  extensionStores, parseFeatureSwitches, withFeatureSwitch, modelKindsFor, partsFor,
  guideTopicsFor, toggleGroupPick, togglePartPick, togglePartAnywhere,
  modelReadiness, permissionReadiness, wifiReadiness, productAction,
  partById, groupById, tierOf,
};

// ── Generated fallbacks for exports this app imports ──
if (module.exports.DEFAULT_FEATURE_SWITCHES === undefined) module.exports.DEFAULT_FEATURE_SWITCHES = 0;
if (module.exports.DEFAULT_PICKS === undefined) module.exports.DEFAULT_PICKS = 0;
if (module.exports.FEATURE_SWITCHES === undefined) module.exports.FEATURE_SWITCHES = [];
if (module.exports.extensionStores === undefined) module.exports.extensionStores = function () { return undefined; };
if (module.exports.guideTopicsFor === undefined) module.exports.guideTopicsFor = function () { return undefined; };
if (module.exports.modelKindsFor === undefined) module.exports.modelKindsFor = function () { return undefined; };
if (module.exports.modelReadiness === undefined) module.exports.modelReadiness = function () { return undefined; };
if (module.exports.onboardingGroups === undefined) module.exports.onboardingGroups = function () { return undefined; };
if (module.exports.parseFeatureSwitches === undefined) module.exports.parseFeatureSwitches = function () { return undefined; };
if (module.exports.partsFor === undefined) module.exports.partsFor = function () { return undefined; };
if (module.exports.permissionReadiness === undefined) module.exports.permissionReadiness = function () { return undefined; };
if (module.exports.productAction === undefined) module.exports.productAction = function () { return undefined; };
if (module.exports.toggleGroupPick === undefined) module.exports.toggleGroupPick = function () { return undefined; };
if (module.exports.togglePartAnywhere === undefined) module.exports.togglePartAnywhere = function () { return undefined; };
if (module.exports.togglePartPick === undefined) module.exports.togglePartPick = function () { return undefined; };
if (module.exports.wifiReadiness === undefined) module.exports.wifiReadiness = function () { return undefined; };
if (module.exports.withFeatureSwitch === undefined) module.exports.withFeatureSwitch = function () { return undefined; };
