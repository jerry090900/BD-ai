/**
 * The default intent-classifier model (SmolLM2-135M) is never downloaded on its own: BD
 * downloads a model only when the person taps it. This adopts one already in the library
 * (e.g. restored after a reinstall, or the selection was cleared) and otherwise leaves
 * routing on its fast heuristics until a classifier is chosen in Settings → Models.
 *
 * See docs/design/MODEL_ROUTING.md §5.3.
 */
import { useAppStore } from '../stores';

/** SmolLM2-135M-Instruct GGUF — ~100-145MB, runs on llama.rn. */
import { CLASSIFIER_REPO } from './classifierModel';

function hasUsableClassifier(): boolean {
  const { settings, downloadedModels } = useAppStore.getState();
  return !!settings.classifierModelId && downloadedModels.some(m => m.id === settings.classifierModelId);
}

/** Adopt a classifier already on the phone; never fetch one in the background. */
export async function ensureDefaultClassifier(): Promise<void> {
  if (hasUsableClassifier()) return;
  const store = useAppStore.getState();
  const existing = store.downloadedModels.find(m => m.id.startsWith(`${CLASSIFIER_REPO}/`));
  if (existing) store.updateSettings({ classifierModelId: existing.id });
}
