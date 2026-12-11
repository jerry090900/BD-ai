/**
 * Voice (text-to-speech) download provider. The engines are ExecuTorch's, so the download is its
 * own resource fetcher (`download`) and its cache is the engine's; this provider owns the app-side
 * bookkeeping: the store row every screen reads, the finished record (so the Voice tab and the
 * Download Manager know a voice is on the phone), and delete.
 *
 * Playing speech back is Pro. Core only lists and downloads the models, so the Voice tab shows real
 * choices in a build without the audio engine instead of an empty upsell.
 *
 * A download is resumable through the fetcher's own cache (it keeps the bytes it fetched), not
 * across an app kill on its own: reconcile() strands a row that was interrupted by the app closing
 * as a failed download, so it surfaces as a retry rather than a phantom "downloading".
 */
import { useDownloadStore, isActiveStatus } from '../../../stores/downloadStore';
import logger from '../../../utils/logger';
import { mapStoreStatus } from '../storeStatus';
import {
  downloadedVoiceModels,
  findVoiceModel,
  forgetVoiceDownload,
  localPathsIn,
  recordVoiceDownload,
  voiceModelConfig,
  voiceModelSizeBytes,
} from '../../voiceModels';
import type { DownloadProvider, ModelDownload } from '../types';

const VOICE_CAPABILITIES = {
  cancel: true,
  retry: true,
  remove: true,
  resumable: false,
  determinateProgress: true,
} as const;

const msg = (error: unknown): string => (error instanceof Error ? error.message : String(error));
/** The uniform id is the store key too, so routing and listing can never drift. */
const idOf = (modelId: string): string => `tts:${modelId}`;
const modelIdOf = (id: string): string => id.replace(/^tts:/, '');

/** The in-flight abort handle per voice id, so Cancel reaches the fetcher's own transfer. */
const transfers = new Map<string, AbortController>();

function findEntry(modelId: string) {
  return useDownloadStore.getState().downloads[idOf(modelId)];
}

export const ttsProvider: DownloadProvider = {
  modelType: 'tts',

  async start(request): Promise<void> {
    if (request.modelType !== 'tts') throw new Error('Invalid voice download request');
    const model = findVoiceModel(request.modelId);
    const config = voiceModelConfig(request.modelId);
    if (!model || !config) throw new Error('This voice model is not available in this build.');
    const id = idOf(model.id);
    if (findEntry(model.id)) return; // already downloading or done

    useDownloadStore.getState().add({
      modelKey: id,
      downloadId: id,
      modelId: model.id,
      fileName: model.name,
      quantization: '',
      modelType: 'tts',
      status: 'pending',
      bytesDownloaded: 0,
      totalBytes: 0,
      combinedTotalBytes: 0,
      progress: 0,
      createdAt: Date.now(),
    });

    useDownloadStore.getState().setStatus(id, 'running');

    // The fetcher reports a fraction, so the row needs a total to show bytes against. The length
    // lookups run beside the transfer so a slow server never delays it; a failure only leaves the
    // row with a percentage.
    const controller = new AbortController();
    transfers.set(model.id, controller);
    let sizeBytes = 0;
    const sizePromise = voiceModelSizeBytes(model.id).catch(() => 0);
    sizePromise.then(bytes => {
      sizeBytes = bytes;
      const entry = findEntry(model.id);
      if (entry && bytes > 0 && !controller.signal.aborted) {
        useDownloadStore.getState().updateProgress(id, entry.bytesDownloaded, bytes);
      }
    });

    try {
      const { download } = require('react-native-executorch') as typeof import('react-native-executorch');
      const local = await download(config, {
        signal: controller.signal,
        onProgress: fraction => {
          const entry = findEntry(model.id);
          const total = entry && entry.totalBytes > 0 ? entry.totalBytes : sizeBytes;
          if (!entry || total <= 0) return;
          useDownloadStore
            .getState()
            .updateProgress(id, Math.round(Math.min(1, Math.max(0, fraction)) * total), total);
        },
      });
      if (controller.signal.aborted) return;
      await recordVoiceDownload(
        model.id,
        localPathsIn(local),
        sizeBytes || (await sizePromise),
      );
      if (!findEntry(model.id)) return;
      useDownloadStore.getState().setCompleted(id);
      useDownloadStore.getState().remove(id);
      logger.log(`[DL-SM] ${id} voice model ready`);
    } catch (error) {
      const cancelled = controller.signal.aborted;
      const reason = msg(error);
      logger.log(
        cancelled
          ? `[DL-SM] ${id} voice download cancelled`
          : `[DL-SM] ${id} voice download failed err=${reason}`,
      );
      const entry = findEntry(model.id);
      if (entry && cancelled) useDownloadStore.getState().remove(id);
      else if (entry) useDownloadStore.getState().setStatus(id, 'failed', { message: reason });
    } finally {
      if (transfers.get(model.id) === controller) transfers.delete(model.id);
    }
  },

  async list(): Promise<ModelDownload[]> {
    const out: ModelDownload[] = [];
    for (const entry of Object.values(useDownloadStore.getState().downloads)) {
      if (entry.modelType !== 'tts') continue;
      out.push({
        id: entry.modelKey,
        modelType: 'tts',
        name: entry.fileName,
        sizeBytes: entry.totalBytes,
        bytesDownloaded: entry.bytesDownloaded,
        progress: entry.progress,
        status: mapStoreStatus(entry.status),
        capabilities: {
          ...VOICE_CAPABILITIES,
          pause: false,
          resume: false,
          determinateProgress: entry.totalBytes > 0,
        },
        error: entry.errorMessage,
      });
    }
    const inflight = new Set(out.map(download => download.id));
    let stored: Awaited<ReturnType<typeof downloadedVoiceModels>> = {};
    try {
      stored = await downloadedVoiceModels();
    } catch (error) {
      logger.log(`[DL-SM] tts: could not read the downloaded voices err=${msg(error)}`);
    }
    for (const record of Object.values(stored)) {
      const id = idOf(record.id);
      if (inflight.has(id)) continue;
      out.push({
        id,
        modelType: 'tts',
        name: findVoiceModel(record.id)?.name ?? record.id,
        sizeBytes: record.sizeBytes,
        bytesDownloaded: record.sizeBytes,
        progress: 1,
        status: 'completed',
        capabilities: VOICE_CAPABILITIES,
        filePath: record.paths[0],
      });
    }
    return out;
  },

  async cancel(id: string): Promise<void> {
    const modelId = modelIdOf(id);
    transfers.get(modelId)?.abort();
    transfers.delete(modelId);
    if (findEntry(modelId)) useDownloadStore.getState().remove(idOf(modelId));
  },

  async retry(id: string): Promise<void> {
    const modelId = modelIdOf(id);
    transfers.get(modelId)?.abort();
    transfers.delete(modelId);
    if (findEntry(modelId)) useDownloadStore.getState().remove(idOf(modelId));
    // The fetcher keeps the bytes it already fetched, so this continues rather than restarting.
    await ttsProvider.start?.({ modelType: 'tts', modelId });
  },

  async remove(id: string): Promise<void> {
    const modelId = modelIdOf(id);
    transfers.get(modelId)?.abort();
    transfers.delete(modelId);
    if (findEntry(modelId)) useDownloadStore.getState().remove(idOf(modelId));
    await forgetVoiceDownload(modelId).catch(error =>
      logger.log(`[DL-SM] ${id} remove failed err=${msg(error)}`),
    );
  },

  subscribe(onChange: () => void): () => void {
    return useDownloadStore.subscribe(onChange);
  },

  async reconcile(): Promise<void> {
    const store = useDownloadStore.getState();
    for (const entry of Object.values(store.downloads)) {
      if (entry.modelType !== 'tts' || !isActiveStatus(entry.status)) continue;
      logger.log(`[DL-SM] ${entry.modelKey} reconcile: interrupted by app close → failed`);
      store.setStatus(entry.downloadId, 'failed', {
        message: 'Interrupted — app closed. Tap retry.',
        code: 'download_interrupted',
      });
    }
  },
};
