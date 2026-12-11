/**
 * BD never asks for a Play Store rating: no trigger, no pop-up, anywhere.
 *
 * The in-app review ask was removed. Even after many good turns in a row -
 * the old trigger - nothing is emitted and the store's review dialog is never
 * requested. Only the person's own tap on a rate row may open the store page.
 */
import InAppReview from 'react-native-in-app-review';
import {
  maybeScheduleSharePrompt,
  resetSharePromptSession,
  subscribeSharePrompt,
} from '../../../src/utils/sharePrompt';

jest.mock('react-native-in-app-review', () => ({
  __esModule: true,
  default: { isAvailable: jest.fn(() => true), RequestInAppReview: jest.fn() },
}));

const requestReview = InAppReview.RequestInAppReview as jest.Mock;

describe('the rating ask is gone', () => {
  it('never opens the in-app review dialog, even after many good turns', () => {
    jest.useFakeTimers();
    try {
      resetSharePromptSession();
      const onAsk = jest.fn();
      const unsubscribe = subscribeSharePrompt(onAsk);
      for (let i = 0; i < 20; i += 1) {
        maybeScheduleSharePrompt({ variant: 'text', hasEngaged: false, delayMs: 0 });
      }
      jest.runAllTimers();
      expect(onAsk).not.toHaveBeenCalled();
      expect(requestReview).not.toHaveBeenCalled();
      unsubscribe();
    } finally {
      jest.useRealTimers();
    }
  });

  it('has no rating sheet left to show', () => {
    expect(() => require('../../../src/components/SharePromptSheet')).toThrow();
  });
});
