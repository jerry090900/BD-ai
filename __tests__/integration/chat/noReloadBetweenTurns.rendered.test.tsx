/**
 * Issue 2 — no between-turn reload when a healthy remote Chat route is configured.
 *
 * The capability router used to release the local GGUF as a side effect of resolving a route. On a
 * device that thinks (local reasoning route), the send dispatch resolved the remote *chat* route,
 * unloaded the model the turn was about to use, and the turn paid a full native reload + posted a
 * duplicate "Model loaded" system message. Route resolution is now pure; the release happens only
 * when a turn actually answers remotely.
 */
import { setupChatScreen } from '../../harness/chatHarness';

jest.unmock('@react-navigation/native');

describe('two typed turns with a healthy remote chat route keep the local model resident', () => {
  it('does not reload the GGUF or post a second "Model loaded" message', async () => {
    const h = await setupChatScreen({ navigation: 'real', engine: 'llama' });
    const originalFetch = global.fetch;
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({ data: [{ id: 'qwen3-8b' }] }),
    })) as any;
    const { useProviderStore, LOCAL_PROFILES, defaultCapabilityRoutes } =
      require('../../../src/services/providers/providerStore');
    const { useAppStore, useChatStore } = require('../../../src/stores');
    const { registerCapabilityWiring } = require('../../../src/bootstrap/capabilityWiring');
    const { setLocalTextModelRelease } = require('../../../src/services/providers/capabilityMemory');
    // The app wires the router's RAM release at boot; do the same so the side effect is real here.
    registerCapabilityWiring();
    try {
      const profile = await useProviderStore.getState().addProfile({
        name: 'LAN capability route',
        kind: 'openai-compatible',
        baseUrl: 'http://192.168.1.20:1234',
      });
      useProviderStore.getState().setRoute('chat', { providerId: profile.id, modelId: 'qwen3-8b' });
      // Thinking on → this turn answers on the LOCAL reasoning route, not the remote chat route.
      useAppStore.getState().updateSettings({ thinkingEnabled: true });
      h.render();
      const loadsBefore = h.boundary.llama!.calls.initLlama.length;
      const loadedNoticesBefore = useChatStore
        .getState()
        .conversations.flatMap((c: any) => c.messages)
        .filter((m: any) => m.role === 'system' && /^Model loaded:/.test(m.content)).length;

      await h.send('Hi', { text: 'First local reply.' });
      await h.rtl.waitFor(() => expect(h.view!.queryByText('First local reply.')).not.toBeNull());
      await h.send('Again', { text: 'Second local reply.' });
      await h.rtl.waitFor(() => expect(h.view!.queryByText('Second local reply.')).not.toBeNull());

      const messages = useChatStore.getState().conversations.flatMap((c: any) => c.messages);
      const loadedNotices = messages.filter(
        (m: any) => m.role === 'system' && /^Model loaded:/.test(m.content),
      );
      // No second native GGUF load between the two turns.
      expect(h.boundary.llama!.calls.initLlama).toHaveLength(loadsBefore);
      expect(loadedNotices).toHaveLength(loadedNoticesBefore);
    } finally {
      global.fetch = originalFetch;
      setLocalTextModelRelease(null);
      useProviderStore.setState({ profiles: LOCAL_PROFILES, routes: defaultCapabilityRoutes() });
    }
  });
});
