import React from 'react';
import { Text, View } from 'react-native';
import { TouchableOpacity } from '../components/Touchable';
import Icon from 'react-native-vector-icons/Feather';
import { AnimatedEntry } from '../components/AnimatedEntry';
import { useThemedStyles } from '../theme';
import type { ThemeColors } from '../theme';
import { useTtsPlayerStore } from '../stores/ttsPlayerStore';
import { TTS_CONTROLLER_STYLES } from '../services/ttsPreferences';

/** The three appearance choices. Declared where they are rendered; the store owns the persisted one. */
type ThemeMode = 'system' | 'light' | 'dark';
import type { createStyles } from './SettingsScreen.styles';

interface SettingsAppearanceRowProps {
  focusTrigger: number;
  styles: ReturnType<typeof createStyles>;
  colors: ThemeColors;
  themeMode: ThemeMode;
  onSelect: (mode: ThemeMode) => void;
}

/** System, light or dark, and where the read-aloud controller sits. Its own component so the Settings render stays inside the 350-line cap. */
export const SettingsAppearanceRow: React.FC<SettingsAppearanceRowProps> = ({
  focusTrigger,
  styles,
  colors,
  themeMode,
  onSelect
}) => {
  const controllerStyle = useTtsPlayerStore(state => state.controllerStyle);
  const setControllerStyle = useTtsPlayerStore(state => state.setControllerStyle);
  const rowStyles = useThemedStyles(createRowStyles);
  return (
    <>
        <AnimatedEntry index={0} staggerMs={40} trigger={focusTrigger}>
          <View style={styles.navItem}>
            <View style={styles.navItemIcon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Icon name="aperture" size={16} color={colors.textSecondary} />
            </View>
            <View style={styles.navItemContent}>
              <Text style={styles.navItemTitle}>Appearance</Text>
            </View>
            <View style={styles.themeSelector}>
              {[
                { mode: 'system' as const, icon: 'monitor', label: 'System' },
                { mode: 'light' as const, icon: 'sun', label: 'Light' },
                { mode: 'dark' as const, icon: 'moon', label: 'Dark' },
              ].map(({ mode, icon, label }) => (
                <TouchableOpacity
                  key={mode}
                  style={[
                    styles.themeSelectorOption,
                    themeMode === mode && styles.themeSelectorOptionActive,
                  ]}
                  onPress={() => onSelect(mode)}
                  testID={`theme-option-${mode}`}
                  accessibilityRole="radio"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: themeMode === mode }}
                >
                  <Icon
                    name={icon}
                    size={16}
                    color={
                      themeMode === mode ? colors.text : colors.textMuted
                    }
                  />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </AnimatedEntry>
        {/* Mirrors the picker in Models → Voice: the same persisted choice. */}
        <AnimatedEntry index={1} staggerMs={40} trigger={focusTrigger}>
          <View style={styles.navItem}>
            <View style={styles.navItemIcon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Icon name="volume-2" size={16} color={colors.textSecondary} />
            </View>
            <View style={styles.navItemContent}>
              <Text style={styles.navItemTitle}>Read-aloud controls</Text>
              <Text style={styles.navItemDesc}>
                Choose where the player appears while a message is read aloud.
              </Text>
            </View>
            <View style={rowStyles.chips}>
              {TTS_CONTROLLER_STYLES.map(option => {
                const selected = controllerStyle === option.id;
                return (
                  <TouchableOpacity
                    key={option.id}
                    testID={`settings-tts-controller-${option.id}`}
                    accessibilityRole="radio"
                    accessibilityLabel={option.label}
                    accessibilityState={{ selected }}
                    onPress={() => setControllerStyle(option.id)}
                    style={[
                      rowStyles.chip,
                      selected ? rowStyles.chipSelected : rowStyles.chipUnselected,
                    ]}
                  >
                    <Text style={[rowStyles.chipLabel, selected && rowStyles.chipLabelSelected]}>
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </AnimatedEntry>
    </>
  );
};

const createRowStyles = (colors: ThemeColors) => ({
  chips: {
    flexDirection: 'row' as const,
    flexWrap: 'wrap' as const,
    gap: 6,
    flexShrink: 1,
    justifyContent: 'flex-end' as const,
  },
  chip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipSelected: { borderColor: colors.primary },
  chipUnselected: { borderColor: colors.borderLight },
  chipLabel: { fontSize: 12, color: colors.textSecondary },
  chipLabelSelected: { color: colors.text },
});
