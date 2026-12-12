/**
 * Update checker: version ordering, release parsing, and when a check is allowed to run.
 *
 * The real checker runs; the network (fetch) and storage are the device boundary faked here.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  checkForUpdates,
  compareSemver,
  findApkAssets,
  isUpdateAvailable,
  parseRelease,
  skipVersion,
} from '../../../src/services/updateChecker';

const releaseJson = (tag: string, assets: Array<{ name: string; url?: string }> = []) => ({
  tag_name: tag,
  name: `BD ${tag}`,
  body: `## What's new\n- faster speech`,
  published_at: '2026-12-01T00:00:00Z',
  html_url: `https://github.com/jerry090900/BD-ai/releases/tag/${tag}`,
  assets: assets.map(asset => ({
    name: asset.name,
    size: 1000,
    browser_download_url: asset.url ?? `https://example.test/${asset.name}`,
    content_type: 'application/octet-stream',
  })),
});

const respond = (body: unknown, init: { status?: number; etag?: string } = {}) => {
  const headers = new Map<string, string>();
  if (init.etag) headers.set('etag', init.etag);
  return {
    ok: (init.status ?? 200) < 400,
    status: init.status ?? 200,
    headers: { get: (name: string) => headers.get(name.toLowerCase()) ?? null },
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
};

beforeEach(async () => {
  await AsyncStorage.clear?.();
  // The storage mock is in-memory; reset the keys this suite uses.
  await AsyncStorage.removeItem('update-checker:state');
  globalThis.fetch = jest.fn(async () => respond(releaseJson('v0.0.1'))) as unknown as typeof fetch;
});

describe('version ordering', () => {
  it('orders dotted versions, with or without a v', () => {
    expect(compareSemver('0.0.103', '0.0.104')).toBe(-1);
    expect(compareSemver('v0.0.104', '0.0.103')).toBe(1);
    expect(compareSemver('0.0.103', 'v0.0.103')).toBe(0);
    expect(compareSemver('0.1', '0.1.0')).toBe(0);
    expect(compareSemver('1.0.0', '0.9.9')).toBe(1);
  });

  it('ignores a pre-release suffix for ordering the release', () => {
    expect(compareSemver('0.0.103-beta.2', '0.0.103')).toBe(0);
  });

  it('offers an update only when it is newer and not skipped', () => {
    expect(isUpdateAvailable('0.0.103', 'v0.0.104', null)).toBe(true);
    expect(isUpdateAvailable('0.0.103', 'v0.0.103', null)).toBe(false);
    expect(isUpdateAvailable('0.0.104', 'v0.0.103', null)).toBe(false);
    expect(isUpdateAvailable('0.0.103', 'v0.0.104', '0.0.104')).toBe(false);
  });
});

describe('release parsing', () => {
  it('keeps the notes, the link and the assets', () => {
    const release = parseRelease(releaseJson('v0.0.104', [{ name: 'BD-ai-release.apk', url: 'https://example.test/app.apk' }]));
    expect(release?.tagName).toBe('v0.0.104');
    expect(release?.body).toContain("What's new");
    expect(release?.assets[0].downloadUrl).toBe('https://example.test/app.apk');
  });

  it('returns null for anything without a tag', () => {
    expect(parseRelease(null)).toBeNull();
    expect(parseRelease({ name: 'no tag' })).toBeNull();
  });

  it('finds the APK and its checksum', () => {
    const release = parseRelease(
      releaseJson('v0.0.104', [{ name: 'BD-ai-release.apk' }, { name: 'BD-ai-release.apk.sha256' }, { name: 'notes.txt' }]),
    );
    const { apk, sha256 } = findApkAssets(release!);
    expect(apk?.name).toBe('BD-ai-release.apk');
    expect(sha256?.name).toBe('BD-ai-release.apk.sha256');
  });
});

describe('when a check runs', () => {
  it('makes no request in Local-Only mode', async () => {
    const result = await checkForUpdates({ localOnly: true, force: true });
    expect(result.isLocalOnly).toBe(true);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('reports offline when the request fails, and never throws', async () => {
    globalThis.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    const result = await checkForUpdates({ force: true });
    expect(result.isOffline).toBe(true);
    expect(result.hasUpdate).toBe(false);
  });

  it('respects the 24 h cooldown unless forced', async () => {
    await AsyncStorage.setItem(
      'update-checker:state',
      JSON.stringify({ lastCheck: Date.now(), etag: null, latestRelease: null, skippedVersion: null, notificationShown: false }),
    );
    const result = await checkForUpdates({ now: Date.now() });
    expect(result.isCooldownActive).toBe(true);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('finds a newer release and exposes the APK', async () => {
    globalThis.fetch = jest.fn(async () =>
      respond(releaseJson('v999.0.0', [{ name: 'BD-ai-release.apk' }, { name: 'BD-ai-release.apk.sha256' }]), { etag: 'W/"1"' }),
    ) as unknown as typeof fetch;
    const result = await checkForUpdates({ force: true });
    expect(result.hasUpdate).toBe(true);
    expect(result.releaseNotes).toContain("What's new");
    expect(result.apkAsset?.name).toBe('BD-ai-release.apk');
    expect(result.sha256Asset?.name).toBe('BD-ai-release.apk.sha256');
  });

  it('keeps a skipped version quiet', async () => {
    await skipVersion('999.0.0');
    globalThis.fetch = jest.fn(async () => respond(releaseJson('v999.0.0'))) as unknown as typeof fetch;
    const result = await checkForUpdates({ force: true });
    expect(result.hasUpdate).toBe(false);
    expect(result.releaseInfo?.tagName).toBe('v999.0.0');
  });
});
