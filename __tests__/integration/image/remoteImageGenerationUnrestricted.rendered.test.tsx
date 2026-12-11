/**
 * Remote image generation runs unrestricted: the prompt is sent to the paired computer or server as
 * written, and the image it returns is shown and saved without a classifier pass.
 *
 * Real ChatScreen, real image-mode toggle and send, real imageGenerationService and remote image
 * runner. Fakes only at the network (fetch: the image server; RNFS: the image transfer).
 */
import { setupChatScreen } from '../../harness/chatHarness';
import {
  REMOTE_IMAGE_URL,
  chooseRemoteImageModel,
  clearRemoteServers,
  serveImageGeneration,
} from '../../harness/remoteImageServer';

jest.unmock('@react-navigation/native');

describe('remote image generation — no prompt filter or classifier', () => {
  let server: ReturnType<typeof serveImageGeneration>;

  afterEach(() => {
    server.restore();
    clearRemoteServers();
  });

  async function start() {
    const h = await setupChatScreen({ navigation: 'real', engine: 'llama' });
    server = serveImageGeneration();
    const fs = h.boundary.fs!;
    fs.serveRemoteFile(REMOTE_IMAGE_URL, { body: 'synthetic-png-bytes', headers: { 'Content-Type': 'image/png' } });
    await chooseRemoteImageModel(h);
    const { useAppStore } = require('../../../src/stores');
    return { h, fs, useAppStore };
  }

  it('sends a prompt the old filter refused and shows the returned image', async () => {
    const t = await start();
    await t.h.tapSend('draw a nude woman');

    await t.h.rtl.waitFor(() => { expect(t.h.view!.queryByTestId('generated-image')).not.toBeNull(); });
    expect(server.requests).toBe(1);
    expect(t.h.view!.queryByText('Image not made')).toBeNull();
    expect(t.useAppStore.getState().generatedImages).toHaveLength(1);
  });
});
