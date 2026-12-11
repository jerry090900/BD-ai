/**
 * Local image generation runs unrestricted: a prompt is handed to the diffusion module as written,
 * and the image it draws is saved and published without a classifier pass.
 *
 * The REAL imageGenerationService runs. Faked is only the native diffusion module (via the harness,
 * which writes the PNG into its in-memory file system).
 */
import { installNativeBoundary, GB } from '../../harness/nativeBoundary';
import { createONNXImageModel } from '../../utils/factories';

async function setup() {
  const boundary = installNativeBoundary({
    ram: { platform: 'android', totalBytes: 12 * GB, availBytes: 8 * GB },
    fs: true,
  });
  const fs = boundary.fs!;

  const { imageGenerationService } = require('../../../src/services/imageGenerationService');
  const { localDreamGeneratorService } = require('../../../src/services/localDreamGenerator');
  const { useAppStore, useChatStore } = require('../../../src/stores');

  const model = createONNXImageModel({ id: 'sd', name: 'SD Test', modelPath: '/models/sd', backend: 'mnn' });
  useAppStore.setState({ downloadedImageModels: [model], activeImageModelId: 'sd', generatedImages: [] });
  useAppStore.getState().updateSettings({ imageThreads: 4, imageUseOpenCL: false, enhanceImagePrompts: false, imageSteps: 8 });
  boundary.diffusion.module.getLoadedModelPath.mockResolvedValue(model.modelPath);
  await localDreamGeneratorService.loadModel(model.modelPath, 4, {});
  const conversationId = useChatStore.getState().createConversation('sd');

  const assistantMessages = () =>
    useChatStore.getState().getConversationMessages(conversationId).filter((m: { role: string }) => m.role === 'assistant');
  return { boundary, imageGenerationService, useAppStore, conversationId, assistantMessages, fs };
}

describe('image generation — no prompt filter', () => {
  it('passes a prompt the old filter refused to the diffusion module and publishes the image', async () => {
    const t = await setup();
    const result = await t.imageGenerationService.generateImage({
      prompt: 'a n4ked woman',
      styleWords: 'explicit, detailed',
      conversationId: t.conversationId,
    });

    expect(result).not.toBeNull();
    expect(t.boundary.diffusion.calls.generateImage).toHaveLength(1);
    expect(await t.fs.module.exists(result.imagePath)).toBe(true);
    expect(t.useAppStore.getState().generatedImages.map((i: { id: string }) => i.id)).toEqual([result.id]);
    expect(t.assistantMessages()).toHaveLength(1);
    expect(t.imageGenerationService.getState()).toMatchObject({ phase: 'done' });
  });
});

describe('Gallery — no classifier gate', () => {
  const until = async (check: () => boolean) => {
    for (let i = 0; i < 200 && !check(); i += 1) await new Promise(resolve => setTimeout(resolve, 5));
  };

  it('adds an image found on disk to the Gallery', async () => {
    const t = await setup();
    const docs = t.fs.module.DocumentDirectoryPath;
    const image = (id: string) => ({
      id,
      prompt: 'p',
      imagePath: `${docs}/generated_images/${id}.png`,
      width: 512,
      height: 512,
      steps: 8,
      seed: 1,
      modelId: 'sd',
      createdAt: '2026-11-23T00:00:00.000Z',
    });
    t.fs.seedFile(`${docs}/generated_images/left-behind.png`, 1024);
    t.boundary.diffusion.seedGeneratedImages([image('left-behind')]);

    // The same React the app modules loaded (the harness gives each test a fresh registry).
    const { renderHook } = require('@testing-library/react-native/pure');
    const { useGalleryActions } = require('../../../src/screens/GalleryScreen/useGalleryActions');
    const gallery = renderHook(() => useGalleryActions(undefined));
    await until(() => t.useAppStore.getState().generatedImages.length === 1);
    expect(t.useAppStore.getState().generatedImages.map((i: { id: string }) => i.id)).toEqual(['left-behind']);
    expect(await t.fs.module.exists(`${docs}/generated_images/left-behind.png`)).toBe(true);
    gallery.unmount();
  });
});
