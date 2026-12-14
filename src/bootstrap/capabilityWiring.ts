/**
 * Boot wiring that lets the capability router free local model memory without importing the
 * model service itself (which would close a dependency cycle).
 */
import { activeModelService } from '../services/activeModelService';
import { setLocalTextModelRelease } from '../services/providers/capabilityMemory';

/** Connect the router's RAM release to the one owner of model loading. Idempotent. */
export function registerCapabilityWiring(): void {
  setLocalTextModelRelease(async () => {
    // keepSelection: the pick stays, only the weights leave RAM, so routing back to the
    // phone reloads the same model instead of losing it.
    await activeModelService.unloadTextModel(true);
  });
}
