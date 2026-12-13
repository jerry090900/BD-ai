/**
 * Companion avatar store — the docked widget that reacts to the voice.
 *
 * Holds the loaded avatar pack, the expression parameters (valence / energy), and the mouth
 * openness driven by the engine's viseme frames at 30 Hz. It pauses while the app is in the
 * background so no animation work happens off screen. The avatar assets themselves are loaded
 * through services/companion/packLoader.
 */
import { create } from 'zustand';
import { AppState, type AppStateStatus } from 'react-native';
import logger from '../utils/logger';
import { addVisemeListener, mouthOpenForViseme, type VisemeFrame } from '../services/kokoroTts';
import type { CompanionPack } from '../services/companion/packLoader';

export type CompanionState = 'idle' | 'speaking' | 'listening' | 'thinking';

interface CompanionStoreState {
  // Pack management
  currentPack: CompanionPack | null;
  availablePacks: CompanionPack[];
  loadingPack: boolean;
  loadPack: (packId: string) => Promise<void>;
  unloadPack: () => void;
  refreshPacks: () => Promise<void>;

  // Runtime state
  state: CompanionState;
  setState: (state: CompanionState) => void;

  // Expression parameters
  valence: number; // -1..1
  energy: number; // 0..1
  setExpression: (valence: number, energy: number) => void;

  // Lip-sync from viseme frames
  mouthOpen: number; // 0..1
  currentViseme: string;
  applyVisemeFrame: (frame: VisemeFrame) => void;

  // Background pause
  isBackgrounded: boolean;

  // Error handling
  error: string | null;
  clearError: () => void;
}

/** Higher = the mouth moves more slowly toward each new shape. */
const MOUTH_SMOOTHING = 0.35;

let appStateListener: { remove: () => void } | null = null;

export const useCompanionStore = create<CompanionStoreState>()((set, get) => {
  const handleAppStateChange = (nextState: AppStateStatus) => {
    const backgrounded = nextState === 'background';
    if (backgrounded === get().isBackgrounded) return;
    set({
      isBackgrounded: backgrounded,
      ...(backgrounded && get().state === 'speaking' ? { state: 'idle' as const } : {}),
      ...(backgrounded ? { mouthOpen: 0 } : {}),
    });
  };

  if (!appStateListener) {
    appStateListener = AppState.addEventListener('change', handleAppStateChange);
  }

  // The engine emits visemes at 30 Hz; the avatar follows them with a little smoothing.
  addVisemeListener(frame => get().applyVisemeFrame(frame));

  return {
    currentPack: null,
    availablePacks: [],
    loadingPack: false,
    state: 'idle',
    valence: 0,
    energy: 0,
    mouthOpen: 0,
    currentViseme: 'sil',
    isBackgrounded: false,
    error: null,

    loadPack: async (packId: string) => {
      set({ loadingPack: true, error: null });
      try {
        const { loadCompanionPack } = await import('../services/companion/packLoader');
        const pack = await loadCompanionPack(packId);
        set({ currentPack: pack, loadingPack: false });
        logger.log('[Companion] loaded pack:', pack.name);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to load companion pack';
        logger.warn('[Companion] load failed:', error);
        set({ loadingPack: false, error: message });
        throw error;
      }
    },

    unloadPack: () => {
      set({ currentPack: null, mouthOpen: 0, currentViseme: 'sil' });
    },

    refreshPacks: async () => {
      try {
        const { listCompanionPacks } = await import('../services/companion/packLoader');
        set({ availablePacks: await listCompanionPacks() });
      } catch (error) {
        logger.warn('[Companion] could not list packs:', error);
      }
    },

    setState: (state: CompanionState) => {
      if (get().isBackgrounded && state === 'speaking') return;
      set({ state });
    },

    setExpression: (valence: number, energy: number) => {
      set({
        valence: Math.max(-1, Math.min(1, valence)),
        energy: Math.max(0, Math.min(1, energy)),
      });
    },

    applyVisemeFrame: (frame: VisemeFrame) => {
      if (get().isBackgrounded) return;
      const target = mouthOpenForViseme(frame.viseme);
      const current = get().mouthOpen;
      set({
        mouthOpen: current + (target - current) * MOUTH_SMOOTHING,
        currentViseme: frame.viseme,
        ...(frame.speaking ? { state: 'speaking' as const } : {}),
      });
      if (!frame.speaking && get().state === 'speaking') {
        set({ state: 'idle' });
      }
    },

    clearError: () => set({ error: null }),
  };
});

/** Remove the app-state listener (tests, or a full teardown). */
export function cleanupCompanionStore(): void {
  appStateListener?.remove();
  appStateListener = null;
}
