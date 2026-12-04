<div align="center">

<img src="src/assets/logo.png" alt="BD Logo" width="120" />

# BD

### The Swiss Army Knife of On-Device AI

**Chat. Generate images. Use tools. See. Listen. All on your phone. All offline. Your chats and files never leave your device.**

Anonymous stats and crash reports are off unless you turn them on, and never include your prompts, replies or files. See [what we share](docs/ANALYTICS.md).

[![GitHub stars](https://img.shields.io/github/stars/jerry090900/BD-ai?style=social)](https://github.com/jerry090900/BD-ai)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Android APK](https://img.shields.io/badge/Android-Download%20APK-brightgreen?logo=android)](https://github.com/jerry090900/BD-ai/releases/latest)
[![Platform](https://img.shields.io/badge/Platform-Android%20%7C%20iOS%20%7C%20macOS-green.svg)](#install)
[![codecov](https://codecov.io/gh/jerry090900/BD-ai/graph/badge.svg)](https://codecov.io/gh/jerry090900/BD-ai)
</div>

---

## Not just another chat app

Most "local LLM" apps give you a text chatbot and call it a day. BD is a **complete offline AI suite** — text generation, image generation, vision AI, voice transcription, tool calling, and document analysis, all running natively on your phone's hardware.

---

## What can it do?


**Text Generation** — Run Qwen 3, Llama 3.2, Gemma 3, Phi-4, and any GGUF model. Streaming responses, thinking mode, markdown rendering, 15-30 tok/s on flagship devices. Bring your own `.gguf` files too.

**GPU & NPU Acceleration** — Your phone has silicon sitting idle. BD uses it. Adreno GPUs via OpenCL run 20-40 tok/s on a Snapdragon 8 Gen 2+, against 15-30 on CPU; Apple Silicon uses Metal. The app detects what your device has and defaults to the fastest backend that works, and you can override it in Settings. The Hexagon NPU (Snapdragon) is there too, marked experimental because it is — it only accelerates `Q4_0` and `Q8_0` quants, a K-quant silently falls back to CPU, and some model architectures come out garbled on it. Models that can actually use the GPU or NPU are badged in the model list, so you pick the right quant before you download 4GB.

**Remote LLM Servers** — Connect to any OpenAI-compatible server on your local network (Ollama, LM Studio, LocalAI). Discover models automatically, stream responses via SSE, store API keys securely in the system keychain. Switch seamlessly between local and remote models.

**Tool Calling** — Models that support function calling can use built-in tools: web search, calculator, date/time, device info, and knowledge base search. Automatic tool loop with runaway prevention. Clickable links in search results.

**Project Knowledge Base** — Upload PDFs and text documents to a project's knowledge base. Documents are chunked, embedded on-device with a bundled MiniLM model, and retrieved via cosine similarity — all stored locally in SQLite. The `search_knowledge_base` tool is automatically available in project conversations.

**Image Generation** — On-device Stable Diffusion with real-time preview. NPU-accelerated on Snapdragon (5-10s per image), Core ML on iOS. 20+ models including Absolute Reality, DreamShaper, Anything V5.

**Vision AI** — Point your camera at anything and ask questions. SmolVLM, Qwen3-VL, Gemma 3n — analyze documents, describe scenes, read receipts. ~7s on flagship devices.

**Voice Input** - On-device Whisper speech-to-text. Tap the microphone to start and stop, or use Auto and Hands-free modes. No audio ever leaves your phone.

**Document Analysis** — Attach PDFs, code files, CSVs, and more to your conversations. Native PDF text extraction on both platforms.

**AI Prompt Enhancement** — Simple prompt in, detailed Stable Diffusion prompt out. Your text model automatically enhances image generation prompts.

**Memory You Can See and Control** — A phone has finite RAM, and a 4GB model does not politely share it. The model manager shows you what is resident right now and what each one is costing you in RAM, with a per-model eject. **Model Loading** picks the policy: *Lean* keeps one model in memory at a time, *Balanced* co-resides models that fit and swaps the ones that don't, *Aggressive* commits a larger share of RAM so bigger models load. If a load is refused, **Load Anyway** overrides it — your device, your call. When a model gets evicted mid-conversation, the chat says so and offers to bring it back rather than silently failing.

**Download Manager** — Three downloads run at once, the rest FIFO-queue and show as *Queued* instead of quietly stalling. Pause, resume, retry, cancel. Downloads survive backgrounding the app.

---

## Performance

| Task | Flagship | Mid-range |
|------|----------|-----------|
| Text generation (CPU) | 15-30 tok/s | 5-15 tok/s |
| Text generation (GPU / OpenCL) | 20-40 tok/s | — |
| Image gen (NPU) | 5-10s | — |
| Image gen (CPU) | ~15s | ~30s |
| Vision inference | ~7s | ~15s |
| Voice transcription | Real-time | Real-time |

Tested on Snapdragon 8 Gen 2/3, Apple A17 Pro. Results vary by model size and quantization.

---

<a name="install"></a>
## Install

<div align="center">
<table><tr>
<td align="center"><a href="https://github.com/jerry090900/BD-ai/releases/latest"><img src="https://img.shields.io/badge/Android-Download%20APK-3DDC84?logo=android&logoColor=white&style=for-the-badge" alt="Download the Android APK" height="54" /></a></td>
</tr></table>
</div>

On Android, install the APK from the [**latest GitHub release**](https://github.com/jerry090900/BD-ai/releases/latest).

### Build from source

```bash
git clone https://github.com/jerry090900/BD-ai.git
cd BD
npm install

# Android
cd android && ./gradlew clean && cd ..
npm run android

# iOS
cd ios && pod install && cd ..
npm run ios
```

> Requires Node.js 20+, JDK 17 / Android SDK 36 (Android), Xcode 15+ (iOS). See [full build guide](docs/ARCHITECTURE.md#building-from-source).

---

## Testing

[![CI](https://github.com/jerry090900/BD-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/jerry090900/BD-ai/actions/workflows/ci.yml)
[![codecov](https://codecov.io/gh/jerry090900/BD-ai/graph/badge.svg)](https://codecov.io/gh/jerry090900/BD-ai)

Tests run across three platforms on every PR:

| Platform | Framework | What's covered |
|----------|-----------|----------------|
| React Native | Jest + RNTL | Stores, services, components, screens, contracts |
| Android | JUnit | LocalDream, DownloadManager, BroadcastReceiver |
| iOS | XCTest | PDFExtractor, CoreMLDiffusion, DownloadManager |

```bash
npm test              # Run all tests (Jest + Android + iOS)
```

This project is tested with BrowserStack.

---

## Documentation

| Document | Description |
|----------|-------------|
| [Architecture & Technical Reference](docs/ARCHITECTURE.md) | System architecture, design patterns, native modules, performance tuning |
| [Codebase Guide](docs/standards/CODEBASE_GUIDE.md) | Comprehensive code walkthrough |
| [Design philosophy](../brand/DESIGN_PHILOSOPHY.md) | The one design philosophy for every BD surface (Mobile profile included) |

---

## Community

Open an issue or discussion on [**GitHub**](https://github.com/jerry090900/BD-ai) — ask questions, share feedback, and connect with other BD users and contributors.

---

## Contributing

Contributions welcome! Fork, branch, PR. See [development guidelines](docs/ARCHITECTURE.md#contributing) for code style and the [codebase guide](docs/standards/CODEBASE_GUIDE.md) for patterns.

---

## Acknowledgments

Built on the shoulders of giants:
[llama.cpp](https://github.com/ggerganov/llama.cpp) | [whisper.cpp](https://github.com/ggerganov/whisper.cpp) | [llama.rn](https://github.com/mybigday/llama.rn) | [whisper.rn](https://github.com/mybigday/whisper.rn) | [local-dream](https://github.com/xororz/local-dream) | [ml-stable-diffusion](https://github.com/apple/ml-stable-diffusion) | [MNN](https://github.com/alibaba/MNN) | [Hugging Face](https://huggingface.co)

---

## Star History

<a href="https://www.star-history.com/?repos=jerry090900%2FBD&type=date&legend=top-left">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=jerry090900/BD-ai&type=date&theme=dark&legend=top-left&sealed_token=d1NvdHkxMRYA5HzG4HHcLDnnNhj976V0-Ofw_LKDg38CF9bluDsbRYsDxM8LEom7XSb5CbN9VHh8vpKJOkzOvDYZF1agMvBHd_p7GV7nRGWXsQ0G01GIAQ" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=jerry090900/BD-ai&type=date&legend=top-left&sealed_token=d1NvdHkxMRYA5HzG4HHcLDnnNhj976V0-Ofw_LKDg38CF9bluDsbRYsDxM8LEom7XSb5CbN9VHh8vpKJOkzOvDYZF1agMvBHd_p7GV7nRGWXsQ0G01GIAQ" />
   <img alt="Star History Chart" src="https://api.star-history.com/chart?repos=jerry090900/BD-ai&type=date&legend=top-left&sealed_token=d1NvdHkxMRYA5HzG4HHcLDnnNhj976V0-Ofw_LKDg38CF9bluDsbRYsDxM8LEom7XSb5CbN9VHh8vpKJOkzOvDYZF1agMvBHd_p7GV7nRGWXsQ0G01GIAQ" />
 </picture>
</a>

<div align="center">

**BD** — Your AI, your device, your data.

*No cloud. Your chats and files never leave your device. Just AI that works anywhere.*

[Open an issue on GitHub](https://github.com/jerry090900/BD-ai/issues)

</div>
