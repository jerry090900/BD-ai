/**
 * Wire the phone's recommended thread count into the llama load defaults.
 *
 * `llmHelpers` must stay free of `hardwareService` (it would drag `react-native-device-info`
 * and the model catalog into the model-load path), so the resolved value is injected here,
 * once at boot after the device info is cached. `getRecommendedThreadCount` is async: it is
 * resolved here and the probe itself stays a synchronous number getter. A user-chosen
 * `nThreads` still wins over the probe in `buildModelParams`.
 */
import { hardwareService } from '../services';
import { setRecommendedThreadCountProbe } from '../services/llmHelpers';
import logger from '../utils/logger';

export async function installLlmThreadProbe(): Promise<void> {
  try {
    const threads = await hardwareService.getRecommendedThreadCount();
    setRecommendedThreadCountProbe(() => threads);
  } catch (error) {
    // A hardware read must never abort the boot sequence: leave the probe null (default 4).
    setRecommendedThreadCountProbe(null);
    logger.warn('[LLM] thread recommendation unavailable; keeping the default:', error);
  }
}
