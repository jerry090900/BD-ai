import { AppSwitch } from '../components/AppSwitch';
import React, { useEffect, useState } from 'react';
import { View, Text, Alert } from 'react-native';
import { useWideLayout } from '../hooks/useWideLayout';
import { ScrollView } from '../components/ScrollView';
import { TouchableOpacity } from '../components/Touchable';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import {
  useNavigation,
  CommonActions,
  CompositeNavigationProp,
} from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { createStyles } from './SettingsScreen.styles';
import { SettingsAppearanceRow } from './SettingsAppearanceRow';
import { activeLocale, t } from '@offgrid/i18n';
import { SettingsCommunitySections } from './SettingsCommunitySections';
import { SettingsAnalyticsSection } from './SettingsAnalyticsSection';
import { SettingsFeatureSwitchesSection } from './SettingsFeatureSwitchesSection';
import { AnimatedEntry } from '../components/AnimatedEntry';
import { AnimatedListItem } from '../components/AnimatedListItem';
import { DebugLogsScreen } from '../components/DebugLogsScreen';
import { useFocusTrigger } from '../hooks/useFocusTrigger';
import { useTheme, useThemedStyles } from '../theme';
import RNFS from 'react-native-fs';
import { useAppStore, useRemoteServerStore } from '../stores';
import { hardwareService } from '../services';
import { RootStackParamList, MainTabParamList } from '../navigation/types';
import { useHasRegisteredScreen } from '../navigation/screenRegistry';
import { appBuildLabel, appVersion } from '../utils/appVersion';
import { ScreenHeader } from '../components/ScreenHeader';
import { openSupportEmail } from '../utils/supportEmail';
import { SCROLL_DEPTH_PROPS } from '../constants/scrollDepth';
import { ScreenField } from '../components/LivingField';

type NavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'SettingsTab'>,
  NativeStackNavigationProp<RootStackParamList>
>;

/** Developer-only: load the demo fixture and report what it added. Never throws. */
async function loadDemoData(): Promise<void> {
  try {
    const { seedDemoData } = require('../services/demoSeed');
    const { buildVoiceAttachment } = require('../components/ChatInput/voiceNoteSend');
    const result = await seedDemoData({ buildVoiceAttachment });
    const missing = result.warnings.length ? `\n\n${result.warnings.join('\n\n')}` : '';
    Alert.alert(
      result.warnings.length ? 'Demo loaded with missing documents' : 'Demo ready',
      `${result.chats} chats and ${result.documents} documents added. Existing matching demo records were kept.${missing}`,
    );
  } catch (error) {
    Alert.alert('Demo not loaded', error instanceof Error ? error.message : String(error));
  }
}

export const SettingsScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const focusTrigger = useFocusTrigger();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { wide } = useWideLayout();
  const hasSync = useHasRegisteredScreen('Sync');
  const setOnboardingComplete = useAppStore(s => s.setOnboardingComplete);
  const themeMode = useAppStore(s => s.themeMode);
  const setThemeMode = useAppStore(s => s.setThemeMode);
  const completeChecklistStep = useAppStore(s => s.completeChecklistStep);
  const showSyncStatusBar = useAppStore(s => s.showSyncStatusBar);
  const setShowSyncStatusBar = useAppStore(s => s.setShowSyncStatusBar);
  const [showDebugLogs, setShowDebugLogs] = useState(false);
  const [isSeedingDemo, setIsSeedingDemo] = useState(false);
  const deviceInfo = useAppStore(s => s.deviceInfo);

  useEffect(() => {
    completeChecklistStep('exploredSettings');
  }, [completeChecklistStep]);

  const handleSendFeedback = async () => {
    const { downloadedModels, activeModelId } = useAppStore.getState();
    const { activeServerId } = useRemoteServerStore.getState();

    const fsInfo = await RNFS.getFSInfo();

    const ramGB = hardwareService.getTotalMemoryGB().toFixed(1);
    const tier = hardwareService.getDeviceTier();
    const freeGB = (fsInfo.freeSpace / (1024 * 1024 * 1024)).toFixed(1);
    const activeModel = downloadedModels.find(m => m.id === activeModelId);
    const modelLine = activeModel ? activeModel.fileName : 'None';
    const remoteServer = activeServerId ? 'Yes' : 'No';
    const deviceLine = deviceInfo
      ? `Device: ${deviceInfo.deviceModel} (${deviceInfo.systemName} ${deviceInfo.systemVersion})`
      : 'Device: Unknown';

    const subject = `[Feedback] BD v${appVersion()}`;
    const body =
      `Hi,\n\n[Describe your feedback or issue here]\n\n` +
        `---\n` +
        `App: ${appBuildLabel()}\n` +
        `${deviceLine}\n` +
        `RAM: ${ramGB} GB · Tier: ${tier}\n` +
        `Model: ${modelLine}\n` +
        `Free storage: ${freeGB} GB\n` +
        `Remote server: ${remoteServer}`;
    await openSupportEmail({ subject, body });
  };

  const handleSeedDemo = async () => {
    if (!__DEV__ || isSeedingDemo) return;
    setIsSeedingDemo(true);
    await loadDemoData();
    setIsSeedingDemo(false);
  };

  const handleResetOnboarding = () => {
    setOnboardingComplete(false);
    // Navigate to root stack and reset to Onboarding
    // getParent() reaches the RootStack from inside the Tab navigator
    navigation.getParent()?.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'Onboarding' }],
      }),
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* The living field behind the tab, resting while the tab is hidden. */}
      <ScreenField />
      <ScreenHeader title="Settings" variant="tab" />
      <ScrollView
        {...SCROLL_DEPTH_PROPS}
        style={styles.scrollView}
        contentContainerStyle={styles.content}
      >
        {/* Wide (iPad, DeX): two columns that fill the window, the main settings on the left, the
            rest on the right; a phone keeps the one list. */}
        <View style={wide ? styles.wideColumns : undefined}>
        <View style={wide ? styles.wideColumn : undefined}>
        {/* Navigation Items. Appearance is the first row of the same list, not a card of its own
            (hand test 43: its own 68 pt card, label out of line with the rows). */}
          <View style={styles.navSection}>
            <SettingsAppearanceRow
              focusTrigger={focusTrigger}
              styles={styles}
              colors={colors}
              themeMode={themeMode}
              onSelect={setThemeMode}
            />
            {[
              {
                icon: 'globe',
                title: 'Language',
                // The language in use, in its own name: "Deutsch".
                desc: activeLocale().name,
                screen: 'Language' as const,
                testID: 'open-language',
              },
              {
                icon: 'star',
                title: 'What you use',
                desc: t('What leads Home and model setup'),
                screen: 'WhatYouUse' as const,
                testID: 'open-what-you-use',
              },
              {
                icon: 'sliders',
                title: 'Model settings',
                desc: t('Instructions, replies, and speed'),
                screen: 'ModelSettings' as const,
                testID: 'open-model-settings',
              },
              {
                // Its own page (Back returns here), showing the same picker as Models → Search.
                icon: 'search',
                title: 'Document search',
                // What it does for you; the model's name is one tap in, on its own screen.
                desc: t('How chats find the right part of a file'),
                screen: 'SearchModel' as const,
                testID: 'open-search-model',
              },
              {
                icon: 'wifi',
                title: 'Remote servers',
                desc: t('Your computer, Ollama or LM Studio'),
                screen: 'RemoteServers' as const,
              },
              {
                icon: 'layers',
                title: 'Providers',
                desc: t('Which backend runs chat, voice and speech'),
                screen: 'Providers' as const,
                testID: 'open-providers',
              },
              ...(hasSync
                ? [
                    {
                      icon: 'refresh-cw',
                      title: 'Sync',
                      desc: t('Chats and files on all your devices'),
                      screen: 'Sync' as const,
                      testID: 'open-sync-settings',
                    },
                  ]
                : []),
              //  { icon: 'search', title: 'Web Search', desc: 'Configure search API key for reliable results', screen: 'WebSearchSettings' as const },
              {
                icon: 'lock',
                title: 'Security',
                desc: t('Passphrase and app lock'),
                screen: 'SecuritySettings' as const,
              },
              {
                icon: 'smartphone',
                title: 'Device information',
                desc: t('Hardware and compatibility'),
                screen: 'DeviceInfo' as const,
              },
              {
                icon: 'hard-drive',
                title: 'Storage',
                desc: t('Models and data usage'),
                screen: 'StorageSettings' as const,
              },
              {
                icon: 'cpu',
                title: 'Engine updates',
                desc: t('What runs your models'),
                screen: 'EngineUpdates' as const,
                testID: 'open-engine-updates',
              },
            ].map((item, index) => (
              <AnimatedListItem
                key={item.screen}
                index={index + 1}
                staggerMs={40}
                trigger={focusTrigger}
                style={styles.navItem}
                onPress={() => {
                  // Document search has one home, the Models tab's Documents; a second screen here
                  // copied it (hand test 84).
                  if (item.screen === 'SearchModel') navigation.navigate('ModelsTab', { initialTab: 'embedding' });
                  else navigation.navigate(item.screen);
                }}
                testID={'testID' in item ? item.testID : undefined}
                // Said in words. A grouped row builds its label from its children, and on iOS an icon
                // child gives its glyph ("\uf193, Security", hand test 40) whatever label it carries.
                accessibilityRole="button"
                accessibilityLabel={`${item.title}. ${item.desc}`}
              >
                <View style={styles.navItemIcon}>
                  <Icon
                    name={item.icon}
                    size={16}
                    color={colors.textSecondary}
                  />
                </View>
                <View style={styles.navItemContent}>
                  <Text style={styles.navItemTitle}>{item.title}</Text>
                  {/* One line, so every row in the list keeps one height (design philosophy: rhythm). */}
                  <Text style={styles.navItemDesc} numberOfLines={1}>{item.desc}</Text>
                </View>
                <Icon name="chevron-right" size={16} color={colors.textMuted} />
              </AnimatedListItem>
            ))}
          </View>

        </View>
        <View style={wide ? styles.wideColumn : undefined}>
        {/* Features a person can turn off: Vault and Scribe. */}
        <SettingsFeatureSwitchesSection focusTrigger={focusTrigger} styles={styles} colors={colors} />

        <SettingsCommunitySections
          focusTrigger={focusTrigger}
          styles={styles}
          colors={colors}
          onSendFeedback={handleSendFeedback}
        />


        {/* Analytics: opt-in consent, what is shared, Report a problem */}
        <SettingsAnalyticsSection
          focusTrigger={focusTrigger}
          styles={styles}
          colors={colors}
          onWhatWeShare={() => navigation.navigate('AnalyticsInfo')}
        />

        {/* About */}
        <AnimatedEntry index={9} staggerMs={40} trigger={focusTrigger}>
          <View style={styles.navSection}>
            <TouchableOpacity
              style={[styles.navItem, styles.navItemLast]}
              onPress={() => navigation.navigate('About')}
              accessibilityRole="button"
              accessibilityLabel="About"
            >
              <View style={styles.navItemIcon}>
                <Icon name="info" size={16} color={colors.textSecondary} />
              </View>
              <View style={styles.navItemContent}>
                <Text style={styles.navItemTitle}>About</Text>
                <Text style={styles.navItemDesc}>
                  Version {appVersion()}
                </Text>
              </View>
              <Icon name="chevron-right" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        </AnimatedEntry>

        {/* Dev-only tooling — stripped from release builds */}
        {__DEV__ && (
          <AnimatedEntry index={11} staggerMs={40} trigger={focusTrigger}>
            <View style={styles.devButtonGroup}>
              <View style={styles.devButton}>
                <Text style={styles.devButtonText}>Show sync status bar</Text>
                <AppSwitch
                  accessibilityLabel="Show sync status bar"
                  value={showSyncStatusBar}
                  onValueChange={setShowSyncStatusBar}
                />
              </View>
              <TouchableOpacity
                style={styles.devButton}
                onPress={handleSeedDemo}
                disabled={isSeedingDemo}
                accessibilityRole="button"
                accessibilityLabel={
                  isSeedingDemo ? 'Loading demo data' : 'Load demo data'
                }
                accessibilityState={{
                  disabled: isSeedingDemo,
                  busy: isSeedingDemo,
                }}
                testID="seed-demo-data"
              >
                <Icon name="database" size={14} color={colors.textMuted} />
                <Text style={styles.devButtonText}>
                  {isSeedingDemo ? 'Loading demo data...' : 'Load demo data'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.devButton}
                onPress={handleResetOnboarding}
              >
                <Icon name="rotate-ccw" size={14} color={colors.textMuted} />
                <Text style={styles.devButtonText}>Reset onboarding</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.devButton}
                onPress={() => setShowDebugLogs(true)}
              >
                <Icon name="terminal" size={14} color={colors.textMuted} />
                <Text style={styles.devButtonText}>Debug logs</Text>
              </TouchableOpacity>
            </View>
          </AnimatedEntry>
        )}

        </View>
        </View>
        {__DEV__ && (
          <DebugLogsScreen
            visible={showDebugLogs}
            onClose={() => setShowDebugLogs(false)}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
};
