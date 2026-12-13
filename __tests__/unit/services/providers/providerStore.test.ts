/**
 * Provider profiles and capability routes: local engines are always present, secrets never
 * enter the persisted profile, and a removed provider's routes return to the phone.
 */
import * as Keychain from 'react-native-keychain';
import {
  LOCAL_PROFILES,
  defaultCapabilityRoutes,
  presetForEndpoint,
  useProviderStore,
} from '../../../../src/services/providers/providerStore';

const reset = () => {
  useProviderStore.setState({ profiles: LOCAL_PROFILES, routes: defaultCapabilityRoutes() });
};

beforeEach(() => {
  reset();
  jest.clearAllMocks();
  (Keychain.getGenericPassword as jest.Mock).mockResolvedValue(false);
});

describe('defaults', () => {
  it('lists the four on-device engines and routes every capability to one', () => {
    const state = useProviderStore.getState();
    expect(state.profiles.map(p => p.id)).toEqual(['local-gguf', 'local-litert', 'local-kokoro', 'local-whisper']);
    expect(state.profiles.every(p => p.isLocal)).toBe(true);
    expect(state.routes).toEqual({
      chat: { providerId: 'local-gguf', modelId: '' },
      reasoning: { providerId: 'local-gguf', modelId: '' },
      vision: { providerId: 'local-gguf', modelId: '' },
      tts: { providerId: 'local-kokoro', modelId: '' },
      stt: { providerId: 'local-whisper', modelId: '' },
    });
  });

  it('recognises endpoint presets without a hardcoded server', () => {
    expect(presetForEndpoint('http://192.168.1.5:11434')).toBe('ollama');
    expect(presetForEndpoint('http://192.168.1.5:1234')).toBe('lmstudio');
    expect(presetForEndpoint('https://openrouter.ai/api/v1')).toBe('openrouter');
    expect(presetForEndpoint('https://something.kaggle.net')).toBe('kaggle');
    expect(presetForEndpoint('https://example.com')).toBe('custom');
  });
});

describe('profiles', () => {
  it('adds a remote provider and stores its key in the keychain, not the profile', async () => {
    const profile = await useProviderStore.getState().addProfile({
      name: 'My PC',
      baseUrl: 'http://192.168.1.50:11434/',
      preset: 'ollama',
      modelId: 'qwen3',
      apiKey: 'sk-test',
    });

    expect(profile.id).toMatch(/^provider-/);
    expect(profile.baseUrl).toBe('http://192.168.1.50:11434');
    expect(profile.hasApiKey).toBe(true);
    expect(profile).not.toHaveProperty('apiKey');
    expect(Keychain.setGenericPassword).toHaveBeenCalledWith(
      `provider_${profile.id}`,
      'sk-test',
      expect.objectContaining({ service: `com.jerry090900.bd.providers.${profile.id}` }),
    );
  });

  it('updates a provider and can replace or clear its key', async () => {
    const profile = await useProviderStore.getState().addProfile({ name: 'PC', baseUrl: 'https://pc.test' });
    await useProviderStore.getState().updateProfile(profile.id, { modelId: 'm1' }, 'new-key');
    expect(useProviderStore.getState().getProfile(profile.id)?.modelId).toBe('m1');
    expect(useProviderStore.getState().getProfile(profile.id)?.hasApiKey).toBe(true);

    await useProviderStore.getState().updateProfile(profile.id, {}, null);
    expect(useProviderStore.getState().getProfile(profile.id)?.hasApiKey).toBe(false);
    expect(Keychain.resetGenericPassword).toHaveBeenCalled();
  });

  it('refuses to remove an on-device engine', async () => {
    await useProviderStore.getState().removeProfile('local-gguf');
    expect(useProviderStore.getState().getProfile('local-gguf')).toBeDefined();
  });

  it('removes a remote provider and sends its routes back to the phone', async () => {
    const profile = await useProviderStore.getState().addProfile({ name: 'PC', baseUrl: 'https://pc.test' });
    useProviderStore.getState().setRoute('chat', { providerId: profile.id, modelId: '' });

    await useProviderStore.getState().removeProfile(profile.id);

    expect(useProviderStore.getState().getProfile(profile.id)).toBeUndefined();
    expect(useProviderStore.getState().routes.chat.providerId).toBe('local-gguf');
    expect(Keychain.resetGenericPassword).toHaveBeenCalled();
  });
});

describe('routes', () => {
  it('assigns a capability to a known provider', async () => {
    const profile = await useProviderStore.getState().addProfile({ name: 'PC', baseUrl: 'https://pc.test' });
    useProviderStore.getState().setRoute('reasoning', { providerId: profile.id, modelId: 'r1' });
    expect(useProviderStore.getState().routes.reasoning).toEqual({ providerId: profile.id, modelId: 'r1' });
  });

  it('refuses an unknown provider and keeps the local engine', () => {
    useProviderStore.getState().setRoute('tts', { providerId: 'nope', modelId: '' });
    expect(useProviderStore.getState().routes.tts.providerId).toBe('local-kokoro');
  });
});

describe('bundle import and export', () => {
  it('exports endpoints without secrets by default and imports them back', async () => {
    const profile = await useProviderStore.getState().addProfile({
      name: 'PC',
      baseUrl: 'https://pc.test',
      modelId: 'm1',
      apiKey: 'sk-test',
    });
    useProviderStore.getState().setRoute('chat', { providerId: profile.id, modelId: 'm1' });

    const bundle = await useProviderStore.getState().exportBundle({ includeRoutes: true });
    expect(JSON.stringify(bundle)).not.toContain('sk-test');
    expect(bundle.routes?.chat).toEqual({ providerName: 'PC', modelId: 'm1' });

    reset();
    const result = await useProviderStore.getState().importBundle(bundle);

    expect(result).toEqual({ added: 1, updated: 0, routed: 5 });
    const imported = useProviderStore.getState().profiles.find(p => p.name === 'PC');
    expect(imported?.baseUrl).toBe('https://pc.test');
    expect(useProviderStore.getState().routes.chat.providerId).toBe(imported?.id);
  });

  it('includes a key only when the export explicitly asks, and imports it into the keychain', async () => {
    const profile = await useProviderStore.getState().addProfile({
      name: 'PC',
      baseUrl: 'https://pc.test',
      apiKey: 'sk-test',
    });
    (Keychain.getGenericPassword as jest.Mock).mockResolvedValue({ username: `provider_${profile.id}`, password: 'sk-test' });

    const bundle = await useProviderStore.getState().exportBundle({ includeSecrets: true });
    expect(bundle.providers[0].apiKey).toBe('sk-test');

    reset();
    jest.clearAllMocks();
    await useProviderStore.getState().importBundle(bundle);
    expect(Keychain.setGenericPassword).toHaveBeenCalledWith(
      expect.stringMatching(/^provider_/),
      'sk-test',
      expect.anything(),
    );
  });

  it('updates an existing endpoint instead of adding it twice', async () => {
    await useProviderStore.getState().addProfile({ name: 'PC', baseUrl: 'https://pc.test', modelId: 'old' });
    const bundle = {
      version: 1 as const,
      exportedAt: 'now',
      providers: [{ name: 'PC renamed', kind: 'openai-compatible' as const, baseUrl: 'https://pc.test', modelId: 'new' }],
    };
    const result = await useProviderStore.getState().importBundle(bundle);
    expect(result).toEqual({ added: 0, updated: 1, routed: 0 });
    expect(useProviderStore.getState().profiles.filter(p => p.baseUrl === 'https://pc.test')).toHaveLength(1);
    expect(useProviderStore.getState().profiles.find(p => p.baseUrl === 'https://pc.test')?.modelId).toBe('new');
  });
});
