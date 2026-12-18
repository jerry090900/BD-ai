jest.mock('react-native', () => ({
  AppState: {
    currentState: 'active',
    addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  },
  NativeModules: {
    GenerationKeepAlive: { start: jest.fn(async () => true), stop: jest.fn(async () => true) },
  },
}));
jest.mock('../../../src/stores/appStore', () => ({
  useAppStore: { getState: jest.fn(), subscribe: jest.fn() },
}));
jest.mock('../../../src/services/generationService', () => ({
  generationService: { subscribe: jest.fn() },
}));

import { AppState, NativeModules } from 'react-native';
import { useAppStore } from '../../../src/stores/appStore';
import { generationService } from '../../../src/services/generationService';
import {
  installGenerationKeepAlive,
  resetGenerationKeepAliveForTests,
  stopGenerationKeepAlive,
} from '../../../src/services/generationKeepAlive';

const native = NativeModules.GenerationKeepAlive as unknown as {
  start: jest.Mock;
  stop: jest.Mock;
};
const getState = useAppStore.getState as jest.Mock;
const subscribe = generationService.subscribe as jest.Mock;
const subscribeSettings = useAppStore.subscribe as jest.Mock;

type SettingsListener = (
  state: { settings: { keepGenerationAlive?: boolean } },
  previous: { settings: { keepGenerationAlive?: boolean } },
) => void;

/** Install the listeners the app installs at boot and hand them back. */
const install = () => {
  let emit: ((state: { isGenerating: boolean }) => void) | null = null;
  let emitSettings: SettingsListener | null = null;
  subscribe.mockImplementation((listener: (state: { isGenerating: boolean }) => void) => {
    emit = listener;
    return jest.fn();
  });
  subscribeSettings.mockImplementation((listener: SettingsListener) => {
    emitSettings = listener;
    return jest.fn();
  });
  installGenerationKeepAlive();
  const appStateListener = (AppState.addEventListener as jest.Mock).mock.calls.at(-1)?.[1] as
    | ((next: string) => void)
    | undefined;
  return {
    emit: emit!,
    emitSettings: emitSettings!,
    appState: appStateListener!,
  };
};

describe('generation keep-alive', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetGenerationKeepAliveForTests();
    (AppState as { currentState: string }).currentState = 'active';
    getState.mockReturnValue({ settings: { keepGenerationAlive: false } });
  });

  it('does nothing while the option is off (the default)', () => {
    const { emit } = install();
    emit({ isGenerating: true });
    expect(native.start).not.toHaveBeenCalled();
  });

  it('starts for a visible generation and stops when it ends', async () => {
    getState.mockReturnValue({ settings: { keepGenerationAlive: true } });
    const { emit } = install();

    emit({ isGenerating: true });
    await Promise.resolve();
    expect(native.start).toHaveBeenCalledTimes(1);

    emit({ isGenerating: false });
    await Promise.resolve();
    expect(native.stop).toHaveBeenCalledTimes(1);
  });

  it('never starts from the background', async () => {
    getState.mockReturnValue({ settings: { keepGenerationAlive: true } });
    (AppState as { currentState: string }).currentState = 'background';
    const { emit } = install();

    emit({ isGenerating: true });
    await Promise.resolve();
    expect(native.start).not.toHaveBeenCalled();
  });

  it('survives a refused start (background start or denied notifications)', async () => {
    getState.mockReturnValue({ settings: { keepGenerationAlive: true } });
    native.start.mockResolvedValueOnce(false);
    const { emit } = install();

    emit({ isGenerating: true });
    await Promise.resolve();
    // Not running, so the end does not try to stop a service that never started.
    emit({ isGenerating: false });
    await Promise.resolve();
    expect(native.stop).not.toHaveBeenCalled();
  });

  it('survives a native start error without touching generation', async () => {
    getState.mockReturnValue({ settings: { keepGenerationAlive: true } });
    native.start.mockRejectedValueOnce(new Error('boom'));
    const { emit } = install();

    expect(() => emit({ isGenerating: true })).not.toThrow();
    await Promise.resolve();
    await expect(stopGenerationKeepAlive()).resolves.toBeUndefined();
  });

  it('stops a running service when the option is turned off mid-generation', async () => {
    getState.mockReturnValue({ settings: { keepGenerationAlive: true } });
    const { emit, emitSettings } = install();
    emit({ isGenerating: true });
    await Promise.resolve();

    getState.mockReturnValue({ settings: { keepGenerationAlive: false } });
    emitSettings(
      { settings: { keepGenerationAlive: false } },
      { settings: { keepGenerationAlive: true } },
    );
    await Promise.resolve();
    expect(native.stop).toHaveBeenCalledTimes(1);
  });

  it('stops on returning to the foreground (also after an Android timeout)', async () => {
    getState.mockReturnValue({ settings: { keepGenerationAlive: true } });
    const { emit, appState } = install();
    emit({ isGenerating: true });
    await Promise.resolve();

    appState('active');
    await Promise.resolve();
    expect(native.stop).toHaveBeenCalledTimes(1);
  });
});
