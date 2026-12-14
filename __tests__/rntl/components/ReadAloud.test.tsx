/**
 * Read aloud: the speaker under an assistant message starts speech, and the player
 * bar at the top of the chat shows play/pause, the progress bar and close.
 *
 * The real ChatMessage, the real player store and bar; only the speech engine is a
 * fake, registered where an offline voice pack would register.
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { ChatMessage } from '../../../src/components/ChatMessage';
import { TtsPlayerBar, formatElapsed } from '../../../src/components/TtsPlayerBar';
import { registerTtsEngine, type TtsHandlers } from '../../../src/services/ttsService';
import { useTtsPlayerStore } from '../../../src/stores/ttsPlayerStore';
import { getTtsPreferences, saveTtsPreferences } from '../../../src/services/ttsPreferences';
import { createMessage } from '../../utils/factories';

type Session = { text: string; handlers: TtsHandlers; stopped: boolean };
const spoken: Session[] = [];
const fakeEngine = {
  speak: (text: string, handlers: TtsHandlers) => {
    const session: Session = { text, handlers, stopped: false };
    spoken.push(session);
    return { stop: () => { session.stopped = true; } };
  },
};

const ChatWithPlayer: React.FC = () => (
  <>
    <ChatMessage message={createMessage({ id: 'reply-1', role: 'assistant', content: 'Hello there.' })} />
    <TtsPlayerBar />
  </>
);

beforeEach(async () => {
  spoken.length = 0;
  useTtsPlayerStore.getState().close();
  useTtsPlayerStore.setState({ controllerStyle: 'bottom-pill' });
  // The one-time highlight question was already answered in these tests.
  await saveTtsPreferences({ askedHighlight: true, wordHighlight: false, highlightColor: null });
  useTtsPlayerStore.getState().setWordHighlight(false, null);
  registerTtsEngine(fakeEngine);
});

afterEach(() => registerTtsEngine(null));

it('tapping the assistant message speaker starts speech and shows the player bar', () => {
  const view = render(<ChatWithPlayer />);
  expect(view.queryByTestId('tts-player')).toBeNull();

  fireEvent.press(view.getByTestId('message-speak'));

  expect(spoken).toHaveLength(1);
  expect(spoken[0].text).toBe('Hello there.');
  expect(view.getByTestId('tts-player')).toBeTruthy();
  expect(view.getByTestId('tts-player-toggle')).toBeTruthy();
  expect(view.getByTestId('tts-player-progress')).toBeTruthy();
  expect(view.getByTestId('tts-player-elapsed')).toBeTruthy();
  expect(view.getByTestId('tts-player-close')).toBeTruthy();
  // Voice selection moved to Models → Voice; the bar stays minimal.
  expect(view.queryByTestId('tts-player-voice-picker')).toBeNull();
  expect(view.queryByTestId('tts-player-voice-af_bella')).toBeNull();
});

it('asks once, on the first tap, whether to highlight the spoken word', async () => {
  await saveTtsPreferences({ askedHighlight: false, wordHighlight: false });
  const view = render(<ChatWithPlayer />);
  await act(async () => {
    fireEvent.press(view.getByTestId('message-speak'));
  });

  // Nothing is spoken until the question is answered.
  expect(spoken).toHaveLength(0);
  expect(view.getByText('Highlight spoken words?')).toBeTruthy();

  fireEvent.press(view.getByText('Enable (Match UI Color)'));

  expect(spoken).toHaveLength(1);
  expect(getTtsPreferences().askedHighlight).toBe(true);
  expect(getTtsPreferences().wordHighlight).toBe(true);
  expect(useTtsPlayerStore.getState().wordHighlight).toBe(true);
});

it('highlights the spoken word inline in the message when highlighting is on', () => {
  useTtsPlayerStore.getState().setWordHighlight(true, null);
  const view = render(<ChatWithPlayer />);
  fireEvent.press(view.getByTestId('message-speak'));

  act(() =>
    spoken[0].handlers.onWord?.({ wordIndex: 0, charStart: 0, charEnd: 5, word: 'Hello' }),
  );

  expect(view.getByTestId('spoken-word-inline')).toBeTruthy();
  expect(view.getByText('Hello')).toBeTruthy();
  // The old floating pill at the bottom of the bubble is gone.
  expect(view.queryByTestId('spoken-word-highlight')).toBeNull();
});

it('keeps the inline highlight hidden when highlighting is off', () => {
  const view = render(<ChatWithPlayer />);
  fireEvent.press(view.getByTestId('message-speak'));
  act(() =>
    spoken[0].handlers.onWord?.({ wordIndex: 0, charStart: 0, charEnd: 5, word: 'Hello' }),
  );
  expect(view.queryByTestId('spoken-word-inline')).toBeNull();
});

it('the bar pauses, resumes from where it stopped, and close stops and hides it', () => {
  const view = render(<ChatWithPlayer />);
  fireEvent.press(view.getByTestId('message-speak'));
  act(() => spoken[0].handlers.onProgress(0.5));

  // Pause: the utterance is stopped, the bar stays.
  fireEvent.press(view.getByTestId('tts-player-toggle'));
  expect(spoken[0].stopped).toBe(true);
  expect(view.getByTestId('tts-player')).toBeTruthy();

  // Play: speaks only the rest of the message.
  fireEvent.press(view.getByTestId('tts-player-toggle'));
  expect(spoken).toHaveLength(2);
  expect(spoken[1].text.length).toBeLessThan(spoken[0].text.length);

  // Close: stops and hides.
  fireEvent.press(view.getByTestId('tts-player-close'));
  expect(spoken[1].stopped).toBe(true);
  expect(view.queryByTestId('tts-player')).toBeNull();
});

it('a finished utterance settles the bar at the end', () => {
  const view = render(<ChatWithPlayer />);
  fireEvent.press(view.getByTestId('message-speak'));
  act(() => {
    spoken[0].handlers.onProgress(1);
    spoken[0].handlers.onDone();
  });
  expect(view.getByTestId('tts-player-progress').props.accessibilityValue.now).toBe(100);
});

it('formats the elapsed time as m:ss and h:mm:ss', () => {
  expect(formatElapsed(0)).toBe('0:00');
  expect(formatElapsed(65)).toBe('1:05');
  expect(formatElapsed(3725)).toBe('1:02:05');
});

it('button-only: the message speaker toggles play/pause and a close button can stop it', () => {
  useTtsPlayerStore.setState({ controllerStyle: 'button-only' });
  const view = render(
    <ChatMessage message={createMessage({ id: 'reply-1', role: 'assistant', content: 'Hello there.' })} />,
  );
  // The persistent pill is hidden in this style.
  expect(view.queryByTestId('tts-player')).toBeNull();

  fireEvent.press(view.getByTestId('message-speak'));
  expect(spoken).toHaveLength(1);

  // The same button pauses instead of starting a second utterance.
  fireEvent.press(view.getByTestId('message-speak'));
  expect(spoken).toHaveLength(1);
  expect(spoken[0].stopped).toBe(true);

  // And resumes from where it stopped.
  fireEvent.press(view.getByTestId('message-speak'));
  expect(spoken).toHaveLength(2);

  // With no bar on screen, this is the only dismissal.
  fireEvent.press(view.getByTestId('message-speak-close'));
  expect(useTtsPlayerStore.getState().visible).toBe(false);
  expect(view.queryByTestId('message-speak-close')).toBeNull();
});
