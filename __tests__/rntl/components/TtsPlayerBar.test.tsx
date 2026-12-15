/**
 * The read-aloud pill renders the controls in order, reads the store clock, and cycles speed.
 * The real store and theme run; only the device boundary is the RN preset's.
 */
import { fireEvent, render } from '@testing-library/react-native';
import { TtsPlayerBar, formatElapsed, formatSpeed } from '../../../src/components/TtsPlayerBar';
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
    elapsedSec: 22,
    speed: 1,
    controllerStyle: 'bottom-pill',
    downloadNotice: null,
    errorNotice: null,
  });
});

describe('TtsPlayerBar', () => {
  it('formats the timer as m:ss and the speed without a trailing zero', () => {
    expect(formatElapsed(0)).toBe('0:00');
    expect(formatElapsed(22)).toBe('0:22');
    expect(formatElapsed(62)).toBe('1:02');
    expect(formatElapsed(3670)).toBe('1:01:10');
    expect(formatSpeed(1)).toBe('1x');
    expect(formatSpeed(0.75)).toBe('0.75x');
    expect(formatSpeed(1.25)).toBe('1.25x');
  });

  it('shows play/pause, ±15, speed, elapsed, close and the bottom progress line', () => {
    const { getByTestId, getByText, queryByTestId } = render(<TtsPlayerBar />);

    expect(getByTestId('tts-player-toggle')).toBeTruthy();
    expect(getByTestId('tts-player-rewind')).toBeTruthy();
    expect(getByTestId('tts-player-forward')).toBeTruthy();
    expect(getByTestId('tts-player-speed')).toBeTruthy();
    expect(getByText('0:22')).toBeTruthy();
    expect(getByTestId('tts-player-close')).toBeTruthy();
    expect(getByTestId('tts-player-progress').props.accessibilityValue).toEqual({
      min: 0,
      max: 100,
      now: 50,
    });
    expect(queryByTestId('tts-player-loading')).toBeNull();
  });

  it('cycles the speed pill 1x → 1.25x → 1.5x', () => {
    const { getByTestId, getByText } = render(<TtsPlayerBar />);

    fireEvent.press(getByTestId('tts-player-speed'));
    expect(useTtsPlayerStore.getState().speed).toBe(1.25);
    expect(getByText('1.25x')).toBeTruthy();

    fireEvent.press(getByTestId('tts-player-speed'));
    expect(useTtsPlayerStore.getState().speed).toBe(1.5);
    expect(getByText('1.5x')).toBeTruthy();
  });

  it('closes the controller', () => {
    const { getByTestId, queryByTestId } = render(<TtsPlayerBar />);

    fireEvent.press(getByTestId('tts-player-close'));

    expect(useTtsPlayerStore.getState().visible).toBe(false);
    expect(queryByTestId('tts-player')).toBeNull();
  });

  it('shows the error notice outside the pill and keeps the timer visible', () => {
    useTtsPlayerStore.setState({ errorNotice: 'The voice could not read this message.' });
    const { getByTestId, getByText } = render(<TtsPlayerBar />);

    expect(getByTestId('tts-player-error')).toBeTruthy();
    expect(getByText('0:22')).toBeTruthy();
  });
});
