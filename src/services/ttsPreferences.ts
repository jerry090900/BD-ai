/**
 * The person's read-aloud choices, kept on the phone.
 *
 * Which voice speaks, whether the word being spoken is highlighted (and in which color), and
 * whether the one-time first-tap question was already answered. One cached object is read
 * synchronously by the player and the chat, and every change writes through to storage.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import logger from '../utils/logger';

const STORAGE_KEY = 'tts-preferences';

export interface TtsPreferences {
  /** The active Kokoro voice id (e.g. 'af_bella'). */
  voice: string;
  /** Show the word being spoken highlighted inside the message. */
  wordHighlight: boolean;
  /** Highlight color; null means "match the UI" (the theme's accent). */
  highlightColor: string | null;
  /** The one-time question has been shown; never ask again. */
  askedHighlight: boolean;
}

export const DEFAULT_TTS_PREFERENCES: TtsPreferences = {
  voice: 'af_bella',
  wordHighlight: false,
  highlightColor: null,
  askedHighlight: false,
};

let cached: TtsPreferences = { ...DEFAULT_TTS_PREFERENCES };
let loaded = false;
let loading: Promise<TtsPreferences> | null = null;
/** Choices saved before the stored ones finished loading: they win over what was on disk. */
let pendingPatch: Partial<TtsPreferences> = {};

/** The choices as they are now (defaults until the stored ones have loaded). */
export function getTtsPreferences(): TtsPreferences {
  return cached;
}

/** True once the stored choices were read (or failed to read). */
export function ttsPreferencesLoaded(): boolean {
  return loaded;
}

/** Read the stored choices once; later calls share the same promise. */
export function loadTtsPreferences(): Promise<TtsPreferences> {
  if (loaded) return Promise.resolve(cached);
  if (!loading) {
    loading = AsyncStorage.getItem(STORAGE_KEY)
      .then(raw => {
        const stored = raw ? (JSON.parse(raw) as Partial<TtsPreferences>) : {};
        cached = { ...DEFAULT_TTS_PREFERENCES, ...stored, ...pendingPatch };
        return cached;
      })
      .catch(error => {
        logger.warn('[TTS] could not read the saved voice choices:', error);
        return cached;
      })
      .finally(() => {
        loaded = true;
        loading = null;
      });
  }
  return loading;
}

/** Change some choices, keep them in the cache, and write them through to storage. */
export async function saveTtsPreferences(patch: Partial<TtsPreferences>): Promise<TtsPreferences> {
  if (!loaded) pendingPatch = { ...pendingPatch, ...patch };
  cached = { ...cached, ...patch };
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(cached));
  } catch (error) {
    logger.warn('[TTS] could not save the voice choices:', error);
  }
  return cached;
}

/** Test seam: forget the cache so a test starts from defaults. */
export function resetTtsPreferencesForTests(): void {
  cached = { ...DEFAULT_TTS_PREFERENCES };
  loaded = false;
  loading = null;
  pendingPatch = {};
}
