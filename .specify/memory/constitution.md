# BD-ai Constitution

## Core Principles

### I. Offline First (NON-NEGOTIABLE)

Every feature keeps working with the radio off. Local inference stays on-device (llama.rn,
whisper.rn, LiteRT, Kokoro TTS, q8_0 KV cache, Flash Attention) and automatic offline fallback is
never removed. No mandatory cloud server, no hardcoded personal or service URL, no telemetry that
gates a feature. API keys live only in the OS keychain / Android Keystore.

### II. Read Aloud defaults to Android system TTS

Android's own TextToSpeech (`BdTtsModule`) is the default read-aloud engine: it works immediately
on a fresh install, offline, with low RAM and zero downloads. Kokoro TTS packs stay optional and
selectable. When the user explicitly selects a Kokoro pack it must genuinely load and play; the app
must never silently swap back to Android TTS behind that choice. It may explain the failure and
offer the download, but it must not pretend the pack spoke.

### III. Permissive licences only

Dependencies and bundled assets are MIT, Apache-2.0, BSD or ISC (Kokoro-82M is Apache-2.0). No
copyleft, no unknown-licence binaries. No circular imports.

### IV. Red test first, then the fix

A bug fix starts with a test that fails for the right reason (not a constructor error, not a mock
that cannot fail), then the smallest change that makes it pass. Verify with `npx tsc --noEmit`,
`eslint .` and targeted Jest with `--runInBand` before review.

### V. Builds happen on CI, never on the phone

`./gradlew` is never run locally: this phone has 8 GB of RAM and a build takes the app down. APKs
come from GitHub Actions — `build-debug-apk.yml` (display name "Build Release APK") — not
`release.yml`.

### VI. Branch, review, then `main`

Work happens on a branch (`fix/…`, `feat/…`). `main` only receives reviewed, verified work after
the Reviewer signs off and the user approves. Nothing is pushed, published or merged on a
colleague's say-so.

## Technical Constraints

- **Memory budget**: target 8 GB total device RAM. Unload models when switching, release audio
  buffers on `onEnded`/`dispose`, and warn plainly when RAM is tight instead of crashing.
- **One engine at a time**: the active TTS engine is explicit state (`ttsEngine()`), never an
  implicit fallback chain. Kokoro and Android TTS never speak over each other.
- **Downloads**: files are pinned by SHA-256 where possible, verified before use, and never
  overwrite a newer on-disk copy. A failure names the exact missing asset.
- **UI**: colours come from `palettes.ts` tokens; no per-component hex. Light and Dark Mode both
  meet WCAG AA.

## Development Workflow

1. Spec Kit: `/speckit.bug.assess` → plan → `/speckit.bug.fix` → `/speckit.bug.test`.
2. Small tasks, one owner at a time; the Lead splits work, the Developer implements, the Reviewer
   verifies independently.
3. Quality gates: `npx tsc --noEmit`, `eslint .`, targeted Jest `--runInBand`, reviewer signoff.
4. Ship: push the branch, open it for review, then build the APK on CI and post the run number.

## Governance

This constitution supersedes habits and older docs. Amendments need a written reason, the
Reviewer's signoff and the user's approval, and bump the version below. Reviews must check
compliance with Principles I–VI explicitly; a violation blocks signoff.

**Version**: 1.0.0 | **Ratified**: 2026-12-17 | **Last Amended**: 2026-12-17
