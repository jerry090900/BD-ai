/**
 * Onboarding step 1: what do you want to do? Pick any group. The groups come from
 * @offgrid/features; the picks are kept in the app store, so a restart resumes with them.
 */
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  DEFAULT_PICKS,
  onboardingGroups,
  toggleGroupPick,
} from '@offgrid/features';
import { AliveScreen } from '../../components/AliveScreen';
import { Button } from '../../components/Button';
import { SPACING } from '../../constants';
import { useThemedStyles } from '../../theme';
import { useAppStore } from '../../stores/appStore';
import { flowResumed } from '../../services/analytics/analytics';
import type { RootStackParamList } from '../../navigation/types';
import { PICKS_PLATFORM } from '../../services/onboardingPicks';
import { GROUP_ICONS, PickRow } from './PickRow';
import { createPicksStyles } from './styles';
import { finishPicks } from './finish';
import { PicksBody } from './PicksBody';
import { useWideLayout } from '../../hooks/useWideLayout';
import { pickedTopics } from '../../services/onboardingPicks';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList, 'OnboardingGroups'>;
};

export const OnboardingGroupsScreen: React.FC<Props> = ({ navigation }) => {
  const styles = useThemedStyles(createPicksStyles);
  // Side by side, the picks stretch to the pictures' height; stacked or on a phone, they keep their own.
  const { wide: wideLayout, portrait } = useWideLayout();
  const wide = wideLayout && !portrait;
  const picks = useAppStore(s => s.onboardingPicks) ?? DEFAULT_PICKS;
  const setPicks = useAppStore(s => s.setOnboardingPicks);
  useEffect(() => {
    flowResumed('onboarding', 'groups_shown');
  }, []);

  // The footer takes its own height from the column, so the scroll's last cards need at least
  // that much bottom padding to clear it. Measured, not assumed: the buttons wrap on small phones.
  const [footerHeight, setFooterHeight] = useState<number>(0);
  const onFooterLayout = ({ nativeEvent }: { nativeEvent: { layout: { height: number } } }) => {
    setFooterHeight(nativeEvent.layout.height);
  };

  return (
    <AliveScreen
      style={styles.container}
      edges={['top', 'bottom']}
      testID="onboarding-groups"
    >
      <PicksBody
        contentStyle={[
          styles.content,
          wide && styles.contentFill,
          { paddingBottom: footerHeight > 0 ? footerHeight + SPACING.xl : styles.content.paddingBottom },
        ]}
        pictureIds={pickedTopics(picks)}
      >
        <Text style={styles.eyebrow}>BD · Setup</Text>
        <Text style={styles.title}>What do you want to do?</Text>
        <Text style={styles.description}>
          Pick any. Next you choose the details.
        </Text>
        {onboardingGroups(PICKS_PLATFORM).map(g => (
          <PickRow
            key={g.id}
            icon={GROUP_ICONS[g.id] ?? 'circle'}
            title={g.name}
            line={g.does}
            on={picks.groups.includes(g.id)}
            onPress={() =>
              setPicks(toggleGroupPick(picks, g.id, PICKS_PLATFORM))
            }
            testID={`onboarding-group-${g.id}`}
            grow={wide}
          />
        ))}
      </PicksBody>
      <View style={wide ? [styles.footer, styles.footerWide] : styles.footer} onLayout={onFooterLayout}>
        <Button
          title="Skip, I'll set it up"
          variant="ghost"
          onPress={() => finishPicks(navigation, null)}
          testID="onboarding-picks-skip"
        />
        <Button
          title="Continue"
          // The screen's one main action: the emerald wash (hero), not the quiet slab.
          variant="hero"
          disabled={picks.groups.length === 0}
          onPress={() => {
            setPicks(picks);
            navigation.push('OnboardingFeatures');
          }}
          style={wide ? styles.footerMainWide : styles.footerMain}
          testID="onboarding-continue"
        />
      </View>
    </AliveScreen>
  );
};
