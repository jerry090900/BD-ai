/**
 * Mapping between the seconds of a read-aloud utterance and the character offset it has reached.
 *
 * The Kokoro engine streams audio chunk by chunk and reports each spoken word with the model's own
 * start/end times. Keeping a small, bounded list of `{charStart, timeSec}` points lets the player
 * jump ±15 s by re-speaking from the matching character instead of retaining the audio in memory
 * (a whole message's 24 kHz buffer would be tens of MB on an 8 GB phone).
 *
 * Pure on purpose: the seek math is tested without audio hardware or a running engine.
 */

/** One spoken word: where it starts in the message text, and when it starts in the utterance. */
export interface TimelineWord {
  /** Character offset in the raw message text. */
  charStart: number;
  /** Seconds from the start of the utterance. */
  timeSec: number;
}

/**
 * How many words the timeline keeps. A long reply can be thousands of words; the oldest entries
 * are only useful for seeking backwards, and 2000 words is several minutes of speech. Pruning keeps
 * the list a few tens of KB instead of growing for the whole message.
 */
export const TTS_TIMELINE_LIMIT = 2000;

/** The playback speeds the speed pill cycles through. */
export const TTS_SPEEDS = [0.75, 1, 1.25, 1.5, 2] as const;

export type TtsSpeed = (typeof TTS_SPEEDS)[number];

/** The default speed: normal playback. */
export const DEFAULT_TTS_SPEED: TtsSpeed = 1;

/** Append a word to the timeline, keeping it ordered and bounded. Returns the same array. */
export function pushTimelineWord(timeline: TimelineWord[], word: TimelineWord): TimelineWord[] {
  const last = timeline[timeline.length - 1];
  // A restarted utterance can report times that go back before the last kept word: drop the stale
  // tail instead of leaving the list unsorted (binary search depends on the order).
  if (last && word.timeSec < last.timeSec) {
    while (timeline.length > 0 && timeline[timeline.length - 1].timeSec > word.timeSec) {
      timeline.pop();
    }
  }
  timeline.push({ charStart: Math.max(0, word.charStart), timeSec: Math.max(0, word.timeSec) });
  if (timeline.length > TTS_TIMELINE_LIMIT) {
    timeline.splice(0, timeline.length - TTS_TIMELINE_LIMIT);
  }
  return timeline;
}

/**
 * The character offset spoken at `timeSec`: the last word that starts at or before that time.
 * Before the first word it is the first word's offset (0 for a fresh utterance). An empty timeline
 * has no information, so the caller's fallback (progress × text length) is used instead.
 */
export function charOffsetAtTime(timeline: readonly TimelineWord[], timeSec: number): number {
  if (timeline.length === 0) return 0;
  let low = 0;
  let high = timeline.length - 1;
  let best = 0;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (timeline[mid].timeSec <= timeSec) {
      best = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return timeline[best].charStart;
}

/** Clamp a seek target to the known utterance range. */
export function clampSeekTime(currentSec: number, deltaSec: number, maxSec: number): number {
  const upper = Math.max(0, maxSec);
  return Math.min(upper, Math.max(0, currentSec + deltaSec));
}

/**
 * Where a ±15 s jump lands: the clamped target time and the character to re-speak from.
 *
 * With a timeline the offset comes from the word times. Without one (an engine that reports no
 * word times yet) the duration is estimated from elapsed/progress, so forward still moves instead
 * of being a no-op.
 */
export function resolveSeek(options: {
  elapsedSec: number;
  progress: number;
  textLength: number;
  deltaSec: number;
  timeline: readonly TimelineWord[];
  lastKnownSec: number;
}): { targetSec: number; charOffset: number } {
  const { elapsedSec, progress, textLength, deltaSec, timeline, lastKnownSec } = options;
  const knownDuration =
    lastKnownSec > 0
      ? lastKnownSec
      : progress > 0 && elapsedSec > 0
        ? elapsedSec / progress
        : elapsedSec;
  const targetSec = clampSeekTime(elapsedSec, deltaSec, Math.max(knownDuration, elapsedSec));
  const charOffset =
    timeline.length > 0
      ? charOffsetAtTime(timeline, targetSec)
      : Math.floor(
          (knownDuration > 0 ? Math.min(1, targetSec / knownDuration) : progress) * textLength,
        );
  return { targetSec, charOffset };
}

/** The speed after one tap of the speed pill: 0.75 → 1 → 1.25 → 1.5 → 2 → 0.75. */
export function nextSpeed(current: number): TtsSpeed {
  const index = TTS_SPEEDS.findIndex(speed => speed === current);
  if (index < 0) return DEFAULT_TTS_SPEED;
  return TTS_SPEEDS[(index + 1) % TTS_SPEEDS.length];
}

/** A stored speed brought back into the supported set (old or hand-edited settings). */
export function normalizeSpeed(value: unknown): TtsSpeed {
  return TTS_SPEEDS.find(speed => speed === value) ?? DEFAULT_TTS_SPEED;
}
