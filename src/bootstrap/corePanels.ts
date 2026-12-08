/**
 * Register the UI core owns into the slots Pro would otherwise fill.
 *
 * The Voice and Video tabs exist in core so a build without the Pro engine still lists and downloads
 * real models instead of showing an upsell. They go through the same slots Pro uses, so a Pro build
 * replaces them with its richer panels (voice selection, video search) and the screen never changes.
 */
import { registerSlot, SLOTS } from './slotRegistry';
import { VideoModelsPanel } from '../components/models/VideoModelsPanel';
import { VoiceModelsPanel } from '../components/models/VoiceModelsPanel';

export function registerCorePanels(): void {
  registerSlot(SLOTS.modelsScreenVideoTab, VideoModelsPanel);
  registerSlot(SLOTS.modelsScreenVoiceTab, VoiceModelsPanel);
}
