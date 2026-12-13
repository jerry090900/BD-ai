/**
 * The conversational status above a reply: parenthetical, in the person's words, instead of a
 * static WORKING / WORK DONE label.
 */
import { conversationalStatus } from '../../../src/components/ChatMessage';
import type { Message } from '../../../src/types';

const message = (overrides: Partial<Message> = {}): Message => ({
  id: 'm1',
  role: 'assistant',
  content: '',
  timestamp: 1,
  ...overrides,
});

describe('conversationalStatus', () => {
  it('says (Thinking...) while a reply with no tool runs', () => {
    expect(conversationalStatus(message(), { streaming: true, hasThinking: false })).toBe('(Thinking...)');
  });

  it('names the tool that is running', () => {
    const search = message({ toolCalls: [{ name: 'web_search', arguments: '{}' }] });
    expect(conversationalStatus(search, { streaming: true, hasThinking: false })).toBe('(Searching the internet...)');

    const read = message({ toolCalls: [{ name: 'read_document', arguments: '{}' }] });
    expect(conversationalStatus(read, { streaming: true, hasThinking: false })).toBe('(Reading document...)');

    const image = message({ toolCalls: [{ name: 'generate_image', arguments: '{}' }] });
    expect(conversationalStatus(image, { streaming: true, hasThinking: false })).toBe('(Generating image...)');

    const other = message({ toolCalls: [{ name: 'calculator', arguments: '{}' }] });
    expect(conversationalStatus(other, { streaming: true, hasThinking: false })).toBe('(Running tool...)');
  });

  it('settles into a past-tense line when the turn ends', () => {
    const search = message({ toolCalls: [{ name: 'web_search', arguments: '{}' }] });
    expect(conversationalStatus(search, { streaming: false, hasThinking: false })).toBe('(Searched the internet)');
    expect(conversationalStatus(message({ generationTimeMs: 4200 }), { streaming: false, hasThinking: true })).toBe('(Thought for 4s)');
    expect(conversationalStatus(message(), { streaming: false, hasThinking: false })).toBe('(Work done)');
  });

  it('reports a failed or stopped turn', () => {
    expect(conversationalStatus(message({ turnStatus: 'failed' }), { streaming: false, hasThinking: false })).toBe('(Work failed)');
    expect(conversationalStatus(message({ turnStatus: 'cancelled' }), { streaming: false, hasThinking: false })).toBe('(Work stopped)');
  });
});
