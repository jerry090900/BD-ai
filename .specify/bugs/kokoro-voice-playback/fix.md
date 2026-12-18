# Fix: Kokoro blocks playback, VOICE row shows "—", Nicole should be removed

Slug resolution: from context (the assessment in the "star ⭐" chat; no assessment.md existed).

## What changed

1. **Nicole removed, Bella is the only companion voice**
   - `KOKORO_VOICE_OPTIONS` and `EXTRA_VOICES` list `af_bella` only.
   - `LEGACY_KOKORO_VOICES = { af_nicole: 'af_bella' }` + `normalizeKokoroVoiceId`.
   - Normalized in `setKokoroVoice`, `voiceKeyForOption`, `resolveKokoroVoiceKey`,
     `ttsPreferences` load/save and `ttsPlayerStore.setVoice`. A stored `af_nicole` is
     rewritten to `af_bella` on the next read.

2. **`af_bella.bin` bundled offline**
   - `android/app/src/main/assets/kokoro/af_bella.bin` (522240 bytes,
     SHA-256 `f69d836209b78eb8c66e75e3cda491e26ea838a3674257e9d4e5703cbaf55c8b`, Apache-2.0
     Kokoro-82M ONNX release).
   - `ensureKokoroVoice` copies it with `RNFS.copyFileAssets`, verifies the hash, then moves it
     into `kokoro-voices`. An existing file is never overwritten; the network fetch is the last
     resort and is skipped when the caller has usable pack voices (`{ network: false }`).

3. **Pack vs companion split, clear errors**
   - `isKokoroVoiceMissing` is now about the language pack record only: a missing companion
     `.bin` or unsettled phonemizer no longer flashes "not downloaded" or starts a pack
     download.
   - `modelFiles()` records the exact missing registry asset (`getLastMissingKokoroAsset`), and
     `loadPipeline` names it in `lastInitError`. When an old record lists fewer paths than the
     registry expects, it lists the recorded pack directory and matches basenames there before
     giving up (test: `kokoroDirectoryFallback.test.ts`).
   - A companion failure no longer blocks playback when the pack has voices; Bella's network
     fetch runs only when nothing else can speak.

4. **Models → VOICE row**
   - `ChatScreen` and `HomeScreen` read `ttsPlayerStore.voice` through `voiceDisplayName`
     instead of the never-set `uiModeStore.voiceSummary`, so the row shows "Bella" and agrees
     with the picker's checkmark.

## Tests

- Updated `kokoroTts.test.ts`, `kokoroVoiceHandoff.test.ts`.
- New `kokoroStoredVoiceMigration.test.ts` (stored Nicole migrates, never written back),
  `kokoroPackVsCompanion.test.ts` (pack on disk + companion absent: no notice, no network
  fetch, pack voice speaks) and `kokoroMissingAsset.test.ts` (error names `phonemizer.pte`).

## Verification

- `tsc --noEmit`: no errors in changed files (pre-existing errors elsewhere).
- `eslint` on changed files: 0 errors (pre-existing warnings only).
- Targeted Jest `--runInBand` (kokoro/tts/Tts/VoiceModels): 81 passed; 1 pre-existing failure
  in `ttsCoresidentInVoiceTurn.rendered.happy` (`@offgrid/pro` stub is null in a standalone
  checkout), unrelated to this change.
- `./gradlew` was not run.

## Phase 2 follow-up: low-RAM warning

The low-RAM gate was deferred out of Batch 2 by explicit agreement and landed as the immediate follow-up commit: an injected `getAvailableMemoryGB` probe in `kokoroTts` (no `hardwareService` import), a non-blocking warning in the player bar, and a test proving a low value warns without blocking or swapping to Android.

The TTS low-RAM probe is injected at boot from `src/bootstrap/ttsMemoryProbe.ts` (the only place that reads `hardwareService.getAvailableMemoryGB()`), so `kokoroTts`/`ttsService` stay free of the hardware import graph. A unit test pins that wiring.
