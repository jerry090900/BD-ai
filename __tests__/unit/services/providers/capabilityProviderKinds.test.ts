/**
 * Which provider kinds each capability's picker may offer. One map drives every dropdown, so
 * a speech engine can never be assigned to Chat/Reasoning/Vision (or the reverse).
 */
import {
  CAPABILITY_NAMES,
  CAPABILITY_PROVIDER_KINDS,
} from '../../../../src/services/providers/types';

describe('CAPABILITY_PROVIDER_KINDS', () => {
  it('covers every capability', () => {
    expect(Object.keys(CAPABILITY_PROVIDER_KINDS).sort()).toEqual([...CAPABILITY_NAMES].sort());
    for (const capability of CAPABILITY_NAMES) {
      expect(CAPABILITY_PROVIDER_KINDS[capability].length).toBeGreaterThan(0);
    }
  });

  it('never offers Whisper STT or Kokoro TTS under Chat, Reasoning or Vision', () => {
    for (const capability of ['chat', 'reasoning', 'vision'] as const) {
      expect(CAPABILITY_PROVIDER_KINDS[capability]).not.toContain('local-whisper');
      expect(CAPABILITY_PROVIDER_KINDS[capability]).not.toContain('local-kokoro');
    }
  });

  it('keeps speech capabilities on their own engines', () => {
    expect(CAPABILITY_PROVIDER_KINDS.tts).toEqual(['local-kokoro']);
    expect(CAPABILITY_PROVIDER_KINDS.stt).toEqual(['local-whisper']);
  });

  it('lets text capabilities use local GGUF/LiteRT and a configured remote endpoint', () => {
    for (const capability of ['chat', 'reasoning', 'vision'] as const) {
      expect(CAPABILITY_PROVIDER_KINDS[capability]).toEqual(
        expect.arrayContaining(['local-gguf', 'local-litert', 'openai-compatible']),
      );
    }
  });
});
