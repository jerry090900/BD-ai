/**
 * The read-aloud player's state: what the floating bar at the top of the chat shows.
 *
 * ONE playback at a time. Playing, pausing and resuming is the store's job because
 * the engine has no pause of its own: pause stops the utterance and remembers how far
 * it got, resume speaks the rest from there. The bar only renders this.
 */
import { create } from 'zustand';
import { ttsEngine, type TtsPlayback } from '../services/ttsService';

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
  start: (messageId: string, text: string) => void;
  /** Play when paused or stopped, pause while speaking. */
  toggle: () => void;
  close: () => void;
}

let playback: TtsPlayback | null = null;

export const useTtsPlayerStore = create<TtsPlayerState>()((set, get) => {
  const stopPlayback = () => {
    playback?.stop();
    playback = null;
  };
  const speakFrom = (offset: number) => {
    const { text } = get();
    const rest = text.slice(offset);
    const engine = ttsEngine();
    if (!engine || !rest.trim()) {
      // Nothing left to say (or no engine): the bar settles at the end.
      set({ loading: false, speaking: false, paused: false, ...(offset > 0 ? { progress: 1 } : {}) });
      return;
    }
    set({ loading: true, speaking: true, paused: false });
    const total = Math.max(1, text.length);
    playback = engine.speak(rest, {
      onProgress: fraction =>
        set({ loading: false, progress: Math.min(1, (offset + fraction * rest.length) / total) }),
      onDone: () => {
        playback = null;
        set({ loading: false, speaking: false, paused: false, progress: 1 });
      },
      onError: () => {
        playback = null;
        set({ loading: false, speaking: false, paused: false });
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
    start: (messageId, text) => {
      stopPlayback();
      set({ visible: true, messageId, text, progress: 0 });
      speakFrom(0);
    },
    toggle: () => {
      const state = get();
      if (!state.visible) return;
      if (state.speaking) {
        stopPlayback();
        set({ speaking: false, paused: true, loading: false });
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
      });
    },
  };
});
