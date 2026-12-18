/**
 * Wire the phone's free-RAM reader into the TTS low-RAM warning.
 *
 * `kokoroTts` must stay free of `hardwareService` (it would drag `react-native-device-info`
 * and the model catalog into the TTS import graph), so the probe is injected here, once at boot.
 */
import { hardwareService } from '../services';
import { setAvailableMemoryProbe } from '../services/kokoroTts';

export function installTtsMemoryProbe(): void {
  setAvailableMemoryProbe(() => hardwareService.getAvailableMemoryGB());
}
