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
import { TtsPlayerBar } from '../../../src/components/TtsPlayerBar';
import { registerTtsEngine, type TtsHandlers } from '../../../src/services/ttsService';
import { useTtsPlayerStore } from '../../../src/stores/ttsPlayerStore';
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

beforeEach(() => {
  spoken.length = 0;
  useTtsPlayerStore.getState().close();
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
  expect(view.getByTestId('tts-player-close')).toBeTruthy();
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
