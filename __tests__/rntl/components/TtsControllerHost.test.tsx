/**
 * The read-aloud controller host: each placement renders only for its style, never twice.
 */
import { render } from '@testing-library/react-native';
import { TtsControllerHost } from '../../../src/components/TtsControllerHost';
import { useTtsPlayerStore } from '../../../src/stores/ttsPlayerStore';

beforeEach(() => {
  useTtsPlayerStore.setState({
    visible: true,
    messageId: 'm1',
    text: 'hello world',
    loading: false,
    speaking: true,
    paused: false,
    progress: 0.5,
    elapsedSec: 4,
    speed: 1,
    controllerStyle: 'bottom-pill',
    downloadNotice: null,
    errorNotice: null,
  });
});

describe('TtsControllerHost', () => {
  it('bottom-pill (default): above the composer only', () => {
    const bottom = render(<TtsControllerHost placement="bottom" />);
    expect(bottom.getByTestId('tts-player')).toBeTruthy();

    const top = render(<TtsControllerHost placement="top" />);
    expect(top.queryByTestId('tts-player')).toBeNull();
  });

  it('top-bar: below the header only', () => {
    useTtsPlayerStore.setState({ controllerStyle: 'top-bar' });
    const top = render(<TtsControllerHost placement="top" />);
    expect(top.getByTestId('tts-player')).toBeTruthy();

    const bottom = render(<TtsControllerHost placement="bottom" />);
    expect(bottom.queryByTestId('tts-player')).toBeNull();
  });

  it('button-only: no bar anywhere', () => {
    useTtsPlayerStore.setState({ controllerStyle: 'button-only' });
    for (const placement of ['top', 'bottom', 'overlay'] as const) {
      const view = render(<TtsControllerHost placement={placement} />);
      expect(view.queryByTestId('tts-player')).toBeNull();
    }
  });

  it('floating: the draggable pill in the overlay only', () => {
    useTtsPlayerStore.setState({ controllerStyle: 'floating' });
    const overlay = render(<TtsControllerHost placement="overlay" />);
    expect(overlay.getByTestId('tts-controller-floating')).toBeTruthy();
    expect(overlay.getByTestId('tts-player')).toBeTruthy();

    const top = render(<TtsControllerHost placement="top" />);
    expect(top.queryByTestId('tts-controller-floating')).toBeNull();
  });

  it('floating: closing unmounts the whole widget, grip included', () => {
    useTtsPlayerStore.setState({ controllerStyle: 'floating', visible: false });
    const overlay = render(<TtsControllerHost placement="overlay" />);
    expect(overlay.queryByTestId('tts-controller-floating')).toBeNull();
  });
});
