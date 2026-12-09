/**
 * Onboarding step 2: which ones? The features of each picked group, a section per group. Only
 * what is picked gets set up; a Pro pick offers Pro here.
 */
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { SPACING } from '../../constants';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  DEFAULT_PICKS,
  onboardingGroups,
  partsFor,
  togglePartPick,
} from '@offgrid/features';
import { AliveScreen } from '../../components/AliveScreen';
import { Button } from '../../components/Button';
import { ScreenHeader } from '../../components/ScreenHeader';
import { useThemedStyles } from '../../theme';
import { useAppStore } from '../../stores/appStore';
import { flowResumed } from '../../services/analytics/analytics';
import type { RootStackParamList } from '../../navigation/types';
import { PICKS_PLATFORM } from '../../services/onboardingPicks';
import { PART_ICONS, PickRow } from './PickRow';
import { createPicksStyles } from './styles';
import { finishPicks } from './finish';
import { PicksBody } from './PicksBody';
import { useWideLayout } from '../../hooks/useWideLayout';
import { pickedTopics } from '../../services/onboardingPicks';

type Props = {
  navigation: NativeStackNavigationProp<
    RootStackParamList,
    'OnboardingFeatures'
  >;
};

export const OnboardingFeaturesScreen: React.FC<Props> = ({ navigation }) => {
  const styles = useThemedStyles(createPicksStyles);
  const { wide } = useWideLayout();
  const picks = useAppStore(s => s.onboardingPicks) ?? DEFAULT_PICKS;
  const setPicks = useAppStore(s => s.setOnboardingPicks);
  useEffect(() => {
    flowResumed('onboarding', 'features_shown');
  }, []);
  const groups = onboardingGroups(PICKS_PLATFORM).filter(g =>
    picks.groups.includes(g.id),
  );

  // Footer height state - updated when footer layout changes
  const [footerHeight, setFooterHeight] = useState<number>(0);
  const onFooterLayout = ({ nativeEvent }: { nativeEvent: { layout: { height: number } } }) => {
    setFooterHeight(nativeEvent.layout.height);
  };

  return (
    <AliveScreen
      style={styles.container}
      edges={['top', 'bottom']}
      testID="onboarding-features"
    >
      <ScreenHeader title="The details" onBack={() => navigation.goBack()} />
      <PicksBody
        contentStyle={[
          styles.content,
          { paddingBottom: footerHeight > 0 ? footerHeight + SPACING.xl : styles.content.paddingBottom },
        ]}
        pictureIds={pickedTopics(picks)}
      >
        <Text style={styles.title}>Which ones?</Text>
        <Text style={styles.description}>
          We only set up what you pick. Add more any time.
        </Text>
        {groups.map(g => (
          <View key={g.id} style={styles.group}>
            <Text style={styles.section}>{g.name}</Text>
            {partsFor([g.id], PICKS_PLATFORM).map(p => (
              <PickRow
                key={p.id}
                icon={PART_ICONS[p.id] ?? 'circle'}
                title={p.name}
                line={p.does}
                note={
                  p.platforms[PICKS_PLATFORM] === 'large'
                    ? 'Needs a phone with lots of memory.'
                    : undefined
                }
                on={picks.parts.includes(p.id)}
                onPress={() => setPicks(togglePartPick(picks, p.id))}
                testID={`onboarding-part-${p.id}`}
              />
            ))}
          </View>
        ))}
      </PicksBody>
      <View style={wide ? [styles.footer, styles.footerWide] : styles.footer} onLayout={onFooterLayout}>
        <Button
          title="Skip, I'll set it up"
          variant="ghost"
          onPress={() => finishPicks(navigation, null)}
          testID="onboarding-skip"
        />
        <Button
          title="Show me how it works"
          // The screen's one main action: the emerald wash (hero), not the quiet slab.
          variant="hero"
          disabled={picks.parts.length === 0}
          onPress={() => navigation.push('OnboardingGuide')}
          style={wide ? styles.footerMainWide : styles.footerMain}
          testID="onboarding-continue"
        />
      </View>
    </AliveScreen>
  );
};
