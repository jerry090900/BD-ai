/**
 * Capability router: decides which backend serves each job, with the phone as the floor.
 *
 * A capability can be pointed at a remote OpenAI-compatible endpoint, but a remote route is
 * only used when the endpoint answers. When it does not, the router falls back to the
 * on-device engine for that capability instead of failing the turn.
 *
 * 8 GB RAM protection: when chat or reasoning runs remotely, the heavy local GGUF model is
 * released (its selection is kept) so the memory stays free for Kokoro-82M neural speech and
 * a responsive UI. Nothing here loads a model; callers read the route.
 */
import type {
  CapabilityName,
  CapabilityRoutes,
  ProviderHealth,
  ProviderProfile,
} from './types';
import { CAPABILITY_NAMES } from './types';
import { LOCAL_PROVIDER_FOR, useProviderStore } from './providerStore';
import { checkProviderHealth } from './providerEndpoint';
import { getProviderApiKey } from './providerKeychain';
import { releaseLocalTextModel as releaseWiredLocalTextModel } from './capabilityMemory';
import logger from '../../utils/logger';

/** Where one capability is served, after the router had its say. */
export interface CapabilityRoute {
  capability: CapabilityName;
  /** The profile serving it; a local engine id when the route is on this phone. */
  providerId: string;
  /** The profile itself (null when a stale route named a deleted provider). */
  provider: ProviderProfile | null;
  modelId: string;
  isRemote: boolean;
  /** True when a remote endpoint was unreachable and a local engine took over. */
  fellBack: boolean;
  /** Why the fallback happened, for the settings screen. */
  reason?: string;
}

/** Everything the router reads; injectable so tests need no store, network or native module. */
export interface CapabilityRouterDeps {
  profiles: ProviderProfile[];
  routes: CapabilityRoutes;
  /** Ping a remote profile (default: GET /v1/models with the saved key). */
  check?: (profile: ProviderProfile) => Promise<ProviderHealth>;
  /** Free the local text model's RAM while a remote backend handles text. */
  releaseLocalTextModel?: () => Promise<void>;
}

/** The live dependencies: the saved profiles and routes, right now. */
export function liveCapabilityDeps(): CapabilityRouterDeps {
  const { profiles, routes } = useProviderStore.getState();
  return { profiles, routes };
}

function profileById(profiles: ProviderProfile[], id: string): ProviderProfile | null {
  return profiles.find(profile => profile.id === id) ?? null;
}

/** The route as configured, without any network: a stale provider resolves to its local engine. */
export function routeFor(capability: CapabilityName, deps: CapabilityRouterDeps): CapabilityRoute {
  const assignment = deps.routes[capability];
  const provider = assignment ? profileById(deps.profiles, assignment.providerId) : null;
  if (!provider) {
    const localId = LOCAL_PROVIDER_FOR[capability];
    return {
      capability,
      providerId: localId,
      provider: profileById(deps.profiles, localId),
      modelId: '',
      isRemote: false,
      fellBack: false,
    };
  }
  return {
    capability,
    providerId: provider.id,
    provider,
    modelId: assignment.modelId || provider.modelId || '',
    isRemote: !provider.isLocal,
    fellBack: false,
  };
}

/** A remote profile is checked with the key the keychain holds for it. */
async function checkWithSavedKey(profile: ProviderProfile): Promise<ProviderHealth> {
  const apiKey = await getProviderApiKey(profile.id);
  return checkProviderHealth(profile.baseUrl ?? '', apiKey);
}

/** Free the local text model (keeping the selection) so a remote turn leaves RAM to the UI. */
async function releaseLocalTextModelDefault(): Promise<void> {
  await releaseWiredLocalTextModel();
}

function localRoute(capability: CapabilityName, deps: CapabilityRouterDeps, reason?: string): CapabilityRoute {
  const localId = LOCAL_PROVIDER_FOR[capability];
  return {
    capability,
    providerId: localId,
    provider: profileById(deps.profiles, localId),
    modelId: '',
    isRemote: false,
    fellBack: Boolean(reason),
    ...(reason ? { reason } : {}),
  };
}

/**
 * Resolve one capability: keep the remote route only if it answers, otherwise fall back to the
 * phone. For chat and reasoning on a healthy remote backend, release the local text model first.
 */
export async function resolveCapability(
  capability: CapabilityName,
  deps: CapabilityRouterDeps = liveCapabilityDeps(),
): Promise<CapabilityRoute> {
  const route = routeFor(capability, deps);
  if (!route.isRemote || !route.provider) return route;

  let health: ProviderHealth;
  try {
    health = await (deps.check ?? checkWithSavedKey)(route.provider);
  } catch (error) {
    health = {
      ok: false,
      latencyMs: 0,
      error: error instanceof Error ? error.message : 'The remote provider did not answer.',
    };
  }

  if (!health.ok) {
    const reason = health.error ?? 'The remote provider did not answer.';
    logger.warn(`[Router] ${capability} fell back to the phone: ${reason}`);
    return localRoute(capability, deps, reason);
  }

  if (capability === 'chat' || capability === 'reasoning') {
    try {
      await (deps.releaseLocalTextModel ?? releaseLocalTextModelDefault)();
    } catch (error) {
      // A model that will not unload must not turn a working remote route into a failure.
      logger.warn('[Router] could not release the local text model:', error);
    }
  }
  return route;
}

/** Resolve every capability at once (the settings screen's summary). */
export async function resolveAllCapabilities(
  deps: CapabilityRouterDeps = liveCapabilityDeps(),
): Promise<Record<CapabilityName, CapabilityRoute>> {
  const entries = await Promise.all(
    CAPABILITY_NAMES.map(async capability => [capability, await resolveCapability(capability, deps)] as const),
  );
  return Object.fromEntries(entries) as Record<CapabilityName, CapabilityRoute>;
}

/**
 * Whether a local text model should be loaded at all for this route. A remote chat or
 * reasoning turn answers "no", so the caller skips loading the GGUF instead of loading then
 * evicting it.
 */
export function shouldLoadLocalTextModel(route: CapabilityRoute): boolean {
  return !route.isRemote;
}
