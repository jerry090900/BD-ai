/**
 * Provider profiles and capability routes: which backend each job (chat, reasoning, vision,
 * voice, speech) runs on.
 *
 * Everything local is the default: the on-device engines are always listed and can never be
 * removed, and every capability starts on one of them. A remote profile is just an
 * OpenAI-compatible endpoint the person configured (Ollama, LM Studio, OpenRouter, a PC, or
 * their own Kaggle/Colab tunnel). Its API key lives in the keychain, never in this store.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { createHydrationGatedStorage } from '../../utils/hydrationGatedStorage';
import { generateId } from '../../utils/generateId';
import logger from '../../utils/logger';
import type {
  CapabilityAssignment,
  CapabilityName,
  CapabilityRoutes,
  ProviderConfigBundle,
  ProviderHealth,
  ProviderKind,
  ProviderProfile,
} from './types';
import { CAPABILITY_NAMES } from './types';
import {
  getProviderApiKey,
  removeProviderApiKey,
  storeProviderApiKey,
} from './providerKeychain';
import { buildProviderBundle } from './qrConfigCodec';
import {
  checkProviderHealth,
  fetchProviderModels,
} from './providerEndpoint';

/** A stable timestamp for the built-in rows (they are not "created", they ship). */
const BUILT_IN_AT = '1970-01-01T00:00:00.000Z';

/** The engines that run on this phone, always present. */
export const LOCAL_PROFILES: ProviderProfile[] = [
  {
    id: 'local-gguf',
    name: 'On-device text (GGUF)',
    kind: 'local-gguf',
    preset: 'local',
    modelId: '',
    isLocal: true,
    createdAt: BUILT_IN_AT,
    updatedAt: BUILT_IN_AT,
  },
  {
    id: 'local-litert',
    name: 'On-device text (LiteRT)',
    kind: 'local-litert',
    preset: 'local',
    modelId: '',
    isLocal: true,
    createdAt: BUILT_IN_AT,
    updatedAt: BUILT_IN_AT,
  },
  {
    id: 'local-kokoro',
    name: 'On-device voice (Kokoro)',
    kind: 'local-kokoro',
    preset: 'local',
    modelId: '',
    isLocal: true,
    createdAt: BUILT_IN_AT,
    updatedAt: BUILT_IN_AT,
  },
  {
    id: 'local-whisper',
    name: 'On-device speech (Whisper)',
    kind: 'local-whisper',
    preset: 'local',
    modelId: '',
    isLocal: true,
    createdAt: BUILT_IN_AT,
    updatedAt: BUILT_IN_AT,
  },
];

/** The local engine a capability falls back to when its remote endpoint is unreachable. */
export const LOCAL_PROVIDER_FOR: Record<CapabilityName, string> = {
  chat: 'local-gguf',
  reasoning: 'local-gguf',
  vision: 'local-gguf',
  tts: 'local-kokoro',
  stt: 'local-whisper',
};

/** Out-of-the-box routes: everything on the phone. */
export function defaultCapabilityRoutes(): CapabilityRoutes {
  return Object.fromEntries(
    CAPABILITY_NAMES.map(capability => [
      capability,
      { providerId: LOCAL_PROVIDER_FOR[capability], modelId: '' },
    ]),
  ) as CapabilityRoutes;
}

/** The endpoint preset a URL looks like, for the form's defaults. Never a hardcoded server. */
export function presetForEndpoint(url: string): NonNullable<ProviderProfile['preset']> {
  const value = (url ?? '').toLowerCase();
  if (value.includes(':11434')) return 'ollama';
  if (value.includes(':1234')) return 'lmstudio';
  if (value.includes('openrouter.ai')) return 'openrouter';
  if (value.includes('kaggle')) return 'kaggle';
  if (value.includes('colab')) return 'colab';
  return 'custom';
}

/** What adding a profile needs; everything but the name has a sensible default. */
export interface NewProviderInput {
  name: string;
  kind?: ProviderKind;
  baseUrl?: string;
  preset?: ProviderProfile['preset'];
  modelId?: string;
  /** Stored in the keychain, never in the profile record. */
  apiKey?: string;
}

export interface ProviderImportResult {
  added: number;
  updated: number;
  /** Routes applied by provider name. */
  routed: number;
}

interface ProviderState {
  profiles: ProviderProfile[];
  routes: CapabilityRoutes;
  addProfile: (input: NewProviderInput) => Promise<ProviderProfile>;
  updateProfile: (
    id: string,
    patch: Partial<Pick<ProviderProfile, 'name' | 'baseUrl' | 'preset' | 'modelId' | 'models'>>,
    apiKey?: string | null,
  ) => Promise<void>;
  removeProfile: (id: string) => Promise<void>;
  setRoute: (capability: CapabilityName, assignment: CapabilityAssignment) => void;
  setRoutes: (routes: Partial<CapabilityRoutes>) => void;
  /** Merge a QR / JSON bundle; keys go to the keychain. */
  importBundle: (bundle: ProviderConfigBundle) => Promise<ProviderImportResult>;
  /** Build a portable bundle; `includeSecrets` is an explicit opt-in. */
  exportBundle: (options?: { includeRoutes?: boolean; includeSecrets?: boolean }) => Promise<ProviderConfigBundle>;
  /** Ping a profile (remote: GET /v1/models); local engines are always "ok". */
  checkHealth: (id: string) => Promise<ProviderHealth>;
  /** Fetch and cache the endpoint's model list. */
  refreshModels: (id: string) => Promise<string[]>;
  getProfile: (id: string) => ProviderProfile | undefined;
}

type PersistedProviderState = Pick<ProviderState, 'profiles' | 'routes'>;

const providerStorage = createHydrationGatedStorage<PersistedProviderState>();

/** Saved profiles plus any built-in engine a newer build added. */
function mergeProfiles(saved: ProviderProfile[] | undefined, current: ProviderProfile[]): ProviderProfile[] {
  const merged = [...(saved ?? [])];
  for (const local of current) {
    if (!merged.some(profile => profile.id === local.id)) merged.unshift(local);
  }
  return merged;
}

/** Every capability has a route, even after an upgrade adds one. */
function mergeRoutes(saved: Partial<CapabilityRoutes> | undefined): CapabilityRoutes {
  const defaults = defaultCapabilityRoutes();
  return Object.fromEntries(
    CAPABILITY_NAMES.map(capability => [capability, saved?.[capability] ?? defaults[capability]]),
  ) as CapabilityRoutes;
}

/** Find a profile by the endpoint a bundle names (base URL first, then name). */
function matchProfile(profiles: ProviderProfile[], entry: { name: string; baseUrl?: string }): ProviderProfile | undefined {
  if (entry.baseUrl) {
    const byUrl = profiles.find(profile => profile.baseUrl === entry.baseUrl);
    if (byUrl) return byUrl;
  }
  return profiles.find(profile => !profile.isLocal && profile.name === entry.name);
}

export const useProviderStore = create<ProviderState>()(
  persist(
    (set, get) => ({
      profiles: LOCAL_PROFILES,
      routes: defaultCapabilityRoutes(),

      getProfile: id => get().profiles.find(profile => profile.id === id),

      addProfile: async input => {
        const now = new Date().toISOString();
        const profile: ProviderProfile = {
          id: `provider-${generateId()}`,
          name: input.name.trim(),
          kind: input.kind ?? 'openai-compatible',
          ...(input.baseUrl ? { baseUrl: input.baseUrl.trim().replace(/\/+$/, '') } : {}),
          ...(input.preset ? { preset: input.preset } : {}),
          ...(input.modelId ? { modelId: input.modelId } : {}),
          hasApiKey: Boolean(input.apiKey),
          createdAt: now,
          updatedAt: now,
        };
        if (input.apiKey) await storeProviderApiKey(profile.id, input.apiKey);
        set(state => ({ profiles: [...state.profiles, profile] }));
        return profile;
      },

      updateProfile: async (id, patch, apiKey) => {
        if (apiKey !== undefined) {
          if (apiKey === null || apiKey === '') await removeProviderApiKey(id);
          else await storeProviderApiKey(id, apiKey);
        }
        set(state => ({
          profiles: state.profiles.map(profile =>
            profile.id === id
              ? {
                  ...profile,
                  ...patch,
                  ...(apiKey !== undefined ? { hasApiKey: Boolean(apiKey) } : {}),
                  updatedAt: new Date().toISOString(),
                }
              : profile,
          ),
        }));
      },

      removeProfile: async id => {
        const profile = get().profiles.find(item => item.id === id);
        if (!profile) return;
        if (profile.isLocal) {
          logger.warn('[Providers] the on-device engines cannot be removed');
          return;
        }
        await removeProviderApiKey(id);
        set(state => {
          const routes = { ...state.routes };
          for (const capability of CAPABILITY_NAMES) {
            if (routes[capability].providerId === id) {
              routes[capability] = { providerId: LOCAL_PROVIDER_FOR[capability], modelId: '' };
            }
          }
          return { profiles: state.profiles.filter(item => item.id !== id), routes };
        });
      },

      setRoute: (capability, assignment) => {
        const known = get().profiles.some(profile => profile.id === assignment.providerId);
        set(state => ({
          routes: {
            ...state.routes,
            [capability]: known
              ? assignment
              : { providerId: LOCAL_PROVIDER_FOR[capability], modelId: '' },
          },
        }));
      },

      setRoutes: routes => set(state => ({ routes: { ...state.routes, ...routes } })),

      importBundle: async bundle => {
        const result: ProviderImportResult = { added: 0, updated: 0, routed: 0 };
        for (const entry of bundle.providers) {
          const existing = matchProfile(get().profiles, entry);
          if (existing) {
            await get().updateProfile(
              existing.id,
              {
                name: entry.name,
                ...(entry.baseUrl ? { baseUrl: entry.baseUrl } : {}),
                ...(entry.preset ? { preset: entry.preset } : {}),
                ...(entry.modelId ? { modelId: entry.modelId } : {}),
                ...(entry.models?.length ? { models: entry.models } : {}),
              },
              entry.apiKey ?? undefined,
            );
            result.updated += 1;
          } else {
            await get().addProfile(entry);
            result.added += 1;
          }
        }
        if (bundle.routes) {
          for (const capability of CAPABILITY_NAMES) {
            const portable = bundle.routes[capability];
            if (!portable) continue;
            const target =
              portable.providerName === 'local'
                ? get().profiles.find(profile => profile.id === LOCAL_PROVIDER_FOR[capability])
                : get().profiles.find(profile => profile.name === portable.providerName);
            if (!target) continue;
            get().setRoute(capability, { providerId: target.id, modelId: portable.modelId });
            result.routed += 1;
          }
        }
        return result;
      },

      exportBundle: async (options = {}) => {
        const { profiles, routes } = get();
        const apiKeys: Record<string, string> = {};
        if (options.includeSecrets) {
          for (const profile of profiles) {
            if (profile.isLocal) continue;
            const key = await getProviderApiKey(profile.id);
            if (key) apiKeys[profile.id] = key;
          }
        }
        return buildProviderBundle(profiles, routes, {
          includeRoutes: options.includeRoutes,
          apiKeys,
        });
      },

      checkHealth: async id => {
        const profile = get().profiles.find(item => item.id === id);
        if (!profile) return { ok: false, latencyMs: 0, error: 'Provider not found.' };
        if (profile.isLocal) return { ok: true, latencyMs: 0 };
        const apiKey = await getProviderApiKey(id);
        const health = await checkProviderHealth(profile.baseUrl ?? '', apiKey);
        if (health.ok && health.models?.length) {
          set(state => ({
            profiles: state.profiles.map(item =>
              item.id === id ? { ...item, models: health.models } : item,
            ),
          }));
        }
        return health;
      },

      refreshModels: async id => {
        const profile = get().profiles.find(item => item.id === id);
        if (!profile || profile.isLocal) return [];
        const apiKey = await getProviderApiKey(id);
        const models = await fetchProviderModels(profile.baseUrl ?? '', apiKey);
        set(state => ({
          profiles: state.profiles.map(item =>
            item.id === id ? { ...item, models, updatedAt: new Date().toISOString() } : item,
          ),
        }));
        return models;
      },
    }),
    {
      name: 'bd-provider-profiles',
      storage: providerStorage.storage,
      onRehydrateStorage: providerStorage.onRehydrateStorage(),
      merge: (persisted: unknown, current: ProviderState): ProviderState => {
        const saved = (persisted ?? {}) as Partial<PersistedProviderState>;
        return {
          ...current,
          profiles: mergeProfiles(saved.profiles, LOCAL_PROFILES),
          routes: mergeRoutes(saved.routes),
        };
      },
      partialize: (state): PersistedProviderState => ({ profiles: state.profiles, routes: state.routes }),
    },
  ),
);
providerStorage.attach(useProviderStore);
