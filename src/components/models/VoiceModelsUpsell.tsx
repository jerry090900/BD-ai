import React from 'react';
import { View, Text } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { useTheme, useThemedStyles } from '../../theme';
import type { ThemeColors } from '../../theme';
import { TYPOGRAPHY, SPACING } from '../../constants';

interface VoiceModelsUpsellProps {
  onGetPro?: () => void;
}

/** Shown in the Voice tab when this build has no voice engine. */
export const VoiceModelsUpsell: React.FC<VoiceModelsUpsellProps> = () => {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.container} testID="voice-models-upsell">
      <View style={styles.iconCircle}>
        <Icon name="volume-2" size={28} color={colors.primary} />
      </View>
      <Text style={styles.title}>Voice models</Text>
      <Text style={styles.body}>
        Voice is not included in this build. Text-to-speech stays on the device
        when a voice engine is present.
      </Text>
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  ({
    container: {
      flex: 1,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      paddingHorizontal: SPACING.xl,
    },
    iconCircle: {
      width: 64,
      height: 64,
      borderRadius: 32,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      backgroundColor: colors.surfaceLight,
      marginBottom: SPACING.lg,
    },
    title: { ...TYPOGRAPHY.h3, color: colors.text, marginBottom: SPACING.sm },
    body: {
      ...TYPOGRAPHY.body,
      color: colors.textSecondary,
      textAlign: 'center' as const,
      lineHeight: 22,
      marginBottom: SPACING.xl,
    },
  });
