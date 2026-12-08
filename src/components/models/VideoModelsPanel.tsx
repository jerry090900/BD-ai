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
import { useAppStore } from '../../stores';
import { useModelDownloads } from '../../services/modelDownloadService/useModelDownloads';
import { modelDownloadService } from '../../services/modelDownloadService';
import { uniformDownloadId } from '../../services/modelDownloadService/uniformId';
import { hardwareService } from '../../services/hardware';
import { videoPacksForPhone } from '../../services/phoneVideoPacks';
import { useThemedStyles } from '../../theme';
import type { ThemeColors } from '../../theme';
import { cardSurface } from '../../theme/surface';
import { SPACING, TYPOGRAPHY } from '../../constants';
import { formatBytes } from '../../utils/formatBytes';
import logger from '../../utils/logger';
import { createStyles } from '../../screens/ModelsScreen/styles';

/**
 * Video model packs for this phone: what it can download, its size, its download and its delete.
 *
 * Video is a Pro feature; this build has no video engine, so the tab still lists and downloads the
 * packs (they stay on the phone, and the Download Manager owns their progress) and says plainly that
 * making clips needs the full app. Everything here goes through the same download service as every
 * other model type, so there is one progress bar, one Cancel and one Retry in the product.
 */
export const VideoModelsPanel: React.FC = () => {
  const styles = useThemedStyles(createStyles);
  const panelStyles = useThemedStyles(createPanelStyles);
  const downloads = useModelDownloads();
  const installed = useAppStore(state => state.downloadedVideoModels);
  const activeVideoModelId = useAppStore(state => state.activeVideoModelId);
  const setActiveVideoModelId = useAppStore(state => state.setActiveVideoModelId);
  const [alertState, setAlertState] = useState<AlertState>(initialAlertState);
  // Re-read when the device reading lands, so the list is never worked out for the fallback memory.
  const deviceRam = useAppStore(state => state.deviceInfo?.totalMemory);
  const packs = useMemo(
    () => videoPacksForPhone(hardwareService.getTotalMemoryGB()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deviceRam],
  );

  const start = useCallback((id: string) => {
    const pack = packs.find(candidate => candidate.id === id);
    if (!pack) return;
    modelDownloadService
      .start({ modelType: 'video', model: pack })
      .catch(error => logger.error('[Video] download failed:', error));
  }, [packs]);

  const remove = useCallback((id: string) => {
    modelDownloadService
      .remove(uniformDownloadId('video', id))
      .catch(error => logger.error('[Video] remove failed:', error));
  }, []);

  const confirmRemove = useCallback((id: string, name: string) => {
    setAlertState(
      showAlert('Remove video model?', `${name} will be deleted from this phone. You can download it again later.`, [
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
    <ScrollView contentContainerStyle={styles.listContent} testID="video-models-panel">
      <View style={panelStyles.introCard}>
        <Text style={panelStyles.intro}>
          Short clips made on the phone itself. Each pack downloads once and stays available offline.
          Making clips needs the full video engine, which this build does not include.
        </Text>
      </View>

      {packs.length === 0 ? (
        <View style={panelStyles.introCard} testID="video-models-empty">
          <Text style={panelStyles.intro}>
            This phone does not have the memory a video pack needs. Free space or a phone with more
            memory can run one; a paired computer can make clips at full size.
          </Text>
        </View>
      ) : (
        <ModelGrid>
          {packs.map(pack => {
            const id = uniformDownloadId('video', pack.id);
            const download = downloads.find(candidate => candidate.id === id);
            const isInstalled = installed.some(model => model.id === pack.id);
            const sizeBytes = pack.files.reduce(
              (total: number, file: { sizeBytes?: number }) => total + (file.sizeBytes ?? 0),
              0,
            );
            const downloading = download?.status === 'downloading';
            const queued = download?.status === 'queued';
            const failed = download?.status === 'error';
            return (
              <ModelCard
                key={pack.id}
                compact
                style={GROUPED_CARD_ROW}
                testID={`video-model-card-${pack.id}`}
                model={{
                  id: pack.id,
                  name: pack.name,
                  author: pack.org ?? 'Video',
                  description: pack.description,
                }}
                downloadSizeBytes={isInstalled ? undefined : sizeBytes}
                facts={[
                  formatBytes(sizeBytes),
                  pack.videoModes?.includes('image-to-video') ? 'Text or photo' : 'Text to video',
                ]}
                isDownloaded={isInstalled}
                isActive={isInstalled && activeVideoModelId === pack.id}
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
                          .cancel(id)
                          .catch(error => logger.error('[Video] cancel failed:', error));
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
                            .retry(id)
                            .catch(error => logger.error('[Video] retry failed:', error));
                        },
                        onRemove: () => confirmRemove(pack.id, pack.name),
                      }
                    : undefined
                }
                onDelete={
                  isInstalled ? () => confirmRemove(pack.id, pack.name) : undefined
                }
                onSelect={
                  isInstalled
                    ? () => setActiveVideoModelId(pack.id)
                    : () => start(pack.id)
                }
                onDownload={() => start(pack.id)}
              />
            );
          })}
        </ModelGrid>
      )}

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
