/**
 * Kokoro chunk playback: the audio clock drives the timer, and the buffer is released.
 *
 * react-native-audio-api is faked (the device boundary): the fake holds the audio clock still,
 * advances it by hand, and ends the source through `onEnded` exactly like the native node does.
 * `Date.now` is frozen so a wall clock cannot stand in for the audio clock.
 */
import { disposeKokoroEngine, playKokoroChunk } from '../../../src/services/kokoroTts';

const ONE_SECOND_24K = 24000;

let mockCurrentTime = 0;
const mockCopyToChannel = jest.fn();
const mockBuffer = { copyToChannel: mockCopyToChannel };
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
  get currentTime() {
    return mockCurrentTime;
  },
  resume: jest.fn(async () => true),
  close: jest.fn(async () => undefined),
  createBuffer: jest.fn(() => mockBuffer),
  createBufferSource: jest.fn(() => mockSource),
};
const mockAudioContext = jest.fn(() => mockContext);

jest.mock('react-native-audio-api', () => ({ AudioContext: mockAudioContext }));

/** A chunk with a real (non-silent) waveform, so an empty-buffer guard cannot pass by accident. */
const chunkAudio = (): Float32Array => {
  const audio = new Float32Array(ONE_SECOND_24K);
  for (let i = 0; i < audio.length; i++) audio[i] = Math.sin(i / 8) * 0.4;
  return audio;
};

beforeEach(async () => {
  await disposeKokoroEngine();
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.spyOn(Date, 'now').mockReturnValue(1_000);
  mockCurrentTime = 0;
  mockSource.buffer = null;
  mockSource.onEnded = null;
  mockContext.state = 'running';
  mockAudioContext.mockImplementation(() => mockContext);
});

afterEach(async () => {
  await disposeKokoroEngine();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('Kokoro chunk playback', () => {
  it('advances onTime from the audio clock while the source plays', async () => {
    const onTime = jest.fn();
    const playback = playKokoroChunk({
      audio: chunkAudio(),
      sampleRate: 24000,
      words: [],
      secondsBeforeChunk: 0,
      firstWordIndex: 0,
      onTime,
    });

    // Let the audio context open, then move the audio clock (the wall clock stays frozen).
    await jest.advanceTimersByTimeAsync(0);
    for (let step = 0; step < 6; step++) {
      mockCurrentTime += 0.1;
      await jest.advanceTimersByTimeAsync(100);
    }

    const reported = onTime.mock.calls.map(call => call[0] as number);
    mockSource.onEnded?.();
    await jest.advanceTimersByTimeAsync(2_000);
    await playback;

    expect(mockSource.start).toHaveBeenCalled();
    expect(mockContext.createBuffer).toHaveBeenCalledWith(1, ONE_SECOND_24K, 24000);
    expect(Math.max(...reported, 0)).toBeGreaterThan(0.2);
  });

  it('reports the chunk time even when neither clock advances (no stuck 0:00)', async () => {
    const onTime = jest.fn();
    const playback = playKokoroChunk({
      audio: chunkAudio(),
      sampleRate: 24000,
      words: [],
      secondsBeforeChunk: 0,
      firstWordIndex: 0,
      onTime,
    });

    await jest.advanceTimersByTimeAsync(0);
    // The source started but the audio clock stays still and onEnded never fires.
    await jest.advanceTimersByTimeAsync(2_000);
    await playback;

    expect(mockSource.start).toHaveBeenCalledTimes(1);
    expect(onTime).toHaveBeenLastCalledWith(1);
  });

  it('releases the source and its 24 kHz buffer when the chunk ends', async () => {
    const playback = playKokoroChunk({
      audio: chunkAudio(),
      sampleRate: 24000,
      words: [],
      secondsBeforeChunk: 0,
      firstWordIndex: 0,
      onTime: jest.fn(),
    });

    await jest.advanceTimersByTimeAsync(0);
    mockSource.onEnded?.();
    // Also runs the duration fallback, so a source that never reports onEnded still resolves.
    await jest.advanceTimersByTimeAsync(2_000);
    await playback;

    expect(mockSource.onEnded).toBeNull();
    expect(mockSource.buffer).toBeNull();
    expect(mockSource.disconnect).toHaveBeenCalled();
  });

  it('rejects instead of returning silently when the audio output is unavailable', async () => {
    mockAudioContext.mockImplementation(() => {
      throw new Error('no audio device');
    });

    await expect(
      playKokoroChunk({
        audio: chunkAudio(),
        sampleRate: 24000,
        words: [],
        secondsBeforeChunk: 0,
        firstWordIndex: 0,
      }),
    ).rejects.toThrow(/audio output/i);
  });

  it('rejects an empty chunk instead of playing nothing', async () => {
    await expect(
      playKokoroChunk({
        audio: new Float32Array(0),
        sampleRate: 24000,
        words: [],
        secondsBeforeChunk: 0,
        firstWordIndex: 0,
      }),
    ).rejects.toThrow(/empty audio/i);
  });
});
