/**
 * Speaking a message aloud.
 *
 * Android's own TextToSpeech is the default engine: it works immediately, offline, with no
 * download. Kokoro is used only when the person explicitly selects a Kokoro voice, and an
 * offline voice pack can register itself. A failed Kokoro selection surfaces one error and
 * stays stopped; it never swaps to Android behind the person's pick.
 *
 * `ttsEngine()` stays synchronous on purpose: the player can hand it an already registered engine
 * (an offline voice pack, or a test fake) without waiting a microtask. Preparing the neural engine
 * is the separate async step `prepareKokoroEngine()`, which registers Kokoro only when it loaded;
 * when it did not, the player surfaces the reason instead of speaking with another voice.
 */
import { NativeEventEmitter, NativeModules } from 'react-native';
import logger from '../utils/logger';
import { normalizeTtsText } from '../utils/ttsTextNormalizer';
import { getCurrentKokoroVoice, initializeKokoroEngine, isKokoroAvailable, kokoroSpeak } from './kokoroTts';
import type { WordBoundary } from './kokoroTts';

export type { WordBoundary } from './kokoroTts';

export interface TtsHandlers {
  /** How much of the text has been spoken, 0..1. */
  onProgress: (fraction: number) => void;
  onDone: () => void;
  onError: (message: string) => void;
  /** The word being spoken now, for live highlighting (optional). */
  onWord?: (word: WordBoundary) => void;
  /** Seconds spoken so far in this utterance, throttled by the engine (optional). */
  onTime?: (seconds: number) => void;
}

/** What an engine can do beyond stopping: feature-detected, never required. */
export interface TtsPlayback {
  stop: () => void;
  /** Jump within the current utterance, when the engine can do it without restarting. */
  seekBy?: (deltaSeconds: number) => void;
  /** Change playback speed live, when the engine supports it. */
  setSpeed?: (speed: number) => void;
}

export interface TtsSpeakOptions {
  /** Playback speed; engines that cannot change it ignore the option. */
  speed?: number;
}

export interface TtsEngine {
  speak: (text: string, handlers: TtsHandlers, options?: TtsSpeakOptions) => TtsPlayback;
}

type BdTtsNative = {
  speak: (text: string, rate: number) => Promise<boolean>;
  stop: () => Promise<boolean>;
  isSpeaking: () => Promise<boolean>;
};

const native: BdTtsNative | undefined = NativeModules.BdTts;

/**
 * The word around a character range reported by the platform TTS: the range is expanded to
 * whole-word edges and the word's ordinal is counted in the text before it.
 */
export function wordBoundaryAt(text: string, charStart: number, charEnd: number): WordBoundary {
  const safeStart = Math.max(0, Math.min(text.length, charStart));
  const safeEnd = Math.max(safeStart, Math.min(text.length, charEnd || safeStart));
  let start = safeStart;
  let end = safeEnd;
  while (start > 0 && !/\s/.test(text[start - 1])) start -= 1;
  while (end < text.length && !/\s/.test(text[end])) end += 1;
  const wordIndex = (text.slice(0, start).match(/\S+/g) ?? []).length;
  return { wordIndex, charStart: start, charEnd: end, word: text.slice(start, end) };
}

/** Android's own TextToSpeech, through the native module. Null where it is not installed. */
export function systemTtsEngine(): TtsEngine | null {
  if (!native) return null;
  const emitter = new NativeEventEmitter(NativeModules.BdTts as never);
  return {
    speak(text, handlers, options) {
      const normalized = normalizeTtsText(text);
      const total = Math.max(1, normalized.length);
      const rate = Math.max(0.5, options?.speed ?? 1);
      const startedAt = Date.now();
      // Rough speaking pace at rate 1, only used to turn a character range into seconds.
      const expectedSec = total / (14 * rate);
      let lastSec = 0;
      /**
       * Elapsed seconds for a reported character range. The range is the truth; the wall clock may
       * lead it by at most a quarter second so the timer still moves between sparse events. It never
       * goes backwards, never passes the utterance length, and a new utterance starts from zero.
       */
      const reportTime = (charEnd: number) => {
        if (!handlers.onTime) return;
        const byRange = (Math.min(total, Math.max(0, charEnd)) / total) * expectedSec;
        const byClock = Math.min(expectedSec, (Date.now() - startedAt) / 1000);
        const seconds = Math.min(expectedSec, Math.max(lastSec, byRange, Math.min(byClock, byRange + 0.25)));
        if (seconds <= lastSec) return;
        lastSec = seconds;
        handlers.onTime(seconds);
      };
      const subscriptions = [
        emitter.addListener('BdTtsProgress', (event?: { start?: number; end?: number }) => {
          const end = event?.end ?? 0;
          handlers.onProgress(Math.min(1, Math.max(0, end / total)));
          reportTime(end);
          if (handlers.onWord) {
            try {
              handlers.onWord(wordBoundaryAt(normalized, event?.start ?? 0, end));
            } catch (error) {
              logger.warn('[TTS] word boundary failed:', error);
            }
          }
        }),
        emitter.addListener('BdTtsDone', () => {
          cleanup();
          reportTime(total);
          handlers.onDone();
        }),
        emitter.addListener('BdTtsError', () => {
          cleanup();
          handlers.onError('The voice could not speak this message.');
        }),
      ];
      const cleanup = () => subscriptions.forEach(subscription => subscription.remove());
      native.speak(normalized, rate).catch((error: Error) => {
        cleanup();
        handlers.onError(error?.message || 'Text to speech failed.');
      });
      return {
        stop: () => {
          cleanup();
          native.stop().catch((error: Error) => logger.warn('[TTS] stop failed:', error?.message));
        },
      };
    },
  };
}

/** Kokoro, wearing the same shape as any other engine. */
const kokoroEngine: TtsEngine = {
  speak: (text, handlers, options) => kokoroSpeak(text, handlers, options),
};

let activeEngine: TtsEngine | null | undefined = systemTtsEngine();
/** Someone other than the default registered an engine (an offline voice pack, or a test fake). */
let externallyRegistered = false;
/** Test seam (like resetTtsPreferencesForTests): never set in production. */
let kokoroPrepareOverride: (() => Promise<boolean>) | null = null;

/** Test seam: replace Kokoro preparation; null restores the real path. */
export function setKokoroPrepareForTests(prepare: (() => Promise<boolean>) | null): void {
  kokoroPrepareOverride = prepare;
}

/**
 * The engine that speaks a message: by default Android's own TextToSpeech (when the phone has
 * it), Kokoro once it loaded, or an offline voice pack registered from outside.
 */
export function ttsEngine(): TtsEngine | null {
  return activeEngine ?? null;
}

/** Go back to Android's own engine (the default) after a Kokoro voice was selected. */
export function selectSystemEngine(): void {
  activeEngine = systemTtsEngine();
  externallyRegistered = false;
}

/** Use `engine` for read aloud (null: go back to Android's own engine). Packs register their own. */
export function registerTtsEngine(engine: TtsEngine | null): void {
  activeEngine = engine ?? systemTtsEngine();
  externallyRegistered = engine !== null;
}

/** True when an engine was registered from outside, so Kokoro must not replace it. */
export function hasExternallyRegisteredEngine(): boolean {
  return externallyRegistered;
}

/**
 * Load the Kokoro engine for the current voice and, when it is ready, make it the read-aloud
 * engine. Returns false when the weights or voice are missing: there is no native fallback, so
 * the caller shows the reason (or offers the download) instead. Safe to call repeatedly: a
 * successful load is remembered.
 */
export async function prepareKokoroEngine(): Promise<boolean> {
  if (kokoroPrepareOverride) return kokoroPrepareOverride();
  if (activeEngine === kokoroEngine) return true;
  const ready = await initializeKokoroEngine(getCurrentKokoroVoice());
  if (!ready) return false;
  activeEngine = kokoroEngine;
  logger.log('[TTS] using the Kokoro neural voice');
  return true;
}

/** True when the Kokoro weights are on the phone (whether or not the engine was loaded yet). */
export async function isKokoroEngineAvailable(): Promise<boolean> {
  return isKokoroAvailable();
}
