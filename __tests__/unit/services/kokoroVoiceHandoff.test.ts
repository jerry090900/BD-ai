/**
 * Kokoro voice handoff: the picker's option is resolved to an explicit speaker key, and that
 * exact key reaches `synthesize`. Bella, Nicole and English (US) used to collapse to one voice
 * because the model pack id was passed as if it were a voice.
 *
 * Only the device boundaries are faked (react-native-fs, AsyncStorage, the ExecuTorch runtime);
 * the real kokoroTts module resolves the voices and drives the real playback path.
 */
import { disposeKokoroEngine, kokoroSpeak, setKokoroVoice } from '../../../src/services/kokoroTts';

const mockSynthesizeCalls: Array<{ text: string; options: { voice?: string } }> = [];

/** The fake streaming pipeline: records what synthesis was asked for, then ends. */
function mockSynthesize(text: string, options: { voice?: string }) {
  mockSynthesizeCalls.push({ text, options });
  const iterator = {
    next: () => Promise.resolve({ done: true, value: undefined }),
    [Symbol.asyncIterator]() {
      return iterator;
    },
  };
  return iterator;
}

jest.mock('react-native-fs', () => ({
  __esModule: true,
  default: {
    DocumentDirectoryPath: '/mock/documents',
    CachesDirectoryPath: '/mock/caches',
    exists: jest.fn(async () => true),
    // The pinned SHA-256 of the two companion voices (EXTRA_VOICES in kokoroTts.ts).
    hash: jest.fn(async (path: string) =>
      path.includes('af_nicole')
        ? 'cd2191ab31b914ed7b318416b0e4440fdf392ddad9106a060819aa600a64f59a'
        : 'f69d836209b78eb8c66e75e3cda491e26ea838a3674257e9d4e5703cbaf55c8b',
    ),
    downloadFile: jest.fn(),
    mkdir: jest.fn(async () => undefined),
    moveFile: jest.fn(),
    unlink: jest.fn(async () => undefined),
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
              paths: [
                '/mock/cache/duration_predictor.pte',
                '/mock/cache/synthesizer.pte',
                '/mock/cache/tagger.pt',
                '/mock/cache/lexicon.json',
                '/mock/cache/phonemizer.pte',
                '/mock/cache/af_heart.bin',
                '/mock/cache/af_bella.bin',
                '/mock/cache/af_nicole.bin',
              ],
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
    voices: {
      af_heart: 'https://example.test/voices/af_heart.bin',
      af_bella: 'https://example.test/voices/af_bella.bin',
      af_nicole: 'https://example.test/voices/af_nicole.bin',
    },
  };
  return {
    createKokoroTextToSpeech: jest.fn(() =>
      Promise.resolve({
        synthesize: mockSynthesize,
        synthesizeStop: jest.fn(),
        dispose: jest.fn(),
      }),
    ),
    models: {
      textToSpeech: {
        KOKORO: {
          EN_US: { XNNPACK_FP32: enUs, COREML_FP32: enUs },
        },
      },
    },
  };
});

const speakAndCaptureVoice = async (option: string): Promise<string | undefined> => {
  setKokoroVoice(option);
  await new Promise<void>((resolve, reject) => {
    kokoroSpeak('hello world', {
      onProgress: () => undefined,
      onDone: resolve,
      onError: reject,
    });
  });
  return mockSynthesizeCalls.at(-1)?.options.voice;
};

describe('Kokoro voice handoff', () => {
  afterEach(async () => {
    await disposeKokoroEngine();
    mockSynthesizeCalls.length = 0;
  });

  it('passes Bella, Nicole and English (US) to synthesize as three distinct keys', async () => {
    const voices = [
      await speakAndCaptureVoice('af_bella'),
      await speakAndCaptureVoice('af_nicole'),
      await speakAndCaptureVoice('kokoro-en-us'),
    ];

    expect(voices).toEqual(['af_bella', 'af_nicole', 'af_heart']);
    expect(new Set(voices).size).toBe(3);
    expect(voices).not.toContain('kokoro-en-us');
  });
});
