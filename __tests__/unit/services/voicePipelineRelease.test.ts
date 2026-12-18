jest.mock('../../../src/stores/ttsPlayerStore', () => ({
  useTtsPlayerStore: { getState: jest.fn() },
}));
jest.mock('../../../src/services/kokoroTts', () => ({
  disposeKokoroEngine: jest.fn(async () => undefined),
}));

import { useTtsPlayerStore } from '../../../src/stores/ttsPlayerStore';
import { disposeKokoroEngine } from '../../../src/services/kokoroTts';
import { releaseVoicePipelineForModelLoad } from '../../../src/services/voicePipelineRelease';

const getState = useTtsPlayerStore.getState as jest.Mock;
const dispose = disposeKokoroEngine as jest.Mock;
const idlePlayer = { speaking: false, paused: false, close: jest.fn() };

describe('releaseVoicePipelineForModelLoad', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getState.mockReturnValue(idlePlayer);
    dispose.mockResolvedValue(undefined);
  });

  afterEach(() => jest.useRealTimers());

  it('disposes the neural pipeline without touching an idle player', async () => {
    await releaseVoicePipelineForModelLoad();
    expect(dispose).toHaveBeenCalled();
    expect(idlePlayer.close).not.toHaveBeenCalled();
  });

  it('stops active playback before waiting for the dispose', async () => {
    const close = jest.fn();
    getState.mockReturnValue({ speaking: true, paused: false, close });
    let closedBeforeDispose = false;
    dispose.mockImplementation(async () => {
      closedBeforeDispose = close.mock.calls.length === 1;
    });
    await releaseVoicePipelineForModelLoad();
    expect(close).toHaveBeenCalled();
    expect(closedBeforeDispose).toBe(true);
  });

  it('never rejects when the dispose fails', async () => {
    dispose.mockRejectedValue(new Error('audio close failed'));
    await expect(releaseVoicePipelineForModelLoad()).resolves.toBeUndefined();
  });

  it('does not hang when the audio close never resolves', async () => {
    jest.useFakeTimers();
    dispose.mockImplementation(() => new Promise(() => undefined));
    const pending = releaseVoicePipelineForModelLoad();
    jest.advanceTimersByTime(1500);
    await expect(pending).resolves.toBeUndefined();
  });
});
