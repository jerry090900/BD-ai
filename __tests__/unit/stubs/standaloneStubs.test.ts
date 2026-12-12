/**
 * The standalone @offgrid stubs answer with the shapes the app reads.
 *
 * Every stub stands in for the private shared package. These tests pin the
 * behaviour the app's call sites (and the repo's own suites) rely on, so a stub
 * falling back to `undefined` is caught here instead of crashing a screen.
 */
import {
  formatFileSize,
  fitTier,
  fitLabel,
  phoneFitBudget,
  mediaStyle,
  IMAGE_STYLES,
  modelIdentityStem,
  projectorsFor,
  isMtpHeadFile,
  isDraftModelFile,
  isImatrixFile,
  isCompanionFile,
  isVideoRequest,
  parseMoeParams,
  thinkingEffortsFor,
  thinkingEffortOf,
} from '@offgrid/models';
import {
  IncrementalChecksum,
  DiscoveryOrchestrator,
  chatThread,
  parentOfVersion,
  neighbourVersion,
  appendPlace,
  parseChatModelOutput,
  splitInlineReasoning,
  stripChatControlTokens,
} from '@offgrid/sync';
import { searchBlock, parseSearchBlock, splitCitations, textParts, contentTerms } from '@offgrid/rag/documents';

describe('file names', () => {
  it('knows a companion file from a model', () => {
    expect(isMtpHeadFile('Qwen3.5-9B-MTP-ONLY-Q4_K_M.gguf')).toBe(true);
    expect(isMtpHeadFile('mtp-gemma-4-E4B-it-Q8_0.gguf')).toBe(true);
    expect(isMtpHeadFile('Qwen3.5-9B-Q4_K_M.gguf')).toBe(false);
    expect(isDraftModelFile('Qwen3.5-9B-DFlash-Q4_0.gguf')).toBe(true);
    expect(isImatrixFile('model.imatrix')).toBe(true);
    expect(isCompanionFile('mmproj-F16.gguf')).toBe(true);
    expect(isCompanionFile('Qwen3.5-9B-Q4_K_M.gguf')).toBe(false);
  });

  it('pairs a model with its own projector, never another model\'s', () => {
    const files = [
      { rfilename: 'mmproj-F16.gguf' },
      { rfilename: 'mmproj-gemma-4-E2B-it-F16.gguf' },
    ];
    expect(projectorsFor('gemma-4-E4B-it-Q4_K_M.gguf', files)).toEqual([{ rfilename: 'mmproj-F16.gguf' }]);
    expect(modelIdentityStem('gemma-4-E4B-it-Q4_K_M.gguf')).toBe(modelIdentityStem('mmproj-gemma-4-E4B-it-F16.gguf'));
    expect(modelIdentityStem('mmproj-F16.gguf')).toBe('');
  });

  it('reads a MoE name\'s totals and a video request', () => {
    expect(parseMoeParams('Qwen3.5-35B-A3B-Q4_K_M')).toEqual({ totalParams: '35B', activeParams: '3B' });
    expect(isVideoRequest('make a video of a cat')).toBe(true);
    expect(isVideoRequest('what is a video codec?')).toBe(false);
  });
});

describe('memory fit', () => {
  it('treats a file exactly at the ceiling as too big, one just under as tight', () => {
    const budget = phoneFitBudget('android', 4);
    expect(fitTier(2, 4, budget)).toBe('wontFit');
    expect(fitTier(2 - 0.001, 4, budget)).toBe('tight');
    expect(fitTier(1, 4, budget)).toBe('fits');
  });

  it('lets a 7.3 GB chat model fit a 12 GB iPhone under its 70% ceiling', () => {
    const budget = phoneFitBudget('ios', 11.2);
    expect(fitTier(7.3, 11.2, budget)).not.toBe('wontFit');
    expect(fitTier(8.5, 11.2, budget)).toBe('wontFit');
  });

  it('names each tier for the card', () => {
    expect(fitLabel('tight')).toBe('Tight fit');
    expect(fitLabel('wontFit')).toBeTruthy();
  });
});

describe('styles and sizes', () => {
  it('finds a style by kind and id, with its prompt words', () => {
    const style = mediaStyle('image', 'anime');
    expect(style).toEqual(expect.objectContaining({ id: 'anime', name: 'Anime' }));
    expect(style.words.length).toBeGreaterThan(0);
    expect(mediaStyle('image', 'nope')).toBeUndefined();
    expect(IMAGE_STYLES.length).toBeGreaterThan(9);
  });

  it('formats bytes a person reads', () => {
    expect(formatFileSize(0)).toBe('0 B');
    expect(formatFileSize(1099627808)).toBe('1.0 GB');
    expect(formatFileSize(985661440)).toBe('940 MB');
  });
});

describe('model output parsing', () => {
  it('splits Gemma channel thinking from the answer', () => {
    const parsed = parseChatModelOutput('<|channel>thought\nThe plan.<channel|>The answer.');
    expect(parsed.reasoning).toBe('The plan.');
    expect(parsed.answer).toBe('The answer.');
  });

  it('keeps an unclosed channel as reasoning only', () => {
    const parsed = parseChatModelOutput('<|channel>thought\nCut off mid-thought');
    expect(parsed.reasoning).toBe('Cut off mid-thought');
    expect(parsed.answer).toBe('');
  });

  it('splits Qwen analysis and final channels', () => {
    const parsed = parseChatModelOutput(
      '<|channel|>analysis<|message|>The analysis.<|channel|>final<|message|>The final response.',
    );
    expect(parsed.reasoning).toBe('The analysis.');
    expect(parsed.answer).toBe('The final response.');
  });

  it('keeps reasoning when only the closing think tag was emitted', () => {
    const parsed = parseChatModelOutput('The user asked.</think>Hello!');
    expect(parsed.reasoning).toBe('The user asked.');
    expect(parsed.answer).toBe('Hello!');
  });

  it('strips control tokens, leaving nothing for a tokens-only reply', () => {
    expect(stripChatControlTokens('Clean content<|im_end|>')).toBe('Clean content');
    expect(stripChatControlTokens('<|im_start|>assistant\n<|im_end|>')).toBe('');
  });

  it('splits inline reasoning', () => {
    expect(splitInlineReasoning('<' + 'think>why</' + 'think>answer')).toEqual(
      expect.objectContaining({ answer: 'answer', reasoning: 'why' }),
    );
    expect(splitInlineReasoning('plain').reasoning).toBe('');
  });
});

describe('chat thread versions', () => {
  const rows = (...items: Array<{ uuid: string; parent?: string; selectedAt?: number }>) =>
    items.map(item => ({ message: { content: item.uuid }, ...item }));

  it('shows a plain chat in order', () => {
    const thread = chatThread(rows({ uuid: 'a' }, { uuid: 'b' }, { uuid: 'c' }));
    expect(thread.messages.map((row: { uuid: string }) => row.uuid)).toEqual(['a', 'b', 'c']);
  });

  it('shows the chosen version and only the turns that follow it', () => {
    const thread = chatThread(rows(
      { uuid: 'q1' }, { uuid: 'a1' }, { uuid: 'q2' }, { uuid: 'a2' },
      { uuid: 'a1b', parent: 'q1', selectedAt: 2 },
    ));
    expect(thread.messages.map((row: { uuid: string }) => row.uuid)).toEqual(['q1', 'a1b']);
    expect(thread.versions.get('a1')).toEqual({ index: 0, count: 2 });
    expect(thread.versions.get('a1b')).toEqual({ index: 1, count: 2 });
  });

  it('steps between versions and remembers the parent', () => {
    const list = rows({ uuid: 'q1' }, { uuid: 'a1' }, { uuid: 'a1b', parent: 'q1' });
    expect(parentOfVersion(list, 'a1')).toBe('q1');
    expect(neighbourVersion(list, 'a1', 1)).toBe('a1b');
    expect(neighbourVersion(list, 'a1b', -1)).toBe('a1');
    expect(appendPlace(list)).toEqual({ parent: 'a1b' });
  });
});

describe('documents', () => {
  it('builds a search block and reads it back', () => {
    const { text } = searchBlock('torque', [
      { documentId: 'doc-1', name: 'manual.pdf', page: 214, position: 3, text: 'Torque the bolts.' },
    ], [1]);
    expect(parseSearchBlock(text)).toEqual([
      expect.objectContaining({ document: 'manual.pdf', page: 214, text: 'Torque the bolts.' }),
    ]);
  });

  it('says nothing matched when there is no passage', () => {
    const { text } = searchBlock('ledger', [], []);
    expect(parseSearchBlock(text)).toEqual([]);
    expect(text).toContain('No passages found');
  });

  it('splits citations, pages and query terms', () => {
    expect(splitCitations('one [S1] two [S2]')).toEqual([
      { kind: 'text', text: 'one ' },
      { kind: 'citation', index: 1 },
      { kind: 'text', text: ' two ' },
      { kind: 'citation', index: 2 },
    ]);
    expect(textParts('page one\fpage two')).toEqual(['page one', 'page two']);
    expect(contentTerms('The torque of the bolts')).toEqual(['torque', 'bolts']);
  });
});

describe('sync pieces that must not crash', () => {
  it('runs the discovery orchestrator lifecycle', async () => {
    const orchestrator = new DiscoveryOrchestrator({});
    await expect(orchestrator.start()).resolves.toBeUndefined();
    expect(orchestrator.isBrowsing()).toBe(false);
    expect(orchestrator.getDiscoveryState()).toEqual(expect.objectContaining({ devices: [] }));
    await expect(orchestrator.stop()).resolves.toBeUndefined();
  });

  it('accumulates a checksum incrementally', () => {
    const checksum = new IncrementalChecksum();
    checksum.update(new Uint8Array([1, 2, 3]));
    const first = checksum.digest();
    checksum.update(new Uint8Array([4]));
    expect(first).not.toBe(checksum.digest());
    expect(first).toMatch(/^[0-9a-f]+$/);
  });
});

describe('thinking effort', () => {
  it('offers Off/Fast plus budgeted levels for a model that takes a token budget', () => {
    const levels = thinkingEffortsFor({ kind: 'enable-thinking', tokenBudget: true }, [256, 1024, 4096]);
    expect(levels[0]).toEqual(expect.objectContaining({ effort: 'off', thinking: false }));
    expect(levels.map(level => level.effort)).toEqual(['off', 'low', 'medium', 'high']);
    expect(levels.every(level => level.budget === null || typeof level.budget === 'number')).toBe(true);
  });

  it('offers Off and On for a switch-only model', () => {
    expect(thinkingEffortsFor({ kind: 'enable-thinking', tokenBudget: false }, []).map(level => level.effort))
      .toEqual(['off', 'on']);
  });

  it('offers nothing when the model does not think', () => {
    expect(thinkingEffortsFor({ kind: 'none' }, [256])).toEqual([]);
  });

  it('never offers Off when thinking is mandatory', () => {
    const levels = thinkingEffortsFor({ kind: 'enable-thinking', tokenBudget: true, mandatory: true }, [256]);
    expect(levels.some(level => level.effort === 'off')).toBe(false);
  });

  it('reads the chosen level back from the switch and budget', () => {
    const levels = thinkingEffortsFor({ kind: 'enable-thinking', tokenBudget: true }, [256, 1024]);
    expect(thinkingEffortOf(levels, false, 0)).toBeUndefined();
    expect(thinkingEffortOf(levels, true, 256)).toBe('low');
    expect(thinkingEffortOf(levels, true, 1024)).toBe('medium');
  });
});
