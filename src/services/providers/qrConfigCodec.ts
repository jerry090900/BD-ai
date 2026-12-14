/**
 * Provider configuration as something a phone can carry: JSON text, or a QR code.
 *
 * The payload holds endpoint presets (base URL, kind, model) and optionally the capability
 * routes, by provider NAME because ids are device-specific. Secrets are excluded unless the
 * caller explicitly passes them in: this module never reads the keychain itself, so an
 * accidental export cannot leak a key.
 */
import { Buffer } from 'buffer';
import {
  CAPABILITY_NAMES,
  type CapabilityRoutes,
  type PortableRoutes,
  type ProviderConfigBundle,
  type ProviderConfigEntry,
  type ProviderKind,
  type ProviderProfile,
} from './types';

/** Prefix that marks a QR payload as a provider configuration. */
export const PROVIDER_QR_PREFIX = 'bd-providers://';
/** The only bundle format this build writes and reads. */
export const PROVIDER_CONFIG_VERSION = 1 as const;

const PROVIDER_KINDS: readonly ProviderKind[] = [
  'local-gguf',
  'local-litert',
  'local-kokoro',
  'local-whisper',
  'openai-compatible',
];

export interface ProviderExportOptions {
  /** Include what each capability routes to (default: false, endpoints only). */
  includeRoutes?: boolean;
  /**
   * Explicit opt-in for secrets: profile id → API key. Only pass this when the person
   * asked to include keys; the bundle then carries them and the QR/JSON must be shared
   * with care.
   */
  apiKeys?: Record<string, string>;
}

/** One profile as a portable entry; the key is included only when the caller passed it. */
export function providerConfigEntry(profile: ProviderProfile, apiKey?: string): ProviderConfigEntry {
  return {
    name: profile.name,
    kind: profile.kind,
    ...(profile.baseUrl ? { baseUrl: profile.baseUrl } : {}),
    ...(profile.preset ? { preset: profile.preset } : {}),
    ...(profile.modelId ? { modelId: profile.modelId } : {}),
    ...(profile.models?.length ? { models: profile.models } : {}),
    ...(apiKey ? { apiKey } : {}),
  };
}

/** Capability routes with provider ids turned into names, so another phone can resolve them. */
export function toPortableRoutes(
  routes: CapabilityRoutes,
  profiles: ProviderProfile[],
): PortableRoutes {
  const nameOf = (id: string): string => profiles.find(profile => profile.id === id)?.name ?? 'local';
  return Object.fromEntries(
    CAPABILITY_NAMES.map(capability => [
      capability,
      {
        providerName: nameOf(routes[capability].providerId),
        modelId: routes[capability].modelId,
      },
    ]),
  ) as PortableRoutes;
}

/** Build the bundle a QR code or JSON export carries. */
export function buildProviderBundle(
  profiles: ProviderProfile[],
  routes: CapabilityRoutes,
  options: ProviderExportOptions = {},
): ProviderConfigBundle {
  return {
    version: PROVIDER_CONFIG_VERSION,
    exportedAt: new Date().toISOString(),
    // The on-device engines exist on every install; only configured endpoints travel.
    providers: profiles
      .filter(profile => !profile.isLocal)
      .map(profile => providerConfigEntry(profile, options.apiKeys?.[profile.id])),
    ...(options.includeRoutes ? { routes: toPortableRoutes(routes, profiles) } : {}),
  };
}

/** The bundle as JSON text (the clipboard / file form). */
export function encodeProviderConfig(bundle: ProviderConfigBundle): string {
  return JSON.stringify(bundle);
}

function encodeBase64Url(value: string): string {
  return Buffer.from(value, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/[=]+$/, '');
}

function decodeBase64Url(value: string): string {
  return Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
}

/** The compact string a QR code draws. */
export function toQrPayload(bundle: ProviderConfigBundle): string {
  return `${PROVIDER_QR_PREFIX}${encodeBase64Url(encodeProviderConfig(bundle))}`;
}

/** Read a QR payload back into a bundle (same validation as JSON import). */
export function fromQrPayload(payload: string): ProviderConfigBundle {
  return decodeProviderConfig(payload);
}

function cleanString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/** Keep only known fields, and only values of the right shape. */
function validateEntry(value: unknown, index: number): ProviderConfigEntry {
  if (!value || typeof value !== 'object') {
    throw new Error(`Provider ${index + 1} is not an object.`);
  }
  const record = value as Record<string, unknown>;
  const name = cleanString(record.name);
  if (!name) throw new Error(`Provider ${index + 1} has no name.`);
  const kind = record.kind as ProviderKind;
  if (!PROVIDER_KINDS.includes(kind)) {
    throw new Error(`Provider "${name}" has an unknown kind: ${String(record.kind)}.`);
  }
  const baseUrl = cleanString(record.baseUrl);
  if (baseUrl && !/^https?:\/\//i.test(baseUrl)) {
    throw new Error(`Provider "${name}" has an invalid base URL.`);
  }
  const models = Array.isArray(record.models)
    ? record.models.filter((model): model is string => typeof model === 'string' && model.length > 0)
    : undefined;
  const apiKey = cleanString(record.apiKey);
  return {
    name,
    kind,
    ...(baseUrl ? { baseUrl } : {}),
    ...(cleanString(record.preset) ? { preset: record.preset as ProviderConfigEntry['preset'] } : {}),
    ...(cleanString(record.modelId) ? { modelId: cleanString(record.modelId) } : {}),
    ...(models?.length ? { models } : {}),
    ...(apiKey ? { apiKey } : {}),
  };
}

function validateRoutes(value: unknown): PortableRoutes | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const record = value as Record<string, unknown>;
  const routes = {} as PortableRoutes;
  for (const capability of CAPABILITY_NAMES) {
    const entry = record[capability];
    if (!entry || typeof entry !== 'object') continue;
    const { providerName, modelId } = entry as Record<string, unknown>;
    if (typeof providerName !== 'string' || !providerName) continue;
    routes[capability] = {
      providerName,
      modelId: typeof modelId === 'string' ? modelId : '',
    };
  }
  return routes;
}

/** Check and normalise a parsed bundle; throws a person-readable error when it is unusable. */
export function validateProviderBundle(value: unknown): ProviderConfigBundle {
  if (!value || typeof value !== 'object') {
    throw new Error('The provider configuration is not an object.');
  }
  const record = value as Record<string, unknown>;
  if (record.version !== PROVIDER_CONFIG_VERSION) {
    throw new Error(`Unsupported provider configuration version: ${String(record.version)}.`);
  }
  if (!Array.isArray(record.providers)) {
    throw new Error('The provider configuration has no providers list.');
  }
  const providers = record.providers.map(validateEntry);
  const routes = validateRoutes(record.routes);
  return {
    version: PROVIDER_CONFIG_VERSION,
    exportedAt: cleanString(record.exportedAt) ?? new Date(0).toISOString(),
    providers,
    ...(routes ? { routes } : {}),
  };
}

/**
 * Read a bundle from JSON text, a `bd-providers://…` QR payload, or raw base64.
 * Whitespace and the quoting a share sheet adds are tolerated.
 */
export function decodeProviderConfig(text: string): ProviderConfigBundle {
  const trimmed = String(text ?? '').trim();
  if (!trimmed) throw new Error('The provider configuration is empty.');
  let json = trimmed;
  if (trimmed.startsWith(PROVIDER_QR_PREFIX)) {
    json = decodeBase64Url(trimmed.slice(PROVIDER_QR_PREFIX.length));
  } else if (!trimmed.startsWith('{')) {
    // A share sheet may hand back the JSON as a quoted string; a QR scanner may hand
    // back the base64 body without the prefix. Try the quoted string first, then base64.
    let unquoted: string | null = null;
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === 'string') unquoted = parsed.trim();
    } catch {
      // Not a quoted string: treat it as base64 below.
    }
    json = unquoted ?? decodeBase64Url(trimmed);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('The provider configuration is not valid JSON.');
  }
  return validateProviderBundle(parsed);
}
