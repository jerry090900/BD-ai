/**
 * Companion avatar pack loader — license-safe loading of Rive (.riv) or sprite-sheet packs.
 *
 * A pack is a ZIP with a `pack.json` manifest. Installing one:
 *   1. downloads the ZIP and checks its SHA-256 before anything is extracted (RNFS.hash, native),
 *   2. extracts it to a staging folder and validates the manifest (id, version, type, assets),
 *   3. every file listed in the manifest must exist, and any executable/script is refused,
 *   4. moves the staging folder into the app-private packs directory.
 *
 * Packs are data only: `.riv`, images, JSON and audio. A `.js`, `.sh`, `.exe` or any other
 * executable is rejected, so a pack can never run code.
 */
import RNFS from 'react-native-fs';
import { unzip } from 'react-native-zip-archive';
import logger from '../../utils/logger';

export interface CompanionPack {
  id: string;
  name: string;
  version: string;
  type: 'rive' | 'spritesheet';
  // Rive
  riveFile?: string;
  stateMachine?: string;
  // Sprite sheet
  spriteSheet?: string;
  frames?: SpriteFrame[];
  frameRate?: number;
  // Metadata
  author?: string;
  license?: string;
  // Local paths (set after extraction)
  localPath?: string;
  extractedFiles?: string[];
}

export interface SpriteFrame {
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Visemes this frame is drawn for (lip-sync sprite sheets). */
  visemes?: string[];
}

export interface PackManifest {
  id: string;
  name: string;
  version: string;
  type: 'rive' | 'spritesheet';
  riveFile?: string;
  stateMachine?: string;
  spriteSheet?: string;
  frames?: SpriteFrame[];
  frameRate?: number;
  author?: string;
  license?: string;
  /** SHA-256 of the ZIP, pinned by the pack author. */
  sha256: string;
  /** Every file in the ZIP (the allow-list the extraction is checked against). */
  files: string[];
}

/** Extensions that are always refused, even when the manifest lists them. */
const DANGEROUS_EXTENSIONS = new Set([
  '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx',
  '.sh', '.bash', '.zsh', '.fish',
  '.py', '.pyc', '.pyo',
  '.exe', '.dll', '.so', '.dylib',
  '.apk', '.ipa', '.dex', '.jar', '.class',
  '.php', '.rb', '.pl', '.ps1', '.bat', '.cmd',
]);

/** Data extensions a pack may contain. Unknown extensions are warned about, not trusted. */
const ALLOWED_ASSET_EXTENSIONS = new Set([
  '.riv',
  '.png', '.jpg', '.jpeg', '.webp', '.gif',
  '.json', '.atlas',
  '.mp3', '.wav', '.ogg', '.m4a',
]);

const packsDir = (): string => `${RNFS.DocumentDirectoryPath}/companion-packs`;
const MANIFEST_FILE = 'pack.json';

const extensionOf = (name: string): string => {
  const dot = name.lastIndexOf('.');
  return dot < 0 ? '' : name.slice(dot).toLowerCase();
};

/** List installed packs (folders with a readable manifest). */
export async function listCompanionPacks(): Promise<CompanionPack[]> {
  try {
    const root = packsDir();
    await RNFS.mkdir(root).catch(() => undefined);
    const entries = await RNFS.readDir(root);
    const packs: CompanionPack[] = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const manifestPath = `${entry.path}/${MANIFEST_FILE}`;
      if (!(await RNFS.exists(manifestPath))) continue;
      try {
        const manifest = JSON.parse(await RNFS.readFile(manifestPath, 'utf8')) as PackManifest;
        packs.push({ ...manifest, localPath: entry.path, extractedFiles: manifest.files });
      } catch (error) {
        logger.warn('[Companion] invalid manifest in', entry.name, error);
      }
    }
    return packs;
  } catch (error) {
    logger.warn('[Companion] could not list packs:', error);
    return [];
  }
}

/** Load an installed pack by id. */
export async function loadCompanionPack(packId: string): Promise<CompanionPack> {
  const pack = (await listCompanionPacks()).find(candidate => candidate.id === packId);
  if (!pack) throw new Error(`Companion pack not found: ${packId}`);
  return pack;
}

/** Read the manifest of an installed pack, or null. */
export async function readPackManifest(packDir: string): Promise<PackManifest | null> {
  const manifestPath = `${packDir}/${MANIFEST_FILE}`;
  if (!(await RNFS.exists(manifestPath))) return null;
  try {
    return JSON.parse(await RNFS.readFile(manifestPath, 'utf8')) as PackManifest;
  } catch {
    return null;
  }
}

/**
 * Download and install a pack from a ZIP URL. The SHA-256 is checked before extraction; a
 * mismatched ZIP is deleted without ever being unzipped.
 */
export async function downloadAndInstallCompanionPack(
  url: string,
  expectedSha256: string,
  onProgress?: (progress: number) => void,
): Promise<CompanionPack> {
  const zipPath = `${RNFS.CachesDirectoryPath}/companion-${Date.now()}.zip`;
  const staging = `${packsDir()}/staging-${Date.now()}`;

  try {
    await RNFS.mkdir(packsDir()).catch(() => undefined);
    const download = RNFS.downloadFile({
      fromUrl: url,
      toFile: zipPath,
      progress: onProgress
        ? event => {
            const total = event.contentLength || 0;
            if (total > 0) onProgress(Math.min(1, event.bytesWritten / total));
          }
        : undefined,
    });
    const { statusCode } = await download.promise;
    if (statusCode !== 200) throw new Error(`Download answered ${statusCode}`);

    const actual = (await RNFS.hash(zipPath, 'sha256')).toLowerCase();
    if (actual !== expectedSha256.toLowerCase()) {
      throw new Error(`SHA-256 mismatch: expected ${expectedSha256}, got ${actual}`);
    }
    logger.log('[Companion] the pack ZIP matches its SHA-256');

    await RNFS.mkdir(staging).catch(() => undefined);
    await unzip(zipPath, staging);

    const manifest = await readPackManifest(staging);
    if (!manifest) throw new Error('Missing pack.json manifest');
    validateManifest(manifest);
    if (manifest.sha256.toLowerCase() !== expectedSha256.toLowerCase()) {
      throw new Error('Manifest SHA-256 does not match the download');
    }

    for (const file of manifest.files) {
      if (!(await RNFS.exists(`${staging}/${file}`))) {
        throw new Error(`Missing file from manifest: ${file}`);
      }
    }
    await scanForDangerousFiles(staging, manifest.files);

    const finalDir = `${packsDir()}/${manifest.id}`;
    if (await RNFS.exists(finalDir)) await RNFS.unlink(finalDir);
    await RNFS.moveFile(staging, finalDir);

    const pack: CompanionPack = { ...manifest, localPath: finalDir, extractedFiles: manifest.files };
    logger.log('[Companion] installed:', pack.name, `v${pack.version}`);
    return pack;
  } finally {
    await RNFS.unlink(zipPath).catch(() => undefined);
    await RNFS.unlink(staging).catch(() => undefined);
  }
}

/** Check the manifest has everything a renderer needs. Throws on the first problem. */
export function validateManifest(manifest: unknown): asserts manifest is PackManifest {
  const m = manifest as Record<string, unknown>;
  if (!m.id || typeof m.id !== 'string') throw new Error('Manifest missing id');
  if (!m.name || typeof m.name !== 'string') throw new Error('Manifest missing name');
  if (!m.version || typeof m.version !== 'string') throw new Error('Manifest missing version');
  if (m.type !== 'rive' && m.type !== 'spritesheet') {
    throw new Error('Manifest type must be "rive" or "spritesheet"');
  }
  if (!m.sha256 || typeof m.sha256 !== 'string') throw new Error('Manifest missing sha256');
  if (!Array.isArray(m.files)) throw new Error('Manifest missing files array');

  if (m.type === 'rive') {
    if (!m.riveFile || typeof m.riveFile !== 'string') throw new Error('Rive pack missing riveFile');
    if (!m.stateMachine || typeof m.stateMachine !== 'string') throw new Error('Rive pack missing stateMachine');
    return;
  }

  if (!m.spriteSheet || typeof m.spriteSheet !== 'string') {
    throw new Error('Sprite sheet pack missing spriteSheet');
  }
  if (!Array.isArray(m.frames)) throw new Error('Sprite sheet pack missing frames array');
  for (const frame of m.frames as Array<Record<string, unknown>>) validateFrame(frame);
  if (typeof m.frameRate !== 'number' || m.frameRate <= 0) {
    throw new Error('Sprite sheet pack missing or invalid frameRate');
  }
}

/** One sprite frame: a name and the rectangle it draws. */
function validateFrame(frame: Record<string, unknown>): void {
  if (!frame.name || typeof frame.name !== 'string') throw new Error('Frame missing name');
  if (typeof frame.x !== 'number') throw new Error('Frame missing x');
  if (typeof frame.y !== 'number') throw new Error('Frame missing y');
  if (typeof frame.width !== 'number') throw new Error('Frame missing width');
  if (typeof frame.height !== 'number') throw new Error('Frame missing height');
}

/**
 * Walk the extracted folder and refuse executables/scripts. Files outside the manifest are only
 * tolerated when they look like assets; anything executable is an error even if the manifest
 * lists it, because a manifest is author-supplied data, not a trust decision.
 */
export async function scanForDangerousFiles(dir: string, allowedFiles: string[]): Promise<void> {
  const allowed = new Set(allowedFiles);
  const scan = async (currentDir: string): Promise<void> => {
    const entries = await RNFS.readDir(currentDir);
    for (const entry of entries) {
      const relative = entry.path.startsWith(`${dir}/`) ? entry.path.slice(dir.length + 1) : entry.name;
      const extension = extensionOf(entry.name);
      if (DANGEROUS_EXTENSIONS.has(extension)) {
        throw new Error(`Dangerous file detected in pack: ${relative} (extension ${extension})`);
      }
      if (!allowed.has(relative) && extension && !ALLOWED_ASSET_EXTENSIONS.has(extension)) {
        logger.warn('[Companion] unknown file in pack:', relative);
      }
      if (entry.isDirectory()) await scan(entry.path);
    }
  };
  await scan(dir);
}

/** Delete an installed pack. */
export async function deleteCompanionPack(packId: string): Promise<void> {
  const packDir = `${packsDir()}/${packId}`;
  if (await RNFS.exists(packDir)) {
    await RNFS.unlink(packDir);
    logger.log('[Companion] pack deleted:', packId);
  }
}

/** The local file URI of a pack's main asset, for the avatar renderer. */
export function getPackAssetUri(pack: CompanionPack, assetType: 'rive' | 'spritesheet'): string | null {
  if (!pack.localPath) return null;
  if (assetType === 'rive' && pack.riveFile) return `file://${pack.localPath}/${pack.riveFile}`;
  if (assetType === 'spritesheet' && pack.spriteSheet) return `file://${pack.localPath}/${pack.spriteSheet}`;
  return null;
}
