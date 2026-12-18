/**
 * The person's read-aloud choices, kept on the phone.
 *
 * Which voice speaks, whether the word being spoken is highlighted (and in which color), and
 * whether the one-time first-tap question was already answered. One cached object is read
 * synchronously by the player and the chat, and every change writes through to storage.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import logger from '../utils/logger';
import { normalizeKokoroVoiceId, SYSTEM_VOICE_ID } from './kokoroTts';

const STORAGE_KEY = 'tts-preferences';

/**
 * Where the read-aloud controller lives on screen:
 * - `bottom-pill`: docked just above the composer (default),
 * - `top-bar`: below the chat header,
 * - `button-only`: no bar; the message's own speaker button toggles it,
 * - `floating`: a compact pill the person can drag anywhere in the chat.
 */
export type TtsControllerStyle = 'bottom-pill' | 'top-bar' | 'button-only' | 'floating';

export interface TtsPreferences {
  /** The active read-aloud choice: `system` (Android's own TTS) or a Kokoro voice id. */
  voice: string;
  /** 0 until the one-time `af_bella` → `system` upgrade ran; then 1, so it never runs again. */
  voiceMigration: number;
  /** Show the word being spoken highlighted inside the message. */
  wordHighlight: boolean;
  /** Highlight color; null means "match the UI" (the theme's accent). */
  highlightColor: string | null;
  /** The one-time question has been shown; never ask again. */
  askedHighlight: boolean;
  /** Playback speed (0.75 / 1 / 1.25 / 1.5 / 2). */
  speed: number;
  /** Where the read-aloud controller is shown. */
  controllerStyle: TtsControllerStyle;
  /** Last drag position of the floating pill, in screen points; null = its default corner. */
  floatingPosition: { x: number; y: number } | null;
}

export const DEFAULT_TTS_PREFERENCES: TtsPreferences = {
  // Android's own engine is the default: read aloud works immediately, offline, no download.
  voice: SYSTEM_VOICE_ID,
  voiceMigration: 1,
  wordHighlight: false,
  highlightColor: null,
  askedHighlight: false,
  speed: 1,
  controllerStyle: 'bottom-pill',
  floatingPosition: null,
};

/** The controller styles in the order the picker shows them, with their label. */
export const TTS_CONTROLLER_STYLES: ReadonlyArray<{ id: TtsControllerStyle; label: string }> = [
  { id: 'bottom-pill', label: 'Bottom pill' },
  { id: 'top-bar', label: 'Top bar' },
  { id: 'button-only', label: 'Play button only' },
  { id: 'floating', label: 'Floating pill' },
];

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
      .then(async raw => {
        const stored = raw ? (JSON.parse(raw) as Partial<TtsPreferences>) : {};
        cached = { ...DEFAULT_TTS_PREFERENCES, ...stored, ...pendingPatch };
        const storedVoice = stored.voice;
        // A voice saved by an older build (Nicole) migrates to its replacement on read.
        cached = { ...cached, voice: normalizeKokoroVoiceId(cached.voice) };
        // One-time upgrade: an install that had Kokoro's Bella saved moves to Android's own TTS.
        // The flag makes it one-time: picking Bella afterwards persists as Bella.
        const needsMigration =
          storedVoice !== undefined &&
          (stored.voiceMigration ?? 0) < 1 &&
          pendingPatch.voice === undefined;
        if (needsMigration) {
          if (storedVoice === 'af_bella') cached = { ...cached, voice: SYSTEM_VOICE_ID };
          cached = { ...cached, voiceMigration: 1 };
        }
        if ((storedVoice !== undefined && storedVoice !== cached.voice) || needsMigration) {
          await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(cached));
        }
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
  // A removed voice can never be written back, even if an old caller still names it.
  const next = patch.voice === undefined ? patch : { ...patch, voice: normalizeKokoroVoiceId(patch.voice) };
  if (!loaded) pendingPatch = { ...pendingPatch, ...next };
  cached = { ...cached, ...next };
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
