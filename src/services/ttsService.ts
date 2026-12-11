/**
 * Speaking a message aloud.
 *
 * ONE engine speaks read-aloud: a registered voice pack when the offline audio layer
 * has one, else Android's own TextToSpeech through the small native module. The
 * player (stores/ttsPlayerStore) owns the bar's state; this file only turns text
 * into speech and reports progress back as a fraction of the text.
 */
import { NativeEventEmitter, NativeModules } from 'react-native';
import logger from '../utils/logger';
import { normalizeTtsText } from '../utils/ttsTextNormalizer';

export interface TtsHandlers {
  /** How much of the text has been spoken, 0..1. */
  onProgress: (fraction: number) => void;
  onDone: () => void;
  onError: (message: string) => void;
}

export interface TtsPlayback {
  stop: () => void;
}

export interface TtsEngine {
  speak: (text: string, handlers: TtsHandlers) => TtsPlayback;
}

type BdTtsNative = {
  speak: (text: string, rate: number) => Promise<boolean>;
  stop: () => Promise<boolean>;
  isSpeaking: () => Promise<boolean>;
};

const native: BdTtsNative | undefined = NativeModules.BdTts;

/** Android's own TextToSpeech, through the native module. Null where it is not installed. */
function systemTtsEngine(): TtsEngine | null {
  if (!native) return null;
  const emitter = new NativeEventEmitter(NativeModules.BdTts as never);
  return {
    speak(text, handlers) {
      const total = Math.max(1, text.length);
      const subscriptions = [
        emitter.addListener('BdTtsProgress', (event?: { start?: number; end?: number }) =>
          handlers.onProgress(Math.min(1, Math.max(0, (event?.end ?? 0) / total)))),
        emitter.addListener('BdTtsDone', () => {
          cleanup();
          handlers.onDone();
        }),
        emitter.addListener('BdTtsError', () => {
          cleanup();
          handlers.onError('The voice could not speak this message.');
        }),
      ];
      const cleanup = () => subscriptions.forEach(subscription => subscription.remove());
      const normalized = normalizeTtsText(text);
      native.speak(normalized, 1).catch((error: Error) => {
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

let activeEngine: TtsEngine | null | undefined;

/** The engine that speaks a message: a registered voice pack, else Android's own. */
export function ttsEngine(): TtsEngine | null {
  if (activeEngine === undefined) activeEngine = systemTtsEngine();
  return activeEngine;
}

/** Use `engine` for read aloud (null: none). The offline voice-pack layer registers its own. */
export function registerTtsEngine(engine: TtsEngine | null): void {
  activeEngine = engine;
}
