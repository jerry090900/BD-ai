import { isDraftModelFile, isMtpHeadFile } from '@offgrid/models';
import RNFS from 'react-native-fs';
import { statFile } from '../../utils/fileStat';
import {
  DownloadedModel,
  LiteRTDownloadedModel,
  LlamaDownloadedModel,
  ModelEngine,
  ModelFile,
} from '../../types';
import { buildDownloadedModel, persistDownloadedModel } from './storage';
import { copyFileWithProgress } from './copyFile';
import { isLiteRTFileName } from '../../utils/modelHelpers';
import { validateModelFile } from '../../services/llmSafetyChecks';

export interface ImportLocalModelOpts {
  sourceUri: string;
  fileName: string;
  modelsDir: string;
  sourceSize?: number | null;
  engine?: ModelEngine;
  liteRTVision?: boolean;
  onProgress?: (progress: { fraction: number; fileName: string }) => void;
  mmProjSourceUri?: string;
  mmProjFileName?: string;
  mmProjSourceSize?: number | null;
  /** If true, overwrite an existing file at the destination path (useful for re-import after a failed/cancelled import). */
  overwriteExisting?: boolean;
}


/**
 * Bringing a file the USER picked into the library.
 *
 * A different job from scan.ts, which adopts files already sitting in the models dir after a crash or a
 * reinstall. Split out when scan.ts crossed the size cap: one file was doing recovery, projector linking,
 * image-zip reconciliation AND local import.
 */
function resolveUri(uri: string): string {
  // Android content:// URIs are passed directly to RNFS.copyFile — no cache copy needed.
  // iOS file:// URIs need decoding (%20 → space) so RNFS can find the file on disk.
  if (uri.startsWith('content://')) {
    return uri;
  }
  return decodeURIComponent(uri);
}


/**
 * Makes sure the destination paths are free to write. With `overwriteExisting`, any old file (e.g. the
 * leftover of a failed/cancelled import) is removed first; otherwise an existing file is refused.
 */
async function prepareDestinations(
  destPath: string,
  mmProjDestPath: string | undefined,
  fileName: string,
  mmProjFileName: string | undefined,
  overwriteExisting: boolean,
): Promise<void> {
  if (overwriteExisting) {
    if (await RNFS.exists(destPath)) await RNFS.unlink(destPath);
    if (mmProjDestPath && await RNFS.exists(mmProjDestPath)) await RNFS.unlink(mmProjDestPath);
    return;
  }
  if (await RNFS.exists(destPath)) {
    throw new Error(`A model file named "${fileName}" already exists`);
  }
  if (mmProjDestPath && await RNFS.exists(mmProjDestPath)) {
    throw new Error(`A file named "${mmProjFileName}" already exists`);
  }
}

/** Best-effort removal of partially written files so a failed import leaves nothing behind. */
async function removePartialFiles(destPath: string, mmProjDestPath: string | undefined): Promise<void> {
  try {
    if (await RNFS.exists(destPath)) await RNFS.unlink(destPath);
  } catch (_) {/* best effort */}
  if (mmProjDestPath) {
    try {
      if (await RNFS.exists(mmProjDestPath)) await RNFS.unlink(mmProjDestPath);
    } catch (_) {/* best effort */}
  }
}


export async function importLocalModel(opts: ImportLocalModelOpts): Promise<DownloadedModel> { // NOSONAR
  const { sourceUri, fileName, modelsDir, sourceSize, engine: _engine, liteRTVision, onProgress, mmProjSourceUri, mmProjFileName, mmProjSourceSize, overwriteExisting } = opts;

  const isLitert = isLiteRTFileName(fileName);
  if (!fileName.toLowerCase().endsWith('.gguf') && !isLitert) {
    throw new Error('Only .gguf and .litertlm files can be imported');
  }
  if (isMtpHeadFile(fileName) || isDraftModelFile(fileName)) {
    throw new Error('This file only speeds up another model. It cannot run on its own.');
  }

  const resolvedSource = resolveUri(sourceUri);
  const resolvedMmProjSource = mmProjSourceUri ? resolveUri(mmProjSourceUri) : undefined;

  const destPath = `${modelsDir}/${fileName}`;
  const mmProjDestPath = mmProjFileName ? `${modelsDir}/${mmProjFileName}` : undefined;

  await prepareDestinations(destPath, mmProjDestPath, fileName, mmProjFileName, overwriteExisting ?? false);

  const cleanupPartialFiles = () => removePartialFiles(destPath, mmProjDestPath);

  try {
    // Copy main model: progress 0→0.5 when mmproj present, 0→1 otherwise
    const mainProgressScale = mmProjFileName ? 0.5 : 1;
    await copyFileWithProgress(resolvedSource, destPath, {
      knownTotalBytes: sourceSize ?? null,
      onProgress: onProgress ? (fraction: number) => onProgress({ fraction: fraction * mainProgressScale, fileName }) : undefined,
    });

    // Post-copy validation: verify the copied file is a valid GGUF
    const validation = await validateModelFile(destPath);
    if (!validation.valid) {
      await cleanupPartialFiles();
      throw new Error(`Imported file is invalid: ${validation.reason}`);
    }

    const quantMatch = fileName.match(/[_-](Q\d+[_\w]*|f16|f32)/i);
    const quantization = quantMatch ? quantMatch[1].toUpperCase() : 'Unknown';
    const modelName = fileName.replace(/\.gguf$/i, '').replace(/\.litertlm$/i, '').replace(/[_-]Q\d+.*/i, '');
    const fileSize = (await statFile(destPath))?.size ?? 0;

    const pseudoFile: ModelFile = { name: fileName, size: fileSize, quantization, downloadUrl: '' };
    const baseModel = await buildDownloadedModel({ modelId: 'local_import', file: pseudoFile, resolvedLocalPath: destPath });
    const baseFields = {
      id: `local_import/${fileName}`,
      name: modelName,
      author: 'Local Import',
      credibility: { source: 'community' as const, isOfficial: false, isVerifiedQuantizer: false },
    };

    if (isLitert) {
      const liteRTModel: LiteRTDownloadedModel = {
        ...baseModel, ...baseFields, engine: 'litert', liteRTVision: liteRTVision ?? false,
      };
      await persistDownloadedModel(liteRTModel, modelsDir);
      return liteRTModel;
    }

    const llamaModel: LlamaDownloadedModel = { ...baseModel, ...baseFields, engine: 'llama' };

    // Copy mmproj and link it to the model: progress 0.5→1
    if (mmProjFileName && resolvedMmProjSource && mmProjDestPath) {
      await copyFileWithProgress(resolvedMmProjSource, mmProjDestPath, {
        knownTotalBytes: mmProjSourceSize ?? null,
        onProgress: onProgress
          ? (fraction: number) => onProgress({ fraction: 0.5 + fraction * 0.5, fileName: mmProjFileName })
          : undefined,
      });
      llamaModel.mmProjPath = mmProjDestPath;
      llamaModel.mmProjFileName = mmProjFileName;
      llamaModel.mmProjFileSize = (await statFile(mmProjDestPath))?.size ?? 0;
      llamaModel.isVisionModel = true;
    }

    await persistDownloadedModel(llamaModel, modelsDir);
    return llamaModel;
  } catch (error) {
    // Clean up any partial files on any failure
    await cleanupPartialFiles();
    throw error;
  }
}
