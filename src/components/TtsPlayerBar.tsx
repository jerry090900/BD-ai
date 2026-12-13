/**
 * The read-aloud player: a minimal pill below the chat header while a message is spoken.
 *
 * Play/pause, a live progress bar with the elapsed time, and close. Voice selection and the
 * spoken-word highlight live in Models → Voice, so this bar stays out of the way.
 */
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { TouchableOpacity } from './Touchable';
import { useTheme, useThemedStyles } from '../theme';
import type { ThemeColors, ThemeShadows } from '../theme';
import { FONTS, RADIUS, SPACING, TYPOGRAPHY } from '../constants';
import { useTtsPlayerStore } from '../stores/ttsPlayerStore';

/** Seconds as m:ss (or h:mm:ss past an hour). */
export function formatElapsed(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const s = whole % 60;
  const m = Math.floor(whole / 60) % 60;
  const h = Math.floor(whole / 3600);
  const two = (value: number): string => String(value).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

export const TtsPlayerBar: React.FC = () => {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const visible = useTtsPlayerStore(state => state.visible);
  const loading = useTtsPlayerStore(state => state.loading);
  const speaking = useTtsPlayerStore(state => state.speaking);
  const progress = useTtsPlayerStore(state => state.progress);
  const messageId = useTtsPlayerStore(state => state.messageId);
  const downloadNotice = useTtsPlayerStore(state => state.downloadNotice);
  const errorNotice = useTtsPlayerStore(state => state.errorNotice);
  const toggle = useTtsPlayerStore(state => state.toggle);
  const close = useTtsPlayerStore(state => state.close);

  // Elapsed time counts only while speaking: pause freezes it, close resets it.
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    setElapsed(0);
  }, [messageId]);
  useEffect(() => {
    if (!visible || !speaking) return;
    const timer = setInterval(() => setElapsed(seconds => seconds + 1), 1000);
    return () => clearInterval(timer);
  }, [visible, speaking]);

  if (!visible) return null;
  return (
    <View style={styles.bar} testID="tts-player">
      <TouchableOpacity
        testID="tts-player-toggle"
        accessibilityRole="button"
        accessibilityLabel={speaking ? 'Pause reading' : 'Continue reading'}
        hitSlop={SPACING.sm}
        onPress={toggle}
        style={styles.button}
      >
        {loading ? (
          <ActivityIndicator size="small" color={colors.primary} testID="tts-player-loading" />
        ) : (
          <Icon name={speaking ? 'pause' : 'play'} size={16} color={colors.primary} />
        )}
      </TouchableOpacity>
      <View
        style={styles.track}
        accessibilityRole="progressbar"
        accessibilityLabel="Reading progress"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
        testID="tts-player-progress"
      >
        <View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} />
      </View>
      <Text
        style={[styles.label, errorNotice ? styles.errorLabel : null]}
        numberOfLines={1}
        testID={errorNotice ? 'tts-player-error' : 'tts-player-elapsed'}
        accessibilityRole={errorNotice ? 'alert' : undefined}
      >
        {errorNotice ?? downloadNotice ?? formatElapsed(elapsed)}
      </Text>
      <TouchableOpacity
        testID="tts-player-close"
        accessibilityRole="button"
        accessibilityLabel="Stop reading"
        hitSlop={SPACING.sm}
        onPress={close}
        style={styles.button}
      >
        <Icon name="x" size={16} color={colors.textSecondary} />
      </TouchableOpacity>
    </View>
  );
};

const createStyles = (colors: ThemeColors, shadows: ThemeShadows) => ({
  // Sits in-flow below the ChatHeader; messages scroll under it.
  bar: {
    position: 'relative' as const,
    left: SPACING.lg,
    right: SPACING.lg,
    marginTop: 8,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: SPACING.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADIUS.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.small,
  },
  button: {
    width: 32,
    height: 32,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  track: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    overflow: 'hidden' as const,
    backgroundColor: colors.border,
  },
  fill: { height: '100%' as const, backgroundColor: colors.primary },
  label: {
    ...TYPOGRAPHY.meta,
    fontFamily: FONTS.mono,
    color: colors.textMuted,
    minWidth: 34,
    textAlign: 'right' as const,
  },
  errorLabel: {
    color: colors.error,
    flexShrink: 1,
  },
});
