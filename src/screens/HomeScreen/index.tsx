import { videoModelDisplayName } from '../../utils/modelHelpers';
import { useAppStore } from '../../stores/appStore';
import React from 'react';
import { View, Text, Image } from 'react-native';
import Animated from 'react-native-reanimated';
import { TouchableOpacity } from '../../components/Touchable';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Button,
  Card,
  CustomAlert,
  hideAlert,
  ModelSelectorModal,
} from '../../components';
import { AnimatedEntry } from '../../components/AnimatedEntry';
import { AnimatedPressable } from '../../components/AnimatedPressable';
import { ScreenField } from '../../components/LivingField';
import { useAliveScrollRef } from '../../components/AliveProvider';
import { ListGroup } from '../../components/ListGroup';
import { useFocusTrigger } from '../../hooks/useFocusTrigger';
import Icon from 'react-native-vector-icons/Feather';
import { useThemedStyles, useTheme } from '../../theme';
import { createStyles } from './styles';
import { useHomeScreen, HomeScreenNavigationProp } from './hooks/useHomeScreen';
import { RecentConversations } from './components/RecentConversations';
import { LoadingOverlay } from './components/LoadingOverlay';
import { HomePicks } from './components/HomePicks';
import { FeatureShowcase, showcaseFeatures } from './components/FeatureShowcase';
import { ModelsSummaryRow } from '../../components/models/ModelsSummaryRow';
import {
  ModelsManagerSheet,
  ModelRowType,
  type ModelRowLabels,
} from '../../components/models/ModelsManagerSheet';
import { useSearchModelLabel } from '../../hooks/useSearchModelLabel';
import { WhisperPickerSheet } from '../../components/models/WhisperPickerSheet';
import { VoiceModelsSheet } from '../../components/models/VoiceModelsSheet';
import { useWhisperStore } from '../../stores/whisperStore';
import { WHISPER_MODELS } from '../../services';
import { transcriptionModelName } from '../../services/whisperModels';
import { useWithRemoteCatalog } from '../../stores/modelCatalogStore';
import { useTtsPlayerStore } from '../../stores/ttsPlayerStore';
import { voiceDisplayName } from '../../services/kokoroTts';
import { useActiveRemoteModelLabels } from '../../hooks/useActiveRemoteModelLabels';
import { openSupportEmail } from '../../utils/supportEmail';
import { SCROLL_DEPTH_PROPS } from '../../constants/scrollDepth';
import { useWideLayout } from '../../hooks/useWideLayout';

type HomeScreenProps = {
  navigation: HomeScreenNavigationProp;
};

function homeModelLabels(input: {
  text?: string;
  image?: string;
  video?: string;
  voice?: string | null;
  transcription?: string | null;
  localVoice?: string | null;
  localTranscription?: string;
  search?: string;
}): ModelRowLabels {
  return {
    text: input.text ?? '—',
    image: input.image ?? '—',
    video: input.video ?? '—',
    voice: input.voice ?? input.localVoice ?? '—',
    speech: input.transcription ?? input.localTranscription ?? '—',
    search: input.search,
  };
}

export const HomeScreen: React.FC<HomeScreenProps> = ({ navigation }) => {
  const focusTrigger = useFocusTrigger();
  const scrollRef = useAliveScrollRef();
  const { colors } = useTheme();
  const { wide, portrait } = useWideLayout();
  // An upright iPad's columns are tall and narrow: your picks move beside what you can do, so the two
  // columns end near the same line instead of one running on past a blank half.
  const picksBeside = wide && portrait;
  const styles = useThemedStyles(createStyles);

  const {
    pickerType,
    setPickerType,
    loadingState,
    isEjecting,
    alertState,
    setAlertState,
    downloadedModels,
    activeModelId,
    downloadedImageModels,
    activeImageModelId,
    generatedImages,
    generatedVideos,
    conversationCount,
    activeTextModelId,
    activeTextModelName,
    activeImageModel,
    recentConversations,
    // Remote model state
    remoteTextModels,
    activeRemoteTextModelId,
    activeRemoteImageModelId,
    handleSelectTextModel,
    handleUnloadTextModel,
    handleSelectImageModel,
    handleUnloadImageModel,
    // Remote model handlers
    handleEjectAll,
    canStartChat,
    startNewChat,
    continueChat,
    handleDeleteConversation,
  } = useHomeScreen(navigation);

  // ── Collapsed Models control ──────────────────────────────────────────────
  const [modelsManagerOpen, setModelsManagerOpen] = React.useState(false);
  // Action queued by the manager (open a picker, or eject) — run only after the
  // manager sheet has fully closed, so we never present a second modal while
  // this one is mid-dismiss (that wedges iOS's modal system). Run from onClosed.
  const pendingAfterCloseRef = React.useRef<(() => void) | null>(null);
  const [whisperOpen, setWhisperOpen] = React.useState(false);
  const [voiceOpen, setVoiceOpen] = React.useState(false);
  const returnToModelsRef = React.useRef(false);
  const whisperModelId = useWhisperStore(s => s.downloadedModelId);
  // Re-render when the remote catalog renames a speech model.
  useWithRemoteCatalog('transcription', WHISPER_MODELS);
  const whisperPresentCount = useWhisperStore(
    s => s.presentModelIds?.length ?? 0,
  );
  // Same source as the Models sheet's checkmark: the voice the read-aloud player holds.
  const voiceLabel = useTtsPlayerStore(s => voiceDisplayName(s.voice));
  const remoteLabels = useActiveRemoteModelLabels();

  const videoLabel = useAppStore(s => {
    const model = s.downloadedVideoModels.find(m => m.id === s.activeVideoModelId);
    return model ? videoModelDisplayName(model.id, model.name) : undefined;
  });
  const searchLabel = useSearchModelLabel();
  const modelLabels = homeModelLabels({
    search: searchLabel,
    video: remoteLabels.video ?? videoLabel,
    text: activeTextModelId ? activeTextModelName : undefined,
    image: activeImageModel?.name,
    voice: remoteLabels.voice,
    transcription: remoteLabels.transcription,
    localVoice: voiceLabel,
    localTranscription: whisperModelId ? transcriptionModelName(whisperModelId) : undefined,
  });

  // Downloaded-model counts shown in the Models card (replaces the old stats row).
  const modelCounts: Partial<Record<ModelRowType, number>> = {
    video: useAppStore(s => s.downloadedVideoModels.length),
    text: downloadedModels.length,
    image: downloadedImageModels.length,
    speech: whisperPresentCount,
    voice: voiceLabel ? 1 : 0,
  };

  const showcase = showcaseFeatures(
    {
      imagesMade: generatedImages.length,
      hasSpeech: (modelCounts.speech ?? 0) > 0,
    },
    {
      image: () => (downloadedImageModels.length > 0 ? navigation.navigate('Chat', { mode: 'image' }) : presentModelSheet('image')),
      speech: () => presentModelSheet('speech'),
      documents: () => navigation.navigate('Main', { screen: 'ProjectsTab' }),
    },
  );

  // Stash an action and close the manager; the action runs from the manager's
  // onClosed once it has fully dismissed — so opening a picker or the eject
  // confirmation never collides with the manager's own dismissal.
  const closeManagerThen = (action: () => void) => {
    pendingAfterCloseRef.current = action;
    setModelsManagerOpen(false);
  };

  // A picker opened from the Models sheet offers Back to it; one opened straight from Home (a carousel
  // card, a chip) has only Done, so it never shows two ways out (hand test 87).
  const [pickerFromModels, setPickerFromModels] = React.useState(false);
  const presentModelSheet = (type: ModelRowType, fromModels = false) => {
    setPickerFromModels(fromModels);
    if (type === 'text') setPickerType('text');
    else if (type === 'image') setPickerType('image');
    else if (type === 'video') setPickerType('video');
    else if (type === 'speech') setWhisperOpen(true);
    else if (type === 'search') setPickerType('search');
    else setVoiceOpen(true);
  };
  const openModelRow = (type: ModelRowType) => {
    closeManagerThen(() => presentModelSheet(type, true));
  };

  const runPendingAfterClose = () => {
    const action = pendingAfterCloseRef.current;
    pendingAfterCloseRef.current = null;
    action?.();
  };

  const reopenModelsAfterChildClose = () => {
    if (!returnToModelsRef.current) return;
    returnToModelsRef.current = false;
    setModelsManagerOpen(true);
  };
  const closeChildForModels = (close: () => void) => {
    returnToModelsRef.current = true;
    close();
  };

  // The models and, with none chosen, how to get one: first on a phone, at the top of the side column on a wide window.
  const modelsAndSetup = (
    <>
          {/* Collapsed Models summary — tap to open the manager sheet. Both the
              text (1) and image (13) tour steps anchor here now. */}
          <AnimatedEntry index={0} staggerMs={50} trigger={focusTrigger}>
            <ModelsSummaryRow
              labels={modelLabels}
              counts={modelCounts}
              isLoading={loadingState.isLoading}
              onPress={() => setModelsManagerOpen(true)}
              onPressType={presentModelSheet}
            />
          </AnimatedEntry>

          {/* With no model there is nothing to chat with yet: say how to get one. */}
          {activeTextModelId || activeImageModelId || remoteLabels.video || videoLabel ? null : (
            <Card style={styles.setupCard} testID="setup-card">
              <Text style={styles.setupText}>
                {downloadedModels.length > 0 || remoteTextModels.length > 0
                  ? 'Select a text, image, or video model to start'
                  : 'Choose a model here or on your network.'}
              </Text>
              <View style={styles.setupActions}>
                <Button
                  title="Add Remote Server"
                  variant="outline"
                  size="small"
                  onPress={() => navigation.navigate('RemoteServers')}
                  testID="add-server-button"
                />
                <Button
                  title={
                    downloadedModels.length > 0 || remoteTextModels.length > 0
                      ? 'Select Model'
                      : 'Browse Models'
                  }
                  variant="outline"
                  size="small"
                  onPress={() =>
                    downloadedModels.length > 0 || remoteTextModels.length > 0
                      ? setPickerType('text')
                      : navigation.navigate('ModelsTab', { initialTab: 'text' })
                  }
                  testID="browse-models-button"
                />
              </View>
            </Card>
          )}
    </>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View testID="home-screen" style={styles.scrollView}>
        <ScreenField />
        <Animated.ScrollView
          ref={scrollRef}
          {...SCROLL_DEPTH_PROPS}
          style={styles.scrollView}
          contentContainerStyle={styles.content}
        >
          {/* The app's name and mark, its promise, and New chat as the one main action. */}
          <View style={styles.header}>
            <View style={styles.titleRow}>
              {/* The brand mark beside its name, as on desktop's sidebar: the logo was lost in 5bed503e0. */}
              <View style={styles.brand}>
                <Image
                  source={require('../../assets/logo.png')}
                  style={styles.appLogo}
                  resizeMode="contain"
                  accessible={false}
                  testID="home-app-logo"
                />
                <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>BD</Text>
              </View>
              <View style={styles.headerActions}>
                {/* What it does for you: every feature, and an Ask box.
                    Order: info, notifications. */}
                <TouchableOpacity
                  onPress={() => navigation.navigate('Guide')}
                  style={styles.crownButton}
                  accessibilityRole="button"
                  accessibilityLabel="What it does for you"
                  testID="home-guide-button"
                >
                  <Icon name="info" size={18} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>
            </View>
            {/* Two rows (hand check 2026-11-06: one row cut the name to "BD…"): the name with
                its icons above, the promise with the one main action below. */}
            <View style={styles.promiseRow}>
              {/* The brand's promise, word for word (brand_tone_voice: never "nothing leaves your device"). Balanced
                  breaks keep a last word from sitting alone on Android. */}
              <Text style={styles.subtitle} textBreakStrategy="balanced">
                Your chats and files never leave your device.
              </Text>
              {/* The first chat model on its way counts: its chat opens now and answers when it arrives. */}
              {canStartChat ? (
                <Button
                  title="New chat"
                  variant="hero"
                  size="small"
                  icon={<Icon name="plus" size={16} color={colors.primary} />}
                  onPress={startNewChat}
                  style={styles.newChatButton}
                  testID="new-chat-button"
                />
              ) : null}
            </View>
          </View>

          {/* Wide (iPad, DeX): two columns that fill the window, what you do on the left and your places on
              the right, never a phone column with blank bands beside it. A phone keeps the one stack. */}
          <View style={wide ? styles.wideColumns : styles.stack}>
          <View style={wide ? styles.wideMain : styles.stack}>
          {/* What you can do always leads Home (Mac, 2026-11-18). Still while a sheet covers Home:
              nothing moves where you cannot see it (hand test 89). */}
          <FeatureShowcase
            features={showcase}
            active={pickerType === null && !modelsManagerOpen && !whisperOpen && !voiceOpen}
          />

          {/* What you picked in onboarding comes next, one tap from each. */}
          {picksBeside ? null : <HomePicks />}

          {wide ? null : modelsAndSetup}

          {/* Recent Conversations */}
          {recentConversations.length > 0 && (
            <AnimatedEntry index={2} staggerMs={50} trigger={focusTrigger}>
              <RecentConversations
                conversations={recentConversations}
                totalCount={conversationCount}
                focusTrigger={focusTrigger}
                onContinueChat={continueChat}
                onDeleteConversation={handleDeleteConversation}
                onSeeAll={() => navigation.navigate('ChatsTab')}
              />
            </AnimatedEntry>
          )}

          </View>
          <View style={wide ? styles.wideSide : styles.stack}>
          {wide ? modelsAndSetup : null}
          {/* After your recent work: Clipboard, Sync, Gallery, Notes and feedback in one surface with
              hairlines (desktop's one surface), not a stack of boxes. */}
          <AnimatedEntry index={5} staggerMs={50} trigger={focusTrigger}>
            <ListGroup style={styles.linksGroup}>
              <AnimatedPressable
                style={styles.galleryCard}
                onPress={() => navigation.navigate('Gallery')}
                hapticType="selection"
                testID="home-gallery-card"
                accessibilityRole="button"
                accessibilityLabel={`Gallery, ${generatedImages.length} images, ${generatedVideos.length} videos`}
              >
                <Icon name="grid" size={18} color={colors.textSecondary} />
                <View style={styles.galleryCardInfo}>
                  <Text style={styles.galleryCardTitle}>Gallery</Text>
                  <Text style={styles.galleryCardMeta}>
                    {generatedImages.length} images · {generatedVideos.length}{' '}
                    videos
                  </Text>
                </View>
                <Icon name="chevron-right" size={16} color={colors.textMuted} />
              </AnimatedPressable>
              {/* A row like its neighbours, not a row with a button in it (design philosophy: rhythm). */}
              <AnimatedPressable
                style={styles.galleryCard}
                onPress={() =>
                  openSupportEmail({
                    subject: '[Idea] BD Mobile',
                    body: 'Hi,\n\nI would like to see this in BD Mobile:\n\n',
                  })
                }
                hapticType="selection"
                testID="home-support-email"
                accessibilityRole="button"
                accessibilityLabel="What should we build next? Write to us."
              >
                <Icon name="message-square" size={18} color={colors.textSecondary} />
                <View style={styles.galleryCardInfo}>
                  <Text style={styles.galleryCardTitle}>What should we build next?</Text>
                  <Text style={styles.galleryCardMeta} numberOfLines={1}>Tell us, and it may be in the next update.</Text>
                </View>
                <Icon name="mail" size={16} color={colors.textMuted} />
              </AnimatedPressable>
            </ListGroup>
          </AnimatedEntry>

          {picksBeside ? <HomePicks /> : null}
          </View>
          </View>


          {/* Model Stats row removed — the per-type counts now live in the Models
              card above, and the chat count sits next to "See all". */}
        </Animated.ScrollView>
      </View>

      <ModelSelectorModal
        visible={pickerType !== null}
        initialTab={pickerType ?? 'text'}
        onClose={() => setPickerType(null)}
        onClosed={reopenModelsAfterChildClose}
        onBackToModels={pickerFromModels ? () => closeChildForModels(() => setPickerType(null)) : undefined}
        onSelectModel={handleSelectTextModel}
        onUnloadModel={handleUnloadTextModel}
        onSelectImageModel={handleSelectImageModel}
        onUnloadImageModel={handleUnloadImageModel}
        isLoading={loadingState.isLoading}
        onSelectionComplete={() => setPickerType(null)}
        onBrowseModels={tab => {
          setPickerType(null);
          navigation.navigate('ModelsTab', { initialTab: tab === 'search' ? 'embedding' : tab });
        }}
        onAddServer={() => navigation.navigate('RemoteServers')}
      />

      {/* Collapsed Models control: manager sheet + per-type pickers */}
      <ModelsManagerSheet
        visible={modelsManagerOpen}
        onClose={() => setModelsManagerOpen(false)}
        onClosed={runPendingAfterClose}
        labels={modelLabels}
        remote={{
          text: !!activeRemoteTextModelId,
          image: !!activeRemoteImageModelId,
          voice: !!remoteLabels.voice,
          speech: !!remoteLabels.transcription,
        }}
        loadingState={loadingState}
        isEjecting={isEjecting}
        hasActiveModel={
          !!(
            activeModelId ||
            activeImageModelId ||
            activeRemoteTextModelId ||
            activeRemoteImageModelId
          )
        }
        onOpenRow={openModelRow}
        onEject={() => closeManagerThen(handleEjectAll)}
      />
      <WhisperPickerSheet
        visible={whisperOpen}
        onClose={() => setWhisperOpen(false)}
        onClosed={reopenModelsAfterChildClose}
        onBackToModels={pickerFromModels ? () => closeChildForModels(() => setWhisperOpen(false)) : undefined}
      />
      <VoiceModelsSheet
        visible={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        onClosed={reopenModelsAfterChildClose}
        onBackToModels={pickerFromModels ? () => closeChildForModels(() => setVoiceOpen(false)) : undefined}
      />

      {/* Full-screen model-loading overlay (animated progress + rotating tips). */}
      <LoadingOverlay loadingState={loadingState} />

      {/* Custom Alert Modal */}
      <CustomAlert
        visible={alertState.visible}
        title={alertState.title}
        message={alertState.message}
        buttons={alertState.buttons}
        onClose={() => setAlertState(hideAlert())}
      />
    </SafeAreaView>
  );
};
