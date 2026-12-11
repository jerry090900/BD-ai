/**
 * The voice (text-to-speech) models this build offers in Models → Voice.
 *
 * Voice playback itself is Pro; core owns only the catalog and the download, so the tab lists real
 * models with their files and a person can fetch one on the phone. The engine and its files come
 * from ExecuTorch's own registry (react-native-executorch), which is the runtime that loads them:
 * no URL is copied here, so a dependency update moves the download with it.
 *
 * The registry is imported lazily, in the two places that need it (a download and its sizes). Listing
 * the tab must stay a plain data read: it runs at app start and in tests, where pulling the native
 * ExecuTorch module in would be a boot cost for a screen that may never open.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import RNFS from 'react-native-fs';
import { Platform } from 'react-native';
import logger from '../utils/logger';

export interface VoiceModelEntry {
  id: string;
  name: string;
  language: string;
  description: string;
}

/** One entry per Kokoro language the registry ships. The ids are this app's, stable across releases. */
export const VOICE_MODELS: VoiceModelEntry[] = [
  {
    id: 'kokoro-en-us',
    name: 'Kokoro English (US)',
    language: 'English (US)',
    description: 'Warm American English voices. The default choice for spoken replies.',
  },
  {
    id: 'kokoro-en-gb',
    name: 'Kokoro English (UK)',
    language: 'English (UK)',
    description: 'British English voices, for a UK accent.',
  },
  {
    id: 'kokoro-es',
    name: 'Kokoro Spanish',
    language: 'Spanish',
    description: 'Spanish voices, read from text on the phone.',
  },
  {
    id: 'kokoro-fr',
    name: 'Kokoro French',
    language: 'French',
    description: 'A French voice, read from text on the phone.',
  },
  {
    id: 'kokoro-it',
    name: 'Kokoro Italian',
    language: 'Italian',
    description: 'Italian voices, read from text on the phone.',
  },
  {
    id: 'kokoro-pt',
    name: 'Kokoro Portuguese',
    language: 'Portuguese',
    description: 'Portuguese voices, read from text on the phone.',
  },
  {
    id: 'kokoro-hi',
    name: 'Kokoro Hindi',
    language: 'Hindi',
    description: 'Hindi voices, read from text on the phone.',
  },
  {
    id: 'kokoro-pl',
    name: 'Kokoro Polish',
    language: 'Polish',
    description: 'A Polish voice, read from text on the phone.',
  },
  {
    id: 'kokoro-de',
    name: 'Kokoro German',
    language: 'German',
    description: 'A German voice, read from text on the phone.',
  },
  {
    id: 'kokoro-zh',
    name: 'Kokoro Chinese',
    language: 'Chinese',
    description: 'Chinese voices, read from text on the phone.',
  },
];

export function findVoiceModel(id: string): VoiceModelEntry | undefined {
  return VOICE_MODELS.find(model => model.id === id);
}

/** The registry key for each of this app's voice ids. */
const KOKORO_KEYS: Record<string, string> = {
  'kokoro-en-us': 'EN_US',
  'kokoro-en-gb': 'EN_GB',
  'kokoro-es': 'ES',
  'kokoro-fr': 'FR',
  'kokoro-it': 'IT',
  'kokoro-pt': 'PT',
  'kokoro-hi': 'HI',
  'kokoro-pl': 'PL',
  'kokoro-de': 'DE',
  'kokoro-zh': 'ZH',
};

/**
 * The ExecuTorch model config for a voice id, for this platform's backend. Pro's audio bridge picks
 * the same backend (Core ML on iOS, XNNPACK elsewhere), so the files a download puts on disk are the
 * ones the engine will read. Undefined for an unknown id or a registry that no longer ships it.
 */
export function voiceModelConfig(id: string): Record<string, unknown> | undefined {
  const key = KOKORO_KEYS[id];
  if (!key) return undefined;
  try {
    const { models } = require('react-native-executorch') as typeof import('react-native-executorch');
    const registry = (models.textToSpeech.KOKORO as unknown as Record<string, Record<string, unknown>>)[key];
    if (!registry) return undefined;
    const backend = registry[Platform.OS === 'ios' ? 'COREML_FP32' : 'XNNPACK_FP32'] ?? registry.DEFAULT;
    return (backend ?? undefined) as Record<string, unknown> | undefined;
  } catch (error) {
    logger.log('[Voice] the ExecuTorch registry is unavailable:', error);
    return undefined;
  }
}

/** Every http(s) URL a model config points at — its weights, voices and phonemizer files. */
export function voiceModelUrls(config: unknown): string[] {
  const urls = new Set<string>();
  const walk = (value: unknown): void => {
    if (typeof value === 'string') {
      if (/^https?:\/\//i.test(value)) urls.add(value);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(walk);
      return;
    }
    if (value && typeof value === 'object') {
      Object.values(value as Record<string, unknown>).forEach(walk);
    }
  };
  walk(config);
  return [...urls];
}

/** How long a size lookup may take before it is given up on (a download never waits for it). */
const SIZE_TIMEOUT_MS = 6000;
const sizeCache = new Map<string, number>();

async function headBytes(url: string): Promise<number> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SIZE_TIMEOUT_MS);
  try {
    const response = await fetch(url, { method: 'HEAD', signal: controller.signal });
    // Hugging Face answers an LFS object with a redirect to a CDN; only this header describes the
    // file on every hop (a redirect's content-length describes the redirect body).
    const linked = response.headers.get('x-linked-size');
    if (linked && Number(linked) > 0) return Number(linked);
    const length = response.headers.get('content-length');
    return length ? Number(length) : 0;
  } catch {
    return 0;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The bytes a voice model downloads, from the servers' own lengths. 0 when a length cannot be
 * established — a size is a nicety, never a reason to refuse the download.
 */
export async function voiceModelSizeBytes(id: string): Promise<number> {
  const cached = sizeCache.get(id);
  if (cached !== undefined) return cached;
  const config = voiceModelConfig(id);
  if (!config) return 0;
  const urls = voiceModelUrls(config);
  if (urls.length === 0) return 0;
  const sizes = await Promise.all(urls.map(headBytes));
  const total = sizes.reduce((sum, size) => sum + size, 0);
  if (total > 0) sizeCache.set(id, total);
  return total;
}

/** Where a voice model's files went, so it can be listed as downloaded and deleted again. */
export interface DownloadedVoiceModel {
  id: string;
  /** Absolute local paths, in the ExecuTorch cache. */
  paths: string[];
  sizeBytes: number;
  downloadedAt: string;
}

const STORAGE_KEY = 'voice-models-downloaded';
let records: Record<string, DownloadedVoiceModel> | null = null;
let loading: Promise<Record<string, DownloadedVoiceModel>> | null = null;

async function readRecords(): Promise<Record<string, DownloadedVoiceModel>> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, DownloadedVoiceModel>) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (error) {
    logger.log('[Voice] could not read the downloaded voice models:', error);
    return {};
  }
}

async function writeRecords(next: Record<string, DownloadedVoiceModel>): Promise<void> {
  records = next;
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (error) {
    logger.log('[Voice] could not save the downloaded voice models:', error);
  }
}

/** The downloaded voice models, with any whose files have gone dropped from the record. */
export async function downloadedVoiceModels(): Promise<Record<string, DownloadedVoiceModel>> {
  if (records) return records;
  if (!loading) {
    loading = (async () => {
      const stored = await readRecords();
      const alive: Record<string, DownloadedVoiceModel> = {};
      for (const [id, record] of Object.entries(stored)) {
        const present = record.paths.length > 0 && (await Promise.all(record.paths.map(path => RNFS.exists(path)))).every(Boolean);
        if (present) alive[id] = record;
      }
      if (Object.keys(alive).length !== Object.keys(stored).length) await writeRecords(alive);
      else records = alive;
      return alive;
    })().finally(() => {
      loading = null;
    });
  }
  return loading;
}

/** Remember a finished download, so the Voice tab and the Download Manager list it. */
export async function recordVoiceDownload(id: string, paths: string[], sizeBytes: number): Promise<void> {
  const stored = await downloadedVoiceModels();
  await writeRecords({
    ...stored,
    [id]: { id, paths, sizeBytes, downloadedAt: new Date().toISOString() },
  });
}

/**
 * Forget a voice model and delete the files this app downloaded for it.
 *
 * The duration predictor and synthesizer are the same files for every language, so a path whose file
 * name another voice also uses is left on disk: removing English must never break Spanish.
 */
export async function forgetVoiceDownload(id: string): Promise<void> {
  const stored = await downloadedVoiceModels();
  const record = stored[id];
  if (!record) return;
  const shared = new Set<string>();
  const remember = (reference: string) => {
    const name = reference.split('?')[0].split('/').pop();
    if (name) shared.add(name);
  };
  for (const other of VOICE_MODELS) {
    if (other.id === id) continue;
    const config = voiceModelConfig(other.id);
    if (config) voiceModelUrls(config).forEach(remember);
  }
  for (const other of Object.values(stored)) {
    if (other.id !== id) other.paths.forEach(remember);
  }
  for (const path of record.paths) {
    const name = path.split('/').pop();
    if (name && shared.has(name)) continue;
    await RNFS.unlink(path).catch(() => undefined);
  }
  const next = { ...stored };
  delete next[id];
  await writeRecords(next);
}

/** The local paths in a downloaded config (every URL replaced by the file it was saved as). */
export function localPathsIn(config: unknown): string[] {
  const paths = new Set<string>();
  const walk = (value: unknown): void => {
    if (typeof value === 'string') {
      if (/^https?:\/\//i.test(value)) return;
      if (value.startsWith('/') || value.startsWith('file://')) paths.add(value.replace(/^file:\/\//, ''));
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(walk);
      return;
    }
    if (value && typeof value === 'object') {
      Object.values(value as Record<string, unknown>).forEach(walk);
    }
  };
  walk(config);
  return [...paths];
}
