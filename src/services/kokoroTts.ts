/**
 * Kokoro TTS engine — core's own neural voice engine.
 *
 * The model and voice files come from the ExecuTorch registry (`voiceModels.ts`), which is also
 * what the Voice tab downloads, so this file never copies a URL. The companion voice (`af_bella`)
 * is not in the registry: it ships inside the APK as a pinned asset, is copied beside the other
 * voices after its SHA-256 checks out, and is only fetched from the published Kokoro ONNX release
 * when that copy is impossible.
 *
 * Synthesis streams chunks from `createKokoroTextToSpeech`; each chunk plays through
 * react-native-audio-api's AudioContext at 24 kHz while viseme frames are emitted at 30 Hz
 * (mouth openness per 33 ms of audio) for the companion avatar's lip-sync.
 *
 * When the weights are not on the phone, `initialize` returns false and the player offers the
 * download or shows the reason: there is no robotic system-TTS fallback. A non-intrusive prompt
 * callback lets the UI offer the download instead of blocking speech behind a modal.
 *
 * Heavy native modules (`react-native-executorch`, `react-native-audio-api`) are imported lazily
 * so this module stays cheap to import at app start and in tests.
 */
import type { AudioBufferSourceNode, AudioContext as AudioContextType } from 'react-native-audio-api';
import RNFS from 'react-native-fs';
import logger from '../utils/logger';
import { normalizeTtsText } from '../utils/ttsTextNormalizer';
import { downloadedVoiceModels, findVoiceModel, voiceModelConfig } from './voiceModels';

/** Kokoro's output sample rate. */
export const KOKORO_SAMPLE_RATE = 24000;

/** Viseme frames are emitted at 30 Hz: one per 1/30 s of audio. */
export const VISEME_INTERVAL_MS = 1000 / 30;

/**
 * Phonemes per synthesized chunk. Kokoro's own limit is larger, but on an 8 GB phone a
 * smaller chunk bounds the peak audio buffer and phoneme tensors, leaving room for the UI
 * while a long reply is read aloud.
 */
export const KOKORO_MAX_CHUNK_LENGTH = 240;

/**
 * Kokoro's 1x speaks too fast for a relaxed read-aloud. The UI speed (0.75x–2x) is
 * multiplied by this so UI 1x runs synthesis at 0.75 (UI range → 0.56–1.5). The pipeline
 * computes word offsets at synthesis speed, so inline highlighting stays in sync.
 */
export const KOKORO_SPEED_CALIBRATION = 0.75;
const KOKORO_MIN_UI_RATE = 0.75;
const KOKORO_MAX_UI_RATE = 2;

/** Amplitude below which a sample counts as silence for the trailing-silence trim. */
const KOKORO_SILENCE_THRESHOLD = 0.005;
/** Natural breath gap kept after the last spoken sample of a chunk (~50 ms). */
export const KOKORO_TRAILING_SILENCE_MS = 50;

/**
 * Trim a chunk's TRAILING near-silence down to a short breath gap. The synthesized chunk ends
 * with a punctuation pause (`.`, `!`, `,`) that stacks into dead air between chunks. Leading
 * silence is never touched: the word offsets (`phonemeStarts/Ends`) are measured on the
 * already-stripped audio, so trimming the head would desync word highlighting.
 */
export function trimTrailingSilence(audio: Float32Array, sampleRate: number): Float32Array {
  let lastLoud = -1;
  for (let i = audio.length - 1; i >= 0; i--) {
    if (Math.abs(audio[i]) > KOKORO_SILENCE_THRESHOLD) {
      lastLoud = i;
      break;
    }
  }
  if (lastLoud < 0) return audio; // all near-silence: leave it for the caller to skip
  const keep = Math.round(((sampleRate || KOKORO_SAMPLE_RATE) * KOKORO_TRAILING_SILENCE_MS) / 1000);
  const end = Math.min(audio.length, lastLoud + 1 + keep);
  return end >= audio.length ? audio : audio.subarray(0, end);
}

/** UI playback rate → calibrated synthesis speed, clamped to the supported UI range. */
export function calibratedKokoroSpeed(rate: number): number {
  const clamped = Math.min(KOKORO_MAX_UI_RATE, Math.max(KOKORO_MIN_UI_RATE, rate));
  return Math.round(clamped * KOKORO_SPEED_CALIBRATION * 100) / 100;
}

/** The voice used until the person picks another one. */
export const DEFAULT_KOKORO_VOICE = 'af_bella';
/** The picker entry for Android's own TextToSpeech: the default engine, no download needed. */
export const SYSTEM_VOICE_ID = 'system';

/** The voices the read-aloud picker offers, with the label a person reads. */
export const KOKORO_VOICE_OPTIONS = [{ id: 'af_bella', label: 'Bella' }] as const;

/**
 * Voice ids that older builds stored and no longer exist. Nicole was removed, so a saved
 * `af_nicole` (preferences, player state, a pipeline request) quietly becomes Bella.
 */
export const LEGACY_KOKORO_VOICES: Readonly<Record<string, string>> = {
  af_nicole: 'af_bella',
};

/** A stored voice id as this build knows it: legacy ids map to their replacement. */
export function normalizeKokoroVoiceId(voiceId: string): string {
  return LEGACY_KOKORO_VOICES[voiceId] ?? voiceId;
}

/** A voice's human name ("Bella"), a pack's model name ("Kokoro English (UK)"), or its id. */
export function voiceDisplayName(voiceId: string): string {
  const id = normalizeKokoroVoiceId(voiceId);
  if (id === SYSTEM_VOICE_ID) return 'Android (system)';
  const option = KOKORO_VOICE_OPTIONS.find(item => item.id === id);
  if (option) return option.label;
  return findVoiceModel(id)?.name ?? id;
}

/**
 * The speaker file a picker option stands for. Companion ids ARE voice keys (`af_bella`), but a
 * language pack id (`kokoro-en-us`) is not: passing it as a voice made the pipeline fall back to
 * whichever voice it found first, so Bella, Nicole and English (US) all sounded the same.
 */
const PACK_DEFAULT_VOICE: Record<string, string> = {
  'kokoro-en-us': 'af_heart',
};

/** Resolve a picker option to the explicit voice key synthesis will use. */
export function voiceKeyForOption(optionId: string): string {
  const id = normalizeKokoroVoiceId(optionId);
  return PACK_DEFAULT_VOICE[id] ?? id;
}

/**
 * The exact voice key to hand to `synthesize`: the option's own key when the pack has it, else
 * the first voice on the phone. Null when the pack has no voices at all.
 */
export function resolveKokoroVoiceKey(
  optionId: string,
  availableVoices: Record<string, string>,
): string | null {
  // A legacy id resolves to its replacement first, so af_nicole can never land on another voice.
  const requested = voiceKeyForOption(optionId);
  if (availableVoices[requested]) return requested;
  return Object.keys(availableVoices)[0] ?? null;
}

/**
 * The read-aloud voice picker's rows: the two companion voices first, then every other voice
 * already downloaded (each registry model is one language's set of voices).
 */
export function readAloudVoiceOptions(
  downloadedIds: readonly string[],
): Array<{ id: string; name: string; hint: string }> {
  const companion = KOKORO_VOICE_OPTIONS.map(option => ({
    id: option.id,
    name: option.label,
    hint: 'Companion voice',
  }));
  const registry = downloadedIds
    .filter(id => !KOKORO_VOICE_OPTIONS.some(option => option.id === id))
    .map(id => ({ id, name: findVoiceModel(id)?.name ?? id, hint: 'Downloaded voice' }));
  return [
    // Android's own engine first: it works immediately, offline, with no download.
    { id: SYSTEM_VOICE_ID, name: 'Android (system)', hint: 'Speaks immediately, no download' },
    ...companion,
    ...registry,
  ];
}

/**
 * Companion voices outside the ExecuTorch registry. Each entry is a 522240-byte `.bin`
 * (256 × 2040 floats) from the ONNX release, pinned by SHA-256 so a changed file is refused.
 * `asset` is the copy shipped inside the APK (Android assets), used before any network fetch.
 */
export const EXTRA_VOICES: Record<string, { url: string; sha256: string; asset: string }> = {
  af_bella: {
    url: 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/voices/af_bella.bin',
    sha256: 'f69d836209b78eb8c66e75e3cda491e26ea838a3674257e9d4e5703cbaf55c8b',
    asset: 'kokoro/af_bella.bin',
  },
};

/** A frame of lip-sync data: how open the mouth is while a voice speaks. */
export interface VisemeFrame {
  /** Root-mean-square amplitude of this slice of audio, 0..1. */
  rms: number;
  /** Mouth shape name: 'sil', 'narrow', 'mid', 'open'. */
  viseme: string;
  voice: string;
  speaking: boolean;
}

/** A word the voice is speaking now: its index in the spoken text and its character range. */
export interface WordBoundary {
  wordIndex: number;
  charStart: number;
  charEnd: number;
  /** The word itself, ready to display. */
  word: string;
  /** When the word starts, in seconds from the start of this utterance (model alignment). */
  startSec?: number;
  /** When the word ends, in seconds from the start of this utterance. */
  endSec?: number;
}

/** What the engine reports back; structurally the same as ttsService's TtsHandlers. */
export interface KokoroHandlers {
  onProgress: (fraction: number) => void;
  onDone: () => void;
  onError: (message: string) => void;
  /** The word being spoken now, when the model aligned the text to its audio. */
  onWord?: (word: WordBoundary) => void;
  /** Seconds of audio played so far, throttled to ~4 updates a second. */
  onTime?: (seconds: number) => void;
}

/** How often the player's elapsed time is updated: enough for a timer, cheap for the UI. */
export const KOKORO_TIME_UPDATE_MS = 250;

export interface KokoroPlayback {
  stop: () => void;
}

/** One word of the input, with the time it is spoken at (seconds from the first chunk). */
interface KokoroWord {
  text: string;
  offset: number;
  start: number;
  end: number;
}

/** One synthesized slice, as the ExecuTorch generator yields it. */
interface KokoroChunk {
  audio: Float32Array;
  sampleRate: number;
  duration: number;
  chunkIndex: number;
  totalChunks: number;
  words?: readonly KokoroWord[];
}

interface KokoroPipeline {
  synthesize: (
    text: string,
    options: { voice: string; speed?: number; maxChunkLength?: number },
  ) => AsyncGenerator<KokoroChunk>;
  synthesizeStop: () => void;
  dispose: () => void;
}

/** The registry config shape this file reads, once downloaded. */
interface KokoroModelFiles {
  modelPaths: { durationPredictor: string; synthesizer: string };
  phonemizer: Record<string, unknown>;
  voices: Record<string, string>;
}

interface KokoroRuntime {
  pipeline: KokoroPipeline | null;
  /** The voice the current pipeline was built for. */
  loadedVoice: string | null;
  audioContext: AudioContextType | null;
  source: AudioBufferSourceNode | null;
  currentVoice: string;
  visemeTimer: ReturnType<typeof setInterval> | null;
}

const runtime: KokoroRuntime = {
  pipeline: null,
  loadedVoice: null,
  audioContext: null,
  source: null,
  currentVoice: DEFAULT_KOKORO_VOICE,
  visemeTimer: null,
};

/** The utterance whose audio is currently streaming, so its prefetch can be dropped on a switch. */
let activePlayback: KokoroPlayback | null = null;

/** Where companion voices live, beside the ExecuTorch cache but owned by this app. */
const companionVoicesDir = (): string => `${RNFS.DocumentDirectoryPath}/kokoro-voices`;

let downloadPrompt: ((voiceId: string) => void) | null = null;
let initPromise: Promise<boolean> | null = null;
let lastInitError: string | null = null;
/** The exact registry asset `modelFiles` last found missing, so the notice can name it. */
let lastMissingModelAsset: string | null = null;
const visemeListeners = new Set<(frame: VisemeFrame) => void>();

/** Why the last Kokoro initialization failed, for the player bar to show instead of a robot voice. */
export function getLastKokoroError(): string | null {
  return lastInitError;
}

/**
 * Set a callback that offers the Kokoro download when weights are missing. The prompt must be
 * non-intrusive (a banner or a label), never a blocking modal: speech still works through the
 * native engine while it is shown.
 */
export function setKokoroDownloadPrompt(callback: ((voiceId: string) => void) | null): void {
  downloadPrompt = callback;
}

/** The voice synthesis would use now. */
export function getCurrentKokoroVoice(): string {
  return runtime.currentVoice;
}

/** Pick the voice for the next utterance; the pipeline rebuilds lazily if it lacks it. */
export function setKokoroVoice(voiceId: string): void {
  const next = normalizeKokoroVoiceId(voiceId);
  if (next !== runtime.currentVoice) {
    // Switching voice abandons the utterance of the old one, including any prefetched chunk.
    activePlayback?.stop();
  }
  runtime.currentVoice = next;
}

/** Subscribe to viseme frames; returns the unsubscribe function. */
export function addVisemeListener(listener: (frame: VisemeFrame) => void): () => void {
  visemeListeners.add(listener);
  return () => visemeListeners.delete(listener);
}

function emitViseme(frame: VisemeFrame): void {
  for (const listener of visemeListeners) listener(frame);
}

/** Mouth shape for an RMS amplitude: quiet → closed, loud → wide open. */
export function visemeForRms(rms: number): string {
  if (rms > 0.1) return 'open';
  if (rms > 0.05) return 'mid';
  if (rms > 0.01) return 'narrow';
  return 'sil';
}

/** Mouth openness 0..1 for a viseme name (the companion avatar's mapping). */
export function mouthOpenForViseme(viseme: string): number {
  switch (viseme) {
    case 'open':
      return 1;
    case 'mid':
      return 0.6;
    case 'narrow':
      return 0.25;
    default:
      return 0;
  }
}

/**
 * Split audio into ~30 Hz viseme samples: one RMS amplitude and mouth shape per
 * {@link VISEME_INTERVAL_MS} of sound. Pure, so the frame rate is testable without audio hardware.
 */
export function visemeSamplesFor(
  audio: Float32Array,
  sampleRate: number = KOKORO_SAMPLE_RATE,
  intervalMs: number = VISEME_INTERVAL_MS,
): Array<{ rms: number; viseme: string }> {
  const step = Math.max(1, Math.round((sampleRate * intervalMs) / 1000));
  const samples: Array<{ rms: number; viseme: string }> = [];
  for (let start = 0; start < audio.length; start += step) {
    const end = Math.min(start + step, audio.length);
    let sum = 0;
    for (let i = start; i < end; i++) sum += audio[i] * audio[i];
    const rms = Math.sqrt(sum / (end - start));
    samples.push({ rms, viseme: visemeForRms(rms) });
  }
  return samples;
}

/** How many viseme frames one second of audio produces (30 at the default interval). */
export function visemeFramesPerSecond(intervalMs: number = VISEME_INTERVAL_MS): number {
  return Math.round(1000 / intervalMs);
}

const basenameOf = (url: string): string => url.split('?')[0].split('/').pop() ?? '';

/**
 * djb2, mirrored from react-native-executorch's fetcher (`src/fetcher/fetcher.ts`). ExecuTorch
 * caches every remote asset as `${djb2(urlWithoutQuery)}_${basename}`, so a record's paths carry
 * a hash prefix and matching by bare basename finds nothing.
 */
const djb2 = (s: string): number => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (((h << 5) + h) ^ s.charCodeAt(i)) >>> 0;
  return h;
};

/** The exact file name ExecuTorch's fetcher gives a registry URL. */
export function kokoroCacheName(url: string): string {
  const urlWithoutQuery = url.split('?')[0];
  return `${djb2(urlWithoutQuery)}_${basenameOf(urlWithoutQuery)}`;
}

/**
 * Basenames of every file in the directories a download recorded. A record written by an older
 * build may list fewer paths than the registry now expects (a phonemizer asset added later);
 * the files themselves are still on disk, so the pack must not look incomplete.
 */
async function listRecordedDirectories(paths: readonly string[]): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const dirs = new Set(paths.map(path => path.slice(0, path.lastIndexOf('/'))).filter(Boolean));
  for (const dir of dirs) {
    try {
      for (const entry of await RNFS.readDir(dir)) {
        if (!entry.isFile() || names.has(entry.name)) continue;
        names.set(entry.name, entry.path);
      }
    } catch (error) {
      logger.log(`[Kokoro] could not list ${dir}:`, error);
    }
  }
  return names;
}

/** The Voice-tab model a read-aloud voice needs (companion voices need English US). */
export function registryModelIdForVoice(voiceId: string): string {
  return findVoiceModel(voiceId) ? voiceId : 'kokoro-en-us';
}

/**
 * The downloaded model files, mapped from the registry's URLs to the local paths the download
 * recorded. Null when the core models or the phonemizer assets are not on the phone.
 *
 * The registry entry follows the selected voice: a downloaded language pack
 * (`kokoro-es`…) uses that language's files, while the companion voices (`af_bella`,
 * `af_nicole`) use English (US). Reading EN_US for every voice was why a Spanish pick
 * could sound like an English speaker.
 */
async function modelFiles(voiceId: string = runtime.currentVoice): Promise<KokoroModelFiles | null> {
  lastMissingModelAsset = null;
  const registryId = registryModelIdForVoice(voiceId);
  const registry = voiceModelConfig(registryId);
  if (!registry) {
    lastMissingModelAsset = `${registryId} (its model entry)`;
    return null;
  }
  const downloaded = await downloadedVoiceModels();
  const record = downloaded[registryId];
  if (!record || record.paths.length === 0) {
    lastMissingModelAsset = `${registryId} (no downloaded files recorded)`;
    return null;
  }

  const byName = new Map<string, string>();
  for (const path of record.paths) byName.set(path.split('/').pop() ?? '', path);
  // Only read the pack directory when the record does not name a required file.
  let directory: Map<string, string> | null = null;
  /**
   * Resolve a registry URL to its file. The exact cached name wins silently. With no exact match,
   * one `_basename` match is a stale hash and is used with one warning; several are ambiguous and
   * treated as missing, with the directory listing logged so we never guess between versions.
   */
  const findLocal = async (url: string): Promise<string | undefined> => {
    const base = basenameOf(url);
    const exact = kokoroCacheName(url);
    const recorded = byName.get(exact);
    if (recorded) return recorded;

    directory ??= await listRecordedDirectories(record.paths);
    const exactInDir = directory.get(exact);
    if (exactInDir) return exactInDir;

    const suffixMatches = [...directory.entries()].filter(([name]) => name.endsWith(`_${base}`));
    if (suffixMatches.length === 1) {
      const [name, path] = suffixMatches[0];
      logger.warn(`[Kokoro] stale hash for ${base}: using ${name}`);
      return path;
    }
    const listing = [...directory.keys()];
    const detail = `${listing.length} file(s): ${listing.join(', ') || '(none)'}`;
    if (suffixMatches.length > 1) {
      logger.warn(`[Kokoro] ambiguous ${base}: ${suffixMatches.map(([name]) => name).join(', ')}; ${detail}`);
    } else {
      logger.warn(`[Kokoro] ${base} is not on disk; ${detail}`);
    }
    return undefined;
  };

  const modelPaths = registry.modelPaths as { durationPredictor?: string; synthesizer?: string } | undefined;
  const durationPredictorUrl = modelPaths?.durationPredictor ?? '';
  const durationPredictor = await findLocal(durationPredictorUrl);
  if (!durationPredictor) {
    lastMissingModelAsset = basenameOf(durationPredictorUrl) || 'duration predictor';
    return null;
  }
  const synthesizerUrl = modelPaths?.synthesizer ?? '';
  const synthesizer = await findLocal(synthesizerUrl);
  if (!synthesizer) {
    lastMissingModelAsset = basenameOf(synthesizerUrl) || 'synthesizer';
    return null;
  }

  const phonemizer: Record<string, unknown> = {};
  const registryPhonemizer = registry.phonemizer as Record<string, unknown> | undefined;
  for (const [key, value] of Object.entries(registryPhonemizer ?? {})) {
    if (typeof value === 'string' && /^https?:/i.test(value)) {
      const local = await findLocal(value);
      if (!local) {
        lastMissingModelAsset = basenameOf(value); // every phonemizer asset is required
        return null;
      }
      phonemizer[key] = local;
    } else {
      phonemizer[key] = value;
    }
  }

  const voices: Record<string, string> = {};
  const registryVoices = registry.voices as Record<string, string> | undefined;
  for (const [id, url] of Object.entries(registryVoices ?? {})) {
    const local = await findLocal(url);
    if (local) voices[id] = local;
  }
  for (const id of Object.keys(EXTRA_VOICES)) {
    const local = `${companionVoicesDir()}/${id}.bin`;
    if (await RNFS.exists(local)) voices[id] = local;
  }

  return { modelPaths: { durationPredictor, synthesizer }, phonemizer, voices };
}

/** The exact registry asset `modelFiles` last found missing, or null when nothing was missing. */
export function getLastMissingKokoroAsset(): string | null {
  return lastMissingModelAsset;
}

/**
 * Make sure a companion voice is on disk and matches its pinned hash. Registry voices are
 * handled by the normal Voice download, so this only concerns `af_bella`.
 *
 * The copy shipped in the APK is tried first (offline, no prompt); the network fetch is the last
 * resort. An existing file is never overwritten: a matching one is kept, a mismatching one is
 * reported and left alone (the pack's own voices still speak).
 */
export async function ensureKokoroVoice(
  voiceId: string,
  options?: { network?: boolean },
): Promise<boolean> {
  const id = normalizeKokoroVoiceId(voiceId);
  const extra = EXTRA_VOICES[id];
  if (!extra) return true;
  const dir = companionVoicesDir();
  const localPath = `${dir}/${id}.bin`;

  if (await RNFS.exists(localPath)) {
    const hash = (await RNFS.hash(localPath, 'sha256')).toLowerCase();
    if (hash === extra.sha256) return true;
    logger.warn(`[Kokoro] ${id} on disk does not match its pinned hash; keeping it untouched`);
    return false;
  }

  // 1. The pinned asset inside the APK: verified before it is copied, so it works offline.
  const bundledTemp = `${RNFS.CachesDirectoryPath}/${id}-bundled-${Date.now()}.bin`;
  try {
    await RNFS.copyFileAssets(extra.asset, bundledTemp);
    const hash = (await RNFS.hash(bundledTemp, 'sha256')).toLowerCase();
    if (hash !== extra.sha256) throw new Error('SHA-256 mismatch');
    await RNFS.mkdir(dir).catch(() => undefined);
    await RNFS.moveFile(bundledTemp, localPath);
    logger.log(`[Kokoro] ${id} copied from the app's bundled asset`);
    return true;
  } catch (error) {
    await RNFS.unlink(bundledTemp).catch(() => undefined);
    logger.log(`[Kokoro] no usable bundled ${id} asset:`, error);
  }

  // 2. Last resort: the published file, still checked against the same hash. A caller that
  // already has usable voices from the pack opts out, so playback never waits on a fetch.
  if (options?.network === false) return false;
  downloadPrompt?.(id);
  await RNFS.mkdir(dir).catch(() => undefined);
  const temp = `${RNFS.CachesDirectoryPath}/${id}-${Date.now()}.bin`;
  try {
    const { statusCode } = await RNFS.downloadFile({ fromUrl: extra.url, toFile: temp }).promise;
    if (statusCode !== 200) throw new Error(`download answered ${statusCode}`);
    const hash = (await RNFS.hash(temp, 'sha256')).toLowerCase();
    if (hash !== extra.sha256) throw new Error('SHA-256 mismatch');
    await RNFS.moveFile(temp, localPath);
    logger.log(`[Kokoro] ${id} is ready`);
    return true;
  } catch (error) {
    await RNFS.unlink(temp).catch(() => undefined);
    logger.warn(`[Kokoro] could not get ${id}:`, error);
    return false;
  }
}

/** True when the Kokoro weights for the selected voice are on the phone (offline-ready). */
export async function isKokoroAvailable(): Promise<boolean> {
  return (await modelFiles(runtime.currentVoice)) !== null;
}

/**
 * True only when the language pack itself is genuinely absent. Once its files are recorded on
 * disk, a missing companion `.bin` or a not-yet-settled phonemizer asset must not flash
 * "not downloaded" or start a second download: the pack's own voices can speak.
 */
export async function isKokoroVoiceMissing(voiceId: string = runtime.currentVoice): Promise<boolean> {
  const registryId = registryModelIdForVoice(normalizeKokoroVoiceId(voiceId));
  const downloaded = await downloadedVoiceModels();
  const record = downloaded[registryId];
  return !record || record.paths.length === 0;
}

/** Build (or rebuild) the pipeline for a voice; false when the files are not ready. */
async function loadPipeline(voiceId: string): Promise<boolean> {
  const requestedVoice = voiceKeyForOption(voiceId);
  if (runtime.pipeline && runtime.loadedVoice === requestedVoice) return true;
  // The companion voice never blocks playback: without it the pack's own voices still speak.
  // Only the offline bundled copy is tried here; the network fetch waits until nothing can speak.
  const companionReady = await ensureKokoroVoice(voiceId, { network: false });
  let files = await modelFiles(voiceId);
  if (!files) {
    const missing = getLastMissingKokoroAsset();
    lastInitError = missing
      ? `The Kokoro voice file ${missing} is missing. Open Models → Voice to download it.`
      : 'The Kokoro voice is not downloaded. Open Models → Voice to download it.';
    return false;
  }
  let usableVoice = resolveKokoroVoiceKey(voiceId, files.voices);
  // Last resort: fetch the requested companion voice only because nothing else can speak.
  if (
    !usableVoice &&
    EXTRA_VOICES[voiceKeyForOption(voiceId)] &&
    (await ensureKokoroVoice(voiceId, { network: true }))
  ) {
    files = (await modelFiles(voiceId)) ?? files;
    usableVoice = resolveKokoroVoiceKey(voiceId, files.voices);
  }
  if (!companionReady && usableVoice) {
    logger.warn(`[Kokoro] ${voiceDisplayName(voiceId)} is unavailable; using a voice from the downloaded pack`);
  }
  // The pack is installed: speak with any downloaded voice rather than abandoning Kokoro for
  // Android's own TTS. The selected option's own key is preferred; otherwise the first on the phone.
  if (!usableVoice) {
    lastInitError = 'No Kokoro voice is on the phone. Open Models → Voice to download one.';
    return false;
  }
  if (usableVoice !== requestedVoice) {
    logger.warn(`[Kokoro] ${voiceId} is not on the phone; speaking with ${usableVoice}`);
  }
  // The person's choice is never rewritten: the pipeline records which key it loaded, and
  // synthesis reads that, so picking another option always rebuilds with its own embedding.

  // A voice switch may have fired a release that is still closing the old audio output; wait for
  // it so the new pipeline gets a live context instead of racing the close.
  if (disposing) await disposing;

  runtime.pipeline?.dispose();
  runtime.pipeline = null;
  runtime.loadedVoice = null;

  // Warn on tight RAM, but never block the person's explicit Kokoro choice or swap engines.
  checkRam();

  const { createKokoroTextToSpeech } = await import('react-native-executorch');
  const config = { name: 'kokoro' as const, ...files };
  runtime.pipeline = (await createKokoroTextToSpeech(
    config as unknown as Parameters<typeof createKokoroTextToSpeech>[0],
  )) as unknown as KokoroPipeline;
  runtime.loadedVoice = usableVoice;
  logger.log('[Kokoro] engine ready with voices:', Object.keys(files.voices).join(', '));
  return true;
}

/**
 * Initialize the engine for a voice (default: the current one). Returns false when the weights
 * or that voice are not available; the caller then surfaces the reason, never another voice.
 */
export function initializeKokoroEngine(voiceId: string = runtime.currentVoice): Promise<boolean> {
  if (initPromise) return initPromise;
  initPromise = loadPipeline(voiceId)
    .then(ready => {
      if (ready) lastInitError = null;
      return ready;
    })
    .catch(error => {
      logger.warn('[Kokoro] initialization failed:', error);
      lastInitError = error instanceof Error ? error.message : 'The Kokoro engine could not start.';
      return false;
    })
    .finally(() => {
      initPromise = null;
    });
  return initPromise;
}

function stopVisemeTimer(): void {
  if (runtime.visemeTimer) {
    clearInterval(runtime.visemeTimer);
    runtime.visemeTimer = null;
  }
}

/** Emit one viseme frame per 33 ms of the chunk being played. */
function startVisemeTimer(audio: Float32Array, sampleRate: number): void {
  stopVisemeTimer();
  const samples = visemeSamplesFor(audio, sampleRate);
  let index = 0;
  runtime.visemeTimer = setInterval(() => {
    if (index >= samples.length) {
      stopVisemeTimer();
      emitViseme({ rms: 0, viseme: 'sil', voice: runtime.currentVoice, speaking: false });
      return;
    }
    const sample = samples[index++];
    emitViseme({ ...sample, voice: runtime.currentVoice, speaking: true });
  }, VISEME_INTERVAL_MS);
}

/** Stop the source and release its 24 kHz buffer: nothing keeps the PCM alive after a stop. */
function releaseSource(source: AudioBufferSourceNode): void {
  try {
    source.stop();
  } catch {
    // already stopped
  }
  source.onEnded = null;
  source.buffer = null;
  try {
    source.disconnect();
  } catch {
    // already disconnected
  }
}

function stopPlayback(): void {
  stopVisemeTimer();
  if (runtime.source) {
    const source = runtime.source;
    runtime.source = null;
    releaseSource(source);
  }
}

/**
 * The AudioContext for playback. Resumed on every use (Android suspends it when the app
 * backgrounds), and recreated when the old one was closed.
 */
async function audioContext(): Promise<AudioContextType | null> {
  const existing = runtime.audioContext;
  if (existing && existing.state !== 'closed') {
    try {
      await existing.resume();
    } catch (error) {
      logger.warn('[Kokoro] could not resume the audio output:', error);
    }
    return existing;
  }
  runtime.audioContext = null;
  try {
    const { AudioContext } = await import('react-native-audio-api');
    const context = new AudioContext({ sampleRate: KOKORO_SAMPLE_RATE });
    await context.resume();
    runtime.audioContext = context;
    return context;
  } catch (error) {
    logger.warn('[Kokoro] no audio output:', error);
    return null;
  }
}

/**
 * Play one chunk and resolve when it ends (or after its duration, if `onEnded` never fires).
 * While it plays, the words the model aligned to this chunk are reported at their own times.
 *
 * Throws when there is nothing to play (no audio output, or an empty chunk): the caller turns
 * that into one `onError`, so the player never shows a pause icon over a silent 0:00 timer.
 */
export async function playKokoroChunk(options: {
  audio: Float32Array;
  sampleRate: number;
  words: readonly KokoroWord[];
  secondsBeforeChunk: number;
  /**
   * Seconds before this chunk on the pipeline's UNTRIMMED timeline. Word offsets are stamped by
   * the pipeline against the untrimmed chunk durations, while playback and progress run on the
   * trimmed audio — comparing word offsets against the trimmed clock made every chunk boundary
   * fire words late by the trimmed pause, cumulatively. Defaults to secondsBeforeChunk.
   */
  wordClockOffset?: number;
  firstWordIndex: number;
  onWord?: (word: WordBoundary) => void;
  onTime?: (seconds: number) => void;
}): Promise<void> {
  const { audio, sampleRate, words, secondsBeforeChunk, wordClockOffset = secondsBeforeChunk, firstWordIndex, onWord, onTime } = options;
  if (audio.length === 0) throw new Error('Kokoro produced an empty audio chunk');
  const context = await audioContext();
  if (!context || context.state === 'closed') {
    throw new Error('Kokoro could not open the audio output');
  }
  const buffer = context.createBuffer(1, audio.length, sampleRate);
  buffer.copyToChannel(audio, 0);
  startVisemeTimer(audio, sampleRate);

  const durationSec = audio.length / sampleRate;
  const startedAtAudio = context.currentTime;
  const startedAtWall = Date.now();
  /**
   * Seconds into this chunk. The audio clock is authoritative (it keeps time even when the
   * main thread stalls); the wall clock only covers a context whose clock is not advancing.
   */
  const withinChunkNow = (): number => {
    const audioElapsed = context.currentTime - startedAtAudio;
    const wallElapsed = (Date.now() - startedAtWall) / 1000;
    return audioElapsed > 0 ? audioElapsed : wallElapsed;
  };
  const elapsedNow = (): number => secondsBeforeChunk + withinChunkNow();
  const wordElapsedNow = (): number => wordClockOffset + withinChunkNow();

  let nextWord = 0;
  // One timer drives the word highlight and the progress line: playback/progress read the trimmed
  // clock, words read the pipeline's untrimmed timeline so trimmed trailing pauses never delay them.
  let lastTimeReport = Number.NEGATIVE_INFINITY;
  const chunkTimer =
    onWord || onTime
      ? setInterval(() => {
          const elapsed = elapsedNow();
          if (onTime && (elapsed - lastTimeReport) * 1000 >= KOKORO_TIME_UPDATE_MS) {
            lastTimeReport = elapsed;
            onTime(elapsed);
          }
          if (!onWord) return;
          const wordElapsed = wordElapsedNow();
          while (nextWord < words.length && words[nextWord].end <= wordElapsed) {
            const word = words[nextWord];
            onWord({
              wordIndex: firstWordIndex + nextWord,
              charStart: word.offset,
              charEnd: word.offset + word.text.length,
              word: word.text,
              startSec: Math.max(0, wordElapsed - Math.max(0, word.end - word.start)),
              endSec: wordElapsed,
            });
            nextWord += 1;
          }
        }, 100)
      : null;

  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  runtime.source = source;
  try {
    await new Promise<void>((resolve, reject) => {
      const fallback = setTimeout(() => resolve(), durationSec * 1000 + 250);
      source.onEnded = () => {
        clearTimeout(fallback);
        resolve();
      };
      try {
        source.start();
      } catch (error) {
        clearTimeout(fallback);
        reject(error);
      }
    });
    onTime?.(secondsBeforeChunk + durationSec);
  } finally {
    if (chunkTimer) clearInterval(chunkTimer);
    stopVisemeTimer();
    if (runtime.source === source) runtime.source = null;
    source.onEnded = null;
    source.buffer = null;
    try {
      source.disconnect();
    } catch {
      // already disconnected
    }
  }
}

/**
 * How many chunks kokoroSpeak may hold ahead of the one playing: the next synthesized chunk
 * plus the one after it being synthesized. Bounded so a long reply never fills memory.
 */
const CHUNK_PREFETCH_LIMIT = 2;

/**
 * Speak text through Kokoro. The returned handle stops synthesis and playback; errors come back
 * through `handlers.onError` so the caller can decide whether to retry with another engine.
 *
 * Chunks stream from one `synthesize()` generator: a producer pulls the next chunk while the
 * current one plays (one `next()` in flight at a time, at most {@link CHUNK_PREFETCH_LIMIT}
 * buffered), empty chunks are skipped, and a stop drops whatever was prefetched.
 */
export function kokoroSpeak(
  text: string,
  handlers: KokoroHandlers,
  options?: { speed?: number },
): KokoroPlayback {
  const normalized = normalizeTtsText(text);
  const voice = runtime.currentVoice;
  const rate = options?.speed && options.speed > 0 ? options.speed : 1;
  // UI 1x → 0.75 synthesis speed (calibrated so 1x sounds relaxed, not rushed).
  const speed = calibratedKokoroSpeed(rate);
  let stopped = false;
  let wakeProducer: (() => void) | null = null;
  let wakeConsumer: (() => void) | null = null;

  const wakeAll = (): void => {
    const producer = wakeProducer;
    wakeProducer = null;
    const consumer = wakeConsumer;
    wakeConsumer = null;
    producer?.();
    consumer?.();
  };

  const playback: KokoroPlayback = {
    stop: () => {
      if (stopped) return;
      stopped = true;
      wakeAll();
      try {
        runtime.pipeline?.synthesizeStop();
      } catch {
        // nothing in flight
      }
      if (activePlayback === playback) activePlayback = null;
      stopPlayback();
    },
  };
  activePlayback = playback;

  const run = async (): Promise<void> => {
    try {
      const ready = await initializeKokoroEngine(voice);
      if (stopped) return;
      if (!ready || !runtime.pipeline) {
        handlers.onError('Kokoro is not available');
        return;
      }
      const pipeline = runtime.pipeline;
      type ReadyChunk = { chunk: KokoroChunk; rawDuration: number };
      const queue: ReadyChunk[] = [];
      let streamDone = false;
      let streamError: unknown = null;

      const notifyConsumer = (): void => {
        const wake = wakeConsumer;
        wakeConsumer = null;
        wake?.();
      };

      // Producer: pulls the next chunk strictly one at a time (two synthesize() runs never
      // overlap) and keeps at most CHUNK_PREFETCH_LIMIT chunks ready for playback. Uses
      // `for await` rather than `[Symbol.asyncIterator]()`: Hermes (RN 0.83) has no
      // Symbol.asyncIterator, and Babel's helper falls back to the generator's '@@asyncIterator'.
      void (async () => {
        try {
          const stream = pipeline.synthesize(normalized, {
            // The key the pipeline actually loaded for this option, never a model pack id.
            voice: runtime.loadedVoice ?? voiceKeyForOption(voice),
            speed,
            maxChunkLength: KOKORO_MAX_CHUNK_LENGTH,
          });
          for await (const chunk of stream) {
            if (stopped) return;
            // An empty/silent chunk cannot play (playKokoroChunk throws) and must not end the
            // utterance while later chunks still carry speech: skip it and pull the next one.
            if (chunk && chunk.audio && chunk.audio.length > 0) {
              const sampleRate = chunk.sampleRate || KOKORO_SAMPLE_RATE;
              // The pipeline stamped this chunk's word offsets against its untrimmed
              // duration; keep it so the word clock stays on the pipeline's timeline.
              const rawDuration = chunk.duration || chunk.audio.length / sampleRate;
              // Trim only the chunk's trailing punctuation pause down to a short breath gap.
              const audio = trimTrailingSilence(chunk.audio, sampleRate);
              const playChunk = audio === chunk.audio
                ? chunk
                : { ...chunk, audio, duration: audio.length / sampleRate };
              queue.push({ chunk: playChunk, rawDuration });
              notifyConsumer();
            }
            // Wait for a free slot before the loop asks the generator for the next chunk, so a
            // full queue never leaves an extra chunk synthesizing ahead of playback.
            while (queue.length >= CHUNK_PREFETCH_LIMIT && !stopped) {
              await new Promise<void>(resolve => {
                wakeProducer = resolve;
              });
            }
            if (stopped) return;
          }
        } catch (error) {
          streamError = error;
        } finally {
          streamDone = true;
          notifyConsumer();
        }
      })();

      let progress = 0;
      let secondsBeforeChunk = 0;
      let wordClockOffset = 0;
      let wordIndex = 0;
      while (!stopped && !streamError) {
        if (queue.length === 0) {
          if (streamDone) break;
          await new Promise<void>(resolve => {
            wakeConsumer = resolve;
          });
          continue;
        }
        const nextReady = queue.shift();
        if (!nextReady || stopped) break;
        // A slot is free now: the next chunk synthesizes while this one plays.
        const producer = wakeProducer;
        wakeProducer = null;
        producer?.();
        const chunk = nextReady.chunk;
        progress = chunk.totalChunks > 0 ? (chunk.chunkIndex + 1) / chunk.totalChunks : 1;
        handlers.onProgress(Math.min(1, progress));
        const words = chunk.words ?? [];
        await playKokoroChunk({
          audio: chunk.audio,
          sampleRate: chunk.sampleRate || KOKORO_SAMPLE_RATE,
          words,
          secondsBeforeChunk,
          wordClockOffset,
          firstWordIndex: wordIndex,
          onWord: handlers.onWord,
          onTime: handlers.onTime,
        });
        if (stopped) return;
        secondsBeforeChunk += chunk.duration || chunk.audio.length / (chunk.sampleRate || KOKORO_SAMPLE_RATE);
        wordClockOffset += nextReady.rawDuration;
        wordIndex += words.length;
      }
      if (stopped) return;
      if (streamError) throw streamError;
      handlers.onDone();
    } catch (error) {
      if (!stopped) {
        stopped = true;
        wakeAll();
        try {
          runtime.pipeline?.synthesizeStop();
        } catch {
          // nothing in flight
        }
        // Defence in depth: an error path must never leave an audio source running. `stopped` is
        // already true here, so playback.stop() would return early — release the source directly.
        stopPlayback();
        logger.warn('[Kokoro] synthesis failed:', error);
        handlers.onError(error instanceof Error ? error.message : 'Kokoro synthesis failed');
      }
    } finally {
      if (activePlayback === playback) activePlayback = null;
    }
  };
  run().catch(error => logger.warn('[Kokoro] unexpected failure:', error));

  return playback;
}

/** A disposal still in flight; a new pipeline waits for it so a fresh context is never dropped. */
let disposing: Promise<void> | null = null;

/** Free RAM below this (GB) is tight for Kokoro; the person is warned but playback still tries. */
export const KOKORO_MIN_FREE_RAM_GB = 1;

/** Test/app seam: read free RAM without importing the whole hardware service into the TTS graph. */
let availableMemoryGB: (() => number) | null = null;
let ramWarning: string | null = null;

export function setAvailableMemoryProbe(probe: (() => number) | null): void {
  availableMemoryGB = probe;
}

/** The warning from the last load when free RAM was tight, or null. */
export function getKokoroRamWarning(): string | null {
  return ramWarning;
}

/** Warn (never block, never swap engines) when the phone is short on free RAM. */
function checkRam(): void {
  ramWarning = null;
  const free = availableMemoryGB?.();
  if (free === undefined || free === null || !Number.isFinite(free) || free >= KOKORO_MIN_FREE_RAM_GB) return;
  ramWarning =
    `Low memory: ${free.toFixed(1)} GB free. Kokoro needs about ${KOKORO_MIN_FREE_RAM_GB} GB; ` +
    'close another model if playback stutters.';
  logger.warn(`[Kokoro] ${ramWarning}`);
}

/** Release the pipeline and audio output (tests, or when the app frees memory). */
export async function disposeKokoroEngine(): Promise<void> {
  // Join an in-flight release instead of starting a second one: a caller that awaits this
  // (a model load) must wait for the REAL audio-context close, not an immediately-resolved copy.
  if (disposing) return disposing;
  const work = (async (): Promise<void> => {
    activePlayback?.stop();
    stopPlayback();
    runtime.pipeline?.dispose();
    runtime.pipeline = null;
    runtime.loadedVoice = null;
    // Take the context out of the runtime BEFORE closing it: a context created while the old
    // close is pending must not be overwritten with null when the close resolves.
    const context = runtime.audioContext;
    runtime.audioContext = null;
    if (context) await context.close().catch(() => undefined);
  })();
  const pending = work.finally(() => {
    if (disposing === pending) disposing = null;
  });
  disposing = pending;
  return pending;
}
