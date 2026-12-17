/**
 * When a required file of the pack is missing, the reason must name that exact asset instead of
 * the generic "not downloaded" line.
 */
import {
  disposeKokoroEngine,
  getLastKokoroError,
  initializeKokoroEngine,
} from '../../../src/services/kokoroTts';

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
  },
}));

jest.mock('@react-native-async-storage/async-storage', () => {
  // ExecuTorch caches assets as `${djb2(url)}_${basename}`.
  const cached = (url: string): string => {
    let h = 5381;
    for (let i = 0; i < url.length; i++) h = (((h << 5) + h) ^ url.charCodeAt(i)) >>> 0;
    return `${h}_${url.split('/').pop()}`;
  };
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (key: string) =>
        key === 'voice-models-downloaded'
          ? JSON.stringify({
              'kokoro-en-us': {
                id: 'kokoro-en-us',
                // The neural phonemizer file never made it to disk.
                paths: [
                  `/mock/cache/${cached('https://example.test/duration_predictor.pte')}`,
                  `/mock/cache/${cached('https://example.test/synthesizer.pte')}`,
                  `/mock/cache/${cached('https://example.test/tagger.pt')}`,
                  `/mock/cache/${cached('https://example.test/lexicon.json')}`,
                  `/mock/cache/${cached('https://example.test/voices/af_heart.bin')}`,
                ],
                sizeBytes: 1,
                downloadedAt: '2026-01-01T00:00:00.000Z',
              },
            })
          : null,
      ),
      setItem: jest.fn(async () => undefined),
    },
  };
});

jest.mock('react-native-executorch', () => {
  const enUs = {
    modelPaths: {
      durationPredictor: 'https://example.test/duration_predictor.pte',
      synthesizer: 'https://example.test/synthesizer.pte',
    },
    phonemizer: {
      lang: 'en-us',
      tagger: 'https://example.test/tagger.pt',
      lexicon: 'https://example.test/lexicon.json',
      neural: 'https://example.test/phonemizer.pte',
    },
    voices: { af_heart: 'https://example.test/voices/af_heart.bin' },
  };
  return {
    createKokoroTextToSpeech: jest.fn(() => Promise.resolve({})),
    models: { textToSpeech: { KOKORO: { EN_US: { XNNPACK_FP32: enUs, COREML_FP32: enUs } } } },
  };
});

describe('a pack missing one asset', () => {
  afterEach(async () => {
    await disposeKokoroEngine();
  });

  it('names the exact missing file in the error', async () => {
    await expect(initializeKokoroEngine('af_bella')).resolves.toBe(false);
    expect(getLastKokoroError()).toContain('phonemizer.pte');
    expect(getLastKokoroError()).not.toBe(
      'The Kokoro voice is not downloaded. Open Models → Voice to download it.',
    );
  });
});
