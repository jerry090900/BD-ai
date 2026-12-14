/**
 * LLM Provider Types
 *
 * Core abstraction for all LLM providers (local and remote).
 * All providers implement this unified interface for seamless switching.
 */

import { Message, GenerationMeta } from '../../types';

/** Provider types */
export type ProviderType = 'local' | 'openai-compatible' | 'anthropic';

/**
 * What kind of backend a saved provider profile is.
 * - `local-gguf` / `local-litert`: the on-device text engines (llama.rn, LiteRT).
 * - `local-kokoro`: the on-device neural voice (Kokoro-82M).
 * - `local-whisper`: the on-device speech-to-text engine (whisper.rn / LiteRT).
 * - `openai-compatible`: any OpenAI-shaped HTTP endpoint the person configures (Ollama,
 *   LM Studio, OpenRouter, a PC on the LAN, or their own Kaggle/Colab tunnel).
 */
export type ProviderKind =
  | 'local-gguf'
  | 'local-litert'
  | 'local-kokoro'
  | 'local-whisper'
  | 'openai-compatible';

/** The capabilities a provider can be assigned to. */
export type CapabilityName = 'chat' | 'reasoning' | 'vision' | 'tts' | 'stt';

/** Every capability, in the order the settings screen lists them. */
export const CAPABILITY_NAMES: readonly CapabilityName[] = [
  'chat',
  'reasoning',
  'vision',
  'tts',
  'stt',
] as const;

/**
 * The provider kinds each capability can actually use. The pickers read this one map, so a
 * Whisper STT engine or a Kokoro voice never shows up under Chat, Reasoning or Vision (and
 * vice versa) instead of each screen filtering on its own.
 */
export const CAPABILITY_PROVIDER_KINDS: Record<CapabilityName, readonly ProviderKind[]> = {
  chat: ['local-gguf', 'local-litert', 'openai-compatible'],
  reasoning: ['local-gguf', 'local-litert', 'openai-compatible'],
  vision: ['local-gguf', 'local-litert', 'openai-compatible'],
  tts: ['local-kokoro'],
  stt: ['local-whisper'],
};

/**
 * A configured backend a capability can route to.
 * Secrets are never part of this record: an API key lives in the OS keychain, and
 * `hasApiKey` only says whether one is stored.
 */
export interface ProviderProfile {
  /** Stable id (`local-gguf`, `local-kokoro`, or a generated id for a remote endpoint). */
  id: string;
  /** What a person reads in Settings → Providers ("Ollama on my PC"). */
  name: string;
  kind: ProviderKind;
  /** OpenAI-compatible base URL (no `/v1/chat/completions` suffix required). */
  baseUrl?: string;
  /** A friendly preset that shaped the URL/model defaults. */
  preset?: 'ollama' | 'lmstudio' | 'openrouter' | 'kaggle' | 'colab' | 'custom' | 'local';
  /** The model id used when a capability route names this provider without one. */
  modelId?: string;
  /** Model ids last seen at `/v1/models` (a cache for the picker; never trusted blindly). */
  models?: string[];
  /** True when an API key is stored in the keychain for this profile. */
  hasApiKey?: boolean;
  /** True for the engines that run on this phone. */
  isLocal?: boolean;
  createdAt: string;
  updatedAt: string;
}

/** One capability's chosen backend. `providerId: 'local'` means the on-device default. */
export interface CapabilityAssignment {
  providerId: string;
  /** Model id within the provider; empty when the provider picks its own. */
  modelId: string;
}

/** The preferred backend for every capability. */
export type CapabilityRoutes = Record<CapabilityName, CapabilityAssignment>;

/** The result of pinging a provider (Settings → Providers "Test"). */
export interface ProviderHealth {
  ok: boolean;
  /** Round trip in milliseconds (0 when the request never started). */
  latencyMs: number;
  /** A person-readable reason when `ok` is false. */
  error?: string;
  /** Models the endpoint listed, when the check fetched them. */
  models?: string[];
}

/** One provider in a portable bundle: everything but the secret, unless explicitly opted in. */
export interface ProviderConfigEntry
  extends Pick<ProviderProfile, 'name' | 'kind' | 'baseUrl' | 'preset' | 'modelId' | 'models'> {
  /**
   * Only present when the export explicitly opted in to secrets. Imports place it
   * in the OS keychain, never in the persisted profile.
   */
  apiKey?: string;
}

/** A capability route in a portable bundle, by provider name (ids are device-specific). */
export type PortableRoutes = Record<
  CapabilityName,
  { providerName: string; modelId: string }
>;

/** A portable provider configuration (QR / JSON), never carrying a secret by default. */
export interface ProviderConfigBundle {
  /** Format version, so an old export stays importable. */
  version: 1;
  exportedAt: string;
  /** Endpoint presets: name, kind, base URL and model, but no key unless opted in. */
  providers: ProviderConfigEntry[];
  /** The capability choices by provider name, so a new phone routes like the old one. */
  routes?: PortableRoutes;
}

/** Capabilities a provider may support */
export interface ProviderCapabilities {
  /** Supports vision/image input */
  supportsVision: boolean;
  /** Supports function/tool calling */
  supportsToolCalling: boolean;
  /** Supports extended thinking/reasoning */
  supportsThinking: boolean;
  /**
   * Whether the server honors `chat_template_kwargs.enable_thinking` to toggle
   * reasoning per request. This is a TRANSPORT capability discovered from the
   * server (llama.cpp /props template exposes the switch; LM Studio confirmed it
   * via probe), not something to infer from the endpoint — so the request builder
   * gates on this flag instead of sniffing the port.
   */
  acceptsThinkingKwarg?: boolean;
  /** This model accepts thinking levels, but cannot turn thinking off. */
  thinkingLevelsOnly?: boolean;
  /** Maximum context window length (if known) */
  maxContextLength?: number;
  /** Provider name for display */
  providerName?: string;
}

/** Result of a generation completion */
export interface CompletionResult {
  /** Generated content */
  content: string;
  /** Reasoning/thinking content (if supported) */
  reasoningContent?: string;
  /** Structured provider reasoning that must be replayed unchanged during tool use. */
  reasoningDetails?: Array<Record<string, unknown>>;
  /** Generation metadata */
  meta?: GenerationMeta;
  /** Tool calls made (if any) */
  toolCalls?: ToolCallResult[];
}

/** Tool call result from generation */
interface ToolCallResult {
  /** Tool call ID */
  id?: string;
  /** Tool name */
  name: string;
  /** Tool arguments as JSON string */
  arguments: string;
}

/** Options for generation */
export interface GenerationOptions {
  /** Sampling temperature */
  temperature?: number;
  /** Maximum tokens to generate */
  maxTokens?: number;
  /** Top-p sampling */
  topP?: number;
  /** Top-k sampling */
  topK?: number;
  /** Repeat penalty */
  repeatPenalty?: number;
  /** Seed for reproducibility */
  seed?: number;
  /** System prompt override */
  systemPrompt?: string;
  /** Tools available for calling */
  tools?: ToolDefinition[];
  /** Stop sequences */
  stopSequences?: string[];
  /** Whether to enable thinking/reasoning mode (Ollama: sends "think" param; others: parsed from response) */
  enableThinking?: boolean;
  /** User's existing thinking budget; providers translate it when they support levels. */
  reasoningBudget?: number;
}

/** Tool definition for function calling */
interface ToolDefinition {
  /** Tool type (always "function" for now) */
  type: 'function';
  /** Function definition */
  function: {
    /** Function name */
    name: string;
    /** Function description */
    description: string;
    /** Parameters schema (JSON Schema) */
    parameters: Record<string, unknown>;
  };
}

/** Callbacks for streaming generation */
export interface StreamCallbacks {
  /** Called for each token/chunk */
  onToken: (token: string) => void;
  /** Called for reasoning/thinking content */
  onReasoning?: (content: string) => void;
  /** Called when generation completes */
  onComplete: (result: CompletionResult) => void;
  /** Called on error */
  onError: (error: Error) => void;
}


/**
 * LLM Provider Interface
 *
 * All LLM providers (local and remote) implement this interface.
 * The registry uses this to route generation requests to the correct provider.
 */
export interface LLMProvider {
  /** Unique provider identifier */
  readonly id: string;
  /** Provider type */
  readonly type: ProviderType;
  /** Current capabilities */
  readonly capabilities: ProviderCapabilities;

  // Model Management

  /** Load a model for generation */
  loadModel(modelId: string): Promise<void>;

  /** Unload the current model */
  unloadModel(): Promise<void>;

  /** Check if a model is currently loaded */
  isModelLoaded(): boolean;

  /** Get the ID of the currently loaded model (if any) */
  getLoadedModelId(): string | null;

  // Generation

  /**
   * Generate a response for the given messages.
   * Streaming callbacks are used for real-time updates.
   */
  generate(
    messages: Message[],
    options: GenerationOptions,
    callbacks: StreamCallbacks
  ): Promise<void>;

  /**
   * Stop any ongoing generation.
   * Returns partial content if any was generated.
   */
  stopGeneration(): Promise<void>;

  // Utility

  /** Get token count for text (approximate for remote providers) */
  getTokenCount(text: string): Promise<number>;

  /** Check if the provider is ready for generation */
  isReady(): Promise<boolean>;

  /** Clean up resources */
  dispose?(): Promise<void>;
}
