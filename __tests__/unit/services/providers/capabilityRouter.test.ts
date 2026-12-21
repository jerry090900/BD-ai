/**
 * Capability router: every job defaults to the phone, a remote route is kept only when the
 * endpoint answers, and resolving a route never touches the local model (pure read).
 */
import {
  resolveAllCapabilities,
  resolveCapability,
  routeFor,
  shouldLoadLocalTextModel,
  type CapabilityRouterDeps,
} from '../../../../src/services/providers/capabilityRouter';
import {
  LOCAL_PROFILES,
  defaultCapabilityRoutes,
} from '../../../../src/services/providers/providerStore';
import type { CapabilityRoutes, ProviderProfile } from '../../../../src/services/providers/types';
import { setLocalTextModelRelease } from '../../../../src/services/providers/capabilityMemory';

const remote: ProviderProfile = {
  id: 'provider-remote',
  name: 'My PC',
  kind: 'openai-compatible',
  baseUrl: 'http://192.168.1.50:1234',
  modelId: 'qwen3:8b',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const profiles = [...LOCAL_PROFILES, remote];

function routesWith(patch: Partial<CapabilityRoutes>): CapabilityRoutes {
  return { ...defaultCapabilityRoutes(), ...patch };
}

function deps(patch: Partial<CapabilityRouterDeps> = {}): CapabilityRouterDeps {
  return {
    profiles,
    routes: defaultCapabilityRoutes(),
    check: jest.fn().mockResolvedValue({ ok: true, latencyMs: 5 }),
    ...patch,
  };
}

describe('routeFor (no network)', () => {
  it('sends every capability to its local engine by default', () => {
    const d = deps();
    expect(routeFor('chat', d)).toMatchObject({ providerId: 'local-gguf', isRemote: false });
    expect(routeFor('tts', d)).toMatchObject({ providerId: 'local-kokoro', isRemote: false });
    expect(routeFor('stt', d)).toMatchObject({ providerId: 'local-whisper', isRemote: false });
  });

  it('returns the remote profile when one is assigned', () => {
    const d = deps({ routes: routesWith({ chat: { providerId: remote.id, modelId: 'llama3' } }) });
    expect(routeFor('chat', d)).toMatchObject({
      providerId: remote.id,
      provider: remote,
      modelId: 'llama3',
      isRemote: true,
    });
  });

  it('falls back to the local engine for a route that names a deleted provider', () => {
    const d = deps({ routes: routesWith({ chat: { providerId: 'gone', modelId: '' } }) });
    expect(routeFor('chat', d)).toMatchObject({ providerId: 'local-gguf', isRemote: false });
  });
});

describe('resolveCapability', () => {
  it('keeps a remote route that answers without releasing the local text model', async () => {
    const release = jest.fn().mockResolvedValue(undefined);
    setLocalTextModelRelease(release);
    try {
      const d = deps({ routes: routesWith({ chat: { providerId: remote.id, modelId: '' } }) });
      const route = await resolveCapability('chat', d);
      expect(route.isRemote).toBe(true);
      expect(route.fellBack).toBe(false);
      // Route resolution is a pure read: the local GGUF is released by the remote turn, not here.
      expect(release).not.toHaveBeenCalled();
    } finally {
      setLocalTextModelRelease(null);
    }
  });

  it('does not release the local model for a healthy remote reasoning route either', async () => {
    const release = jest.fn().mockResolvedValue(undefined);
    setLocalTextModelRelease(release);
    try {
      const d = deps({ routes: routesWith({ reasoning: { providerId: remote.id, modelId: '' } }) });
      await resolveCapability('reasoning', d);
      expect(release).not.toHaveBeenCalled();
    } finally {
      setLocalTextModelRelease(null);
    }
  });

  it('does not release the text model for a remote voice or speech route', async () => {
    const release = jest.fn().mockResolvedValue(undefined);
    setLocalTextModelRelease(release);
    try {
      const d = deps({
        routes: routesWith({
          tts: { providerId: remote.id, modelId: '' },
          stt: { providerId: remote.id, modelId: '' },
        }),
      });
      await resolveCapability('tts', d);
      await resolveCapability('stt', d);
      expect(release).not.toHaveBeenCalled();
    } finally {
      setLocalTextModelRelease(null);
    }
  });

  it('falls back to the local engine when the endpoint is unreachable', async () => {
    const d = deps({
      routes: routesWith({ chat: { providerId: remote.id, modelId: '' } }),
      check: jest.fn().mockResolvedValue({ ok: false, latencyMs: 900, error: 'The server answered 500.' }),
    });
    const route = await resolveCapability('chat', d);
    expect(route).toMatchObject({
      providerId: 'local-gguf',
      isRemote: false,
      fellBack: true,
      reason: 'The server answered 500.',
    });
  });

  it('falls back when the check itself throws', async () => {
    const d = deps({
      routes: routesWith({ vision: { providerId: remote.id, modelId: '' } }),
      check: jest.fn().mockRejectedValue(new Error('network down')),
    });
    const route = await resolveCapability('vision', d);
    expect(route.fellBack).toBe(true);
    expect(route.reason).toBe('network down');
  });

  it('never checks a local route', async () => {
    const check = jest.fn();
    const d = deps({ check });
    await resolveCapability('chat', d);
    expect(check).not.toHaveBeenCalled();
  });
});

describe('resolveAllCapabilities', () => {
  it('resolves every capability, one entry each', async () => {
    const d = deps({ routes: routesWith({ chat: { providerId: remote.id, modelId: '' } }) });
    const all = await resolveAllCapabilities(d);
    expect(Object.keys(all).sort()).toEqual(['chat', 'reasoning', 'stt', 'tts', 'vision']);
    expect(all.chat.isRemote).toBe(true);
    expect(all.tts.isRemote).toBe(false);
  });
});

describe('shouldLoadLocalTextModel', () => {
  it('says no for a remote text route and yes for a local one', async () => {
    const remoteRoute = await resolveCapability(
      'chat',
      deps({ routes: routesWith({ chat: { providerId: remote.id, modelId: '' } }) }),
    );
    const localRoute = await resolveCapability('chat', deps());
    expect(shouldLoadLocalTextModel(remoteRoute)).toBe(false);
    expect(shouldLoadLocalTextModel(localRoute)).toBe(true);
  });
});
