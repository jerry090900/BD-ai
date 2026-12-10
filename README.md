<div align="center">

<img src="src/assets/logo.png" alt="BD-ai logo" width="150" />

# BD-ai

### Your personal AI command center for Android

**Local AI, connected AI servers, tools, and personal knowledge — brought together in one private Android workspace.**

</div>

---

## What BD-ai is

BD-ai is an Android-first AI workspace built to put you in control of how your assistant works. Use on-device models when you want local processing, or connect an AI server you choose when you need more capability. Keep your conversations, projects, and knowledge organized in one place.

## Core capabilities

- **Local AI models** — Run supported GGUF models on your Android device, with streaming responses and model controls.
- **Your own AI servers** — Connect to OpenAI-compatible endpoints on your network or hosted by a provider you choose.
- **Tools and web search** — Let compatible models use available tools such as web search, calculator, date and time, device information, and knowledge search.
- **Project knowledge** — Add documents to a project and retrieve relevant information during conversations.
- **Image generation** — Generate images with supported on-device engines and models.
- **Vision** — Ask questions about images and camera captures using supported vision models.
- **Voice** — Use on-device speech recognition for voice input.
- **Documents** — Attach and analyze PDFs, text, code, CSV, and other supported files.
- **Memory and model controls** — Manage model residency and the resources used by local models.
- **Background downloads** — Manage model downloads with pause, resume, retry, and cancel controls.

Availability and performance depend on the Android device, model, backend, and available memory. Remote AI features require a compatible server and network connection; local features depend on the selected model and device hardware.

## Android

BD-ai is focused on Android. iOS, macOS, and web builds are not part of the supported product target.

### Build from source

Requirements:

- Node.js 20 or newer
- JDK 17
- Android SDK and Android build tools
- Android NDK and CMake versions configured by the project

```bash
git clone https://github.com/jerry090900/BD-ai.git
cd BD-ai
npm install
cd android
./gradlew assembleDebug
```

The debug APK is generated under `android/app/build/outputs/apk/debug/`.

## Development checks

```bash
npm test -- --runInBand
cd android
./gradlew testDebugUnitTest
./gradlew lintDebug
```

Run the checks supported by your local environment before publishing a build. Hardware-dependent AI features should also be tested on real Android devices.

## Privacy and control

Choose whether a conversation uses a local model or a remote server. A remote server receives the information required to process the request, so review that server's privacy policy and configuration before connecting. Keep API credentials private and use trusted endpoints.

## Contributing

Issues and contributions are welcome. Please include your Android version, device model, app build, and relevant logs when reporting a bug. Never include API keys, passwords, or private conversation content in issue reports.

---

**BD-ai — Your AI. Your device. Your choice.**
