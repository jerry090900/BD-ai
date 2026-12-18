/**
 * The English (US) pack is on disk but the Bella companion `.bin` is not: playback must not be
 * blocked, "not downloaded" must not be shown, no pack download may start and no network fetch
 * may run. The pack's own voice speaks instead.
 */
import RNFS from 'react-native-fs';
import {
  disposeKokoroEngine,
  initializeKokoroEngine,
  isKokoroVoiceMissing,
  kokoroSpeak,
  setKokoroVoice,
} from '../../../src/services/kokoroTts';

const synthesizeVoices: Array<string | undefined> = [];

jest.mock('react-native-fs', () => ({
  __esModule: true,
  default: {
    DocumentDirectoryPath: '/mock/documents',
    CachesDirectoryPath: '/mock/caches',
    // The pack's files are on disk; the companion .bin in kokoro-voices is not.
    exists: jest.fn(async (path: string) => !path.includes('kokoro-voices')),
    hash: jest.fn(async () => 'f69d836209b78eb8c66e75e3cda491e26ea838a3674257e9d4e5703cbaf55c8b'),
    copyFileAssets: jest.fn(async () => {
      throw new Error('asset unavailable');
    }),
    downloadFile: jest.fn(),
    mkdir: jest.fn(async () => undefined),
    moveFile: jest.fn(),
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
                paths: [
                  `/mock/cache/${cached('https://example.test/duration_predictor.pte')}`,
                  `/mock/cache/${cached('https://example.test/synthesizer.pte')}`,
                  `/mock/cache/${cached('https://example.test/tagger.pt')}`,
                  `/mock/cache/${cached('https://example.test/lexicon.json')}`,
                  `/mock/cache/${cached('https://example.test/phonemizer.pte')}`,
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
    createKokoroTextToSpeech: jest.fn(() =>
      Promise.resolve({
        synthesize: (text: string, options: { voice?: string }) => {
          synthesizeVoices.push(options.voice);
          const iterator = {
            next: () => Promise.resolve({ done: true, value: undefined }),
            [Symbol.asyncIterator]() {
              return iterator;
            },
          };
          return iterator;
        },
        synthesizeStop: jest.fn(),
        dispose: jest.fn(),
      }),
    ),
    models: { textToSpeech: { KOKORO: { EN_US: { XNNPACK_FP32: enUs, COREML_FP32: enUs } } } },
  };
});

describe('a downloaded pack without the companion voice', () => {
  afterEach(async () => {
    await disposeKokoroEngine();
    synthesizeVoices.length = 0;
  });

  it('is not reported as "not downloaded" (so no notice and no pack download)', async () => {
    await expect(isKokoroVoiceMissing('af_bella')).resolves.toBe(false);
  });

  it('starts playback from the pack voice without any network fetch', async () => {
    setKokoroVoice('af_bella');
    await expect(initializeKokoroEngine('af_bella')).resolves.toBe(true);
    expect(RNFS.downloadFile).not.toHaveBeenCalled();

    await new Promise<void>((resolve, reject) => {
      kokoroSpeak('hello world', { onProgress: () => undefined, onDone: resolve, onError: reject });
    });
    // Bella's speaker file is absent, so the pack's own voice speaks: still Kokoro, never a robot.
    expect(synthesizeVoices.at(-1)).toBe('af_heart');
  });
});
