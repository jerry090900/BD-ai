/**
 * Release the voice pipeline before a heavy local model is loaded.
 *
 * Kokoro holds hundreds of MB (weights, audio context) while idle. Loading a GGUF next to it on
 * an 8 GB phone is what turns a slow load into a kill, so the pipeline is disposed first.
 * Playback is stopped through the player's own `close()` (which keeps the 24 kHz `onEnded`
 * buffer release intact), and the wait is bounded: a stuck audio close must never hang the load.
 */
import { useTtsPlayerStore } from '../stores/ttsPlayerStore';
import { disposeKokoroEngine } from './kokoroTts';
import logger from '../utils/logger';

/** Long enough for a real audio-context close, short enough not to delay a load noticeably. */
const RELEASE_TIMEOUT_MS = 1500;

export async function releaseVoicePipelineForModelLoad(): Promise<void> {
  try {
    const player = useTtsPlayerStore.getState();
    // Only touch playback when it is actually in use: closing an idle bar would hide it.
    // This stops read-aloud on ANY engine on purpose: a model load is heavy, and leaving a
    // voice running next to it is what gets the app killed on an 8 GB phone.
    if (player.speaking || player.paused) player.close();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        disposeKokoroEngine(),
        new Promise<void>(resolve => { timer = setTimeout(resolve, RELEASE_TIMEOUT_MS); }),
      ]);
    } finally {
      // A dispose that wins must not leave a live timer behind (it keeps Jest/node awake).
      if (timer) clearTimeout(timer);
    }
  } catch (error) {
    // Best effort only: a voice fault must never stop a model from loading.
    logger.warn('[LLM] releasing the voice pipeline before load failed:', error);
  }
}
