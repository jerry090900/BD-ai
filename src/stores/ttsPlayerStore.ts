/**
 * The read-aloud player's state: what the floating bar at the top of the chat shows.
 *
 * ONE playback at a time. Playing, pausing and resuming is the store's job because the engine has
 * no pause of its own: pause stops the utterance and remembers how far it got, resume speaks the
 * rest from there. The bar only renders this.
 *
 * The neural engine loads in the background on the first play (`prepareKokoroEngine`), so the
 * native voice can start immediately and Kokoro takes over once ready. When another engine was
 * registered (an offline voice pack, or a test fake), it is used as is and Kokoro is not loaded.
 *
 * The person's choices (voice, word highlighting) live in services/ttsPreferences and are
 * mirrored here so every component reacts to them.
 */
import { create } from 'zustand';
import { hasExternallyRegisteredEngine, prepareKokoroEngine, ttsEngine, type TtsPlayback, type WordBoundary } from '../services/ttsService';
import {
  addVisemeListener,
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
  /** Highlight the spoken word in the message. */
  wordHighlight: boolean;
  /** Pill color; null = match the UI (the theme accent). */
  highlightColor: string | null;
  /** A short line while a missing voice downloads, else null. */
  downloadNotice: string | null;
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
  const stopPlayback = () => {
    playback?.stop();
    playback = null;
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
    setKokoroVoice(get().voice);
    set({ loading: true, speaking: true, paused: false, spokenWord: null });
    const total = Math.max(1, text.length);
    playback = engine.speak(rest, {
      onProgress: fraction =>
        set({
          loading: false,
          downloadNotice: null,
          progress: Math.min(1, (offset + fraction * rest.length) / total),
        }),
      onWord: word => set({ spokenWord: word }),
      onDone: () => {
        playback = null;
        set({
          loading: false,
          speaking: false,
          paused: false,
          progress: 1,
          downloadNotice: null,
          spokenWord: null,
          visemeFrame: { rms: 0, viseme: 'sil', voice: get().voice, speaking: false },
        });
      },
      onError: () => {
        playback = null;
        set({
          loading: false,
          speaking: false,
          paused: false,
          downloadNotice: null,
          spokenWord: null,
          visemeFrame: null,
        });
      },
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
    wordHighlight: getTtsPreferences().wordHighlight,
    highlightColor: getTtsPreferences().highlightColor,
    downloadNotice: null,
    start: (messageId, text) => {
      stopPlayback();
      set({ visible: true, messageId, text, progress: 0, loading: true, spokenWord: null, downloadNotice: null });
      if (hasExternallyRegisteredEngine()) {
        speakFrom(0);
        return;
      }
      // Load the neural voice first (the bar shows its spinner); the native voice is the fallback.
      prepareKokoroEngine()
        .catch(() => false)
        .finally(() => speakFrom(0));
    },
    toggle: () => {
      const state = get();
      if (!state.visible) return;
      if (state.speaking) {
        stopPlayback();
        set({ speaking: false, paused: true, loading: false, spokenWord: null });
        return;
      }
      // Resume where it stopped: the engine speaks the rest of the text.
      speakFrom(Math.floor(state.progress * state.text.length));
    },
    close: () => {
      stopPlayback();
      set({
        visible: false,
        messageId: null,
        text: '',
        loading: false,
        speaking: false,
        paused: false,
        progress: 0,
        downloadNotice: null,
        spokenWord: null,
        visemeFrame: null,
      });
    },
    setVoice: (voiceId: string) => {
      setKokoroVoice(voiceId);
      set({ voice: voiceId, downloadNotice: null });
      saveTtsPreferences({ voice: voiceId }).catch(() => undefined);
    },
    setWordHighlight: (enabled: boolean, color?: string | null) => {
      const highlightColor = color === undefined ? get().highlightColor : color;
      set({ wordHighlight: enabled, highlightColor });
      saveTtsPreferences({ wordHighlight: enabled, highlightColor }).catch(() => undefined);
    },
  };
});
