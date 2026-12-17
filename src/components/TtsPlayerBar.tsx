/**
 * The read-aloud controller: a compact pill with play/pause, ±15 s, speed, elapsed time and close.
 *
 * The pill's bottom edge carries the progress line, so the time, the line and the inline spoken-word
 * highlight all read the same store clock (which survives seek, pause and speed changes). Voice
 * selection and the highlight color live in Models → Voice; this bar stays out of the way.
 *
 * Theme tokens only (no hardcoded colors) so both light and dark mode keep their contrast.
 */
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { TouchableOpacity } from './Touchable';
import { useTheme, useThemedStyles } from '../theme';
import type { ThemeColors, ThemeShadows } from '../theme';
import { FONTS, RADIUS, SPACING, TYPOGRAPHY } from '../constants';
import { useTtsPlayerStore } from '../stores/ttsPlayerStore';
import { nextSpeed } from '../utils/ttsTimeline';

/** Seconds as m:ss (or h:mm:ss past an hour). */
export function formatElapsed(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const s = whole % 60;
  const m = Math.floor(whole / 60) % 60;
  const h = Math.floor(whole / 3600);
  const two = (value: number): string => String(value).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

/** "1x", "0.75x": the speed without a trailing zero. */
export function formatSpeed(speed: number): string {
  return `${Number.isInteger(speed) ? speed : speed.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')}x`;
}

/** A curved arrow with the jump size inside it: the ±15 s buttons. */
const SkipButton: React.FC<{
  direction: 'back' | 'forward';
  onPress: () => void;
  color: string;
}> = ({ direction, onPress, color }) => (
  <TouchableOpacity
    testID={`tts-player-${direction === 'back' ? 'rewind' : 'forward'}`}
    accessibilityRole="button"
    accessibilityLabel={direction === 'back' ? 'Rewind 15 seconds' : 'Forward 15 seconds'}
    hitSlop={SPACING.sm}
    onPress={onPress}
    style={styles.circle}
  >
    <Icon name={direction === 'back' ? 'rotate-ccw' : 'rotate-cw'} size={16} color={color} />
    <Text style={[styles.skipLabel, { color }]}>15</Text>
  </TouchableOpacity>
);

export const TtsPlayerBar: React.FC = () => {
  const { colors } = useTheme();
  const themed = useThemedStyles(createStyles);
  const visible = useTtsPlayerStore(state => state.visible);
  const loading = useTtsPlayerStore(state => state.loading);
  const speaking = useTtsPlayerStore(state => state.speaking);
  const progress = useTtsPlayerStore(state => state.progress);
  const elapsedSec = useTtsPlayerStore(state => state.elapsedSec);
  const speed = useTtsPlayerStore(state => state.speed);
  const downloadNotice = useTtsPlayerStore(state => state.downloadNotice);
  const ramNotice = useTtsPlayerStore(state => state.ramNotice);
  const errorNotice = useTtsPlayerStore(state => state.errorNotice);
  const toggle = useTtsPlayerStore(state => state.toggle);
  const seekBy = useTtsPlayerStore(state => state.seekBy);
  const setSpeed = useTtsPlayerStore(state => state.setSpeed);
  const close = useTtsPlayerStore(state => state.close);

  if (!visible) return null;
  const percent = Math.round(progress * 100);
  const notice = errorNotice ?? ramNotice ?? downloadNotice;
  return (
    <View>
      {/* Notices live outside the pill: a long status string in the timer slot hid the controls. */}
      {notice ? (
        <Text
          style={[themed.notice, errorNotice ? themed.noticeError : null]}
          numberOfLines={2}
          testID={errorNotice ? 'tts-player-error' : ramNotice ? 'tts-player-ram' : 'tts-player-download'}
          accessibilityRole={errorNotice ? 'alert' : undefined}
        >
          {notice}
        </Text>
      ) : null}
      <View style={themed.bar} testID="tts-player">
        <View style={themed.controls}>
          <TouchableOpacity
            testID="tts-player-toggle"
            accessibilityRole="button"
            accessibilityLabel={speaking ? 'Pause reading' : 'Continue reading'}
            hitSlop={SPACING.sm}
            onPress={toggle}
            style={[themed.circle, themed.primaryCircle]}
          >
            {loading ? (
              <ActivityIndicator size="small" color={colors.onPrimary} testID="tts-player-loading" />
            ) : (
              <Icon name={speaking ? 'pause' : 'play'} size={16} color={colors.onPrimary} />
            )}
          </TouchableOpacity>
          <SkipButton direction="back" onPress={() => seekBy(-15)} color={colors.textSecondary} />
          <SkipButton direction="forward" onPress={() => seekBy(15)} color={colors.textSecondary} />
          <TouchableOpacity
            testID="tts-player-speed"
            accessibilityRole="button"
            accessibilityLabel={`Playback speed ${formatSpeed(speed)}`}
            hitSlop={SPACING.sm}
            onPress={() => setSpeed(nextSpeed(speed))}
            style={themed.speedPill}
          >
            <Text style={themed.speedLabel}>{formatSpeed(speed)}</Text>
          </TouchableOpacity>
          <Text style={themed.label} numberOfLines={1} testID="tts-player-elapsed">
            {formatElapsed(elapsedSec)}
          </Text>
          <TouchableOpacity
            testID="tts-player-close"
            accessibilityRole="button"
            accessibilityLabel="Stop reading"
            hitSlop={SPACING.sm}
            onPress={close}
            style={themed.circle}
          >
            <Icon name="x" size={16} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
        <View
          style={themed.track}
          accessibilityRole="progressbar"
          accessibilityLabel="Reading progress"
          accessibilityValue={{ min: 0, max: 100, now: percent }}
          testID="tts-player-progress"
        >
          <View style={[themed.fill, { width: `${percent}%` }]} />
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  circle: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipLabel: {
    position: 'absolute',
    fontSize: 8,
    fontWeight: '700',
  },
});

const createStyles = (colors: ThemeColors, shadows: ThemeShadows) => ({
  // The pill itself: controls on top, the progress line along its bottom edge.
  bar: {
    marginHorizontal: SPACING.lg,
    marginVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden' as const,
    ...shadows.small,
  },
  controls: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    paddingBottom: SPACING.xs + 4,
  },
  circle: {
    ...styles.circle,
    borderColor: colors.borderLight,
  },
  // The darker accent keeps the white play/pause glyph at ≥3:1 in both themes
  // (the light accent in dark mode was 2.8:1).
  primaryCircle: {
    backgroundColor: colors.primaryDark,
    borderColor: colors.primaryDark,
  },
  speedPill: {
    minWidth: 40,
    height: 26,
    paddingHorizontal: SPACING.xs,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  speedLabel: {
    ...TYPOGRAPHY.meta,
    color: colors.text,
    fontVariant: ['tabular-nums'] as const,
  },
  label: {
    ...TYPOGRAPHY.meta,
    // Grow into the spare space but never shrink below a readable m:ss (or h:mm:ss).
    flexGrow: 1,
    flexShrink: 0,
    minWidth: 40,
    fontFamily: FONTS.mono,
    // textSecondary, not textMuted: the timer is 12 px text and needs AA (4.5:1).
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'] as const,
    textAlign: 'right' as const,
  },
  notice: {
    ...TYPOGRAPHY.meta,
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.xs,
    color: colors.textSecondary,
  },
  noticeError: {
    color: colors.error,
  },
  // The slim line integrated into the pill's bottom border. textMuted clears the 3:1
  // non-text contrast the old borderLight track missed (1.1–1.5:1).
  track: {
    height: 2,
    backgroundColor: colors.textMuted,
  },
  fill: {
    height: '100%' as const,
    backgroundColor: colors.primary,
  },
});
