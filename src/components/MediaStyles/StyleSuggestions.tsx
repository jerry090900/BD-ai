/**
 * A quick pick of picture styles above the composer: the most-used styles as compact
 * chips, so one tap applies a style without scrolling the preview row. A second tap on
 * the chosen chip clears it. It sits inside the existing composer, adding one compact
 * line - the screen's layout is unchanged.
 */
import React from 'react';
import { Text, View } from 'react-native';
import type { MediaStyleKind } from '@offgrid/models';
import { TouchableOpacity } from '../Touchable';
import { ScrollView } from '../ScrollView';
import { useThemedStyles } from '../../theme';
import type { ThemeColors } from '../../theme';
import { RADIUS, SPACING, TYPOGRAPHY } from '../../constants';
import { stylesFor } from '../../services/mediaStyles';

/** The styles offered first, in this order; the row skips any the shared list lacks. */
const SUGGESTED_IDS = [
  'photoreal',
  'anime',
  'cinematic',
  '3d-render',
  'oil-painting',
  'watercolor',
  'neon',
  'fantasy-art',
  'sketch',
];

export const StyleSuggestions: React.FC<{
  kind: MediaStyleKind;
  selectedId?: string;
  onPick: (styleId: string | null) => void;
  testID?: string;
}> = ({ kind, selectedId, onPick, testID = 'style-suggestions' }) => {
  const styles = useThemedStyles(createStyles);
  const all = stylesFor(kind);
  const suggested = SUGGESTED_IDS
    .map(id => all.find(style => style.id === id))
    .filter((style): style is NonNullable<typeof style> => Boolean(style));
  if (suggested.length === 0) return null;
  return (
    <View style={styles.row} testID={testID}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
      >
        {suggested.map(style => {
          const selected = style.id === selectedId;
          return (
            <TouchableOpacity
              key={style.id}
              testID={`${testID}-${style.id}`}
              accessibilityRole="button"
              accessibilityLabel={style.name}
              accessibilityState={{ selected }}
              onPress={() => onPick(selected ? null : style.id)}
              style={[styles.chip, selected && styles.chipSelected]}
            >
              <Text
                numberOfLines={1}
                style={[styles.chipText, selected && styles.chipTextSelected]}
              >
                {style.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

const createStyles = (colors: ThemeColors) => ({
  row: { paddingBottom: SPACING.xs },
  list: { paddingHorizontal: SPACING.lg, gap: SPACING.xs },
  chip: {
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  chipText: { ...TYPOGRAPHY.meta, fontSize: 11, color: colors.textSecondary },
  chipTextSelected: { color: colors.background },
});
