/**
 * The read-aloud player's state: seek, speed and controller-style.
 *
 * The engine is the real seam the store uses for an externally registered voice pack: a fake
 * engine records the handlers, so the test drives onTime/onWord exactly like the Kokoro engine
 * does. No module of ours is mocked.
 */
import { useTtsPlayerStore } from '../../../src/stores/ttsPlayerStore';
import {
  registerTtsEngine,
  setKokoroPrepareForTests,
  ttsEngine,
  type TtsEngine,
  type TtsHandlers,
} from '../../../src/services/ttsService';

// The download the failure path kicks off is a boundary: keep it out of the test.
jest.mock('../../../src/services/modelDownloadService', () => ({
  modelDownloadService: {
    start: jest.fn(async () => undefined),
    list: jest.fn(async () => []),
    subscribe: jest.fn(() => () => undefined),
  },
}));

const handlers: TtsHandlers[] = [];
const speak = jest.fn((_text: string, next: TtsHandlers, _options?: { speed?: number }) => {
  handlers.push(next);
  return { stop: jest.fn() };
});
const fakeEngine: TtsEngine = { speak };

const state = () => useTtsPlayerStore.getState();

beforeAll(() => {
  registerTtsEngine(fakeEngine);
});

afterAll(() => {
  registerTtsEngine(null);
});

beforeEach(() => {
  state().close();
  useTtsPlayerStore.setState({ speed: 1, controllerStyle: 'bottom-pill' });
  handlers.length = 0;
  speak.mockClear();
});

afterEach(() => {
  // The test seam never leaks into another test.
  setKokoroPrepareForTests(null);
});

describe('ttsPlayerStore seek and speed', () => {
  it('speaks a message from the start and tracks elapsed time from the engine clock', () => {
    state().start('m1', 'hello world');

    expect(speak).toHaveBeenCalledWith('hello world', expect.anything(), { speed: 1 });
    handlers[0].onTime?.(5);

    expect(state().elapsedSec).toBe(5);
    expect(state().speaking).toBe(true);
  });

  it('seeks forward by re-speaking from the timeline offset, clamped to what was spoken', () => {
    state().start('m1', 'hello world');
    handlers[0].onTime?.(5);
    handlers[0].onWord?.({ wordIndex: 0, charStart: 0, charEnd: 5, word: 'hello', endSec: 5 });
    handlers[0].onWord?.({ wordIndex: 1, charStart: 6, charEnd: 11, word: 'world', endSec: 8 });

    state().seekBy(15);

    // 5 s + 15 s clamps to the last known time (8 s), which maps to the second word.
    expect(speak).toHaveBeenLastCalledWith('world', expect.anything(), { speed: 1 });
    expect(state().elapsedSec).toBe(8);
  });

  it('stays paused when seeking while paused, and resumes from the seek offset', () => {
    state().start('m1', 'hello world');
    handlers[0].onTime?.(8);
    handlers[0].onWord?.({ wordIndex: 0, charStart: 0, charEnd: 5, word: 'hello', endSec: 5 });
    handlers[0].onWord?.({ wordIndex: 1, charStart: 6, charEnd: 11, word: 'world', endSec: 8 });
    state().toggle(); // pause
    const callsAfterPause = speak.mock.calls.length;

    state().seekBy(-15);

    expect(speak).toHaveBeenCalledTimes(callsAfterPause); // nothing speaks while paused
    expect(state().paused).toBe(true);
    expect(state().speaking).toBe(false);
    expect(state().elapsedSec).toBe(0);

    state().toggle(); // resume
    expect(speak).toHaveBeenLastCalledWith('hello world', expect.anything(), { speed: 1 });
  });

  it('changes speed: persists it and restarts the utterance at the same offset', () => {
    state().start('m1', 'hello world');
    handlers[0].onTime?.(5);
    handlers[0].onWord?.({ wordIndex: 0, charStart: 0, charEnd: 5, word: 'hello', endSec: 5 });
    handlers[0].onWord?.({ wordIndex: 1, charStart: 6, charEnd: 11, word: 'world', endSec: 8 });

    state().setSpeed(1.5);

    expect(state().speed).toBe(1.5);
    expect(speak).toHaveBeenLastCalledWith('world', expect.anything(), { speed: 1.5 });
  });

  it('keeps a speed picked while paused for the next play', () => {
    state().start('m1', 'hello world');
    state().toggle(); // pause
    const calls = speak.mock.calls.length;

    state().setSpeed(2);

    expect(state().speed).toBe(2);
    expect(speak).toHaveBeenCalledTimes(calls);
  });

  it('surfaces an engine error and never falls back to a second voice', () => {
    state().start('m1', 'hello world');

    handlers[0].onError?.('Kokoro is not available');

    expect(state().errorNotice).toBe('Kokoro is not available');
    expect(state().speaking).toBe(false);
    // Zero robotic fallback: the failing engine is not replaced by another utterance.
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('advances the progress line from the same clock as the timer', () => {
    state().start('m1', 'hello world, this is a spoken message');
    expect(state().progress).toBe(0);

    handlers[0].onTime?.(2);
    expect(state().elapsedSec).toBe(2);
    const afterFirst = state().progress;
    expect(afterFirst).toBeGreaterThan(0);

    handlers[0].onTime?.(4);
    expect(state().progress).toBeGreaterThan(afterFirst);
  });

  it('scales the pre-first-word progress estimate by the calibrated 1x speed', () => {
    // 30 chars at the calibrated 15 × 0.75 = 11.25 chars/s: one second is ~0.375 of the message.
    // The uncalibrated estimate read 0.5 here, so the progress line ran ahead of the voice.
    state().start('m1', 'a'.repeat(30));
    handlers[0].onTime?.(1);
    expect(state().progress).toBeCloseTo(0.375, 2);
  });

  it('defaults to Android system TTS and returns to it when an offline pack is cleared', () => {
    registerTtsEngine(null);
    // In Jest there is no native BdTts module, so the Android engine is null here...
    expect(ttsEngine()).toBeNull();
    registerTtsEngine(fakeEngine);
    expect(ttsEngine()).toBe(fakeEngine);
    // ...but clearing a pack must restore the default rather than kill read aloud.
    registerTtsEngine(null);
    expect(ttsEngine()).not.toBe(fakeEngine);
  });

  it('surfaces one error and stays stopped when an explicit Kokoro pick fails', async () => {
    registerTtsEngine(null);
    state().setVoice('af_bella');
    setKokoroPrepareForTests(async () => false);
    speak.mockClear();

    state().start('m1', 'hello world');
    // Let the async failure path (missing check + download kick-off) settle.
    for (let i = 0; i < 5; i += 1) await new Promise(resolve => setTimeout(resolve, 0));

    const settled = state();
    expect(settled.errorNotice).toBeTruthy();
    expect(settled.speaking).toBe(false);
    expect(settled.paused).toBe(false);
    expect(speak).not.toHaveBeenCalled();
    // The Android default is still the engine; it was not used as a silent swap.
    expect(ttsEngine()).toBeNull(); // null in Jest: no native BdTts module

    setKokoroPrepareForTests(null);
    registerTtsEngine(fakeEngine);
  });

  it('persists the controller style', () => {
    state().setControllerStyle('floating');
    expect(state().controllerStyle).toBe('floating');
    state().setControllerStyle('button-only');
    expect(state().controllerStyle).toBe('button-only');
  });
});
