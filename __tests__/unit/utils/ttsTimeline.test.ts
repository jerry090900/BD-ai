/**
 * TTS timeline: the pure seek math behind ±15 s, without audio hardware or a running engine.
 */
import {
  TTS_SPEEDS,
  TTS_TIMELINE_LIMIT,
  charOffsetAtTime,
  clampSeekTime,
  nextSpeed,
  normalizeSpeed,
  pushTimelineWord,
  resolveSeek,
  type TimelineWord,
} from '../../../src/utils/ttsTimeline';

describe('ttsTimeline', () => {
  it('finds the character spoken at a time (binary search, last word at or before it)', () => {
    const timeline: TimelineWord[] = [
      { charStart: 0, timeSec: 1 },
      { charStart: 6, timeSec: 2.5 },
      { charStart: 12, timeSec: 4 },
    ];
    expect(charOffsetAtTime(timeline, 0)).toBe(0); // before the first word
    expect(charOffsetAtTime(timeline, 1)).toBe(0);
    expect(charOffsetAtTime(timeline, 2.4)).toBe(0);
    expect(charOffsetAtTime(timeline, 2.5)).toBe(6);
    expect(charOffsetAtTime(timeline, 3.9)).toBe(6);
    expect(charOffsetAtTime(timeline, 99)).toBe(12);
    expect(charOffsetAtTime([], 5)).toBe(0);
  });

  it('clamps a seek to [0, known duration]', () => {
    expect(clampSeekTime(10, 15, 30)).toBe(25);
    expect(clampSeekTime(10, 15, 12)).toBe(12); // never past what was spoken
    expect(clampSeekTime(10, -15, 30)).toBe(0);
    expect(clampSeekTime(0, 15, 0)).toBe(0);
    expect(clampSeekTime(5, -15, -3)).toBe(0);
  });

  it('cycles speed 0.75 → 1 → 1.25 → 1.5 → 2 → 0.75', () => {
    expect(TTS_SPEEDS).toEqual([0.75, 1, 1.25, 1.5, 2]);
    expect(nextSpeed(1)).toBe(1.25);
    expect(nextSpeed(2)).toBe(0.75);
    expect(nextSpeed(0.75)).toBe(1);
    expect(nextSpeed(3)).toBe(1); // unknown value falls back to the default
  });

  it('normalizes a stored speed to a supported one', () => {
    expect(normalizeSpeed(1.5)).toBe(1.5);
    expect(normalizeSpeed('1.25')).toBe(1);
    expect(normalizeSpeed(undefined)).toBe(1);
    expect(normalizeSpeed(7)).toBe(1);
  });

  it('resolves a seek from word times, or estimates the duration without them', () => {
    const timeline: TimelineWord[] = [
      { charStart: 0, timeSec: 5 },
      { charStart: 6, timeSec: 10 },
    ];
    expect(
      resolveSeek({ elapsedSec: 7, progress: 0.5, textLength: 12, deltaSec: 15, timeline, lastKnownSec: 10 }),
    ).toEqual({ targetSec: 10, charOffset: 6 });

    // No word times: duration from elapsed/progress (4 / 0.5 = 8 s), offset from the fraction.
    expect(
      resolveSeek({ elapsedSec: 4, progress: 0.5, textLength: 12, deltaSec: 15, timeline: [], lastKnownSec: 0 }),
    ).toEqual({ targetSec: 8, charOffset: 12 });
  });

  it('keeps the timeline ordered when an utterance restarts', () => {
    const timeline: TimelineWord[] = [
      { charStart: 0, timeSec: 1 },
      { charStart: 6, timeSec: 2 },
      { charStart: 12, timeSec: 3 },
    ];
    pushTimelineWord(timeline, { charStart: 4, timeSec: 1.5 });
    expect(timeline.map(word => word.timeSec)).toEqual([1, 1.5]);
  });

  it('bounds a long message: the oldest words are dropped', () => {
    const timeline: TimelineWord[] = [];
    for (let i = 0; i < TTS_TIMELINE_LIMIT + 10; i++) {
      pushTimelineWord(timeline, { charStart: i * 5, timeSec: i });
    }
    expect(timeline).toHaveLength(TTS_TIMELINE_LIMIT);
    expect(timeline[0].timeSec).toBe(10);
    expect(timeline[timeline.length - 1].timeSec).toBe(TTS_TIMELINE_LIMIT + 9);
  });
});
