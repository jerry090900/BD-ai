/**
 * FeatureShowcase: the top of Home. A short list of what this build does, in a row of cards that
 * moves on by itself and has pips to jump.
 *
 * showcaseFeatures is pure: its openers are plain functions, so the test reads which one each card
 * opens (identity), not whether a mock was called. The carousel renders for real with the real theme.
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { AppState, ScrollView, StyleSheet } from 'react-native';
import {
  FeatureShowcase,
  showcaseFeatures,
  type FeatureOpeners,
  type FeatureUse,
  type ShowcaseFeature,
} from '../../../src/screens/HomeScreen/components/FeatureShowcase';

const opener = () => () => undefined;
const openers = (): FeatureOpeners => ({
  image: opener(),
  speech: opener(),
  documents: opener(),
});
const fresh: FeatureUse = { imagesMade: 0, hasSpeech: false };
const keys = (features: ShowcaseFeature[]) => features.map(f => f.key);
const sorted = (list: string[]) => [...list].sort();
const FEATURE_KEYS = ['documents', 'image', 'speech'];

describe('showcaseFeatures', () => {
  it('lists every card this build offers, each opening its own feature', () => {
    const open = openers();
    const features = showcaseFeatures(fresh, open);
    expect(sorted(keys(features))).toEqual(sorted(FEATURE_KEYS));
    for (const feature of features) {
      expect(feature.title.length).toBeGreaterThan(0);
      expect(feature.line.length).toBeGreaterThan(0);
      expect(feature.onPress).toBe(open[feature.key as keyof FeatureOpeners]);
    }
  });

  it('returns cards without internal flags', () => {
    for (const feature of showcaseFeatures(fresh, openers())) {
      expect(feature).not.toHaveProperty('tried');
      expect(feature).not.toHaveProperty('pro');
      expect(feature).not.toHaveProperty('mac');
    }
  });
});

describe('FeatureShowcase', () => {
  /** Which pip reads as selected, from what a screen reader is told. */
  const selectedPip = (view: ReturnType<typeof render>) =>
    view.getAllByRole('tab').findIndex(tab => tab.findAll(n => n.props.accessibilityState?.selected === true).length > 0);

  const sample = (): ShowcaseFeature[] => showcaseFeatures(fresh, openers());

  /** A scroll event at a horizontal offset, as the native scroller sends it. */
  const scrollAt = (x: number) => ({ nativeEvent: { contentOffset: { x, y: 0 } } });

  // The row on a phone answers scrollTo with scroll events at the new offset, and the pip follows
  // those. Jest's ScrollView stands still, so here it reports the offset it was asked to reach.
  // The app is in front, as when Home is on screen. Jest's AppState has no state of its own, so the
  // test holds it and hands each change to whoever listens, as the phone does.
  let appListeners: Array<(state: string) => void>;
  const appGoes = (state: 'active' | 'background') =>
    act(() => {
      Object.defineProperty(AppState, 'currentState', { value: state, configurable: true, writable: true });
      appListeners.forEach(listener => listener(state));
    });
  beforeEach(() => {
    appListeners = [];
    Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true, writable: true });
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_type: string, listener: (state: string) => void) => {
      appListeners.push(listener);
      return { remove: () => { appListeners = appListeners.filter(l => l !== listener); } };
    }) as never);
    jest
      .spyOn(ScrollView.prototype, 'scrollTo')
      .mockImplementation(function (this: ScrollView, options?: { x?: number } | number) {
        const x = typeof options === 'object' ? options?.x ?? 0 : 0;
        this.props.onScroll?.({ nativeEvent: { contentOffset: { x, y: 0 } } } as never);
      });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('renders nothing when there is nothing to show', () => {
    const view = render(<FeatureShowcase features={[]} active />);
    expect(view.queryByTestId('feature-showcase')).toBeNull();
  });

  it('shows the kicker, a card per feature with its words, and a pip per card', () => {
    const features = sample();
    const view = render(<FeatureShowcase features={features} active={false} />);
    expect(view.getByText('What you can do')).toBeTruthy();
    const card = (key: string) => view.getByTestId(`feature-showcase-${key}`);
    const of = (key: string) => features.find(f => f.key === key)!;
    for (const key of FEATURE_KEYS) {
      expect(card(key)).toHaveTextContent(`${of(key).title}${of(key).line}`);
      expect(card(key).props.accessibilityLabel).toBe(`${of(key).title} ${of(key).line}`);
    }
    // A title may run to two lines, not be cut at one.
    expect(view.getByText(of('image').title).props.numberOfLines).toBe(2);
    expect(view.getAllByRole('tab')).toHaveLength(features.length);
    expect(selectedPip(view)).toBe(0);
  });

  it("runs the card's opener when you press it", () => {
    const opened: string[] = [];
    const features = showcaseFeatures(fresh, { ...openers(), documents: () => opened.push('documents') });
    const view = render(<FeatureShowcase features={features} active={false} />);
    fireEvent.press(view.getByTestId('feature-showcase-documents'));
    expect(opened).toEqual(['documents']);
  });

  it('one card: no pips', () => {
    const view = render(<FeatureShowcase features={sample().slice(0, 1)} active />);
    expect(view.getByTestId('feature-showcase-image')).toBeTruthy();
    expect(view.queryAllByRole('tab')).toHaveLength(0);
  });

  it('ignores a tap on a card while the row is still moving, and opens it once the row is still', () => {
    jest.useFakeTimers();
    const opened: string[] = [];
    const features = showcaseFeatures(fresh, { ...openers(), documents: () => opened.push('documents') });
    const view = render(<FeatureShowcase features={features} active={false} />);
    const scroller = view.UNSAFE_getByProps({ horizontal: true });
    act(() => { fireEvent.scroll(scroller, scrollAt(10)); });
    fireEvent.press(view.getByTestId('feature-showcase-documents'));
    expect(opened).toEqual([]);
    act(() => { jest.advanceTimersByTime(300); });
    fireEvent.press(view.getByTestId('feature-showcase-documents'));
    expect(opened).toEqual(['documents']);
  });

  it('shares the pip row between the pips, each up to 44 pt wide', () => {
    const view = render(<FeatureShowcase features={sample()} active={false} />);
    const widthOf = () => view.getAllByRole('tab').map(tab => StyleSheet.flatten(tab.props.style)?.width);
    const layOut = (width: number) =>
      act(() => { fireEvent(view.UNSAFE_getByProps({ accessibilityRole: 'tablist' }), 'layout', { nativeEvent: { layout: { width, height: 44, x: 0, y: 0 } } }); });
    layOut(90);
    expect(widthOf()).toEqual([30, 30, 30]);
    layOut(400);
    expect(widthOf()).toEqual([44, 44, 44]);
  });

  it('a pip jumps to its card', () => {
    const view = render(<FeatureShowcase features={sample()} active={false} />);
    fireEvent.press(view.getAllByRole('tab')[2]);
    expect(selectedPip(view)).toBe(2);
  });

  it('moves on by itself while Home is in view, wrapping after the last card', () => {
    jest.useFakeTimers();
    const view = render(<FeatureShowcase features={sample()} active />);
    expect(selectedPip(view)).toBe(0);
    act(() => { jest.advanceTimersToNextTimer(); });
    expect(selectedPip(view)).toBe(1);
    act(() => { jest.advanceTimersToNextTimer(3); });
    expect(selectedPip(view)).toBe(0);
  });

  it('holds still while the app is away, and waits a full turn after you come back', () => {
    jest.useFakeTimers();
    const view = render(<FeatureShowcase features={sample()} active />);
    appGoes('background');
    act(() => { jest.advanceTimersByTime(60_000); });
    expect(selectedPip(view)).toBe(0);
    appGoes('active');
    // No card change the moment you return: the wait starts again.
    act(() => { jest.advanceTimersByTime(100); });
    expect(selectedPip(view)).toBe(0);
    act(() => { jest.advanceTimersToNextTimer(); });
    expect(selectedPip(view)).toBe(1);
    view.unmount();
    expect(appListeners).toHaveLength(0);
  });

  it('stays put while Home is not in view', () => {
    jest.useFakeTimers();
    const view = render(<FeatureShowcase features={sample()} active={false} />);
    act(() => { jest.advanceTimersToNextTimer(2); });
    expect(selectedPip(view)).toBe(0);
  });

  it('loops: a swipe on past the last card goes to the first, back past the first goes to the last', () => {
    const view = render(<FeatureShowcase features={sample()} active={false} />);
    const scroller = view.UNSAFE_getByProps({ horizontal: true });
    const step = scroller.props.snapToInterval as number;
    // Back past the first card.
    act(() => { fireEvent(scroller, 'scrollBeginDrag', scrollAt(0)); });
    act(() => { fireEvent(scroller, 'scrollEndDrag', scrollAt(-20)); });
    expect(selectedPip(view)).toBe(2);
    // On past the last card.
    act(() => { fireEvent(scroller, 'scrollBeginDrag', scrollAt(step * 2)); });
    act(() => { fireEvent(scroller, 'scrollEndDrag', scrollAt(step * 2 + 20)); });
    expect(selectedPip(view)).toBe(0);
    // A swipe in the middle leaves the snap to settle it.
    act(() => { fireEvent(scroller, 'scrollBeginDrag', scrollAt(step)); });
    act(() => { fireEvent(scroller, 'scrollEndDrag', scrollAt(step + 20)); });
    expect(selectedPip(view)).toBe(0);
  });

  it('stops while you swipe, settles on the card you land on, then moves on again', () => {
    jest.useFakeTimers();
    const view = render(<FeatureShowcase features={sample()} active />);
    const scroller = view.UNSAFE_getByProps({ horizontal: true });
    act(() => { fireEvent(scroller, 'scrollBeginDrag', scrollAt(0)); });
    act(() => { jest.advanceTimersToNextTimer(2); });
    expect(selectedPip(view)).toBe(0);

    // Land on the third card: its offset is two steps of the snap interval.
    const step = scroller.props.snapToInterval as number;
    act(() => { fireEvent(scroller, 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: step * 2, y: 0 } } }); });
    expect(selectedPip(view)).toBe(2);
    act(() => { jest.advanceTimersToNextTimer(); });
    expect(selectedPip(view)).toBe(0);
  });
});
