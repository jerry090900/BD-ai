# Archived iOS project

BD AI is an Android-only app. The iOS side of the original codebase is kept
here for reference and is not built, tested or linted any more.

Moved here on 2026-12-11:

| Path | What it was |
|---|---|
| `ios/` | The Xcode project, Podfile and iOS native code |
| `.github/workflows/ios-asset-packs.yml` | Packs the bundled chat model's Apple-hosted asset packs |
| `.github/workflows/ios-register-bundled-model.yml` | Registers the bundled model's Background Assets extension |
| `.github/workflows/release-ios.yml` | Builds and releases the iOS app |
| `scripts/ios/` | iOS helper scripts (simulator id, WebDriverAgent launcher, …) |
| `scripts/ios-device.sh`, `scripts/ios-simulator-id.sh`, `scripts/test-ios.sh` | iOS build/test helpers |
| `scripts/build-ios-asset-packs.sh`, `scripts/build-video-ios.sh` | iOS asset/runtime packaging |
| `package-ios.json` | The iOS-only npm scripts removed from `package.json` |

The tree is excluded from TypeScript (`tsconfig.json`), ESLint
(`.eslintignore`), Jest (`jest.config.js` `testPathIgnorePatterns`) and Metro
(`metro.config.js` `resolver.blockList`), so the Android build and its tests
never see it.

To restore it: move the paths back, re-add the scripts from
`package-ios.json` to `package.json`, and install the iOS toolchain
(Xcode, CocoaPods).
