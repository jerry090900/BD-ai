/**
 * Update checker store — the reactive state the About screen's "Check for updates" row reads.
 *
 * Thin wrapper over services/updateChecker: it owns the in-flight flag and the last result, and
 * exposes the two decisions a person can make (skip this version, or go to GitHub).
 */
import { create } from 'zustand';
import {
  checkForUpdates,
  clearSkippedVersion,
  getCachedReleaseInfo,
  skipVersion,
  type ReleaseInfo,
  type UpdateCheckResult,
} from '../services/updateChecker';
import logger from '../utils/logger';

interface UpdateStoreState {
  checking: boolean;
  lastResult: UpdateCheckResult | null;
  cachedRelease: ReleaseInfo | null;
  error: string | null;

  check: (force?: boolean) => Promise<void>;
  dismiss: () => void;
  skipThisVersion: () => Promise<void>;
  clearSkip: () => Promise<void>;
  loadCached: () => Promise<void>;
  clearError: () => void;
}

export const useUpdateStore = create<UpdateStoreState>()((set, get) => ({
  checking: false,
  lastResult: null,
  cachedRelease: null,
  error: null,

  check: async (force = false) => {
    if (get().checking) return;
    set({ checking: true, error: null });
    try {
      set({ lastResult: await checkForUpdates({ force }), checking: false });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Update check failed';
      logger.warn('[UpdateStore] check failed:', error);
      set({ error: message, checking: false });
    }
  },

  dismiss: () => set({ lastResult: null }),

  skipThisVersion: async () => {
    const { lastResult } = get();
    if (!lastResult) return;
    await skipVersion(lastResult.latestVersion);
    set({ lastResult: null });
  },

  clearSkip: async () => {
    await clearSkippedVersion();
    await get().check(true);
  },

  loadCached: async () => {
    set({ cachedRelease: await getCachedReleaseInfo() });
  },

  clearError: () => set({ error: null }),
}));
