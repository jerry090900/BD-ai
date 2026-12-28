/**
 * Kokoro streams chunks: the next chunk is synthesized while the current one plays, empty chunks
 * are skipped instead of ending the utterance, and a Stop drops the prefetched buffer.
 *
 * The device boundary is faked: ExecuTorch's synthesize() is driven by the test (one chunk at a
 * time, resolved by hand), react-native-audio-api ends sources through onEnded, and the pack
 * files are on disk. The engine, chunking and player run for real.
 */
import {
  calibratedKokoroSpeed,
  disposeKokoroEngine,
  kokoroSpeak,
  setKokoroVoice,
  trimTrailingSilence,
} from '../../../src/services/kokoroTts';

interface MockChunk {
  audio: Float32Array;
  sampleRate: number;
  words: Array<{ text: string; start: number; end: number; offset: number }>;
  chunkIndex: number;
  totalChunks: number;
  duration: number;
}

const ONE_SECOND_24K = 24000;

const makeChunk = (index: number, total: number, seconds = 0.4): MockChunk => ({
  audio: new Float32Array(Math.round(ONE_SECOND_24K * seconds)).fill(0.2),
  sampleRate: ONE_SECOND_24K,
  words: [],
  chunkIndex: index,
  totalChunks: total,
  duration: seconds,
});

const emptyChunk = (index: number, total: number): MockChunk => ({
  ...makeChunk(index, total, 0),
  audio: new Float32Array(0),
});

// ── ExecuTorch: one synthesize() run per utterance, chunks resolved by hand ─────────────────
const mockPendingNext: Array<{ resolve: (result: { done: boolean; value?: MockChunk }) => void }> = [];
let mockInFlight = 0;
let mockMaxInFlight = 0;
const mockSynthesizeStop = jest.fn();
const mockSynthesizeOptions: Array<Record<string, unknown>> = [];

// Hermes (RN 0.83 ships 0.14) has no Symbol.asyncIterator; Babel's async-iterator helper falls
// back to the '@@asyncIterator' key instead. Flipping this makes the mock expose only that key.
let mockHermesShaped = false;

jest.mock('react-native-executorch', () => {
  const synthesize = (text: string, options: Record<string, unknown>) => {
    mockSynthesizeOptions.push(options);
    const iterable: Record<PropertyKey, unknown> = {
      next: () =>
        new Promise<{ done: boolean; value?: MockChunk }>(resolve => {
          mockInFlight += 1;
          mockMaxInFlight = Math.max(mockMaxInFlight, mockInFlight);
          mockPendingNext.push({
            resolve: result => {
              mockInFlight -= 1;
              resolve(result);
            },
          });
        }),
    };
    iterable['@@asyncIterator'] = function () {
      return this;
    };
    if (!mockHermesShaped && typeof Symbol !== 'undefined' && Symbol.asyncIterator) {
      iterable[Symbol.asyncIterator] = function () {
        return this;
      };
    }
    return iterable;
  };
  return {
    createKokoroTextToSpeech: jest.fn(() =>
      Promise.resolve({
        synthesize,
        synthesizeStop: mockSynthesizeStop,
        dispose: jest.fn(),
      }),
    ),
    models: {
      textToSpeech: {
        KOKORO: {
          EN_US: {
            XNNPACK_FP32: {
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
            },
            get COREML_FP32() {
              return this.XNNPACK_FP32;
            },
          },
        },
      },
    },
  };
});

jest.mock('react-native-fs', () => ({
  __esModule: true,
  default: {
    DocumentDirectoryPath: '/mock/documents',
    CachesDirectoryPath: '/mock/caches',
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

// ── Audio output: sources end only through onEnded (or the duration fallback timer) ──────────
const mockCreateBuffer = jest.fn(() => ({ copyToChannel: jest.fn() }));
const mockSource = {
  buffer: null as unknown,
  connect: jest.fn(),
  start: jest.fn(),
  stop: jest.fn(),
  disconnect: jest.fn(),
  onEnded: null as (() => void) | null,
};
const mockContext = {
  destination: {},
  state: 'running' as string,
  currentTime: 0,
  resume: jest.fn(async () => true),
  close: jest.fn(async () => undefined),
  createBuffer: mockCreateBuffer,
  createBufferSource: jest.fn(() => mockSource),
};
jest.mock('react-native-audio-api', () => ({
  AudioContext: jest.fn(() => mockContext),
}));

const handlers = () => ({
  onProgress: jest.fn(),
  onWord: jest.fn(),
  onTime: jest.fn(),
  onDone: jest.fn(),
  onError: jest.fn(),
});

/** Resolve the oldest in-flight synthesize() next() with a chunk (or done). */
async function emit(result: MockChunk | null) {
  const request = mockPendingNext.shift();
  if (!request) throw new Error('no synthesize() next() in flight');
  request.resolve(result ? { done: false, value: result } : { done: true });
  await flush();
}

const flush = async () => {
  await jest.advanceTimersByTimeAsync(0);
  await jest.advanceTimersByTimeAsync(0);
  await jest.advanceTimersByTimeAsync(0);
};
const endSource = async () => {
  const onEnded = mockSource.onEnded;
  mockSource.onEnded = null;
  onEnded?.();
  await flush();
};

beforeEach(async () => {
  await disposeKokoroEngine();
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockPendingNext.length = 0;
  mockSynthesizeOptions.length = 0;
  mockInFlight = 0;
  mockMaxInFlight = 0;
  mockHermesShaped = false;
  mockSource.buffer = null;
  mockSource.onEnded = null;
  mockContext.state = 'running';
  setKokoroVoice('af_bella');
});

afterEach(async () => {
  await disposeKokoroEngine();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('Kokoro chunk streaming', () => {
  it('starts synthesizing chunk N+1 while chunk N is playing, one synthesize at a time', async () => {
    const h = handlers();
    kokoroSpeak('one two three', h);
    await flush();

    // Chunk 1 is requested first; nothing is synthesized for chunk 2 yet.
    expect(mockPendingNext).toHaveLength(1);
    await emit(makeChunk(0, 3));
    expect(mockSynthesizeOptions).toHaveLength(1);
    expect(mockSource.start).toHaveBeenCalledTimes(1);

    // While chunk 1 is still playing, chunk 2 is already being synthesized.
    expect(mockPendingNext).toHaveLength(1);
    expect(mockInFlight).toBe(1);

    // Its audio arrives before the playback finished: buffered, not played, not overlapping.
    await emit(makeChunk(1, 3));
    expect(mockSource.start).toHaveBeenCalledTimes(1);
    expect(mockMaxInFlight).toBe(1);

    // Chunk 1 ends → chunk 2 plays immediately, and chunk 3 is requested now.
    await endSource();
    expect(mockSource.start).toHaveBeenCalledTimes(2);
    expect(mockPendingNext).toHaveLength(1);

    await emit(null); // end of the stream
    await endSource();
    await flush();
    expect(h.onDone).toHaveBeenCalledTimes(1);
    expect(h.onError).not.toHaveBeenCalled();
  });

  it('streams from a Hermes-shaped iterable that only exposes @@asyncIterator', async () => {
    // Hermes 0.14 (RN 0.83): Symbol.asyncIterator is undefined; Babel's helper uses '@@asyncIterator'.
    mockHermesShaped = true;
    const h = handlers();
    kokoroSpeak('hello hermes', h);
    await flush();

    expect(mockPendingNext).toHaveLength(1);
    await emit(makeChunk(0, 2));
    await emit(makeChunk(1, 2));
    await emit(null);
    await jest.advanceTimersByTimeAsync(3_000);

    expect(h.onError).not.toHaveBeenCalled();
    expect(h.onDone).toHaveBeenCalledTimes(1);
    expect(mockCreateBuffer).toHaveBeenCalledTimes(2);
  });

  it('skips an empty chunk instead of aborting the utterance', async () => {
    const h = handlers();
    kokoroSpeak('hello world', h);
    await flush();

    await emit(makeChunk(0, 3));
    await emit(emptyChunk(1, 3));
    await emit(makeChunk(2, 3));
    await emit(null);

    // Let chunk 1 and chunk 2 play out through the duration fallback (0.4 s each).
    await jest.advanceTimersByTimeAsync(3_000);

    expect(mockCreateBuffer).toHaveBeenCalledTimes(2); // never for the empty chunk
    expect(h.onError).not.toHaveBeenCalled();
    expect(h.onDone).toHaveBeenCalledTimes(1);
  });

  it('drops a prefetched chunk and never plays it after Stop', async () => {
    const h = handlers();
    const playback = kokoroSpeak('hello world', h);
    await flush();

    await emit(makeChunk(0, 2));
    expect(mockSource.start).toHaveBeenCalledTimes(1);

    playback.stop();
    // The prefetched chunk arrives after the stop: it must be dropped, not played.
    if (mockPendingNext.length > 0) await emit(makeChunk(1, 2));
    await jest.advanceTimersByTimeAsync(3_000);

    expect(mockSynthesizeStop).toHaveBeenCalled();
    expect(mockCreateBuffer).toHaveBeenCalledTimes(1);
    expect(h.onDone).not.toHaveBeenCalled();
    expect(h.onError).not.toHaveBeenCalled();
  });

  it('sends 240 phonemes and a calibrated 0.75 speed for UI 1x', async () => {
    const h = handlers();
    kokoroSpeak('hello world', h, { speed: 1 });
    await flush();

    expect(mockSynthesizeOptions[0].speed).toBe(0.75);
    expect(mockSynthesizeOptions[0].maxChunkLength).toBe(240);
    await emit(null);
  });

  it('clamps the calibrated speed across the 0.75x–2x UI range', () => {
    expect(calibratedKokoroSpeed(1)).toBe(0.75);
    expect(calibratedKokoroSpeed(0.75)).toBe(0.56);
    expect(calibratedKokoroSpeed(2)).toBe(1.5);
    expect(calibratedKokoroSpeed(5)).toBe(1.5);
    expect(calibratedKokoroSpeed(0.1)).toBe(0.56);
  });

  it('keeps word highlighting on the untrimmed pipeline clock across a trimmed chunk boundary', async () => {
    // Chunk 0: 0.2 s speech + 0.4 s trailing silence (untrimmed 0.6 s, trimmed to ~0.25 s).
    // Chunk 1's word timings are stamped by the pipeline against the UNTRIMMED timeline:
    // "second" ends at 0.75 s (0.6 s chunk 0 + 0.15 s into chunk 1). On the trimmed playback
    // clock the word used to fire ~0.4 s late (at 0.25 + 0.5 s); on the pipeline clock it
    // fires within the first 200 ms of chunk 1.
    const h = handlers();
    kokoroSpeak('first sentence. second one', h, { speed: 1 });
    await flush();

    const audio0 = new Float32Array(Math.round(ONE_SECOND_24K * 0.6));
    audio0.fill(0.2, 0, Math.round(ONE_SECOND_24K * 0.2));
    const chunk0 = {
      ...makeChunk(0, 2, 0.6),
      audio: audio0,
      duration: 0.6,
      words: [{ text: 'first', start: 0, end: 0.15, offset: 0 }],
    };
    const audio1 = new Float32Array(Math.round(ONE_SECOND_24K * 0.4)).fill(0.2);
    const chunk1 = {
      ...makeChunk(1, 2, 0.4),
      audio: audio1,
      duration: 0.4,
      words: [{ text: 'second', start: 0.65, end: 0.75, offset: 15 }],
    };
    await emit(chunk0);
    await emit(chunk1);
    await emit(null);

    // Let chunk 0 end; chunk 1 starts playing on the trimmed clock.
    await endSource();
    await jest.advanceTimersByTimeAsync(200);

    const words = h.onWord.mock.calls.map(call => call[0] as { word: string; endSec: number });
    const second = words.find(w => w.word === 'second');
    expect(second).toBeDefined();
    expect(second!.endSec).toBeGreaterThanOrEqual(0.75);
    expect(second!.endSec).toBeLessThan(1.0);
  });

  it('trims only the trailing near-silence to a ~50 ms breath gap, keeping leading audio', async () => {
    const h = handlers();
    kokoroSpeak('hello world', h);
    await flush();

    const lead = Math.round(ONE_SECOND_24K * 0.1);
    const loud = Math.round(ONE_SECOND_24K * 0.4);
    const tail = Math.round(ONE_SECOND_24K * 0.5);
    const audio = new Float32Array(lead + loud + tail);
    audio.fill(0.2, lead, lead + loud);
    const speechChunk = {
      ...makeChunk(0, 1, audio.length / ONE_SECOND_24K),
      audio,
      duration: audio.length / ONE_SECOND_24K,
    };
    await emit(speechChunk);
    await emit(null);
    await endSource();

    const expectedLength = lead + loud + Math.round(ONE_SECOND_24K * 0.05);
    const bufferArg = mockCreateBuffer.mock.calls[0] as unknown[];
    expect(bufferArg[1]).toBe(expectedLength);
    // Leading silence is NOT trimmed: the word offsets are measured on the stripped audio.
    const buffer = mockCreateBuffer.mock.results[0].value as { copyToChannel: jest.Mock };
    const copied = buffer.copyToChannel.mock.calls[0][0] as Float32Array;
    expect(copied[0]).toBe(0);
    expect(copied.length).toBe(expectedLength);
    expect(h.onError).not.toHaveBeenCalled();
  });

  it('trimTrailingSilence leaves all-silent audio and loud-only audio untouched', () => {
    const silent = new Float32Array(2400);
    expect(trimTrailingSilence(silent, ONE_SECOND_24K)).toBe(silent);
    const loud = new Float32Array(2400).fill(0.2);
    expect(trimTrailingSilence(loud, ONE_SECOND_24K)).toBe(loud);
  });
});
