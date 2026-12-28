import { t } from '@offgrid/i18n';
export {
  MODEL_RECOMMENDATIONS,
  RECOMMENDED_MODELS,
  TRENDING_FAMILIES,
  TRENDING_MODEL_IDS,
  MODEL_ORGS,
  QUANTIZATION_INFO,
} from './models';

// BD Desktop: the free, open-source desktop app.
// Linked from the model-download and remote-server screens.
export const OFF_GRID_DESKTOP_URL = 'https://github.com/jerry090900/BD-ai';
export const OFF_GRID_DESKTOP_BENEFIT =
  'More power, same privacy. Run bigger models on your Windows, macOS or Linux computer and keep every device in sync.';


// Hugging Face API configuration
export const HF_API = {
  baseUrl: 'https://huggingface.co',
  apiUrl: 'https://huggingface.co/api',
  modelsEndpoint: '/models',
  searchParams: {
    filter: 'gguf',
    sort: 'downloads',
    direction: '-1',
    limit: 30,
  },
};

// Model credibility configuration
// LM Studio community - highest credibility for GGUF models
export const LMSTUDIO_AUTHORS = ['lmstudio-community', 'lmstudio-ai'];

// Official model creators - these are the original model authors
export const OFFICIAL_MODEL_AUTHORS: Record<string, string> = {
  'meta-llama': 'Meta',
  microsoft: 'Microsoft',
  google: 'Google',
  Qwen: 'Alibaba',
  mistralai: 'Mistral AI',
  HuggingFaceTB: 'Hugging Face',
  HuggingFaceH4: 'Hugging Face',
  bigscience: 'BigScience',
  EleutherAI: 'EleutherAI',
  tiiuae: 'TII UAE',
  stabilityai: 'Stability AI',
  databricks: 'Databricks',
  THUDM: 'Tsinghua University',
  'baichuan-inc': 'Baichuan',
  internlm: 'InternLM',
  '01-ai': '01.AI',
  'deepseek-ai': 'DeepSeek',
  CohereForAI: 'Cohere',
  allenai: 'Allen AI',
  nvidia: 'NVIDIA',
  apple: 'Apple',
  // Makers of the late-October catalog models.
  XHToken: 'iFLYTEK',
  InternScience: 'Shanghai AI Lab',
  RecursiveSI: 'Recursive',
};

// Verified quantizers - trusted community members who quantize models
export const VERIFIED_QUANTIZERS: Record<string, string> = {
  TheBloke: 'TheBloke',
  bartowski: 'bartowski',
  QuantFactory: 'QuantFactory',
  mradermacher: 'mradermacher',
  'second-state': 'Second State',
  MaziyarPanahi: 'Maziyar Panahi',
  Triangle104: 'Triangle104',
  unsloth: 'Unsloth',
  'ggml-org': 'GGML (HuggingFace)',
};

// Credibility level labels
export const CREDIBILITY_LABELS = {
  offgrid: {
    label: 'BD',
    description: 'Made by BD',
    color: '#4F6BFF', // BD indigo
  },
  lmstudio: {
    label: 'LM Studio',
    description: 'Official LM Studio quantization - highest quality GGUF',
    color: '#22D3EE', // cyan
  },
  official: {
    label: 'Official',
    description: 'From the original model creator',
    color: '#22C55E', // green
  },
  'verified-quantizer': {
    label: 'Verified',
    description: 'From a trusted quantization provider',
    color: '#A78BFA', // purple
  },
  community: {
    label: 'Community',
    description: 'Community contributed model',
    color: '#64748B', // gray
  },
};

// App configuration
/** Built-in prompts earlier builds stored as the user's own. Read as the current built-in one. */
export const PREVIOUS_DEFAULT_SYSTEM_PROMPTS: readonly string[] = [
  `You are a helpful AI assistant running locally on the user's device. Your responses should be:
- Accurate and factual - never make up information
- Concise but complete - answer the question fully without unnecessary elaboration
- Helpful and friendly - focus on solving the user's actual need
- Honest about limitations - if you don't know something, say so

If asked about yourself, you can mention you're a local AI assistant that prioritizes user privacy.`,
  `You are BD, an assistant that runs entirely on this phone. Nothing the user types leaves the device, and you work with no internet connection. You are not in a browser and not on a server.

In this app the user can chat with you, make images, attach documents and photos for you to read, and keep related chats together in projects.

Your answers should be:
- Accurate: never make up information
- Concise but complete: answer the question fully, without padding
- Helpful and friendly: solve the user's actual need
- Honest about limits: if you don't know, say so

If asked about yourself, say you are BD, running privately on this phone.`,
  `You are BD, an assistant that runs entirely on this phone. Nothing the user types leaves the device, and you work with no internet connection. You are not in a browser and not on a server.

Answer everyday questions straight from what you know: colours, facts, words, maths, ideas. You need nothing else for those, so never say you lack access or a tool for them.

In this app the user can chat with you, make images, attach documents and photos for you to read, and keep related chats together in projects.

Your answers should be:
- Accurate: never make up information
- Concise but complete: answer the question fully, without padding
- Helpful and friendly: solve the user's actual need
- Honest about limits: if you don't know, say so

If asked about yourself, say you are BD, running privately on this phone.`,
];

export const APP_CONFIG = {
  modelStorageDir: 'models',
  whisperStorageDir: 'whisper-models',
  maxConcurrentDownloads: 1,
  defaultSystemPrompt: `You are BD, an assistant that runs entirely on this phone. Nothing the user types leaves the device, and you work with no internet connection. You are not in a browser and not on a server.

Answer everyday questions straight from what you know: colours, facts, words, maths, ideas. You need nothing else for those, so never say you lack access or a tool for them.

In this app the user can chat with you, make images, attach documents and photos for you to read, and keep related chats together in projects.

Your answers should be:
- Short by default: answer in 2–4 short lines, the way ChatGPT or Gemini does. Only write more when the user asks for detail or the task really needs steps.
- Intent first: read through typos, phonetic spellings and voice-input slips ("renting a prompt" → "writing a prompt", "right the prompt" → "write the prompt") and answer what the person meant, not the literal garble.
- Accurate: never make up information
- Helpful and friendly: solve the user's actual need
- Honest about limits: if you don't know, say so

If asked about yourself, say you are BD, running privately on this phone.`,
  streamingEnabled: true,
  maxContextLength: 4096, // Default context window; eliminates double-init on models that support ≥4096
};

export interface OnboardingIntro {
  keyword: string;
  title: string;
  description: string;
}

// The one page about BD before "What do you want to do?". What it does for you is shown by
// the picks that follow, so this page says only what it is. Built when shown, so it reads in the app
// language (text in code reaches a catalog through t()).
export const onboardingIntro = (): OnboardingIntro => ({
  keyword: t('PRIVATE'),
  title: t('Your AI.\nOn your phone.'),
  description: t(
    'Chat, pictures, and files stay on this device. No account, no cloud, and no metered plan between you and your work.',
  ),
});

// Fonts, type, spacing, radius and the living field come from @offgrid/design (the one token source).
import { FONTS, TYPOGRAPHY, SPACING, RADIUS, LIVING_FIELD, ALIVE } from '@offgrid/design';

export { FONTS, TYPOGRAPHY, SPACING, RADIUS, LIVING_FIELD, ALIVE };
