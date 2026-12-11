/**
 * Sending a message in a chat with an active model keeps working.
 *
 * SPEC (BD user's view): with a model ready, I type "Hi" and press Send. My turn and the reply
 * appear in the chat. Retrying the reply keeps both answers as versions (< 2/2 >), and switching
 * between them shows each one. Nothing here may throw into the ErrorBoundary.
 *
 * The real ChatScreen, chat store, generation service, residency manager and engine services run;
 * only native leaves (llama.rn, disk, RAM) are faked, as in every chat integration test.
 */
import { setupChatScreen } from '../../harness/chatHarness';

jest.unmock('@react-navigation/native');

describe('sending in a chat with an active model', () => {
  it('sends "Hi" and renders the reply', async () => {
    const h = await setupChatScreen({ navigation: 'real', engine: 'llama' });
    h.render();

    await h.send('Hi', { text: 'Hello! How can I help?' });

    expect(h.view!.getAllByText('Hi').length).toBeGreaterThan(0);
    expect(h.view!.queryByText('Hello! How can I help?')).not.toBeNull();
  }, 60_000);

  it('retries the reply and keeps both answers as versions', async () => {
    const h = await setupChatScreen({ navigation: 'real', engine: 'llama' });
    h.render();
    await h.send('Hi', { text: 'First answer.' });

    await h.regenerateLast({ text: 'Second answer.' });

    // The version switcher shows the second answer as 2/2.
    await h.rtl.waitFor(() => {
      expect(h.view!.queryByText('Second answer.')).not.toBeNull();
    }, { timeout: 20_000 });
    await h.rtl.waitFor(() => {
      expect(h.view!.queryByText(/2\/2/)).not.toBeNull();
    });
  }, 60_000);
});
