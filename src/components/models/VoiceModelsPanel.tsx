import React, { useCallback, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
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
import { useModelDownloads } from '../../services/modelDownloadService/useModelDownloads';
import { modelDownloadService } from '../../services/modelDownloadService';
import { uniformDownloadId } from '../../services/modelDownloadService/uniformId';
import { VOICE_MODELS } from '../../services/voiceModels';
import { useThemedStyles } from '../../theme';
import type { ThemeColors } from '../../theme';
import { cardSurface } from '../../theme/surface';
import { SPACING, TYPOGRAPHY } from '../../constants';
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
  const downloads = useModelDownloads();
  const [alertState, setAlertState] = useState<AlertState>(initialAlertState);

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
});
