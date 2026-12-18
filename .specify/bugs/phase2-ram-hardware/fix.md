# Phase 2 - RAM & hardware stability: fix report

Branch `fix/phase2-ram-hardware`, cut from `main` at `2bc5c9685`. No push until signoff.

## Commits

- `1b5826483` Model settings is a read: the context/max-token clamp no longer persists on mount.
- `34e8dc693` NPU failure persists even when the GPU fallback succeeds; boot thread probe.
- `74746addb` Voice pipeline released before a model load; bullet pause in the TTS normalizer.
- `a945ac796` GPU layers reported from the context that loaded; thread probe pinned; dispose join.
- Keep-alive (this commit): optional `mediaProcessing` foreground service.

## Known test gap (documented, not forced)

`applyLoadedContext` saving `inferenceBackend = OPENCL` + `acceleratorFallback` on the
NPU-failed/GPU-served path has no direct `llm.ts` test. Reaching it needs a harness seam that
makes the HTP attempt fail while the secondary GPU attempt succeeds, which the native boundary
does not model. The behaviour is covered by:

- `initContextWithFallback` unit test: NPU failure + GPU success returns `gpuAttemptFailed: true`
  with the GPU layer count and an NPU reason.
- `captureGpuInfo` unit test: the loaded context keeps its layers, so no CPU notice is shown.

## Background keep-alive

- Off by default (`keepGenerationAlive` setting); started only from a generation the person
  began while the app is visible, stopped on finish/error/cancel.
- Android: `GenerationKeepAliveService`, `mediaProcessing` FGS, notification channel
  `bd-keep-alive`, ID `4820` (outside the floating-bubble range `4100-4199`, `4711` and the
  video ID `7413`). `onTimeout(startId, fgsType)` stops the service. A refused start
  (background, denied notifications) resolves `false` and never interrupts generation.
- JS: `generationKeepAlive.ts` with unit tests (off by default, starts/stops with the
  lifecycle, never from the background, survives refused/failed starts).
- Tradeoff (non-blocking): returning to the foreground stops the service, and it is not
  restarted if the same generation is backgrounded again (an FGS cannot legally start from
  the background).

## Environment notes

- `llama.rn` was reconciled locally to the pinned `0.13.0-b12973` with `npm install
  --ignore-scripts` (no Gradle, no native build).
- Kotlin is not compiled locally (no `./gradlew` on the phone); reviewed by hand and built by
  `build-debug-apk.yml` on the branch after signoff.
