import React from 'react';
import { Linking, Text, View } from 'react-native';
import { TouchableOpacity } from '../components/Touchable';
import Icon from 'react-native-vector-icons/Feather';
import { AnimatedEntry } from '../components/AnimatedEntry';
import { SectionLabel } from '../components/SectionLabel';
import { GITHUB_URL } from '../utils/sharePrompt';
import { githubStarTapped } from '../services/analytics/analytics';
import type { ThemeColors } from '../theme';
import type { createStyles } from './SettingsScreen.styles';

interface SettingsCommunitySectionsProps {
  focusTrigger: number;
  styles: ReturnType<typeof createStyles>;
  colors: ThemeColors;
  onSendFeedback: () => void;
}

type CommunityRow = {
  key: string;
  icon: React.ReactNode;
  title: string;
  desc: string;
  onPress: () => void;
  testID?: string;
};

/**
 * The community rows of the Settings screen: one labelled group (hand test 64 found two cards,
 * one with its own header paragraph, saying the same kind of thing).
 *
 * Split out because the screen's render was over its line cap. These rows are outbound links and
 * carry no screen state.
 */
export const SettingsCommunitySections: React.FC<
  SettingsCommunitySectionsProps
> = ({ focusTrigger, styles, colors, onSendFeedback }) => {
  const rows: CommunityRow[] = [
    { key: 'github', icon: <Icon name="star" size={16} color={colors.textSecondary} />, title: 'Star on GitHub', desc: 'Support the open-source project', onPress: () => { githubStarTapped('settings'); Linking.openURL(GITHUB_URL); }, testID: 'star-on-github' },
    { key: 'feedback', icon: <Icon name="mail" size={16} color={colors.textSecondary} />, title: 'Send feedback', desc: 'Report a bug or share an idea', onPress: onSendFeedback },
  ];
  return (
    <AnimatedEntry index={7} staggerMs={40} trigger={focusTrigger}>
      <SectionLabel title="Community" />
      <View style={styles.navSection}>
        {rows.map((row, i) => (
          <TouchableOpacity
            key={row.key}
            style={[styles.navItem, i === rows.length - 1 && styles.navItemLast]}
            testID={row.testID}
            onPress={row.onPress}
            accessibilityRole="button"
            accessibilityLabel={row.title}
          >
            <View style={styles.navItemIcon}>{row.icon}</View>
            <View style={styles.navItemContent}>
              <Text style={styles.navItemTitle}>{row.title}</Text>
              <Text style={styles.navItemDesc}>{row.desc}</Text>
            </View>
            <Icon name="external-link" size={14} color={colors.textMuted} />
          </TouchableOpacity>
        ))}
      </View>
    </AnimatedEntry>
  );
};
