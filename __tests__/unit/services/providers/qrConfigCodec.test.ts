/**
 * Provider configuration codec: JSON and QR payloads, with secrets excluded unless the
 * caller explicitly passes them.
 */
import {
  PROVIDER_QR_PREFIX,
  buildProviderBundle,
  decodeProviderConfig,
  encodeProviderConfig,
  fromQrPayload,
  toQrPayload,
} from '../../../../src/services/providers/qrConfigCodec';
import { defaultCapabilityRoutes } from '../../../../src/services/providers/providerStore';
import type { ProviderProfile } from '../../../../src/services/providers/types';

const profile = (overrides: Partial<ProviderProfile> = {}): ProviderProfile => ({
  id: 'provider-1',
  name: 'Ollama on my PC',
  kind: 'openai-compatible',
  baseUrl: 'http://192.168.1.50:11434',
  preset: 'ollama',
  modelId: 'qwen3:8b',
  models: ['qwen3:8b', 'llama3.2:3b'],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...overrides,
});

const localProfile = (): ProviderProfile => ({
  id: 'local-gguf',
  name: 'On-device text (GGUF)',
  kind: 'local-gguf',
  isLocal: true,
  createdAt: '1970-01-01T00:00:00.000Z',
  updatedAt: '1970-01-01T00:00:00.000Z',
});

describe('buildProviderBundle', () => {
  it('carries endpoints and models but never a secret by default', () => {
    const bundle = buildProviderBundle([localProfile(), profile()], defaultCapabilityRoutes());
    expect(bundle.version).toBe(1);
    expect(bundle.providers).toEqual([
      {
        name: 'Ollama on my PC',
        kind: 'openai-compatible',
        baseUrl: 'http://192.168.1.50:11434',
        preset: 'ollama',
        modelId: 'qwen3:8b',
        models: ['qwen3:8b', 'llama3.2:3b'],
      },
    ]);
    expect(JSON.stringify(bundle)).not.toContain('apiKey');
  });

  it('leaves the on-device engines out: they exist on every install', () => {
    const bundle = buildProviderBundle([localProfile()], defaultCapabilityRoutes());
    expect(bundle.providers).toEqual([]);
  });

  it('includes a key only when the caller explicitly passes it', () => {
    const bundle = buildProviderBundle([profile()], defaultCapabilityRoutes(), {
      apiKeys: { 'provider-1': 'sk-secret' },
    });
    expect(bundle.providers[0].apiKey).toBe('sk-secret');
  });

  it('exports routes by provider name, not device-specific id', () => {
    const routes = defaultCapabilityRoutes();
    routes.chat = { providerId: 'provider-1', modelId: 'qwen3:8b' };
    const bundle = buildProviderBundle([localProfile(), profile()], routes, { includeRoutes: true });
    expect(bundle.routes?.chat).toEqual({ providerName: 'Ollama on my PC', modelId: 'qwen3:8b' });
    expect(bundle.routes?.tts.providerName).toBe('local');
  });
});

describe('JSON round trip', () => {
  it('reads back exactly what it wrote', () => {
    const bundle = buildProviderBundle([profile()], defaultCapabilityRoutes(), { includeRoutes: true });
    expect(decodeProviderConfig(encodeProviderConfig(bundle))).toEqual(bundle);
  });

  it('tolerates a quoted or padded paste', () => {
    const bundle = buildProviderBundle([profile()], defaultCapabilityRoutes());
    const pasted = `  ${JSON.stringify(encodeProviderConfig(bundle))}  `;
    expect(decodeProviderConfig(pasted).providers).toHaveLength(1);
  });

  it('rejects text that is not JSON', () => {
    expect(() => decodeProviderConfig('not a bundle')).toThrow(/not valid JSON|provider configuration/i);
  });

  it('rejects an unsupported version', () => {
    expect(() =>
      decodeProviderConfig(JSON.stringify({ version: 99, providers: [] })),
    ).toThrow(/version/i);
  });

  it('rejects a provider with an unknown kind', () => {
    const bad = JSON.stringify({ version: 1, exportedAt: '', providers: [{ name: 'x', kind: 'quantum' }] });
    expect(() => decodeProviderConfig(bad)).toThrow(/unknown kind/i);
  });

  it('rejects a non-http base URL', () => {
    const bad = JSON.stringify({
      version: 1,
      exportedAt: '',
      providers: [{ name: 'x', kind: 'openai-compatible', baseUrl: 'ftp://host' }],
    });
    expect(() => decodeProviderConfig(bad)).toThrow(/invalid base URL/i);
  });

  it('drops unknown fields instead of trusting them', () => {
    const bundle = decodeProviderConfig(
      JSON.stringify({
        version: 1,
        exportedAt: 'now',
        providers: [{ name: 'x', kind: 'openai-compatible', baseUrl: 'https://x.test', evil: 'no' }],
        extra: true,
      }),
    );
    expect(bundle.providers[0]).toEqual({ name: 'x', kind: 'openai-compatible', baseUrl: 'https://x.test' });
    expect(bundle).not.toHaveProperty('extra');
  });
});

describe('QR payload', () => {
  it('is a prefixed base64url string that decodes back to the bundle', () => {
    const bundle = buildProviderBundle([profile()], defaultCapabilityRoutes(), { includeRoutes: true });
    const payload = toQrPayload(bundle);
    expect(payload.startsWith(PROVIDER_QR_PREFIX)).toBe(true);
    // base64url: no +, / or = in the body (the prefix's own // is not part of it).
    expect(payload.slice(PROVIDER_QR_PREFIX.length)).not.toMatch(/[+/=]/);
    expect(fromQrPayload(payload)).toEqual(bundle);
  });

  it('also accepts the bare base64 body a scanner may hand back', () => {
    const bundle = buildProviderBundle([profile()], defaultCapabilityRoutes());
    const payload = toQrPayload(bundle).slice(PROVIDER_QR_PREFIX.length);
    expect(decodeProviderConfig(payload)).toEqual(bundle);
  });

  it('rejects a payload that decodes to garbage', () => {
    expect(() => fromQrPayload(`${PROVIDER_QR_PREFIX}bm90LWpzb24`)).toThrow(/not valid JSON/i);
  });
});
