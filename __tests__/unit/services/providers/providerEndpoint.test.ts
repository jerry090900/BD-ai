/**
 * Base URL normalization for Settings → Providers: trailing slashes and an existing `/v1`
 * suffix must never produce `/v1/v1/models` or `/v1/v1/chat/completions`.
 */
import {
  apiUrl,
  chatCompletionsUrl,
  fetchProviderModels,
  modelsUrl,
  normalizeBaseUrl,
} from '../../../../src/services/providers/providerEndpoint';

describe('normalizeBaseUrl', () => {
  it('trims whitespace and trailing slashes', () => {
    expect(normalizeBaseUrl('  https://example.com/  ')).toBe('https://example.com');
    expect(normalizeBaseUrl('https://example.com///')).toBe('https://example.com');
    expect(normalizeBaseUrl('')).toBe('');
  });
});

describe('modelsUrl / chatCompletionsUrl', () => {
  it.each([
    ['https://example.com', 'https://example.com/v1/models', 'https://example.com/v1/chat/completions'],
    ['https://example.com/', 'https://example.com/v1/models', 'https://example.com/v1/chat/completions'],
    ['https://example.com/v1', 'https://example.com/v1/models', 'https://example.com/v1/chat/completions'],
    ['https://example.com/v1/', 'https://example.com/v1/models', 'https://example.com/v1/chat/completions'],
  ])('normalizes %s without doubling /v1', (base, models, chat) => {
    expect(modelsUrl(base)).toBe(models);
    expect(chatCompletionsUrl(base)).toBe(chat);
    expect(modelsUrl(base)).not.toContain('/v1/v1');
    expect(chatCompletionsUrl(base)).not.toContain('/v1/v1');
  });

  it('keeps a base path prefix (a reverse-proxied endpoint)', () => {
    expect(modelsUrl('https://example.com/api/v1/')).toBe('https://example.com/api/v1/models');
    expect(chatCompletionsUrl('https://example.com/api/v1')).toBe('https://example.com/api/v1/chat/completions');
    expect(chatCompletionsUrl('https://example.com/api')).toBe('https://example.com/api/v1/chat/completions');
  });

  it('returns an empty URL for a blank endpoint', () => {
    expect(modelsUrl('   ')).toBe('');
    expect(chatCompletionsUrl('')).toBe('');
    expect(apiUrl('https://example.com', 'models')).toBe('https://example.com/models');
  });
});

describe('fetchProviderModels', () => {
  it('requests the normalized models URL for a base that ends in /v1/', async () => {
    const fetchImpl = jest.fn(async () => ({
      ok: true,
      json: async () => ({ data: [{ id: 'qwen3:8b' }] }),
    })) as unknown as typeof fetch;
    await fetchProviderModels('https://example.com/v1/', null, fetchImpl);
    expect((fetchImpl as jest.Mock).mock.calls[0][0]).toBe('https://example.com/v1/models');
  });
});
