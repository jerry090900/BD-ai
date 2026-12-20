# Phase 2 - RAM & hardware stability: fix report

Branch `fix/phase2-ram-hardware`, cut from `main` at `2bc5c9685`. No push until signoff.

## Commits

- `1b5826483` Model settings is a read: the context/max-token clamp no longer persists on mount.
- `34e8dc693` NPU failure persists even when the GPU fallback succeeds; boot thread probe.
- `74746addb` Voice pipeline released before a model load; bullet pause in the TTS normalizer.
- `a945ac796` GPU layers reported from the context that loaded; thread probe pinned; dispose join.
- Keep-alive (this commit): optional `mediaProcessing` foreground service.

## Accelerator fallback persistence (closed)

`applyLoadedContext` saves `inferenceBackend` + `acceleratorFallback` when an accelerator was
requested (backend not CPU, `requestedGpuLayers > 0`), the layers were not RAM-capped, and the
loaded context did not serve on GPU (`gpuAttemptFailed || !gpuEnabled`). It saves `OPENCL`
when the GPU served (an NPU failure followed by a GPU fallback keeps the GPU) and `CPU`
otherwise, with the reason `capabilityReason || gpuReason || acceleratorError`. A RAM-capped
load and a 0-layer request save nothing. Re-test clears both the record and reason (pinned in
`ModelSettingsScreen.test.tsx`). `__tests__/unit/services/llmAcceleratorFallback.test.ts`
covers all four sub-paths through the real `loadModel` plus the 0-layer request.

## Device-test follow-up (Issues 1 & 3; Issue 2 log-gated)

- **Issue 1 (missing reason / Re-test):** fixed by the persistence gate above. Both refusal
  sub-paths (OpenCL capability refusal, init succeeded with native `gpu:false`) now save the
  reason instead of only logging it.
- **Issue 3 (Kokoro pauses/stops):** `kokoroSpeak` prefetches the next chunk while the
  current one plays (one `next()` in flight at a time, at most 2 chunks buffered), skips
  empty chunks instead of letting `playKokoroChunk` throw, and drops prefetched audio on
  stop, voice switch and dispose. Normalizer adds `,` to the bullet guard and collapses
  accidental `..` while keeping `...`. Tests: `kokoroChunkStream.test.ts` and
  `ttsTextNormalizer.test.ts`.
- **Issue 2 (LLM reload every turn):** frozen until the two-turn `[LLM]`/`[GEN-SM]`/
  `[ModelLoad]` device log (with `threads=` and `loadKvSession`) decides the `ended-early`
  vs vision-repair path. Full unfiltered Copy All confirmed the `19:01:27 → 19:06:31` gap
  is empty, so the next build carries `[DIAG]` logging (below) to name the unloader.

## `[DIAG]` reads for Issue 2 and Settings → Providers polish

- **Three `[DIAG]` lines (no behaviour change, Issue 2 stays frozen):**
  - `modelReadiness.ts` before `isModelReady`: `[DIAG] ready? loadedTextModelId=… ctxUsable=…
    loadedPath=… modelPath=…` (via new `engines.textResidencyFor`).
  - `activeModelService/index.ts` on entry to `doUnloadTextModelLocked`:
    `[DIAG] unloadText keepSelection=… loadedId=… stack=…`.
  - `llm.ts` outer `loadModel` catch: `[DIAG] loadModel catch: path=… err=… stack=…`.
  - `src/utils/diagStack.ts`: `compactStack(limit)` keeps the top frames on ONE line (≤700
    chars) so the 500-entry Debug Logs ring holds them; all lines go through `logger` (ring
    + `offgrid-debug.log`), phone-only via Settings → Analytics → Report a problem.
- **Providers URL normalization (`providerEndpoint.ts`):** `normalizeBaseUrl`, `apiUrl`,
  `modelsUrl`, `chatCompletionsUrl`. Trailing slashes and an existing `/v1` suffix never
  produce `/v1/v1/models` or `/v1/v1/chat/completions`; `openAICompatibleProvider` and the
  LM Studio / server-type probes in `httpClientUtils` now use the shared helpers.
  Tests: `__tests__/unit/services/providers/providerEndpoint.test.ts`.
- **Providers screen layout:** root is a `SafeAreaView` with `edges={['top']}` (status bar
  no longer clips the title); the capability trigger is a dedicated `capabilityTrigger`
  (flex-shrink, maxWidth 60%, right-aligned) and the value `Text` is `numberOfLines={1}`
  `ellipsizeMode="tail"` in `colors.text` (AA contrast token) so names like `APINex` stay
  on one line. Tests in `ProvidersScreen.test.tsx`.
- **Checks:** changed files `tsc --noEmit` — only pre-existing `llm.ts` implicit-any;
  eslint 0 errors; targeted Jest `--runInBand` — issue suites, provider suites,
  `modelReadiness`, `httpClient`: green (pre-existing 9 failures in
  `openAICompatibleStream.test.ts` confirmed on `1ab81870b` with the working tree stashed).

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
