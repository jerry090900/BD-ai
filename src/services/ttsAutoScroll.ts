/**
 * Auto-scroll for read aloud: keeps the word being spoken inside the visible chat.
 *
 * The chat screen registers how to scroll its message list; the inline highlight reports the
 * word's window position after layout. Nothing happens when no chat is listening (another
 * screen, or a test), so this stays a small, optional service.
 */
import { Dimensions } from 'react-native';

export type TtsScrollHandler = (delta: number) => void;

let handler: TtsScrollHandler | null = null;

/** The chat list that should follow the spoken word (null when it goes away). */
export function setTtsScrollHandler(next: TtsScrollHandler | null): void {
  handler = next;
}

/**
 * Scroll `delta` pixels when the word's bottom edge is under the composer / player area.
 * `y` and `height` are window coordinates from the highlighted word's own measurement.
 */
export function maybeAutoScrollWordIntoView(
  y: number,
  height: number,
  options: { bottomInset?: number; margin?: number } = {},
): void {
  if (!handler) return;
  const { height: windowHeight } = Dimensions.get('window');
  const bottomInset = options.bottomInset ?? 180;
  const margin = options.margin ?? 48;
  const overflow = y + height - (windowHeight - bottomInset);
  if (overflow > 0) handler(overflow + margin);
}
