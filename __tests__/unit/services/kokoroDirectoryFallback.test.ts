/**
 * An old download record can list fewer paths than the registry now expects (a phonemizer asset
 * added later). The files are still in the pack directory, so playback must resolve them from
 * there instead of staying blocked with a "missing file" message.
 */
import RNFS from 'react-native-fs';
import { disposeKokoroEngine, initializeKokoroEngine } from '../../../src/services/kokoroTts';

jest.mock('react-native-fs', () => {
  const files = [
    '/mock/cache/duration_predictor.pte',
    '/mock/cache/synthesizer.pte',
    '/mock/cache/tagger.pt',
    '/mock/cache/lexicon.json',
    '/mock/cache/phonemizer.pte',
    '/mock/cache/af_heart.bin',
  ];
  return {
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
      readDir: jest.fn(async () =>
        files.map(path => ({
          name: path.split('/').pop(),
          path,
          size: 1,
          isFile: () => true,
          isDirectory: () => false,
        })),
      ),
    },
  };
});

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) =>
      key === 'voice-models-downloaded'
        ? JSON.stringify({
            'kokoro-en-us': {
              id: 'kokoro-en-us',
              // An old record: only the two files it happened to name then.
              paths: ['/mock/cache/duration_predictor.pte', '/mock/cache/tagger.pt'],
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
    createKokoroTextToSpeech: jest.fn(() =>
      Promise.resolve({ synthesize: jest.fn(), synthesizeStop: jest.fn(), dispose: jest.fn() }),
    ),
    models: { textToSpeech: { KOKORO: { EN_US: { XNNPACK_FP32: enUs, COREML_FP32: enUs } } } },
  };
});

describe('a pack record that lists too few paths', () => {
  afterEach(async () => {
    await disposeKokoroEngine();
  });

  it('resolves the missing files from the pack directory and starts the engine', async () => {
    await expect(initializeKokoroEngine('af_bella')).resolves.toBe(true);
    expect(RNFS.readDir).toHaveBeenCalledWith('/mock/cache');
  });
});
