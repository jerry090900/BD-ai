/**
 * The voice saved by an older build: Nicole was removed, so a stored `af_nicole` must load as
 * Bella everywhere it is persisted or read, never as another voice and never as an empty choice.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_TTS_PREFERENCES,
  getTtsPreferences,
  loadTtsPreferences,
  resetTtsPreferencesForTests,
  saveTtsPreferences,
} from '../../../src/services/ttsPreferences';
import { normalizeKokoroVoiceId, resolveKokoroVoiceKey } from '../../../src/services/kokoroTts';
import { useTtsPlayerStore } from '../../../src/stores/ttsPlayerStore';

const STORAGE_KEY = 'tts-preferences';

describe('stored Kokoro voice migration', () => {
  beforeEach(async () => {
    resetTtsPreferencesForTests();
    await AsyncStorage.removeItem(STORAGE_KEY);
  });

  it('loads a stored af_nicole as af_bella and rewrites the saved choice', async () => {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ voice: 'af_nicole', speed: 1.25 }));

    const preferences = await loadTtsPreferences();

    expect(preferences.voice).toBe('af_bella');
    expect(preferences.speed).toBe(1.25); // the rest of the saved choices survive
    const rewritten = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY)) ?? '{}');
    expect(rewritten.voice).toBe('af_bella');
  });

  it('never writes a removed voice back', async () => {
    await saveTtsPreferences({ voice: 'af_nicole' });
    const saved = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY)) ?? '{}');
    expect(saved.voice).toBe('af_bella');
  });

  it('keeps the default when nothing was stored', async () => {
    const preferences = await loadTtsPreferences();
    expect(preferences.voice).toBe(DEFAULT_TTS_PREFERENCES.voice);
    expect(preferences.voice).toBe('af_bella');
  });

  it('feeds the migrated voice to the player store and to synthesis', async () => {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ voice: 'af_nicole' }));
    await loadTtsPreferences();

    expect(getTtsPreferences().voice).toBe('af_bella');
    expect(useTtsPlayerStore.getState().voice).toBe('af_bella');
    expect(resolveKokoroVoiceKey('af_nicole', { af_heart: 'h.bin', af_bella: 'b.bin' })).toBe(
      'af_bella',
    );
    expect(normalizeKokoroVoiceId('af_nicole')).toBe('af_bella');
  });
});
