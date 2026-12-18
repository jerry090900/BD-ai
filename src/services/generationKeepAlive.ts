/**
 * Optional foreground keep-alive while a long local generation runs.
 *
 * Off by default (`keepGenerationAlive`). It is never started silently: only for a generation
 * the person started while the app is visible, and it is stopped the moment that generation
 * finishes, fails or is cancelled. The native service is a timed `mediaProcessing` foreground
 * service; if Android refuses the start (background, denied notifications) the generation simply
 * carries on without it.
 */
import { AppState, NativeModules } from 'react-native';
import { useAppStore } from '../stores/appStore';
import { generationService } from './generationService';
import logger from '../utils/logger';

type KeepAliveNative = {
  start: () => Promise<boolean>;
  stop: () => Promise<boolean>;
};

const nativeModule = (): KeepAliveNative | null =>
  (NativeModules as { GenerationKeepAlive?: KeepAliveNative }).GenerationKeepAlive ?? null;

/** Whether the service is (believed to be) running; the native side answers the start call. */
let running = false;

export async function startGenerationKeepAlive(): Promise<void> {
  if (running) return;
  // Only from a visible user action: a generation resumed in the background must not start it.
  if (AppState.currentState !== 'active') return;
  const native = nativeModule();
  if (!native) return;
  try {
    running = await native.start();
  } catch (error) {
    logger.warn('[KeepAlive] could not start the foreground service:', error);
  }
}

export async function stopGenerationKeepAlive(): Promise<void> {
  if (!running) return;
  running = false;
  try {
    await nativeModule()?.stop();
  } catch (error) {
    logger.warn('[KeepAlive] could not stop the foreground service:', error);
  }
}

/**
 * Follow the generation lifecycle while the option is on. Returns its unsubscribe.
 * A generation that ends (done, error or cancel) always clears the service.
 */
export function installGenerationKeepAlive(): () => void {
  return generationService.subscribe(state => {
    if (!useAppStore.getState().settings.keepGenerationAlive) return;
    if (state.isGenerating) void startGenerationKeepAlive();
    else void stopGenerationKeepAlive();
  });
}

/** Test hook: forget the running state between cases. */
export function resetGenerationKeepAliveForTests(): void {
  running = false;
}
