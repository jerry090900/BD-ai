import React, { useEffect } from 'react';
import { ActivityIndicator, Image, Linking, StyleSheet, Text, View } from 'react-native';
import { ScrollView } from '../components/ScrollView';
import { AliveScreen } from '../components/AliveScreen';
import { ScreenHeader } from '../components/ScreenHeader';
import { cardSurface } from '../theme/surface';
import { useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Feather';
import { useTheme, useThemedStyles } from '../theme';
import type { ThemeColors, ThemeShadows } from '../theme';
import { FONTS, RADIUS, SPACING, TYPOGRAPHY } from '../constants';
import { AnimatedListItem } from '../components/AnimatedListItem';
import { TouchableOpacity } from '../components/Touchable';
import { useFocusTrigger } from '../hooks/useFocusTrigger';
import { GITHUB_URL } from '../utils/sharePrompt';
import { appVersion } from '../utils/appVersion';
import { useUpdateStore } from '../stores/updateStore';

export const AboutScreen: React.FC = () => {
  const navigation = useNavigation();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const focusTrigger = useFocusTrigger();
  const { checking, lastResult, check, skipThisVersion, loadCached } = useUpdateStore();

  // Show what the last check found before this screen was opened.
  useEffect(() => {
    loadCached();
  }, [loadCached]);

  const updateDesc = (): string => {
    if (checking) return 'Checking…';
    if (lastResult?.hasUpdate) return `Version ${lastResult.latestVersion} is available`;
    if (lastResult?.isOffline) return 'No connection — try again later';
    if (lastResult?.isCooldownActive) return 'Checked recently';
    if (lastResult) return 'You are up to date';
    return 'Check for new versions';
  };

  return (
    <AliveScreen style={styles.container} edges={['top', 'bottom']}>
      <ScreenHeader title="About" onBack={() => navigation.goBack()} />

      <ScrollView contentContainerStyle={styles.content}>
        {/* App identity */}
        <View style={styles.heroSection}>
          <Image source={require('../assets/logo.png')} style={staticStyles.appIcon} />
          <Text style={styles.appName}>BD</Text>
          <Text style={styles.version}>Version {appVersion()}</Text>
          <Text style={styles.description}>
            Local AI that runs entirely on your phone. Your chats and files never leave your device.
          </Text>
        </View>

        {/* Open Source row */}
        <View style={styles.navSection}>
          <AnimatedListItem
            index={0}
            staggerMs={40}
            trigger={focusTrigger}
            style={styles.navItem}
            onPress={() => Linking.openURL(GITHUB_URL)}
          >
            <View style={styles.navItemIcon}>
              <Icon name="github" size={16} color={colors.textSecondary} />
            </View>
            <View style={styles.navItemContent}>
              <Text style={styles.navItemTitle}>Open source</Text>
              <Text style={styles.navItemDesc}>View the source on GitHub</Text>
            </View>
            <Icon name="external-link" size={14} color={colors.textMuted} />
          </AnimatedListItem>
        </View>

        {/* Check for updates */}
        <View style={styles.navSection}>
          <AnimatedListItem
            index={1}
            staggerMs={40}
            trigger={focusTrigger}
            style={[styles.navItem, styles.navItemLast]}
            onPress={() => check(true)}
            disabled={checking}
          >
            <View style={styles.navItemIcon}>
              {checking ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Icon name="refresh-cw" size={16} color={colors.textSecondary} />
              )}
            </View>
            <View style={styles.navItemContent}>
              <Text style={styles.navItemTitle}>Check for updates</Text>
              <Text style={styles.navItemDesc}>{updateDesc()}</Text>
            </View>
            {lastResult?.hasUpdate && !checking ? (
              <View style={styles.updateBadge}>
                <Text style={styles.updateBadgeText}>New</Text>
              </View>
            ) : (
              !checking && <Icon name="chevron-right" size={16} color={colors.textMuted} />
            )}
          </AnimatedListItem>
        </View>

        {/* What's New: the release notes of the update the check found */}
        {lastResult?.hasUpdate && lastResult.releaseNotes ? (
          <View style={styles.releaseNotesContainer}>
            <Text style={styles.releaseNotesTitle}>What's new in {lastResult.latestVersion}</Text>
            <ScrollView style={styles.releaseNotesScroll} contentContainerStyle={styles.releaseNotesContent}>
              <Text style={styles.releaseNotesText}>{lastResult.releaseNotes}</Text>
            </ScrollView>
            <View style={styles.releaseNotesActions}>
              <TouchableOpacity style={styles.releaseNotesButton} onPress={() => skipThisVersion()}>
                <Text style={styles.releaseNotesButtonText}>Not now</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.releaseNotesButton, styles.releaseNotesButtonPrimary]}
                onPress={() => {
                  if (lastResult.releaseInfo) Linking.openURL(lastResult.releaseInfo.htmlUrl);
                }}
              >
                <Text style={styles.releaseNotesButtonTextPrimary}>View on GitHub</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </ScrollView>
    </AliveScreen>
  );
};

const staticStyles = StyleSheet.create({
  appIcon: { width: 72, height: 72, borderRadius: 16, marginBottom: SPACING.md },
});

const createStyles = (colors: ThemeColors, _shadows: ThemeShadows) => ({
  container: { flex: 1, backgroundColor: colors.background },
  content: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xxl,
  },
  heroSection: {
    alignItems: 'center' as const,
    paddingVertical: SPACING.xxl,
    marginBottom: SPACING.xl,
  },
  appName: {
    ...TYPOGRAPHY.h1,
    color: colors.text,
    marginBottom: SPACING.xs,
  },
  version: {
    ...TYPOGRAPHY.meta,
    color: colors.textMuted,
    marginBottom: SPACING.md,
  },
  description: {
    ...TYPOGRAPHY.body,
    color: colors.textSecondary,
    textAlign: 'center' as const,
    lineHeight: 22,
    paddingHorizontal: SPACING.md,
  },
  // One surface with hairlines (theme/surface), like every list.
  navSection: {
    ...cardSurface(colors),
    marginBottom: SPACING.lg,
    overflow: 'hidden' as const,
  },
  navItem: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    padding: SPACING.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderLight,
  },
  navItemLast: { borderBottomWidth: 0 },
  navItemIcon: {
    width: 28,
    height: 28,
    borderRadius: 6,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    marginRight: SPACING.md,
  },
  navItemContent: { flex: 1 },
  navItemTitle: { ...TYPOGRAPHY.body, color: colors.text },
  navItemDesc: { ...TYPOGRAPHY.bodySmall, color: colors.textMuted, marginTop: 2 },
  updateBadge: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    backgroundColor: colors.primary,
  },
  updateBadgeText: {
    ...TYPOGRAPHY.meta,
    fontFamily: FONTS.mono,
    fontSize: 10,
    color: colors.onPrimary,
  },
  releaseNotesContainer: {
    ...cardSurface(colors),
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    overflow: 'hidden' as const,
  },
  releaseNotesTitle: {
    ...TYPOGRAPHY.h3,
    color: colors.text,
    marginBottom: SPACING.md,
  },
  releaseNotesScroll: { maxHeight: 300 },
  releaseNotesContent: {
    paddingHorizontal: SPACING.xs,
    paddingBottom: SPACING.md,
  },
  releaseNotesText: {
    ...TYPOGRAPHY.body,
    color: colors.textSecondary,
    lineHeight: 22,
  },
  releaseNotesActions: {
    flexDirection: 'row' as const,
    justifyContent: 'flex-end' as const,
    gap: SPACING.sm,
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderLight,
  },
  releaseNotesButton: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  releaseNotesButtonText: {
    ...TYPOGRAPHY.body,
    color: colors.text,
  },
  releaseNotesButtonPrimary: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  releaseNotesButtonTextPrimary: {
    color: colors.onPrimary,
  },
});
