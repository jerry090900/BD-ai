/**
 * In-app update checker — looks at this project's GitHub releases for a newer build.
 *
 * - `releases/latest` with ETag caching and a 24 h cooldown, so GitHub is never polled in a loop
 * - skipped when the phone is offline (a failed request means offline) or when the caller says
 *   the app is in Local-Only mode (no outbound network allowed)
 * - version comparison is a small semver of its own, so `v0.0.131` and `0.0.132` order correctly
 *   without adding a runtime dependency
 * - a version the person chose to skip stays skipped until they clear it
 * - the release body is markdown, shown as-is in "What's New"
 * - the APK and its `.sha256` asset are located in the release and can be downloaded + verified
 * - Android gets a system notification when an update is found (best effort)
 *
 * BD-ai stays backend-independent: this talks to the public GitHub API only, and every network
 * failure is non-fatal (the cached release is returned instead).
 */
import { NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import RNFS from 'react-native-fs';
import { appVersion } from '../utils/appVersion';
import logger from '../utils/logger';

const GITHUB_REPO = 'jerry090900/BD-ai';
const GITHUB_API_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
const STORAGE_KEY = 'update-checker:state';
const COOLDOWN_MS = 24 * 60 * 60 * 1000;

export interface ReleaseAsset {
  name: string;
  size: number;
  downloadUrl: string;
  contentType: string;
}

export interface ReleaseInfo {
  /** e.g. "v0.0.132" */
  tagName: string;
  name: string;
  /** Markdown release notes. */
  body: string;
  publishedAt: string;
  htmlUrl: string;
  assets: ReleaseAsset[];
}

export interface UpdateState {
  lastCheck: number;
  etag: string | null;
  latestRelease: ReleaseInfo | null;
  skippedVersion: string | null;
  notificationShown: boolean;
}

export interface UpdateCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseInfo: ReleaseInfo | null;
  releaseNotes: string;
  apkAsset: ReleaseAsset | null;
  sha256Asset: ReleaseAsset | null;
  isOffline: boolean;
  isLocalOnly: boolean;
  isCooldownActive: boolean;
}

export interface CheckOptions {
  /** Bypass the 24 h cooldown (the person tapped "Check for updates"). */
  force?: boolean;
  /** The app is in Local-Only mode: no outbound request is made. */
  localOnly?: boolean;
  /** Injectable clock, for tests. */
  now?: number;
}

const emptyState = (): UpdateState => ({
  lastCheck: 0,
  etag: null,
  latestRelease: null,
  skippedVersion: null,
  notificationShown: false,
});

/**
 * Compare two dotted versions. A leading `v`, a pre-release suffix (`-beta.2`) and missing
 * components (`0.1` vs `0.1.0`) are all handled. Returns -1, 0 or 1.
 */
export function compareSemver(a: string, b: string): number {
  const parse = (version: string): number[] =>
    version
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map(part => Number.parseInt(part, 10) || 0);
  const left = parse(a);
  const right = parse(b);
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i++) {
    const l = left[i] ?? 0;
    const r = right[i] ?? 0;
    if (l < r) return -1;
    if (l > r) return 1;
  }
  return 0;
}

/** True when `latest` is newer than `current` and was not skipped. */
export function isUpdateAvailable(current: string, latest: string, skippedVersion: string | null): boolean {
  const cleanLatest = latest.replace(/^v/i, '');
  return compareSemver(current, latest) < 0 && skippedVersion !== cleanLatest;
}

/** Turn the GitHub API JSON into a ReleaseInfo (only the fields the UI uses). */
export function parseRelease(json: unknown): ReleaseInfo | null {
  if (!json || typeof json !== 'object') return null;
  const data = json as Record<string, unknown>;
  if (typeof data.tag_name !== 'string') return null;
  const assets = Array.isArray(data.assets) ? data.assets : [];
  return {
    tagName: data.tag_name,
    name: typeof data.name === 'string' && data.name ? data.name : data.tag_name,
    body: typeof data.body === 'string' ? data.body : '',
    publishedAt: typeof data.published_at === 'string' ? data.published_at : '',
    htmlUrl: typeof data.html_url === 'string' ? data.html_url : `https://github.com/${GITHUB_REPO}/releases`,
    assets: assets.flatMap(asset => {
      if (!asset || typeof asset !== 'object') return [];
      const a = asset as Record<string, unknown>;
      if (typeof a.name !== 'string' || typeof a.browser_download_url !== 'string') return [];
      return [{
        name: a.name,
        size: typeof a.size === 'number' ? a.size : 0,
        downloadUrl: a.browser_download_url,
        contentType: typeof a.content_type === 'string' ? a.content_type : 'application/octet-stream',
      }];
    }),
  };
}

/** The APK asset and its checksum file, when the release carries both. */
export function findApkAssets(release: ReleaseInfo): { apk: ReleaseAsset | null; sha256: ReleaseAsset | null } {
  return {
    apk: release.assets.find(asset => asset.name.toLowerCase().endsWith('.apk')) ?? null,
    sha256: release.assets.find(asset => /\.sha256(\.txt)?$/i.test(asset.name)) ?? null,
  };
}

async function readState(): Promise<UpdateState> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) return { ...emptyState(), ...(JSON.parse(raw) as Partial<UpdateState>) };
  } catch (error) {
    logger.warn('[Update] could not read the saved state:', error);
  }
  return emptyState();
}

async function writeState(state: UpdateState): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    logger.warn('[Update] could not save the state:', error);
  }
}

interface FetchOutcome {
  release: ReleaseInfo | null;
  etag: string | null;
  notModified: boolean;
}

/** GET the latest release; `304` means nothing changed since the stored ETag. */
async function fetchLatestRelease(etag: string | null): Promise<FetchOutcome> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': `BD-ai/${appVersion()}`,
  };
  if (etag) headers['If-None-Match'] = etag;
  const response = await fetch(GITHUB_API_URL, { headers });
  if (response.status === 304) return { release: null, etag, notModified: true };
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  const release = parseRelease(await response.json());
  return { release, etag: response.headers.get('ETag'), notModified: false };
}

/** Best-effort Android notification; the next app open still shows the update in About. */
async function notifyUpdate(release: ReleaseInfo): Promise<void> {
  try {
    const manager = NativeModules.DownloadManagerModule as
      | { showUpdateNotification?: (title: string, body: string, url: string) => void }
      | undefined;
    manager?.showUpdateNotification?.(
      release.name,
      `${release.tagName} is available`,
      release.htmlUrl,
    );
  } catch (error) {
    logger.warn('[Update] could not post the notification:', error);
  }
}

/**
 * Check GitHub for a newer release. Never throws: offline, rate limits and API errors all come
 * back as a result without an update, with the cached release when there is one.
 */
export async function checkForUpdates(options: CheckOptions = {}): Promise<UpdateCheckResult> {
  const { force = false, localOnly = false, now = Date.now() } = options;
  const currentVersion = appVersion();
  const state = await readState();
  const isCooldownActive = !force && now - state.lastCheck < COOLDOWN_MS;

  const skipped = (extra: Partial<UpdateCheckResult> = {}): UpdateCheckResult => ({
    hasUpdate: false,
    currentVersion,
    latestVersion: currentVersion,
    releaseInfo: state.latestRelease,
    releaseNotes: '',
    apkAsset: null,
    sha256Asset: null,
    isOffline: false,
    isLocalOnly: false,
    isCooldownActive: false,
    ...extra,
  });

  if (localOnly) return skipped({ isLocalOnly: true });
  if (isCooldownActive) return skipped({ isCooldownActive: true });

  let outcome: FetchOutcome;
  try {
    outcome = await fetchLatestRelease(state.etag);
  } catch (error) {
    // A failed request means no network (or GitHub is unreachable): treat it as offline.
    logger.log('[Update] check skipped:', error);
    return skipped({ isOffline: true });
  }

  const release = outcome.release ?? state.latestRelease;
  const nextState: UpdateState = {
    ...state,
    lastCheck: now,
    etag: outcome.etag ?? state.etag,
    latestRelease: release,
    notificationShown: outcome.notModified ? state.notificationShown : false,
  };
  await writeState(nextState);

  if (!release) return skipped();

  const latestVersion = release.tagName.replace(/^v/i, '');
  const { apk, sha256 } = findApkAssets(release);
  const hasUpdate = isUpdateAvailable(currentVersion, release.tagName, state.skippedVersion);

  if (hasUpdate && !nextState.notificationShown) {
    await notifyUpdate(release);
    nextState.notificationShown = true;
    await writeState(nextState);
  }

  return {
    hasUpdate,
    currentVersion,
    latestVersion,
    releaseInfo: release,
    releaseNotes: release.body,
    apkAsset: apk,
    sha256Asset: sha256,
    isOffline: false,
    isLocalOnly: false,
    isCooldownActive: false,
  };
}

/** The update check the person asked for (no cooldown). */
export function forceCheckForUpdates(options: Omit<CheckOptions, 'force'> = {}): Promise<UpdateCheckResult> {
  return checkForUpdates({ ...options, force: true });
}

/** Remember that the person said "Not now" for this version. */
export async function skipVersion(version: string): Promise<void> {
  const state = await readState();
  await writeState({ ...state, skippedVersion: version.replace(/^v/i, '') });
}

/** Forget the skipped version, so it is offered again. */
export async function clearSkippedVersion(): Promise<void> {
  const state = await readState();
  await writeState({ ...state, skippedVersion: null });
}

/** The cached release, for showing "What's New" without a network call. */
export async function getCachedReleaseInfo(): Promise<ReleaseInfo | null> {
  return (await readState()).latestRelease;
}

/** When the last check ran (ms), 0 if never. */
export async function getLastCheckTime(): Promise<number> {
  return (await readState()).lastCheck;
}

/**
 * Download the update APK and verify it against the release's `.sha256` file. Returns the local
 * APK path on success; the caller hands it to the system installer.
 */
export async function downloadUpdateApk(apk: ReleaseAsset, sha256Asset: ReleaseAsset): Promise<string> {
  const apkPath = `${RNFS.CachesDirectoryPath}/${apk.name}`;
  const checksumPath = `${RNFS.CachesDirectoryPath}/${sha256Asset.name}`;
  const [apkDownload, checksumDownload] = await Promise.all([
    RNFS.downloadFile({ fromUrl: apk.downloadUrl, toFile: apkPath }).promise,
    RNFS.downloadFile({ fromUrl: sha256Asset.downloadUrl, toFile: checksumPath }).promise,
  ]);
  if (apkDownload.statusCode !== 200 || checksumDownload.statusCode !== 200) {
    throw new Error('The update download failed');
  }
  const expected = (await RNFS.readFile(checksumPath, 'utf8')).trim().split(/\s+/)[0].toLowerCase();
  const actual = (await RNFS.hash(apkPath, 'sha256')).toLowerCase();
  await RNFS.unlink(checksumPath).catch(() => undefined);
  if (!expected || expected !== actual) {
    await RNFS.unlink(apkPath).catch(() => undefined);
    throw new Error('The update APK does not match its SHA-256');
  }
  return apkPath;
}
