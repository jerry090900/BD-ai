/**
 * Kokoro TTS: voice catalog, the 30 Hz viseme math and the companion-voice download.
 *
 * The real modules run; only the device boundary (react-native-fs) is faked by jest.setup.
 */
import RNFS from 'react-native-fs';
import {
  DEFAULT_KOKORO_VOICE,
  EXTRA_VOICES,
  KOKORO_VOICE_OPTIONS,
  VISEME_INTERVAL_MS,
  ensureKokoroVoice,
  getCurrentKokoroVoice,
  isKokoroAvailable,
  mouthOpenForViseme,
  normalizeKokoroVoiceId,
  readAloudVoiceOptions,
  registryModelIdForVoice,
  resolveKokoroVoiceKey,
  setKokoroVoice,
  voiceKeyForOption,
  visemeForRms,
  visemeFramesPerSecond,
  visemeSamplesFor,
  voiceDisplayName,
} from '../../../src/services/kokoroTts';
import { wordBoundaryAt } from '../../../src/services/ttsService';

const shaFor = (voiceId: string): string => EXTRA_VOICES[voiceId].sha256;

describe('Kokoro voices', () => {
  it('offers Bella only, pinned by a SHA-256 and shipped in the APK', () => {
    expect(KOKORO_VOICE_OPTIONS.map(option => option.id)).toEqual(['af_bella']);
    expect(Object.keys(EXTRA_VOICES)).toEqual(['af_bella']);
    expect(EXTRA_VOICES.af_bella.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(EXTRA_VOICES.af_bella.asset).toBe('kokoro/af_bella.bin');
  });

  it('names the voice for its download notice', () => {
    expect(voiceDisplayName('af_bella')).toBe('Bella');
    expect(voiceDisplayName('kokoro-en-us')).toBe('Kokoro English (US)');
    expect(voiceDisplayName('kokoro-en-gb')).toBe('Kokoro English (UK)');
  });

  it('migrates the removed Nicole voice to Bella everywhere it is read', () => {
    expect(normalizeKokoroVoiceId('af_nicole')).toBe('af_bella');
    expect(voiceDisplayName('af_nicole')).toBe('Bella');
    expect(voiceKeyForOption('af_nicole')).toBe('af_bella');
    expect(resolveKokoroVoiceKey('af_nicole', { af_heart: 'h.bin', af_bella: 'b.bin' })).toBe(
      'af_bella',
    );
    setKokoroVoice('af_nicole');
    expect(getCurrentKokoroVoice()).toBe('af_bella');
    setKokoroVoice(DEFAULT_KOKORO_VOICE);
  });

  it('lists Android (system) first, then Bella, then downloaded voices', () => {
    const options = readAloudVoiceOptions(['kokoro-en-us', 'af_bella']);
    expect(options.map(option => option.id)).toEqual(['system', 'af_bella', 'kokoro-en-us']);
    expect(new Set(options.map(option => option.id)).size).toBe(options.length);
    expect(options[0].name).toBe('Android (system)');
    expect(options[1].name).toBe('Bella');
    expect(options[2].name).toBe('Kokoro English (US)');
  });

  it('defaults to Bella', () => {
    expect(DEFAULT_KOKORO_VOICE).toBe('af_bella');
    expect(getCurrentKokoroVoice()).toBe('af_bella');
  });

  it('needs English US for the companion voice and the picked language pack otherwise', () => {
    expect(registryModelIdForVoice('af_bella')).toBe('kokoro-en-us');
    expect(registryModelIdForVoice('kokoro-es')).toBe('kokoro-es');
  });

  it('resolves Bella and English (US) to distinct voice keys', () => {
    expect(['af_bella', 'kokoro-en-us'].map(voiceKeyForOption)).toEqual(['af_bella', 'af_heart']);
  });

  it('hands synthesis the selected key, never a model pack id', () => {
    // This is the exact resolution loadPipeline stores and kokoroSpeak passes to synthesize().
    const available = { af_heart: 'heart.bin', af_bella: 'bella.bin' };
    const keys = ['af_bella', 'kokoro-en-us'].map(id => resolveKokoroVoiceKey(id, available));
    expect(keys).toEqual(['af_bella', 'af_heart']);
    expect(new Set(keys).size).toBe(2);
    expect(keys).not.toContain('kokoro-en-us');
  });
});

describe('Visemes at 30 Hz', () => {
  it('emits 30 frames per second of audio', () => {
    expect(visemeFramesPerSecond()).toBe(30);
    expect(VISEME_INTERVAL_MS).toBeCloseTo(1000 / 30);
    const oneSecond = new Float32Array(24000);
    expect(visemeSamplesFor(oneSecond, 24000)).toHaveLength(30);
  });

  it('maps RMS amplitude to a mouth shape', () => {
    expect(visemeForRms(0)).toBe('sil');
    expect(visemeForRms(0.02)).toBe('narrow');
    expect(visemeForRms(0.08)).toBe('mid');
    expect(visemeForRms(0.2)).toBe('open');
  });

  it('reports the loud part of the audio as open and silence as closed', () => {
    const audio = new Float32Array(24000);
    // Half a second of a full-scale wave, then silence.
    for (let i = 0; i < 12000; i++) audio[i] = Math.sin(i) * 0.8;
    const samples = visemeSamplesFor(audio, 24000);
    expect(samples[0].viseme).toBe('open');
    expect(samples[samples.length - 1].viseme).toBe('sil');
  });

  it('maps mouth openness for the avatar', () => {
    expect(mouthOpenForViseme('sil')).toBe(0);
    expect(mouthOpenForViseme('open')).toBe(1);
    expect(mouthOpenForViseme('unknown')).toBe(0);
    expect(mouthOpenForViseme('mid')).toBeGreaterThan(mouthOpenForViseme('narrow'));
  });

  it('expands a platform character range to the whole word', () => {
    expect(wordBoundaryAt('hello world', 6, 8)).toEqual({
      wordIndex: 1,
      charStart: 6,
      charEnd: 11,
      word: 'world',
    });
    expect(wordBoundaryAt('one two three', 4, 5)).toEqual({
      wordIndex: 1,
      charStart: 4,
      charEnd: 7,
      word: 'two',
    });
  });
});

describe('Kokoro availability', () => {
  it('is unavailable when no voice model was downloaded', async () => {
    await expect(isKokoroAvailable()).resolves.toBe(false);
  });

  it('copies the bundled voice offline and verifies its hash (no network)', async () => {
    const fs = RNFS as unknown as {
      exists: jest.Mock;
      copyFileAssets: jest.Mock;
      downloadFile: jest.Mock;
      hash: jest.Mock;
    };
    fs.exists.mockResolvedValueOnce(false); // not on disk yet
    fs.hash.mockResolvedValueOnce(shaFor('af_bella')); // the copied file matches
    fs.copyFileAssets.mockClear();
    fs.downloadFile.mockClear();

    await expect(ensureKokoroVoice('af_bella')).resolves.toBe(true);
    expect(fs.copyFileAssets).toHaveBeenCalledWith('kokoro/af_bella.bin', expect.any(String));
    expect(fs.downloadFile).not.toHaveBeenCalled();
  });

  it('never overwrites a valid file already on disk', async () => {
    const fs = RNFS as unknown as { exists: jest.Mock; copyFileAssets: jest.Mock; hash: jest.Mock };
    fs.exists.mockResolvedValueOnce(true);
    fs.hash.mockResolvedValueOnce(shaFor('af_bella'));
    fs.copyFileAssets.mockClear();

    await expect(ensureKokoroVoice('af_bella')).resolves.toBe(true);
    expect(fs.copyFileAssets).not.toHaveBeenCalled();
  });

  it('falls back to the network only when the bundled copy is unusable', async () => {
    const fs = RNFS as unknown as {
      exists: jest.Mock;
      copyFileAssets: jest.Mock;
      downloadFile: jest.Mock;
      hash: jest.Mock;
    };
    fs.exists.mockResolvedValueOnce(false);
    fs.copyFileAssets.mockRejectedValueOnce(new Error('no asset'));
    fs.hash.mockResolvedValueOnce(shaFor('af_bella')); // the downloaded file matches
    fs.downloadFile.mockReturnValueOnce({ jobId: 1, promise: Promise.resolve({ statusCode: 200, bytesWritten: 522240 }) });

    await expect(ensureKokoroVoice('af_bella')).resolves.toBe(true);
    expect(fs.downloadFile).toHaveBeenCalled();
  });

  it('refuses a downloaded voice whose hash does not match', async () => {
    const fs = RNFS as unknown as {
      exists: jest.Mock;
      copyFileAssets: jest.Mock;
      downloadFile: jest.Mock;
      hash: jest.Mock;
    };
    fs.exists.mockResolvedValueOnce(false);
    fs.copyFileAssets.mockRejectedValueOnce(new Error('no asset'));
    fs.hash.mockResolvedValue('not-the-pinned-hash');
    fs.downloadFile.mockReturnValueOnce({ jobId: 1, promise: Promise.resolve({ statusCode: 200, bytesWritten: 522240 }) });

    await expect(ensureKokoroVoice('af_bella')).resolves.toBe(false);
  });
});
