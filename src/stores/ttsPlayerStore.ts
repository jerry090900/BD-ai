/**
 * The read-aloud player's state: what the floating bar at the top of the chat shows.
 *
 * ONE playback at a time. Playing, pausing and resuming is the store's job because the engine has
 * no pause of its own: pause stops the utterance and remembers how far it got, resume speaks the
 * rest from there. The bar only renders this.
 *
 * Kokoro is the only voice for read aloud. Android's own robotic TextToSpeech is never a silent
 * fallback: when the Kokoro weights or the selected voice are missing the store starts their
 * download and says so in the bar; when the engine fails to initialize the reason is shown in the
 * bar. An offline voice pack (or a test fake) registered from outside is used as is.
 *
 * The person's choices (voice, word highlighting) live in services/ttsPreferences and are
 * mirrored here so every component reacts to them.
 */
import { create } from 'zustand';
import {
  hasExternallyRegisteredEngine,
  prepareKokoroEngine,
  selectSystemEngine,
  ttsEngine,
  type TtsPlayback,
  type WordBoundary,
} from '../services/ttsService';
import {
  addVisemeListener,
  calibratedKokoroSpeed,
  disposeKokoroEngine,
  getKokoroRamWarning,
  getLastKokoroError,
  isKokoroVoiceMissing,
  normalizeKokoroVoiceId,
  registryModelIdForVoice,
  setKokoroDownloadPrompt,
  setKokoroVoice,
  SYSTEM_VOICE_ID,
  voiceDisplayName,
  type VisemeFrame,
} from '../services/kokoroTts';
import {
  getTtsPreferences,
  loadTtsPreferences,
  saveTtsPreferences,
  type TtsControllerStyle,
} from '../services/ttsPreferences';
import { spokenWordRange, type CharRange } from '../utils/spokenWordRange';
import {
  charOffsetAtTime,
  normalizeSpeed,
  pushTimelineWord,
  resolveSeek,
  type TimelineWord,
} from '../utils/ttsTimeline';
import logger from '../utils/logger';

/**
 * The read-aloud player's state: what the floating bar at the top of the chat shows.
 *
 * ONE playback at a time. Playing, pausing and resuming is the store's job because the engine has
 * no pause of its own: pause stops the utterance and remembers how far it got, resume speaks the
 * rest from there. The bar only renders this.
 */
interface TtsPlayerState {
  visible: boolean;
  messageId: string | null;
  text: string;
  /** The engine is starting / synthesizing: the bar shows its spinner. */
  loading: boolean;
  speaking: boolean;
  paused: boolean;
  /** 0..1 of the whole message. */
  progress: number;
  /** Seconds spoken so far in the message (survives seek, pause and speed changes). */
  elapsedSec: number;
  /** Playback speed: 0.75 / 1 / 1.25 / 1.5 / 2. */
  speed: number;
  /** Where the controller is shown (persisted). */
  controllerStyle: TtsControllerStyle;
  /** The voice read-aloud uses now. */
  voice: string;
  /** The latest lip-sync frame, for the companion avatar. */
  visemeFrame: VisemeFrame | null;
  /** The word being spoken now, for live highlighting. */
  spokenWord: WordBoundary | null;
  /** Where the spoken word sits in the message text as displayed (raw Markdown). */
  spokenRange: CharRange | null;
  /** Highlight the spoken word in the message. */
  wordHighlight: boolean;
  /** Highlight color; null = match the UI (the theme accent). */
  highlightColor: string | null;
  /** A short line while a missing voice downloads, else null. */
  downloadNotice: string | null;
  /** A non-blocking warning (tight RAM), else null. */
  ramNotice: string | null;
  /** Why read aloud could not speak (a native engine error), else null. */
  errorNotice: string | null;
  start: (messageId: string, text: string) => void;
  /** Play when paused or stopped, pause while speaking. */
  toggle: () => void;
  close: () => void;
  /** Jump by ±15 s (or any delta) through the message; clamped to what was spoken. */
  seekBy: (deltaSeconds: number) => void;
  /** Change playback speed, restarting from the same place when speaking (persisted). */
  setSpeed: (speed: number) => void;
  /** Pick where the controller is shown (persisted). */
  setControllerStyle: (style: TtsControllerStyle) => void;
  /** Pick the voice for the next utterance (persisted). */
  setVoice: (voiceId: string) => void;
  /** Turn spoken-word highlighting on or off (persisted). */
  setWordHighlight: (enabled: boolean, color?: string | null) => void;
}

let playback: TtsPlayback | null = null;

/** Rough speaking rate, only used to move the progress line before the first timed word. */
const ESTIMATED_CHARS_PER_SECOND = 15;

/**
 * The progress line for a clock time: the furthest of the engine's own progress, the timeline's
 * character position and a rough speaking rate (which covers the first chunk). Never backwards.
 */
function progressAtTime(
  timeSec: number,
  state: { progress: number; text: string; speed?: number },
  timeline: TimelineWord[],
): number {
  const messageLength = Math.max(1, state.text.length);
  const timelineChars =
    timeline.length > 0 ? charOffsetAtTime(timeline, timeSec) / messageLength : 0;
  // The rough estimate follows the real synthesis speed (calibrated UI rate), so the line does
  // not run ahead of the voice at 1x.
  const charsPerSecond =
    ESTIMATED_CHARS_PER_SECOND * calibratedKokoroSpeed(state.speed ?? 1);
  const estimatedSec = messageLength / charsPerSecond;
  const byClock = Math.min(0.99, timeSec / Math.max(1, estimatedSec));
  return Math.min(0.99, Math.max(state.progress, timelineChars, byClock));
}

/** The fields a finished or failed utterance clears, shared by onDone and onError. */
const SETTLED_PLAYER_STATE = {
  loading: false,
  speaking: false,
  paused: false,
  downloadNotice: null,
  ramNotice: null,
  spokenWord: null,
  spokenRange: null,
};

/** The player's idle state; the persisted choices are layered on when the store is created. */
const IDLE_PLAYER_STATE = {
  visible: false,
  messageId: null,
  text: '',
  loading: false,
  speaking: false,
  paused: false,
  progress: 0,
  elapsedSec: 0,
  visemeFrame: null,
  spokenWord: null,
  spokenRange: null,
  downloadNotice: null,
  ramNotice: null,
  errorNotice: null,
};

export const useTtsPlayerStore = create<TtsPlayerState>()((set, get) => {
  /** Where the next spoken word is searched from in the raw message text. */
  let rawCursor = 0;
  /** Live subscription to the voice-model download, while the bar shows its progress. */
  let stopDownloadWatch: (() => void) | null = null;
  /**
   * Bounded char↔time points for the message being read. Kept across a seek restart (the new
   * utterance appends to it), pruned to a few thousand words, and cleared when the message changes.
   */
  let timeline: TimelineWord[] = [];
  /** Message time at which the current utterance started (0 for a fresh message, the seek target after a jump). */
  let utteranceStartSec = 0;
  /** The furthest time the engine has reported: the upper bound for a forward seek. */
  let lastKnownSec = 0;
  /** Where a seek made while paused left off, resumed by the next play. */
  let pendingOffset: number | null = null;

  const stopPlayback = () => {
    playback?.stop();
    playback = null;
  };

  /**
   * Free the neural pipeline (hundreds of MB) when nothing needs it any more: on stop/unload,
   * on a voice switch, and when the message finishes. The next speak rebuilds it lazily.
   */
  const releaseKokoro = (): void => {
    disposeKokoroEngine().catch(error => logger.warn('[TTS] releasing the neural voice failed:', error));
  };

  /** The character the player is at now, from the timeline when it knows, else from progress. */
  const currentOffset = (): number => {
    const state = get();
    if (pendingOffset !== null) return pendingOffset;
    if (timeline.length > 0) return charOffsetAtTime(timeline, state.elapsedSec);
    return Math.floor(state.progress * state.text.length);
  };

  /** Follow the Kokoro voice download so the bar shows real progress, not a frozen line. */
  const watchKokoroDownload = async (modelId: string): Promise<void> => {
    stopDownloadWatch?.();
    const { modelDownloadService } = await import('../services/modelDownloadService');
    const update = async (): Promise<void> => {
      const rows = await modelDownloadService.list();
      const row = rows.find(item => item.id === `tts:${modelId}`);
      if (!row) return;
      if (row.status === 'downloading' || row.status === 'queued') {
        set({ downloadNotice: `Downloading Kokoro voice… ${Math.round(row.progress * 100)}%` });
        return;
      }
      if (row.status === 'completed') {
        set({ downloadNotice: 'Kokoro voice ready. Tap play to read aloud.' });
      } else if (row.status === 'error') {
        set({
          downloadNotice: null,
          errorNotice: row.error ?? 'The Kokoro voice download failed. Open Models → Voice to retry.',
        });
      } else {
        return;
      }
      stopDownloadWatch?.();
      stopDownloadWatch = null;
    };
    stopDownloadWatch = modelDownloadService.subscribe(() => {
      update().catch(error => logger.warn('[TTS] download progress failed:', error));
    });
    await update();
  };

  // The engine's viseme frames drive the bar's lip-sync state (the companion subscribes too).
  addVisemeListener(frame => set({ visemeFrame: frame }));

  // A missing voice downloads in the background; this is the non-intrusive notice for it.
  setKokoroDownloadPrompt(voiceId =>
    set({ downloadNotice: `Downloading ${voiceDisplayName(voiceId)} voice…` }),
  );

  // Read the stored choices once; the defaults hold until they arrive.
  loadTtsPreferences().then(preferences => {
    const voice = normalizeKokoroVoiceId(preferences.voice);
    if (!get().visible) setKokoroVoice(voice);
    set({
      ...(get().visible ? {} : { voice }),
      wordHighlight: preferences.wordHighlight,
      highlightColor: preferences.highlightColor,
      speed: normalizeSpeed(preferences.speed),
      controllerStyle: preferences.controllerStyle,
    });
  });

  /**
   * Speak the message from a character offset. `startSec` is the message time that offset
   * corresponds to (a seek target); the engine reports times relative to this utterance, so the
   * store adds it back to keep one absolute clock for the timer, progress line and highlight.
   */
  const speakFrom = (offset: number, options?: { startSec?: number }) => {
    const { text } = get();
    const rest = text.slice(offset);
    const engine = ttsEngine();
    utteranceStartSec = options?.startSec ?? get().elapsedSec;
    if (!engine || !rest.trim()) {
      // Nothing left to say (or no engine): the bar settles at the end.
      set({
        loading: false,
        speaking: false,
        paused: false,
        elapsedSec: utteranceStartSec,
        ...(offset > 0 ? { progress: 1 } : {}),
      });
      return;
    }
    rawCursor = offset;
    pendingOffset = null;
    setKokoroVoice(get().voice);
    set({
      loading: true,
      speaking: true,
      paused: false,
      elapsedSec: utteranceStartSec,
      spokenWord: null,
      spokenRange: null,
      errorNotice: null,
    });
    const total = Math.max(1, text.length);
    playback = engine.speak(
      rest,
      {
        onProgress: fraction =>
          set({
            loading: false,
            downloadNotice: null,
            progress: Math.min(1, (offset + fraction * rest.length) / total),
          }),
        onWord: word => {
          const range = spokenWordRange(text, word.word, rawCursor);
          if (range) rawCursor = range.end;
          // Only timed words enter the timeline: an engine that reports words without times
          // would fill it with zeros and make every forward seek a no-op. Those keep the
          // progress-based fallback instead.
          if (word.endSec === undefined) {
            set({ spokenWord: word, spokenRange: range });
            return;
          }
          // The timeline only moves forward: a word that resolved before the seek offset is
          // ignored rather than dragging the mapping backwards.
          const charStart = Math.max(offset, range?.start ?? offset);
          const timeSec = utteranceStartSec + word.endSec;
          pushTimelineWord(timeline, { charStart, timeSec });
          lastKnownSec = Math.max(lastKnownSec, timeSec);
          // A word report is also a time report: keep the one clock at least at the word's end.
          set({ spokenWord: word, spokenRange: range, elapsedSec: Math.max(get().elapsedSec, timeSec) });
        },
        onTime: seconds => {
          const timeSec = utteranceStartSec + seconds;
          lastKnownSec = Math.max(lastKnownSec, timeSec);
          // The timer AND the progress line read this one clock: between chunk reports the bar
          // used to sit at 0% while the voice played. Progress never goes backwards.
          set(state => ({
            elapsedSec: timeSec,
            progress: progressAtTime(timeSec, state, timeline),
          }));
        },
        onDone: () => {
          playback = null;
          set(state => ({
            ...SETTLED_PLAYER_STATE,
            progress: 1,
            elapsedSec: Math.max(lastKnownSec, state.elapsedSec),
            visemeFrame: { rms: 0, viseme: 'sil', voice: get().voice, speaking: false },
          }));
          releaseKokoro();
        },
        onError: message => {
          playback = null;
          set({
            ...SETTLED_PLAYER_STATE,
            errorNotice: message || 'The voice could not read this message.',
            visemeFrame: null,
          });
          releaseKokoro();
        },
      },
      { speed: get().speed },
    );
  };

  /**
   * Kokoro could not be prepared. Start the missing download instead of speaking with the
   * robotic system voice, or surface the engine's own reason when the files are present.
   */
  const handleKokoroUnavailable = async (): Promise<void> => {
    // Only a confirmed missing file justifies the download notice: a voice already on disk
    // must show the engine's real reason instead of flashing "not downloaded yet".
    const missing = await isKokoroVoiceMissing(get().voice);
    if (missing) {
      const modelId = registryModelIdForVoice(get().voice);
      set({
        loading: false,
        speaking: false,
        downloadNotice: 'Kokoro voice is not downloaded yet. Downloading it now…',
        // One clear reason beside the download progress: the pick failed, it did not swap.
        errorNotice: 'The Kokoro voice is not downloaded. Open Models → Voice to download it.',
      });
      try {
        // Lazy: the download service pulls native modules this store does not need at rest.
        const { modelDownloadService } = await import('../services/modelDownloadService');
        await modelDownloadService.start({ modelType: 'tts', modelId });
        await watchKokoroDownload(modelId);
      } catch (error) {
        logger.warn('[TTS] could not start the Kokoro model download:', error);
        set({
          downloadNotice: null,
          errorNotice: 'The Kokoro voice is not downloaded. Open Models → Voice to download it.',
        });
      }
      return;
    }
    set({
      loading: false,
      speaking: false,
      errorNotice: getLastKokoroError() ?? 'The Kokoro voice engine could not start.',
    });
  };

  return {
    ...IDLE_PLAYER_STATE,
    speed: normalizeSpeed(getTtsPreferences().speed),
    controllerStyle: getTtsPreferences().controllerStyle,
    voice: normalizeKokoroVoiceId(getTtsPreferences().voice),
    wordHighlight: getTtsPreferences().wordHighlight,
    highlightColor: getTtsPreferences().highlightColor,
    start: (messageId, text) => {
      stopPlayback();
      // A new message is a new timeline: old word times would map to the wrong characters.
      timeline = [];
      utteranceStartSec = 0;
      lastKnownSec = 0;
      pendingOffset = null;
      set({
        visible: true,
        messageId,
        text,
        progress: 0,
        elapsedSec: 0,
        loading: true,
        spokenWord: null,
        spokenRange: null,
        downloadNotice: null,
        ramNotice: null,
        errorNotice: null,
      });
      if (hasExternallyRegisteredEngine()) {
        speakFrom(0);
        return;
      }
      if (get().voice === SYSTEM_VOICE_ID) {
        // Android's own engine is the default: no pack, no download, no neural load.
        selectSystemEngine();
        speakFrom(0);
        return;
      }
      prepareKokoroEngine()
        .then(ready => {
          if (ready) {
            // A tight-RAM warning is shown, but playback still proceeds.
            set({ ramNotice: getKokoroRamWarning() });
            speakFrom(0);
            return;
          }
          return handleKokoroUnavailable();
        })
        .catch(error => {
          logger.warn('[TTS] preparing the neural voice failed:', error);
          return handleKokoroUnavailable();
        });
    },
    toggle: () => {
      const state = get();
      if (!state.visible) return;
      if (state.speaking) {
        const offset = currentOffset();
        stopPlayback();
        pendingOffset = offset;
        set({ speaking: false, paused: true, loading: false, spokenWord: null, spokenRange: null });
        return;
      }
      // A failed start has nothing to resume: try the engine again from the top.
      if (state.errorNotice || state.downloadNotice) {
        get().start(state.messageId ?? '', state.text);
        return;
      }
      // Resume where it stopped (or where a paused seek left it): the engine speaks the rest.
      speakFrom(currentOffset(), { startSec: state.elapsedSec });
    },
    close: () => {
      stopPlayback();
      releaseKokoro();
      stopDownloadWatch?.();
      stopDownloadWatch = null;
      timeline = [];
      utteranceStartSec = 0;
      lastKnownSec = 0;
      pendingOffset = null;
      set({
        visible: false,
        messageId: null,
        text: '',
        loading: false,
        speaking: false,
        paused: false,
        progress: 0,
        elapsedSec: 0,
        downloadNotice: null,
        errorNotice: null,
        spokenWord: null,
        spokenRange: null,
        visemeFrame: null,
      });
    },
    seekBy: (deltaSeconds: number) => {
      const state = get();
      if (!state.visible || !state.text) return;
      const { targetSec: target, charOffset: offset } = resolveSeek({
        elapsedSec: state.elapsedSec,
        progress: state.progress,
        textLength: state.text.length,
        deltaSec: deltaSeconds,
        timeline,
        lastKnownSec,
      });
      if (state.paused || !state.speaking) {
        // Stay paused: the timer and highlight move, the voice resumes on the next play.
        pendingOffset = offset;
        rawCursor = offset;
        set({
          elapsedSec: target,
          progress: Math.min(1, offset / Math.max(1, state.text.length)),
          spokenWord: null,
          spokenRange: null,
        });
        return;
      }
      stopPlayback();
      speakFrom(offset, { startSec: target });
    },
    setSpeed: (speed: number) => {
      const next = normalizeSpeed(speed);
      const state = get();
      if (state.speed === next) return;
      set({ speed: next });
      saveTtsPreferences({ speed: next }).catch(() => undefined);
      if (!state.visible || (!state.speaking && !state.paused)) return;
      const offset = currentOffset();
      const target = state.elapsedSec;
      if (state.paused) {
        pendingOffset = offset;
        return;
      }
      stopPlayback();
      speakFrom(offset, { startSec: target });
    },
    setControllerStyle: (style: TtsControllerStyle) => {
      set({ controllerStyle: style });
      saveTtsPreferences({ controllerStyle: style }).catch(() => undefined);
    },
    setVoice: (voiceId: string) => {
      // The player and the saved choice both hold the migrated id, never a removed voice.
      const voice = normalizeKokoroVoiceId(voiceId);
      const changed = voice !== get().voice;
      setKokoroVoice(voice);
      set({ voice, downloadNotice: null, errorNotice: null });
      saveTtsPreferences({ voice }).catch(() => undefined);
      // A different voice means a different pipeline: free the old one before the next speak.
      if (changed) releaseKokoro();
    },
    setWordHighlight: (enabled: boolean, color?: string | null) => {
      const highlightColor = color === undefined ? get().highlightColor : color;
      set({ wordHighlight: enabled, highlightColor });
      saveTtsPreferences({ wordHighlight: enabled, highlightColor }).catch(() => undefined);
    },
  };
});
