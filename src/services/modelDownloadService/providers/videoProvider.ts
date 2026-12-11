/**
 * Video download provider. A video model is a pack: several files (weights, text encoder, VAE) that
 * belong together under one folder, so the pack is shown as ONE download.
 *
 * The pack row (modelType 'video', modelKey `video:<id>`) is this provider's own JS row. Each file
 * downloads through the native background service with its own `video-file:` key, which
 * downloadHydration deliberately keeps out of the Download Manager: those native rows are files of a
 * pack, never downloads on their own. Making videos itself is Pro; core owns listing, downloading
 * and deleting, so the video tab offers real packs in a build without the video engine.
 *
 * resumable: no. The files are fetched one after another by this provider, so an app kill ends the
 * sequence; hydrateDownloadStore then turns the leftover row into a retriable failure instead of a
 * phantom "downloading". Files already on disk are reused by the next attempt, so a retry never
 * re-fetches a part that arrived whole.
 */
import RNFS from 'react-native-fs';
import { CATALOG, type ModelEntry } from '@offgrid/models';
import { videoModelDirectory, videoModelsDirectory, type VideoModel } from '../../videoModelFiles';
import { backgroundDownloadService } from '../../backgroundDownloadService';
import { useAppStore } from '../../../stores';
import { useDownloadStore } from '../../../stores/downloadStore';
import logger from '../../../utils/logger';
import { mapStoreStatus } from '../storeStatus';
import { uniformDownloadId } from '../uniformId';
import type { DownloadProvider, ModelDownload } from '../types';

const VIDEO_CAPABILITIES = {
  cancel: true,
  retry: true,
  remove: true,
  resumable: false,
  determinateProgress: true,
} as const;

/** The downloadHydration contract: a file's native row carries this prefix, so it is never a row. */
const VIDEO_FILE_KEY_PREFIX = 'video-file:';

const msg = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const packKey = (modelId: string): string => `video:${modelId}`;
const modelIdOf = (id: string): string => id.replace(/^video:/, '');
const packEntries = () =>
  Object.values(useDownloadStore.getState().downloads).filter(
    entry => entry.modelType === 'video' && !entry.modelKey.startsWith(VIDEO_FILE_KEY_PREFIX),
  );
const findEntry = (modelId: string) =>
  packEntries().find(entry => entry.modelId === packKey(modelId));

class DownloadCancelled extends Error {}

/** The pack being fetched, so Cancel can reach the file that is in flight. */
interface Transfer {
  cancelled: boolean;
  downloadId?: string;
}
const transfers = new Map<string, Transfer>();

const isCancelled = (error: unknown): boolean => error instanceof DownloadCancelled;

async function ensureDirectory(path: string): Promise<void> {
  if (!(await RNFS.exists(path))) await RNFS.mkdir(path);
}

async function fileSize(path: string): Promise<number> {
  try {
    return (await RNFS.stat(path)).size;
  } catch {
    return 0;
  }
}

async function removePackDirectory(modelId: string): Promise<void> {
  await RNFS.unlink(videoModelDirectory(modelId)).catch(() => undefined);
}

function packBytes(model: ModelEntry): number {
  return model.files.reduce(
    (total: number, file: { sizeBytes?: number }) => total + (file.sizeBytes ?? 0),
    0,
  );
}

/** Register a finished pack, so chat, the model selector and Downloads all see it. */
function registerPack(model: ModelEntry): void {
  useAppStore.getState().addDownloadedVideoModel({
    ...model,
    kind: 'video',
    downloadedAt: new Date().toISOString(),
  } as VideoModel);
}

/** The pack's store row: one row per pack, however many files it has. */
function addPackRow(model: ModelEntry): void {
  const key = packKey(model.id);
  const total = packBytes(model);
  useDownloadStore.getState().add({
    modelKey: key,
    downloadId: key,
    modelId: key,
    fileName: model.name,
    quantization: model.quant ?? '',
    modelType: 'video',
    status: 'pending',
    bytesDownloaded: 0,
    totalBytes: total,
    combinedTotalBytes: total,
    progress: 0,
    createdAt: Date.now(),
  });
}

function catalogPack(modelId: string): ModelEntry | undefined {
  return CATALOG.find(
    (candidate: ModelEntry) => candidate.id === modelId && candidate.kind === 'video',
  );
}

async function downloadPack(model: ModelEntry): Promise<void> {
  const modelId = model.id;
  const key = packKey(modelId);
  const total = packBytes(model);
  addPackRow(model);
  const transfer: Transfer = { cancelled: false };
  transfers.set(modelId, transfer);
  const directory = videoModelDirectory(modelId);
  let done = 0;
  try {
    await ensureDirectory(videoModelsDirectory());
    await ensureDirectory(directory);
    for (const file of model.files) {
      if (transfer.cancelled) throw new DownloadCancelled('cancelled');
      const destination = `${directory}/${file.name}`;
      // A part that already arrived whole (a retry, or a pack copied over) is not fetched again.
      if (file.sizeBytes && (await fileSize(destination)) === file.sizeBytes) {
        done += file.sizeBytes;
        useDownloadStore.getState().updateProgress(key, done, total);
        continue;
      }
      if (transfer.cancelled) throw new DownloadCancelled('cancelled');
      const captured = done;
      const { downloadIdPromise, promise } = backgroundDownloadService.downloadFileTo({
        params: {
          url: file.url,
          fileName: file.name,
          modelId: key,
          modelKey: `${VIDEO_FILE_KEY_PREFIX}${modelId}:${file.name}`,
          modelType: 'video',
          totalBytes: file.sizeBytes,
        },
        destPath: destination,
        onProgress: bytesDownloaded => {
          if (transfer.cancelled) return;
          useDownloadStore.getState().updateProgress(key, captured + bytesDownloaded, total);
        },
      });
      downloadIdPromise
        .then(downloadId => {
          transfer.downloadId = downloadId;
          if (transfer.cancelled) {
            backgroundDownloadService.cancelDownload(downloadId).catch(() => undefined);
          }
        })
        .catch(() => undefined);
      await promise;
      transfer.downloadId = undefined;
      if (transfer.cancelled) throw new DownloadCancelled('cancelled');
      if (file.sizeBytes) {
        const landed = await fileSize(destination);
        if (landed !== file.sizeBytes) {
          throw new Error(`${file.name} arrived incomplete (${landed} of ${file.sizeBytes} bytes)`);
        }
      }
      done += file.sizeBytes ?? 0;
      useDownloadStore.getState().updateProgress(key, done, total);
    }
    registerPack(model);
    useDownloadStore.getState().setCompleted(key);
    useDownloadStore.getState().remove(key);
    logger.log(`[DL-SM] ${key} video pack ready`);
  } catch (error) {
    const entry = findEntry(modelId);
    if (isCancelled(error) || transfer.cancelled) {
      logger.log(`[DL-SM] ${key} cancelled`);
      if (entry) useDownloadStore.getState().remove(key);
    } else {
      logger.log(`[DL-SM] ${key} failed err=${msg(error)}`);
      if (entry) useDownloadStore.getState().setStatus(key, 'failed', { message: msg(error) });
    }
  } finally {
    if (transfers.get(modelId) === transfer) transfers.delete(modelId);
  }
}

export const videoProvider: DownloadProvider = {
  modelType: 'video',

  async start(request): Promise<void> {
    if (request.modelType !== 'video') throw new Error('Invalid video download request');
    if (findEntry(request.model.id)) return; // already downloading
    await downloadPack(request.model);
  },

  async list(): Promise<ModelDownload[]> {
    const out: ModelDownload[] = [];
    for (const entry of packEntries()) {
      const modelId = modelIdOf(entry.modelId);
      out.push({
        id: uniformDownloadId('video', modelId),
        modelType: 'video',
        name: entry.fileName,
        sizeBytes: entry.combinedTotalBytes || entry.totalBytes,
        bytesDownloaded: entry.bytesDownloaded,
        progress: entry.progress,
        status: mapStoreStatus(entry.status),
        capabilities: { ...VIDEO_CAPABILITIES, pause: false, resume: false },
        error: entry.errorMessage,
      });
    }
    const inflight = new Set(out.map(download => download.id));
    for (const model of useAppStore.getState().downloadedVideoModels) {
      const id = uniformDownloadId('video', model.id);
      if (inflight.has(id)) continue;
      const size = packBytes(model);
      out.push({
        id,
        modelType: 'video',
        name: model.name,
        sizeBytes: size,
        bytesDownloaded: size,
        progress: 1,
        status: 'completed',
        capabilities: VIDEO_CAPABILITIES,
        filePath: videoModelDirectory(model.id),
      });
    }
    return out;
  },

  async cancel(id: string): Promise<void> {
    const modelId = modelIdOf(id);
    const transfer = transfers.get(modelId);
    if (transfer) {
      transfer.cancelled = true;
      const downloadId = transfer.downloadId;
      transfer.downloadId = undefined;
      if (downloadId) {
        await backgroundDownloadService
          .cancelDownload(downloadId)
          .catch(error => logger.log(`[DL-SM] ${id} cancel: native cancel failed err=${msg(error)}`));
      }
    }
    if (findEntry(modelId)) useDownloadStore.getState().remove(packKey(modelId));
  },

  async retry(id: string): Promise<void> {
    // Re-issue from the catalog rather than from the failed row: the row is only a progress record.
    const modelId = modelIdOf(id);
    if (findEntry(modelId)) useDownloadStore.getState().remove(packKey(modelId));
    // A retry never applies to an installed pack.
    if (useAppStore.getState().downloadedVideoModels.some(model => model.id === modelId)) return;
    const pack = catalogPack(modelId);
    if (!pack) {
      logger.log(`[DL-SM] ${id} retry: the pack is no longer in the catalog`);
      return;
    }
    await downloadPack(pack);
  },

  async remove(id: string): Promise<void> {
    const modelId = modelIdOf(id);
    const transfer = transfers.get(modelId);
    if (transfer) await videoProvider.cancel(id);
    else if (findEntry(modelId)) useDownloadStore.getState().remove(packKey(modelId));
    await removePackDirectory(modelId);
    const app = useAppStore.getState();
    if (app.downloadedVideoModels.some(model => model.id === modelId)) {
      app.removeDownloadedVideoModel(modelId);
    }
  },

  subscribe(onChange: () => void): () => void {
    const unsubscribeDownloads = useDownloadStore.subscribe(onChange);
    const unsubscribeModels = useAppStore.subscribe(onChange);
    return () => {
      unsubscribeDownloads();
      unsubscribeModels();
    };
  },

  async reconcile(): Promise<void> {
    const store = useDownloadStore.getState();
    for (const entry of packEntries()) {
      if (entry.status === 'failed') continue;
      logger.log(`[DL-SM] ${entry.modelKey} reconcile: interrupted by app close → failed`);
      store.setStatus(entry.downloadId, 'failed', {
        message: 'Interrupted — app closed. Tap retry.',
        code: 'download_interrupted',
      });
    }

    // A file can outlive the JS loop that was fetching its pack. Nothing here can follow that
    // transfer after a restart, so it is cancelled and its pack is offered as a retry: the files
    // that already landed whole are reused, so no bytes are fetched twice.
    let active: Awaited<ReturnType<typeof backgroundDownloadService.getActiveDownloads>> = [];
    try {
      active = await backgroundDownloadService.getActiveDownloads();
    } catch (error) {
      logger.log(`[DL-SM] video reconcile: could not read native rows err=${msg(error)}`);
    }
    const orphans = new Set<string>();
    for (const row of active) {
      if (!row.modelKey?.startsWith(VIDEO_FILE_KEY_PREFIX)) continue;
      if (row.status === 'completed' || row.status === 'cancelled') continue;
      const modelId = modelIdOf(String(row.modelId ?? ''));
      if (!modelId) continue;
      orphans.add(modelId);
      await backgroundDownloadService
        .cancelDownload(row.downloadId)
        .catch(error => logger.log(`[DL-SM] video reconcile: cancel failed err=${msg(error)}`));
    }
    for (const modelId of orphans) {
      if (findEntry(modelId)) continue;
      const pack = catalogPack(modelId);
      if (!pack) continue;
      addPackRow(pack);
      useDownloadStore.getState().setStatus(packKey(modelId), 'failed', {
        message: 'Interrupted — app closed. Tap retry.',
        code: 'download_interrupted',
      });
    }

    // A pack whose files all landed before the app closed is done, even if the row that would have
    // said so is gone. This also repairs an install whose registration was lost.
    for (const pack of CATALOG.filter((candidate: ModelEntry) => candidate.kind === 'video')) {
      if (findEntry(pack.id)) continue;
      if (useAppStore.getState().downloadedVideoModels.some(model => model.id === pack.id)) continue;
      const directory = videoModelDirectory(pack.id);
      if (!(await RNFS.exists(directory))) continue;
      let complete = true;
      for (const file of pack.files) {
        if (!file.sizeBytes || (await fileSize(`${directory}/${file.name}`)) !== file.sizeBytes) {
          complete = false;
          break;
        }
      }
      if (!complete) continue;
      registerPack(pack);
      logger.log(`[DL-SM] ${packKey(pack.id)} reconcile: every file is on disk → installed`);
    }
  },
};
