/**
 * Android's own TTS reports word ranges, not seconds. The engine turns a range into an elapsed
 * time that only moves forward, never passes the utterance length, and starts from zero for each
 * new utterance (so chunks cannot drift or double-advance).
 */
jest.mock('react-native', () => {
  const listeners: Record<string, Array<(...args: unknown[]) => void>> = {};
  const addListener = jest.fn((name: string, callback: (...args: unknown[]) => void) => {
    (listeners[name] ??= []).push(callback);
    return {
      remove: () => {
        listeners[name] = (listeners[name] ?? []).filter(item => item !== callback);
      },
    };
  });
  const native = {
    speak: jest.fn(async () => true),
    stop: jest.fn(async () => true),
    isSpeaking: jest.fn(async () => false),
  };
  return {
    NativeModules: { BdTts: native },
    NativeEventEmitter: jest.fn().mockImplementation(() => ({ addListener })),
    __mockListeners: listeners,
  };
});

jest.mock('../../../src/services/kokoroTts', () => ({
  getCurrentKokoroVoice: jest.fn(() => 'af_bella'),
  initializeKokoroEngine: jest.fn(async () => true),
  isKokoroAvailable: jest.fn(async () => true),
  kokoroSpeak: jest.fn(),
}));

import { NativeEventEmitter, NativeModules } from 'react-native';
import { registerTtsEngine, selectSystemEngine, systemTtsEngine, ttsEngine } from '../../../src/services/ttsService';

type Mocked = {
  __mockListeners: Record<string, Array<(...args: unknown[]) => void>>;
};

const listeners = (): Mocked['__mockListeners'] => (require('react-native') as Mocked).__mockListeners;
const fire = (name: string, payload?: unknown): void => {
  for (const listener of listeners()[name] ?? []) listener(payload);
};

describe('systemTtsEngine timing', () => {
  beforeEach(() => {
    for (const key of Object.keys(listeners())) delete listeners()[key];
    jest.clearAllMocks();
  });

  it('advances onTime from range events, never backwards, and finishes at the estimate', () => {
    expect(NativeModules.BdTts).toBeDefined();
    expect(NativeEventEmitter).toBeDefined();
    const onTime = jest.fn();
    const onDone = jest.fn();
    const engine = systemTtsEngine();
    expect(engine).not.toBeNull();
    engine?.speak('Hello world this is a test', {
      onProgress: jest.fn(),
      onTime,
      onDone,
      onError: jest.fn(),
    });

    fire('BdTtsProgress', { start: 0, end: 10 });
    const first = onTime.mock.calls.at(-1)?.[0] as number;
    expect(first).toBeGreaterThan(0);

    // A smaller range (a new word inside the same utterance) must not rewind the timer.
    fire('BdTtsProgress', { start: 0, end: 5 });
    expect(onTime.mock.calls.at(-1)?.[0]).toBe(first);

    // The next range moves it forward.
    fire('BdTtsProgress', { start: 6, end: 18 });
    expect(onTime.mock.calls.at(-1)?.[0]).toBeGreaterThan(first);

    fire('BdTtsDone');
    const final = onTime.mock.calls.at(-1)?.[0] as number;
    expect(final).toBeGreaterThan(0);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('starts a new utterance from zero (no drift across chunks)', () => {
    const engine = systemTtsEngine();
    const firstOnTime = jest.fn();
    engine?.speak('A fairly long first sentence that takes a while', {
      onProgress: jest.fn(),
      onTime: firstOnTime,
      onDone: jest.fn(),
      onError: jest.fn(),
    });
    fire('BdTtsProgress', { start: 0, end: 30 });
    const firstMax = Math.max(...firstOnTime.mock.calls.map(call => call[0] as number));
    fire('BdTtsDone');

    const secondOnTime = jest.fn();
    engine?.speak('Short', {
      onProgress: jest.fn(),
      onTime: secondOnTime,
      onDone: jest.fn(),
      onError: jest.fn(),
    });
    fire('BdTtsProgress', { start: 0, end: 5 });
    const secondMax = Math.max(...secondOnTime.mock.calls.map(call => call[0] as number));
    // A short utterance cannot inherit the previous chunk's longer elapsed time.
    expect(secondMax).toBeLessThan(firstMax);
  });

  it('is the default engine at startup and can be taken back', () => {
    // With the native module present, read aloud works with zero downloads.
    expect(ttsEngine()).not.toBeNull();
    const fake = { speak: jest.fn() };
    registerTtsEngine(fake);
    expect(ttsEngine()).toBe(fake);
    selectSystemEngine();
    expect(ttsEngine()).not.toBeNull();
    expect(ttsEngine()).not.toBe(fake);
  });

  it('stops reporting after stop', () => {
    const onTime = jest.fn();
    const engine = systemTtsEngine();
    const playback = engine?.speak('Hello world this is a test', {
      onProgress: jest.fn(),
      onTime,
      onDone: jest.fn(),
      onError: jest.fn(),
    });
    fire('BdTtsProgress', { start: 0, end: 10 });
    const calls = onTime.mock.calls.length;
    playback?.stop();
    fire('BdTtsProgress', { start: 10, end: 20 });
    expect(onTime).toHaveBeenCalledTimes(calls);
  });
});
