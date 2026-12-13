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
  ttsEngine,
  type TtsPlayback,
  type WordBoundary,
} from '../services/ttsService';
import {
  addVisemeListener,
  getLastKokoroError,
  isKokoroAvailable,
  registryModelIdForVoice,
  setKokoroDownloadPrompt,
  setKokoroVoice,
  voiceDisplayName,
  type VisemeFrame,
} from '../services/kokoroTts';
import {
  getTtsPreferences,
  loadTtsPreferences,
  saveTtsPreferences,
} from '../services/ttsPreferences';
import { spokenWordRange, type CharRange } from '../utils/spokenWordRange';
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
  /** Why read aloud could not speak (a native engine error), else null. */
  errorNotice: string | null;
  start: (messageId: string, text: string) => void;
  /** Play when paused or stopped, pause while speaking. */
  toggle: () => void;
  close: () => void;
  /** Pick the voice for the next utterance (persisted). */
  setVoice: (voiceId: string) => void;
  /** Turn spoken-word highlighting on or off (persisted). */
  setWordHighlight: (enabled: boolean, color?: string | null) => void;
}

let playback: TtsPlayback | null = null;

export const useTtsPlayerStore = create<TtsPlayerState>()((set, get) => {
  /** Where the next spoken word is searched from in the raw message text. */
  let rawCursor = 0;
  /** Live subscription to the voice-model download, while the bar shows its progress. */
  let stopDownloadWatch: (() => void) | null = null;

  const stopPlayback = () => {
    playback?.stop();
    playback = null;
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
    if (!get().visible) setKokoroVoice(preferences.voice);
    set({
      ...(get().visible ? {} : { voice: preferences.voice }),
      wordHighlight: preferences.wordHighlight,
      highlightColor: preferences.highlightColor,
    });
  });

  const speakFrom = (offset: number) => {
    const { text } = get();
    const rest = text.slice(offset);
    const engine = ttsEngine();
    if (!engine || !rest.trim()) {
      // Nothing left to say (or no engine): the bar settles at the end.
      set({ loading: false, speaking: false, paused: false, ...(offset > 0 ? { progress: 1 } : {}) });
      return;
    }
    rawCursor = offset;
    setKokoroVoice(get().voice);
    set({ loading: true, speaking: true, paused: false, spokenWord: null, spokenRange: null, errorNotice: null });
    const total = Math.max(1, text.length);
    playback = engine.speak(rest, {
      onProgress: fraction =>
        set({
          loading: false,
          downloadNotice: null,
          progress: Math.min(1, (offset + fraction * rest.length) / total),
        }),
      onWord: word => {
        const range = spokenWordRange(text, word.word, rawCursor);
        if (range) rawCursor = range.end;
        set({ spokenWord: word, spokenRange: range });
      },
      onDone: () => {
        playback = null;
        set({
          loading: false,
          speaking: false,
          paused: false,
          progress: 1,
          downloadNotice: null,
          spokenWord: null,
          spokenRange: null,
          visemeFrame: { rms: 0, viseme: 'sil', voice: get().voice, speaking: false },
        });
      },
      onError: message => {
        playback = null;
        set({
          loading: false,
          speaking: false,
          paused: false,
          downloadNotice: null,
          spokenWord: null,
          spokenRange: null,
          errorNotice: message || 'The voice could not read this message.',
          visemeFrame: null,
        });
      },
    });
  };

  /**
   * Kokoro could not be prepared. Start the missing download instead of speaking with the
   * robotic system voice, or surface the engine's own reason when the files are present.
   */
  const handleKokoroUnavailable = async (): Promise<void> => {
    const available = await isKokoroAvailable();
    if (!available) {
      const modelId = registryModelIdForVoice(get().voice);
      set({
        loading: false,
        speaking: false,
        downloadNotice: 'Kokoro voice is not downloaded yet. Downloading it now…',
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
    visible: false,
    messageId: null,
    text: '',
    loading: false,
    speaking: false,
    paused: false,
    progress: 0,
    voice: getTtsPreferences().voice,
    visemeFrame: null,
    spokenWord: null,
    spokenRange: null,
    wordHighlight: getTtsPreferences().wordHighlight,
    highlightColor: getTtsPreferences().highlightColor,
    downloadNotice: null,
    errorNotice: null,
    start: (messageId, text) => {
      stopPlayback();
      set({
        visible: true,
        messageId,
        text,
        progress: 0,
        loading: true,
        spokenWord: null,
        spokenRange: null,
        downloadNotice: null,
        errorNotice: null,
      });
      if (hasExternallyRegisteredEngine()) {
        speakFrom(0);
        return;
      }
      prepareKokoroEngine()
        .then(ready => {
          if (ready) {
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
        stopPlayback();
        set({ speaking: false, paused: true, loading: false, spokenWord: null, spokenRange: null });
        return;
      }
      // A failed start has nothing to resume: try the engine again from the top.
      if (state.errorNotice || state.downloadNotice) {
        get().start(state.messageId ?? '', state.text);
        return;
      }
      // Resume where it stopped: the engine speaks the rest of the text.
      speakFrom(Math.floor(state.progress * state.text.length));
    },
    close: () => {
      stopPlayback();
      stopDownloadWatch?.();
      stopDownloadWatch = null;
      set({
        visible: false,
        messageId: null,
        text: '',
        loading: false,
        speaking: false,
        paused: false,
        progress: 0,
        downloadNotice: null,
        errorNotice: null,
        spokenWord: null,
        spokenRange: null,
        visemeFrame: null,
      });
    },
    setVoice: (voiceId: string) => {
      setKokoroVoice(voiceId);
      set({ voice: voiceId, downloadNotice: null, errorNotice: null });
      saveTtsPreferences({ voice: voiceId }).catch(() => undefined);
    },
    setWordHighlight: (enabled: boolean, color?: string | null) => {
      const highlightColor = color === undefined ? get().highlightColor : color;
      set({ wordHighlight: enabled, highlightColor });
      saveTtsPreferences({ wordHighlight: enabled, highlightColor }).catch(() => undefined);
    },
  };
});
