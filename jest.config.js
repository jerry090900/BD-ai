const path = require('node:path');
const fs = require('node:fs');

// Suites under THIS repo's __tests__ that import the private @offgrid/pro package.
// That package is not part of this build, so they are always ignored and the package
// itself resolves to a null stub.
const proDependentTestPaths = [
  '/__tests__/pro/',
  '/__tests__/integration/pro/',
  '/__tests__/unit/audio/',
  '/__tests__/unit/engine/',
  '/__tests__/integration/audio/',
  '__tests__/unit/audioProgressCaption.test.ts',
  '__tests__/unit/mcp/McpToolExtension.test.ts',
  '__tests__/unit/services/ttsService.test.ts',
  '__tests__/unit/stores/ttsStore.test.ts',
  '__tests__/integration/stores/tts.test.ts',
  '__tests__/rntl/components/ChatInputModeToggle.test.tsx',
  '__tests__/rntl/components/PlaybackControls.test.tsx',
  '__tests__/rntl/components/VoiceModelsPanel.test.tsx',
  '__tests__/rntl/components/KokoroTTSBridge.test.tsx',
  '__tests__/rntl/components/McpAddServerSheet.test.tsx',
  '__tests__/rntl/components/McpServersScreen.test.tsx',
  '__tests__/unit/tools/mcpPresets.test.ts',
  '__tests__/hardening/batch5-kokoroDownloadError.test.ts',
  '__tests__/hardening/batch5-playbackPausePreparing.test.ts',
  '__tests__/integration/generation/toolExtensionLoop.test.ts',
  '__tests__/integration/licensing/keygenAutomaticReplacement.test.ts',
  '__tests__/integration/releaseCandidateE.rendered.test.tsx',
  '__tests__/scripts/noMocksOfOurCode.test.ts',
  '__tests__/unit/sync/personalMeshRegistryCache.test.ts',
  '__tests__/integration/app/bootNotBlockedByDownloadDb.rendered.test.tsx',
  '__tests__/integration/chat/greetingSkipsRemoteTools.rendered.test.tsx',
  '__tests__/integration/chat/savedVoiceRetranscribe.rendered.test.tsx',
  '__tests__/integration/chat/syncedToolTimeline.rendered.test.tsx',
  '__tests__/integration/licensing/proRuntimeExpiry.test.ts',
  '__tests__/integration/models/voiceModelChoice.rendered.test.tsx',
  '__tests__/integration/onboarding/proBootFlow.test.ts',
  '__tests__/integration/settings/demoSeedEmailDraftScenes.rendered.test.tsx',
  '__tests__/integration/settings/devToolingReleaseGate.rendered.test.tsx',
  '__tests__/integration/sync/receivingRules.rendered.test.tsx',
  '__tests__/unit/licensing/pastedLicenseKey.test.ts',
  '__tests__/unit/licensing/proLicenseProvider.test.ts',
  '__tests__/unit/screens/DownloadManager/useVoiceDownloadItems.test.ts',
  '__tests__/unit/screens/DownloadManagerScreen/useDownloadManager.branches.test.ts',
  '__tests__/unit/services/deviceFingerprint.test.ts',
  '__tests__/unit/services/keygenClient.test.ts',
  '__tests__/unit/services/proCredentialReinstall.test.ts',
  '__tests__/unit/services/scribeEntryLink.test.ts',
  '__tests__/unit/sync/ambientSharePersistence.test.ts',
  '__tests__/unit/sync/ambientShareService.test.ts',
  '__tests__/unit/sync/availableSyncIds.test.ts',
  '__tests__/unit/sync/capacityReplacementState.test.ts',
  '__tests__/unit/sync/entitlementHostBootstrap.test.ts',
  '__tests__/unit/sync/explicitSharedFileSource.test.ts',
  '__tests__/unit/sync/fileCompletionNotificationService.test.ts',
  '__tests__/unit/sync/forgetDeviceRules.test.ts',
  '__tests__/unit/sync/forgetUnregisteredDevice.test.ts',
  '__tests__/unit/sync/keygenPersonalMeshRegistry.test.ts',
  '__tests__/unit/sync/licenceRevalidationBudget.test.ts',
  '__tests__/unit/sync/localSharedFileScan.test.ts',
  '__tests__/unit/sync/meshResidencyDecision.test.ts',
  '__tests__/unit/sync/meshResidencyPolicy.test.ts',
  '__tests__/unit/sync/mobileSharedFileForwarding.test.ts',
  '__tests__/unit/sync/modelPackageSink.test.ts',
  '__tests__/unit/sync/opLogIdentityMigration.test.ts',
  '__tests__/unit/sync/openSharedFile.test.ts',
  '__tests__/unit/sync/pairingEntitlementCredentialAdapter.test.ts',
  '__tests__/unit/sync/pairingEntitlementReplacementAdapter.test.ts',
  '__tests__/unit/sync/pairingSecretStore.test.ts',
  '__tests__/unit/sync/pairingTrustDocument.parser.test.ts',
  '__tests__/unit/sync/pairingTrustDocument.test.ts',
  '__tests__/unit/sync/receivePreferences.test.ts',
  '__tests__/unit/sync/repairDevice.test.ts',
  '__tests__/unit/sync/sharedFileMaterializer.test.ts',
  '__tests__/unit/sync/sharedFileStore.test.ts',
  '__tests__/unit/sync/sharedFileSyncService.test.ts',
  '__tests__/unit/sync/sharedFileTransfer.test.ts',
  '__tests__/unit/sync/transferHistoryStore.test.ts',
];

module.exports = {
  preset: 'react-native',
  // Balances CI's --shard runs by recorded suite run time (scripts/jest-timings.json).
  testSequencer: '<rootDir>/scripts/jest-sequencer.js',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  testMatch: ['**/__tests__/**/*.test.ts', '**/__tests__/**/*.test.tsx'],
  testPathIgnorePatterns: [
    '/node_modules/', '/android/', '/ios/', '/e2e/',
    ...proDependentTestPaths,
  ],
  // Stale agent git-worktrees under .claude/worktrees/ each carry a full repo copy (incl. their own
  // pro/package.json named @offgrid/pro), which collide in Haste's module map and make require('@offgrid/pro')
  // throw ("looked up in the Haste module map ... several different files"). Exclude them so the ONE real
  // @offgrid/pro resolves — and so those copies aren't test-collected as duplicates.
  modulePathIgnorePatterns: ['<rootDir>/.claude/worktrees/'],
  moduleNameMapper: {
    // Mirrors metro.config.js: @offgrid/i18n's JSX runtime lives in the shared repo, which has no React,
    // so its `react/jsx-runtime` must be this app's React.
    '^react/jsx-runtime$': '<rootDir>/node_modules/react/jsx-runtime.js',
    '^react/jsx-dev-runtime$': '<rootDir>/node_modules/react/jsx-dev-runtime.js',
    // Mirrors metro.config.js: the translated catalogs beside the i18n package.
    '^@offgrid/i18n/catalogs/(.*)$': '<rootDir>/stubs/offgrid/i18n/catalogs/$1',
    '^@/(.*)$': '<rootDir>/src/$1',
    // Mirrors the metro alias so tests can import pro modules that reference core.
    '^@offgrid/core/(.*)$': '<rootDir>/src/$1',
    // The private pro package is not part of this build: resolve it to the null stub
    // so suites that still import it at module scope can load.
    '^@offgrid/pro$': '<rootDir>/src/bootstrap/proStub.js',
    '^@offgrid/pro/(.*)$': '<rootDir>/src/bootstrap/proStub.js',
    // Mirrors the metro alias: 'react-native-fs' resolves to the maintained fork
    // (the only RNFS native module we ship — see metro.config.js).
    '^react-native-fs$': '<rootDir>/src/shims/react-native-fs.ts',
    // This checkout is standalone: @offgrid/* resolve to the local implementations in
    // stubs/offgrid/, exactly as metro.config.js maps them.
    '^@offgrid/design$': '<rootDir>/stubs/offgrid/design/index.js',
    '^@offgrid/failures$': '<rootDir>/stubs/offgrid/failures/index.js',
    '^@offgrid/features$': '<rootDir>/stubs/offgrid/features/index.js',
    '^@offgrid/i18n$': '<rootDir>/stubs/offgrid/i18n/index.js',
    '^@offgrid/models$': '<rootDir>/stubs/offgrid/models/index.js',
    '^@offgrid/notes$': '<rootDir>/stubs/offgrid/notes/index.js',
    '^@offgrid/notes-editor/webview-html$': '<rootDir>/stubs/offgrid/notes-editor/webview-html.js',
    '^@offgrid/rag$': '<rootDir>/stubs/offgrid/rag/index.js',
    '^@offgrid/rag/documents$': '<rootDir>/stubs/offgrid/rag/documents/index.js',
    '^@offgrid/speech$': '<rootDir>/stubs/offgrid/speech/index.js',
    '^@offgrid/sync$': '<rootDir>/stubs/offgrid/sync/index.js',
    '^@offgrid/sync/rn$': '<rootDir>/stubs/offgrid/sync/rn/index.js',
    '^@offgrid/sync/rn-discovery$': '<rootDir>/stubs/offgrid/sync/rn-discovery/index.js',
    '^@offgrid/sync/portable$': '<rootDir>/stubs/offgrid/sync/portable/index.js',
    '^@offgrid/ui$': '<rootDir>/stubs/offgrid/ui/index.js',
    '^@offgrid/writing$': '<rootDir>/stubs/offgrid/writing/index.js',
  },
  transformIgnorePatterns: ['node_modules/(?!(react-native|@react-native|@react-navigation|react-native-.*|@react-native-.*|moti|@motify|@gorhom|@shopify|@ronradtke|@op-engineering|@offgrid)/)',],
  testEnvironment: 'node',
  clearMocks: true,
  verbose: true,
  testTimeout: 10000,
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/index.ts',
    '!src/types/**',
    '!src/navigation/**',
  ],
  coverageReporters: ['text', 'text-summary', 'lcov', 'json-summary'],
  coverageThreshold: {
    // `global` gates src/ at 75. A glob key REMOVES matching files from `global` and gates
    // them separately — so the pro group below carves pro out of the src gate.
    global: {
      statements: 75,
      branches: 75,
      functions: 75,
      lines: 75,
    },
    // New standalone modules in this change set are held to 100% on every axis. Changed
    // legacy files have their NEW branches covered by the suites but aren't whole-file-100%.
    './src/services/imageModelIntegrity.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
    './src/utils/imageGenAdvice.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
    './src/services/modelLoadErrors.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
    './src/components/ImageGenAdviceCard.tsx': { statements: 100, branches: 100, functions: 100, lines: 100 },
    './src/components/VoiceRecordButton/derive.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
    // Opt-in analytics (docs/ANALYTICS.md): every new module is held to 100% on every axis.
    './src/services/analytics/analytics.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
    './src/services/analytics/client.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
    './src/services/analytics/consentPrompt.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
    './src/services/analytics/featureSnapshot.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
    './src/services/analytics/modelFacts.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
    './src/services/analytics/scrub.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
    './src/services/analytics/uncleanExit.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
    './src/services/analytics/values.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
    './src/services/problemReport.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
    './src/components/AnalyticsConsentPrompt.tsx': { statements: 100, branches: 100, functions: 100, lines: 100 },
    './src/screens/AnalyticsInfoScreen.tsx': { statements: 100, branches: 100, functions: 100, lines: 100 },
    './src/screens/SettingsAnalyticsSection.tsx': { statements: 100, branches: 100, functions: 100, lines: 100 },
  },
};
