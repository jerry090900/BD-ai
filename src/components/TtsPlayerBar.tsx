/**
 * The read-aloud player: a floating pill at the top of the chat while a message is
 * spoken, with play/pause, a spinner while the voice starts, a progress bar and close.
 */
import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { TouchableOpacity } from './Touchable';
import { useTheme, useThemedStyles } from '../theme';
import type { ThemeColors, ThemeShadows } from '../theme';
import { FONTS, RADIUS, SPACING, TYPOGRAPHY } from '../constants';
import { useTtsPlayerStore } from '../stores/ttsPlayerStore';

export const TtsPlayerBar: React.FC = () => {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const visible = useTtsPlayerStore(state => state.visible);
  const loading = useTtsPlayerStore(state => state.loading);
  const speaking = useTtsPlayerStore(state => state.speaking);
  const progress = useTtsPlayerStore(state => state.progress);
  const toggle = useTtsPlayerStore(state => state.toggle);
  const close = useTtsPlayerStore(state => state.close);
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
      <Text style={styles.label} numberOfLines={1}>Read aloud</Text>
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
  // Floats over the chat's top edge; the chat's own header stays under it untouched.
  bar: {
    position: 'absolute' as const,
    top: SPACING.sm,
    left: SPACING.lg,
    right: SPACING.lg,
    zIndex: 20,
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
  },
});
