import { installNativeBoundary, requireRTL, MB } from '../../harness/nativeBoundary';
import { createDownloadedModel } from '../../utils/factories';
import { withNavigator } from '../../harness/realNavigation';

// Real navigation: the screen renders inside a real React Navigation stack (harness/realNavigation).
jest.unmock('@react-navigation/native');

jest.mock('@react-native-community/slider', () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => {
    const { View } = require('react-native');
    return <View {...props} />;
  },
}));

/**
 * Opening Model settings and leaving it again is a READ. The model's GGUF header can tell the
 * screen that the stored context is larger than the model supports, but that is a display clamp:
 * persisting it silently changes the live settings, which the chat then reports as pending and
 * can reload/re-run the previous prompt. No edit, no write.
 */
it('opening and leaving Model settings without edits changes no setting and reloads nothing', async () => {
  const boundary = installNativeBoundary({ llama: true, fs: true });
  const React = require('react');
  const { render, fireEvent, waitFor } = requireRTL();
  const { ModelSettingsScreen } = require('../../../src/screens/ModelSettingsScreen');
  const { useAppStore } = require('../../../src/stores');

  const docs = boundary.fs!.DocumentDirectoryPath;
  boundary.fs!.seedFile(`${docs}/models/small.gguf`, 500 * MB);
  boundary.llama!.module.loadLlamaModelInfo.mockResolvedValue({
    'general.architecture': 'qwen3',
    'qwen3.context_length': '4096',
  });

  // Let the persisted store rehydrate (its migrations write once) before choosing a model and
  // settings, so the snapshot below is not overwritten by a late hydration.
  await waitFor(() =>
    expect(useAppStore.getState().settings.androidCpuDefaultMigrated).toBe(true),
  );
  useAppStore.setState({
    downloadedModels: [
      createDownloadedModel({
        id: 'small',
        name: 'Small model',
        engine: 'llama',
        filePath: `${docs}/models/small.gguf`,
        fileName: 'small.gguf',
      }),
    ],
    activeModelId: 'small',
  });
  // A value stored by an older build (or before this model was picked): above the model ceiling.
  useAppStore.getState().updateSettings({ contextLength: 8192, maxTokens: 4096 });
  const before = useAppStore.getState().settings;

  const view = render(withNavigator(React.createElement(ModelSettingsScreen)));
  fireEvent.press(view.getByTestId('model-settings-tab-text'));
  // The model loader and the chat's queue are the only paths that could reload or re-send
  // anything from here: watch them explicitly rather than trusting the absence of a call.
  const { activeModelService } = require('../../../src/services');
  const { generationService } = require('../../../src/services/generationService');
  const loadTextModel = jest.spyOn(activeModelService, 'loadTextModel');
  const unloadTextModel = jest.spyOn(activeModelService, 'unloadTextModel');
  const drainQueue = jest.spyOn(generationService, 'drainQueue');
  // The header is read: the slider now shows the model's real ceiling …
  await waitFor(() =>
    expect(view.getByTestId('llama-context-length-slider').props.maximumValue).toBe(4096),
  );
  // … and leaving the screen writes nothing.
  view.unmount();

  expect(useAppStore.getState().settings).toEqual(before);
  expect(boundary.llama!.module.initLlama).not.toHaveBeenCalled();
  expect(loadTextModel).not.toHaveBeenCalled();
  expect(unloadTextModel).not.toHaveBeenCalled();
  expect(drainQueue).not.toHaveBeenCalled();
  expect(useAppStore.getState().loadedTextModelId).toBeNull();
});
