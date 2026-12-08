/**
 * Register the core download providers (text / image / stt / embedding / video / voice) with the
 * single ModelDownloadService. Called once at app boot. A Pro build registers its own video and
 * voice providers over these, so the same screens keep working against the richer engine.
 */
import { modelDownloadService } from './index';
import { textProvider } from './providers/textProvider';
import { imageProvider } from './providers/imageProvider';
import { sttProvider } from './providers/sttProvider';
import { embeddingProvider } from './providers/embeddingProvider';
import { videoProvider } from './providers/videoProvider';
import { ttsProvider } from './providers/ttsProvider';

let registered = false;

export function registerCoreDownloadProviders(): void {
  if (registered) return;
  registered = true;
  modelDownloadService.register(textProvider);
  modelDownloadService.register(imageProvider);
  modelDownloadService.register(sttProvider);
  modelDownloadService.register(embeddingProvider);
  modelDownloadService.register(videoProvider);
  modelDownloadService.register(ttsProvider);
}
