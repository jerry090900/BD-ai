import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { ScrollView } from '../../components/ScrollView';
import { ModelCard } from '../../components';
import { ModelGrid } from '../../components/ModelGrid';
import { GROUPED_CARD_ROW } from '../../components/ListGroup';
import {
  CustomAlert,
  hideAlert,
  initialAlertState,
  showAlert,
  type AlertState,
} from '../../components/CustomAlert';
import { TouchableOpacity, Switch } from '../../components/Touchable';
import { useModelDownloads } from '../../services/modelDownloadService/useModelDownloads';
import { modelDownloadService } from '../../services/modelDownloadService';
import { uniformDownloadId } from '../../services/modelDownloadService/uniformId';
import { VOICE_MODELS, downloadedVoiceModels } from '../../services/voiceModels';
import { readAloudVoiceOptions } from '../../services/kokoroTts';
import { TTS_CONTROLLER_STYLES } from '../../services/ttsPreferences';
import { useTtsPlayerStore } from '../../stores/ttsPlayerStore';
import { useTheme, useThemedStyles } from '../../theme';
import type { ThemeColors } from '../../theme';
import { cardSurface } from '../../theme/surface';
import { RADIUS, SPACING, TYPOGRAPHY } from '../../constants';
import logger from '../../utils/logger';
import { createStyles } from '../../screens/ModelsScreen/styles';

/**
 * Voice (text-to-speech) models for this phone: one card per language, its download and its delete.
 *
 * Speaking replies is a Pro feature; this build has no voice engine, so the tab still lists and
 * downloads the voices (the Download Manager owns their progress) and says plainly that speaking
 * needs the full app rather than presenting an engine that is not there.
 */
export const VoiceModelsPanel: React.FC<{ showRemoteModels?: boolean }> = () => {
  const styles = useThemedStyles(createStyles);
  const panelStyles = useThemedStyles(createPanelStyles);
  const { colors } = useTheme();
  const downloads = useModelDownloads();
  const [alertState, setAlertState] = useState<AlertState>(initialAlertState);
  const [downloaded, setDownloaded] = useState<Record<string, { id: string }>>({});
  const voice = useTtsPlayerStore(state => state.voice);
  const wordHighlight = useTtsPlayerStore(state => state.wordHighlight);
  const highlightColor = useTtsPlayerStore(state => state.highlightColor);
  const setVoice = useTtsPlayerStore(state => state.setVoice);
  const setWordHighlight = useTtsPlayerStore(state => state.setWordHighlight);
  const controllerStyle = useTtsPlayerStore(state => state.controllerStyle);
  const setControllerStyle = useTtsPlayerStore(state => state.setControllerStyle);

  // Which registry voices are already on the phone (the companion voices always list).
  useEffect(() => {
    let current = true;
    downloadedVoiceModels()
      .then(records => {
        if (current) setDownloaded(records);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [downloads]);

  const voiceOptions = useMemo(
    () => readAloudVoiceOptions(Object.keys(downloaded)),
    [downloaded],
  );

  const byId = useMemo(
    () => new Map(downloads.filter(download => download.modelType === 'tts').map(download => [download.id, download])),
    [downloads],
  );

  const start = useCallback((id: string) => {
    modelDownloadService
      .start({ modelType: 'tts', modelId: id })
      .catch(error => logger.error('[Voice] download failed:', error));
  }, []);

  const remove = useCallback((id: string) => {
    modelDownloadService
      .remove(uniformDownloadId('tts', id))
      .catch(error => logger.error('[Voice] remove failed:', error));
  }, []);

  const confirmRemove = useCallback((id: string, name: string) => {
    setAlertState(
      showAlert('Remove voice?', `${name} will be deleted from this phone. You can download it again later.`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            setAlertState(hideAlert());
            remove(id);
          },
        },
      ]),
    );
  }, [remove]);

  return (
    <ScrollView contentContainerStyle={styles.listContent} testID="voice-models-panel">
      <View style={panelStyles.introCard}>
        <Text style={panelStyles.intro}>
          Voices that read text aloud on the phone itself, by language. Each downloads once and stays
          available offline. Speaking replies needs the full voice engine, which this build does not
          include.
        </Text>
      </View>

      {/* Read aloud: which voice speaks, and whether the spoken word is highlighted. */}
      <View style={panelStyles.settingsCard} testID="read-aloud-settings">
        <Text style={panelStyles.settingsTitle}>Read aloud</Text>
        <Text style={panelStyles.settingsDesc}>The voice BD uses when it reads a reply aloud.</Text>
        {voiceOptions.map(option => (
          <TouchableOpacity
            key={option.id}
            testID={`read-aloud-voice-${option.id}`}
            accessibilityRole="button"
            accessibilityState={{ selected: voice === option.id }}
            accessibilityLabel={`${option.name}, ${option.hint}`}
            style={panelStyles.voiceRow}
            onPress={() => setVoice(option.id)}
          >
            <View style={panelStyles.voiceInfo}>
              <Text style={panelStyles.voiceName}>{option.name}</Text>
              <Text style={panelStyles.voiceHint}>{option.hint}</Text>
            </View>
            {voice === option.id && <Icon name="check" size={16} color={colors.primary} />}
          </TouchableOpacity>
        ))}

        <View style={panelStyles.toggleRow}>
          <View style={panelStyles.voiceInfo}>
            <Text style={panelStyles.voiceName}>Highlight spoken word</Text>
            <Text style={panelStyles.voiceHint}>Highlight the word being read inside the message.</Text>
          </View>
          <Switch
            testID="spoken-word-highlight-toggle"
            value={wordHighlight}
            onValueChange={value => setWordHighlight(value)}
          />
        </View>

        {wordHighlight && (
          <View style={panelStyles.swatchRow} testID="spoken-word-color-swatches">
            {[null, '#E0567B', '#7B5CE0', '#2FA6A0', '#D9822B'].map(color => {
              const selected = highlightColor === color;
              return (
                <TouchableOpacity
                  key={color ?? 'match-ui'}
                  testID={`spoken-word-color-${color ?? 'match-ui'}`}
                  accessibilityRole="button"
                  accessibilityLabel={color ? `Highlight color ${color}` : 'Match the UI color'}
                  accessibilityState={{ selected }}
                  onPress={() => setWordHighlight(true, color)}
                  style={[
                    panelStyles.swatch,
                    { backgroundColor: color ?? colors.primary },
                    selected && panelStyles.swatchSelected,
                  ]}
                />
              );
            })}
            <Text style={panelStyles.swatchLabel}>
              {highlightColor ? highlightColor : 'Match UI color'}
            </Text>
          </View>
        )}

        <View style={panelStyles.toggleRow}>
          <View style={panelStyles.voiceInfo}>
            <Text style={panelStyles.voiceName}>Controller style</Text>
            <Text style={panelStyles.voiceHint}>Where the read-aloud controls appear in a chat.</Text>
          </View>
        </View>
        <View style={panelStyles.styleRow} testID="tts-controller-style-options">
          {TTS_CONTROLLER_STYLES.map(option => {
            const selected = controllerStyle === option.id;
            return (
              <TouchableOpacity
                key={option.id}
                testID={`tts-controller-style-${option.id}`}
                accessibilityRole="radio"
                accessibilityLabel={option.label}
                accessibilityState={{ selected }}
                onPress={() => setControllerStyle(option.id)}
                style={[panelStyles.styleChip, selected && panelStyles.styleChipSelected]}
              >
                <Text style={[panelStyles.styleChipLabel, selected && panelStyles.styleChipLabelSelected]}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <ModelGrid>
        {VOICE_MODELS.map(model => {
          const download = byId.get(uniformDownloadId('tts', model.id));
          const isDownloaded = download?.status === 'completed';
          const downloading = download?.status === 'downloading';
          const queued = download?.status === 'queued';
          const failed = download?.status === 'error';
          return (
            <ModelCard
              key={model.id}
              compact
              style={GROUPED_CARD_ROW}
              testID={`voice-model-card-${model.id}`}
              model={{
                id: model.id,
                name: model.name,
                author: 'Kokoro',
                description: model.description,
              }}
              facts={[model.language]}
              isDownloaded={isDownloaded}
              isDownloading={downloading}
              isQueued={queued}
              downloadProgress={download?.progress ?? 0}
              downloadBytes={
                download && download.sizeBytes > 0
                  ? {
                      downloaded: download.bytesDownloaded,
                      total: download.sizeBytes,
                      bytesPerSecond: download.bytesPerSecond,
                    }
                  : undefined
              }
              onCancel={
                downloading || queued
                  ? () => {
                      modelDownloadService
                        .cancel(uniformDownloadId('tts', model.id))
                        .catch(error => logger.error('[Voice] cancel failed:', error));
                    }
                  : undefined
              }
              failedState={
                failed
                  ? {
                      errorMessage: download?.error ?? 'The download stopped.',
                      bytesDownloaded: download?.bytesDownloaded ?? 0,
                      totalBytes: download?.sizeBytes ?? 0,
                      onRetry: () => {
                        modelDownloadService
                          .retry(uniformDownloadId('tts', model.id))
                          .catch(error => logger.error('[Voice] retry failed:', error));
                      },
                      onRemove: () => confirmRemove(model.id, model.name),
                    }
                  : undefined
              }
              onDelete={isDownloaded ? () => confirmRemove(model.id, model.name) : undefined}
              onDownload={() => start(model.id)}
            />
          );
        })}
      </ModelGrid>

      <CustomAlert
        visible={alertState.visible}
        title={alertState.title}
        message={alertState.message}
        buttons={alertState.buttons}
        onClose={() => setAlertState(hideAlert())}
      />
    </ScrollView>
  );
};

const createPanelStyles = (colors: ThemeColors) => ({
  // On the glass, not on the dots: a paragraph outside a card reads through the lattice.
  introCard: {
    ...cardSurface(colors),
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  intro: {
    ...TYPOGRAPHY.bodySmall,
    color: colors.textSecondary,
  },
  // Read-aloud settings: voice rows, the highlight switch and its color swatches.
  settingsCard: {
    ...cardSurface(colors),
    padding: SPACING.md,
    marginBottom: SPACING.md,
    gap: SPACING.xs,
  },
  settingsTitle: {
    ...TYPOGRAPHY.body,
    color: colors.text,
  },
  settingsDesc: {
    ...TYPOGRAPHY.bodySmall,
    color: colors.textSecondary,
    marginBottom: SPACING.xs,
  },
  voiceRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    paddingVertical: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderLight,
  },
  toggleRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    paddingTop: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderLight,
  },
  voiceInfo: { flex: 1 },
  voiceName: { ...TYPOGRAPHY.body, color: colors.text },
  voiceHint: { ...TYPOGRAPHY.bodySmall, color: colors.textMuted, marginTop: 2 },
  swatchRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: SPACING.sm,
    paddingTop: SPACING.sm,
  },
  swatch: {
    width: 26,
    height: 26,
    borderRadius: RADIUS.full,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatchSelected: {
    borderColor: colors.text,
  },
  swatchLabel: {
    ...TYPOGRAPHY.bodySmall,
    color: colors.textMuted,
    marginLeft: SPACING.xs,
  },
  // Controller-style picker: four chips that wrap on a narrow phone.
  styleRow: {
    flexDirection: 'row' as const,
    flexWrap: 'wrap' as const,
    gap: SPACING.xs,
    paddingTop: SPACING.sm,
  },
  styleChip: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  styleChipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  styleChipLabel: {
    ...TYPOGRAPHY.bodySmall,
    color: colors.textSecondary,
  },
  styleChipLabelSelected: {
    color: colors.text,
  },
});
