/**
 * Companion pack loader: manifest validation, SHA-256 before extraction, and refusing code.
 *
 * The real loader runs; react-native-fs is the device boundary faked by jest.setup, and the
 * unzip module is a native boundary faked here.
 */
import RNFS from 'react-native-fs';
import { downloadAndInstallCompanionPack, scanForDangerousFiles, validateManifest } from '../../../../src/services/companion/packLoader';

jest.mock('react-native-zip-archive', () => ({ unzip: jest.fn(async () => undefined) }));

interface Entry {
  name: string;
  path: string;
  size: number;
  mtime: Date;
  isFile: () => boolean;
  isDirectory: () => boolean;
}

const file = (path: string): Entry => ({
  name: path.split('/').pop() ?? path,
  path,
  size: 10,
  mtime: new Date(0),
  isFile: () => true,
  isDirectory: () => false,
});

const fs = RNFS as unknown as {
  readDir: jest.Mock;
  hash: jest.Mock;
  downloadFile: jest.Mock;
  exists: jest.Mock;
};

const manifestOf = (overrides: Record<string, unknown> = {}) => ({
  id: 'calm-cat',
  name: 'Calm cat',
  version: '1.0.0',
  type: 'rive' as const,
  riveFile: 'cat.riv',
  stateMachine: 'main',
  sha256: 'a'.repeat(64),
  files: ['pack.json', 'cat.riv'],
  ...overrides,
});

beforeEach(() => {
  fs.readDir.mockReset();
  fs.hash.mockReset();
  fs.downloadFile.mockReset();
  fs.exists.mockReset();
});

describe('manifest validation', () => {
  it('accepts a rive pack and a sprite-sheet pack', () => {
    expect(() => validateManifest(manifestOf())).not.toThrow();
    expect(() =>
      validateManifest(
        manifestOf({
          type: 'spritesheet',
          riveFile: undefined,
          stateMachine: undefined,
          spriteSheet: 'sheet.png',
          frames: [{ name: 'idle', x: 0, y: 0, width: 64, height: 64 }],
          frameRate: 12,
        }),
      ),
    ).not.toThrow();
  });

  it('names the first missing field', () => {
    expect(() => validateManifest({})).toThrow('Manifest missing id');
    expect(() => validateManifest({ id: 'x' })).toThrow('Manifest missing name');
    expect(() => validateManifest({ id: 'x', name: 'X' })).toThrow('Manifest missing version');
    expect(() => validateManifest({ id: 'x', name: 'X', version: '1' })).toThrow(
      'Manifest type must be "rive" or "spritesheet"',
    );
  });

  it('requires the assets its type renders', () => {
    expect(() => validateManifest(manifestOf({ riveFile: undefined }))).toThrow('Rive pack missing riveFile');
    expect(() => validateManifest(manifestOf({ stateMachine: undefined }))).toThrow(
      'Rive pack missing stateMachine',
    );
    expect(() => validateManifest(manifestOf({ type: 'spritesheet' }))).toThrow(
      'Sprite sheet pack missing spriteSheet',
    );
  });
});

describe('refusing code', () => {
  const scan = (names: string[]) => {
    fs.readDir.mockResolvedValueOnce(names.map(name => file(`/mock/pack/${name}`)));
    return scanForDangerousFiles('/mock/pack', names);
  };

  it.each(['malicious.js', 'install.sh', 'payload.exe', 'script.py', 'lib.so'])(
    'rejects %s even when the manifest lists it',
    async name => {
      await expect(scan(['pack.json', 'cat.riv', name])).rejects.toThrow('Dangerous file detected');
    },
  );

  it('allows data assets only', async () => {
    await expect(scan(['pack.json', 'cat.riv', 'texture.png', 'frames.json'])).resolves.toBeUndefined();
  });
});

describe('SHA-256 before extraction', () => {
  it('rejects a ZIP whose hash does not match, without unzipping it', async () => {
    const { unzip } = require('react-native-zip-archive');
    fs.downloadFile.mockReturnValueOnce({ jobId: 1, promise: Promise.resolve({ statusCode: 200 }) });
    fs.hash.mockResolvedValueOnce('b'.repeat(64));

    await expect(downloadAndInstallCompanionPack('https://example.test/pack.zip', 'a'.repeat(64))).rejects.toThrow(
      'SHA-256 mismatch',
    );
    expect(unzip).not.toHaveBeenCalled();
  });
});
