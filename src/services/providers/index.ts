/**
 * LLM Providers
 *
 * Exports for all provider implementations and the provider-independent layer:
 * saved profiles, capability routing, and QR/JSON configuration.
 */

// Types
export type {
  CapabilityAssignment,
  CapabilityName,
  CapabilityRoutes,
  LLMProvider,
  PortableRoutes,
  ProviderCapabilities,
  ProviderConfigBundle,
  ProviderConfigEntry,
  ProviderHealth,
  ProviderKind,
  ProviderProfile,
  ProviderType,
} from './types';
export { CAPABILITY_NAMES } from './types';

// Local provider
export { localProvider } from './localProvider';

// OpenAI-compatible provider
export { OpenAICompatibleProvider, createOpenAIProvider } from './openAICompatibleProvider';

// Registry
export { providerRegistry } from './registry';

// Provider-independent layer (Phase 2)
export {
  LOCAL_PROFILES,
  LOCAL_PROVIDER_FOR,
  defaultCapabilityRoutes,
  useProviderStore,
} from './providerStore';
export type { NewProviderInput, ProviderImportResult } from './providerStore';
export {
  liveCapabilityDeps,
  resolveAllCapabilities,
  resolveCapability,
  routeFor,
  shouldLoadLocalTextModel,
} from './capabilityRouter';
export type { CapabilityRoute, CapabilityRouterDeps } from './capabilityRouter';
export {
  hasLocalTextModelRelease,
  releaseLocalTextModel,
  setLocalTextModelRelease,
} from './capabilityMemory';
export {
  PROVIDER_QR_PREFIX,
  buildProviderBundle,
  decodeProviderConfig,
  encodeProviderConfig,
  fromQrPayload,
  toQrPayload,
  validateProviderBundle,
} from './qrConfigCodec';
export { checkProviderHealth, fetchProviderModels, modelsUrl } from './providerEndpoint';
export {
  getProviderApiKey,
  removeProviderApiKey,
  storeProviderApiKey,
} from './providerKeychain';
