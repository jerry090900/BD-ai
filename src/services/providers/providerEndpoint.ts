/**
 * Talking to an OpenAI-compatible endpoint without generating anything: is it there, and
 * which models does it offer?
 *
 * Settings → Providers uses these for its "Test" and model-list actions. They are plain
 * functions with an injectable fetch, so the behaviour is tested without a network.
 */
import { remoteAuthorizationHeaders } from '../remoteTransportPolicy';
import type { ProviderHealth } from './types';

/** A model list should never make the settings screen hang. */
export const MODEL_LIST_TIMEOUT_MS = 8000;

/**
 * The base URL with surrounding whitespace and trailing slashes removed.
 */
export function normalizeBaseUrl(endpoint: string): string {
  let base = (endpoint ?? '').trim();
  while (base.endsWith('/')) base = base.slice(0, -1);
  return base;
}

/**
 * One API path under a base URL. A base that already ends in `/v1` (many servers print it that
 * way) does not get a second `/v1`: `https://host/v1` + `/v1/models` → `https://host/v1/models`.
 */
export function apiUrl(endpoint: string, path: string): string {
  const base = normalizeBaseUrl(endpoint);
  if (!base) return '';
  const clean = path.startsWith('/') ? path : `/${path}`;
  return base.endsWith('/v1') && clean.startsWith('/v1/') ? `${base}${clean.slice(3)}` : `${base}${clean}`;
}

/**
 * The `/v1/models` URL for a base URL. A URL that already ends in `/v1` (many servers
 * print it that way) is not doubled.
 */
export function modelsUrl(endpoint: string): string {
  return apiUrl(endpoint, '/v1/models');
}

/** The `/v1/chat/completions` URL for a base URL, normalized the same way as `modelsUrl`. */
export function chatCompletionsUrl(endpoint: string): string {
  return apiUrl(endpoint, '/v1/chat/completions');
}

type FetchLike = typeof fetch;

/** Read model ids from either the OpenAI shape (`data[].id`) or Ollama's (`models[].name`). */
function modelIdsFrom(body: unknown): string[] {
  if (!body || typeof body !== 'object') return [];
  const record = body as Record<string, unknown>;
  const ids = new Set<string>();
  if (Array.isArray(record.data)) {
    for (const item of record.data) {
      const id = (item as { id?: unknown })?.id;
      if (typeof id === 'string' && id) ids.add(id);
    }
  }
  if (Array.isArray(record.models)) {
    for (const item of record.models) {
      const model = item as { id?: unknown; name?: unknown };
      const id = typeof model?.id === 'string' ? model.id : model?.name;
      if (typeof id === 'string' && id) ids.add(id);
    }
  }
  return [...ids].sort();
}

/**
 * The endpoint's model ids. Throws a person-readable error when the server refuses or does
 * not answer, so the caller can show it as is.
 */
export async function fetchProviderModels(
  endpoint: string,
  apiKey?: string | null,
  fetchImpl: FetchLike = fetch,
): Promise<string[]> {
  const url = modelsUrl(endpoint);
  if (!url) throw new Error('No server address is set.');
  // Validates the transport too: a saved key never goes to a public cleartext host.
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...remoteAuthorizationHeaders(endpoint, apiKey),
  };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MODEL_LIST_TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, { headers, signal: controller.signal });
    if (!response.ok) throw new Error(`The server answered ${response.status}.`);
    return modelIdsFrom(await response.json());
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('The server did not answer in time.');
    }
    throw error instanceof Error ? error : new Error(String(error));
  } finally {
    clearTimeout(timer);
  }
}

/** A ping for Settings: reachable or not, how long it took, and the models it listed. */
export async function checkProviderHealth(
  endpoint: string,
  apiKey?: string | null,
  fetchImpl: FetchLike = fetch,
): Promise<ProviderHealth> {
  const startedAt = Date.now();
  try {
    const models = await fetchProviderModels(endpoint, apiKey, fetchImpl);
    return { ok: true, latencyMs: Date.now() - startedAt, models };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : 'The server did not answer.',
    };
  }
}
