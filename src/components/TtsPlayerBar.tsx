/**
 * The read-aloud player: a floating pill at the top of the chat while a message is
 * spoken, with play/pause, a spinner while the voice starts, a progress bar, voice
 * selection (Bella/Nicole), and close.
 */
import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { TouchableOpacity } from './Touchable';
import { useTheme, useThemedStyles } from '../theme';
import type { ThemeColors, ThemeShadows } from '../theme';
import { FONTS, RADIUS, SPACING, TYPOGRAPHY } from '../constants';
import { useTtsPlayerStore } from '../stores/ttsPlayerStore';
import { KOKORO_VOICE_OPTIONS } from '../services/kokoroTts';

const AVAILABLE_VOICES = KOKORO_VOICE_OPTIONS;

export const TtsPlayerBar: React.FC = () => {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const visible = useTtsPlayerStore(state => state.visible);
  const loading = useTtsPlayerStore(state => state.loading);
  const speaking = useTtsPlayerStore(state => state.speaking);
  const progress = useTtsPlayerStore(state => state.progress);
  const voice = useTtsPlayerStore(state => state.voice);
  const downloadNotice = useTtsPlayerStore(state => state.downloadNotice);
  const toggle = useTtsPlayerStore(state => state.toggle);
  const close = useTtsPlayerStore(state => state.close);
  const setVoice = useTtsPlayerStore(state => state.setVoice);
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
      <Text style={styles.label} numberOfLines={1}>{downloadNotice ?? 'Read aloud'}</Text>
      <View style={styles.voicePicker} testID="tts-player-voice-picker">
        {AVAILABLE_VOICES.map(({ id, label }) => (
          <TouchableOpacity
            key={id}
            testID={`tts-player-voice-${id}`}
            accessibilityRole="button"
            accessibilityLabel={`Switch to ${label} voice`}
            accessibilityState={{ selected: voice === id }}
            hitSlop={{ top: 4, bottom: 4, left: 8, right: 8 }}
            onPress={() => setVoice(id)}
            style={[
              styles.voicePill,
              voice === id ? styles.voicePillActive : styles.voicePillInactive,
            ]}
          >
            <Text
              style={[
                styles.voicePillText,
                voice === id ? styles.voicePillTextActive : styles.voicePillTextInactive,
              ]}
            >
              {label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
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
  },
  voicePicker: {
    flexDirection: 'row' as const,
    gap: SPACING.xs,
    marginHorizontal: SPACING.xs,
  },
  voicePill: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  voicePillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  voicePillInactive: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
  },
  voicePillText: {
    ...TYPOGRAPHY.meta,
    fontFamily: FONTS.mono,
    fontSize: 10,
  },
  voicePillTextActive: {
    color: colors.onPrimary,
  },
  voicePillTextInactive: {
    color: colors.textSecondary,
  },
});
