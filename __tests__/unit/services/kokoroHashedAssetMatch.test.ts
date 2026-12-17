/**
 * ExecuTorch caches every remote asset as `${djb2(urlWithoutQuery)}_${basename}`, so a download
 * record's paths carry a hash prefix. Matching by bare basename found nothing and a complete pack
 * looked like it was missing its first `.pte`. The exact hash wins silently; a single stale-hash
 * suffix match is used with one warning; several are ambiguous and must never be guessed between.
 */
// Copied from node_modules/react-native-executorch/src/fetcher/fetcher.ts.
const djb2 = (s: string): number => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (((h << 5) + h) ^ s.charCodeAt(i)) >>> 0;
  return h;
};
const cacheName = (url: string): string => {
  const clean = url.split('?')[0];
  return `${djb2(clean)}_${clean.split('/').pop()}`;
};

// A real registry URL (src/models.ts / react-native-executorch models: KOKORO_EN_US_XNNPACK_FP32).
const DURATION_URL =
  'https://huggingface.co/software-mansion/react-native-executorch-kokoro/resolve/v0.10.0/xnnpack/standard/duration_predictor_std_xnnpack_fp32.pte';
const SYNTH_URL = 'https://example.test/synthesizer.pte';
const TAGGER_URL = 'https://example.test/tagger.pt';
const LEXICON_URL = 'https://example.test/lexicon.json';
const PHONEMIZER_URL = 'https://example.test/phonemizer.pte';
const HEART_URL = 'https://example.test/voices/af_heart.bin';

let mockDiskFiles: string[] = [];
let mockRecordedPaths: string[] = [];

jest.mock('react-native-fs', () => ({
  __esModule: true,
  default: {
    DocumentDirectoryPath: '/mock/documents',
    CachesDirectoryPath: '/mock/caches',
    exists: jest.fn(async () => true),
    hash: jest.fn(async () => 'f69d836209b78eb8c66e75e3cda491e26ea838a3674257e9d4e5703cbaf55c8b'),
    copyFileAssets: jest.fn(async () => undefined),
    downloadFile: jest.fn(),
    mkdir: jest.fn(async () => undefined),
    moveFile: jest.fn(async () => undefined),
    unlink: jest.fn(async () => undefined),
    readDir: jest.fn(async (dir: string) =>
      mockDiskFiles
        .filter(path => path.startsWith(`${dir}/`))
        .map(path => ({
          name: path.split('/').pop(),
          path,
          size: 1,
          isFile: () => true,
          isDirectory: () => false,
        })),
    ),
  },
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) =>
      key === 'voice-models-downloaded'
        ? JSON.stringify({
            'kokoro-en-us': {
              id: 'kokoro-en-us',
              paths: mockRecordedPaths,
              sizeBytes: 1,
              downloadedAt: '2026-01-01T00:00:00.000Z',
            },
          })
        : null,
    ),
    setItem: jest.fn(async () => undefined),
  },
}));

jest.mock('react-native-executorch', () => {
  const enUs = {
    modelPaths: { durationPredictor: DURATION_URL, synthesizer: SYNTH_URL },
    phonemizer: {
      lang: 'en-us',
      tagger: TAGGER_URL,
      lexicon: LEXICON_URL,
      neural: PHONEMIZER_URL,
    },
    voices: { af_heart: HEART_URL },
  };
  return {
    createKokoroTextToSpeech: jest.fn(() =>
      Promise.resolve({ synthesize: jest.fn(), synthesizeStop: jest.fn(), dispose: jest.fn() }),
    ),
    models: { textToSpeech: { KOKORO: { EN_US: { XNNPACK_FP32: enUs, COREML_FP32: enUs } } } },
  };
});

const REQUIRED = [DURATION_URL, SYNTH_URL, TAGGER_URL, LEXICON_URL, PHONEMIZER_URL, HEART_URL];
const allFiles = (): string[] => REQUIRED.map(url => `/mock/cache/${cacheName(url)}`);

/** A fresh module graph per test: the downloaded-model records are cached process-wide. */
const loadKokoro = (): {
  initialize: (voice: string) => Promise<boolean>;
  dispose: () => Promise<void>;
  warn: jest.Mock;
} => {
  jest.resetModules();
  const kokoro = require('../../../src/services/kokoroTts') as typeof import('../../../src/services/kokoroTts');
  const logger = require('../../../src/utils/logger').default as typeof import('../../../src/utils/logger').default;
  const warn = jest.spyOn(logger, 'warn').mockImplementation(() => undefined) as jest.Mock;
  return {
    initialize: voice => kokoro.initializeKokoroEngine(voice),
    dispose: () => kokoro.disposeKokoroEngine(),
    warn,
  };
};

describe('hashed ExecuTorch cache names', () => {
  beforeEach(() => {
    mockDiskFiles = allFiles();
    mockRecordedPaths = allFiles();
  });

  it('resolves a recorded hashed duration predictor (the real registry URL)', async () => {
    // Pinned so a later "correction" can't drift from fetcher.ts's djb2.
    expect(cacheName(DURATION_URL)).toBe('320016831_duration_predictor_std_xnnpack_fp32.pte');
    const { initialize, dispose, warn } = loadKokoro();
    await expect(initialize('af_bella')).resolves.toBe(true);
    expect(warn).not.toHaveBeenCalled();
    await dispose();
  });

  it('prefers the exact hash when a stale suffix file also exists, with no warning', async () => {
    const stale = '/mock/cache/0123456789_duration_predictor_std_xnnpack_fp32.pte';
    mockDiskFiles = [...allFiles(), stale];
    mockRecordedPaths = mockDiskFiles;
    const { initialize, dispose, warn } = loadKokoro();
    await expect(initialize('af_bella')).resolves.toBe(true);
    expect(warn).not.toHaveBeenCalled();
    await dispose();
  });

  it('uses a single stale-hash suffix match with exactly one warning', async () => {
    const stale = '/mock/cache/0123456789_duration_predictor_std_xnnpack_fp32.pte';
    mockDiskFiles = [stale, ...allFiles().slice(1)];
    mockRecordedPaths = mockDiskFiles;
    const { initialize, dispose, warn } = loadKokoro();
    await expect(initialize('af_bella')).resolves.toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain('stale hash');
    await dispose();
  });

  it('treats several suffix matches as missing and logs the candidates', async () => {
    const a = '/mock/cache/1111111111_duration_predictor_std_xnnpack_fp32.pte';
    const b = '/mock/cache/2222222222_duration_predictor_std_xnnpack_fp32.pte';
    mockDiskFiles = [a, b, ...allFiles().slice(1)];
    mockRecordedPaths = mockDiskFiles;
    const { initialize, dispose, warn } = loadKokoro();
    await expect(initialize('af_bella')).resolves.toBe(false);
    expect(String(warn.mock.calls[0][0])).toContain('ambiguous');
    expect(String(warn.mock.calls[0][0])).toContain('1111111111_');
    expect(String(warn.mock.calls[0][0])).toContain('2222222222_');
    await dispose();
  });

  it('disposes the pipeline on unload and rebuilds it for the next speak', async () => {
    const { initialize, dispose } = loadKokoro();
    const executorch = require('react-native-executorch') as { createKokoroTextToSpeech: jest.Mock };
    await expect(initialize('af_bella')).resolves.toBe(true);
    expect(executorch.createKokoroTextToSpeech).toHaveBeenCalledTimes(1);
    const first = await executorch.createKokoroTextToSpeech.mock.results[0].value;
    await dispose();
    expect(first.dispose).toHaveBeenCalled();
    await expect(initialize('af_bella')).resolves.toBe(true);
    expect(executorch.createKokoroTextToSpeech).toHaveBeenCalledTimes(2);
    await dispose();
  });

  it('waits for a pending release before creating the next pipeline on a switch', async () => {
    const { initialize, dispose } = loadKokoro();
    const executorch = require('react-native-executorch') as { createKokoroTextToSpeech: jest.Mock };
    await expect(initialize('af_bella')).resolves.toBe(true);
    const first = await executorch.createKokoroTextToSpeech.mock.results[0].value;
    // setVoice fires the release without awaiting it, then asks for the new voice.
    void dispose();
    await expect(initialize('af_bella')).resolves.toBe(true);
    expect(first.dispose).toHaveBeenCalled();
    expect(first.dispose.mock.invocationCallOrder[0]).toBeLessThan(
      executorch.createKokoroTextToSpeech.mock.invocationCallOrder[1],
    );
    await dispose();
  });

  it('warns on tight RAM without blocking Kokoro or swapping engines', async () => {
    const { initialize, dispose } = loadKokoro();
    // The same module instance (no further reset): inject a lightweight probe.
    const kokoro = require('../../../src/services/kokoroTts') as typeof import('../../../src/services/kokoroTts');
    const executorch = require('react-native-executorch') as { createKokoroTextToSpeech: jest.Mock };
    kokoro.setAvailableMemoryProbe(() => 0.25);
    await expect(initialize('af_bella')).resolves.toBe(true);
    expect(kokoro.getKokoroRamWarning()).toContain('Low memory');
    // Warned, but still loaded Kokoro: it neither blocked nor swapped to Android.
    expect(executorch.createKokoroTextToSpeech).toHaveBeenCalledTimes(1);
    kokoro.setAvailableMemoryProbe(null);
    await dispose();
  });
});
