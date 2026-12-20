/**
 * Settings → Providers: which backend serves each capability, the endpoints you configured,
 * and a QR / JSON way to carry them to another phone.
 *
 * Every capability starts on the phone. A remote endpoint is only used when it answers; the
 * router falls back to the on-device engine otherwise, so this screen also shows that check.
 */
import React, { useMemo, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ScreenHeader } from '../components/ScreenHeader';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScrollView } from '../components/ScrollView';
import { TouchableOpacity } from '../components/Touchable';
import { Button } from '../components/Button';
import { ProviderRow } from '../components/providers/ProviderRow';
import { ProviderTransferSection } from '../components/providers/ProviderTransferSection';
import { useTheme, useThemedStyles } from '../theme';
import type { RootStackParamList } from '../navigation/types';
import {
  LOCAL_PROVIDER_FOR,
  presetForEndpoint,
  useProviderStore,
} from '../services/providers/providerStore';
import { resolveAllCapabilities } from '../services/providers/capabilityRouter';
import {
  CAPABILITY_NAMES,
  CAPABILITY_PROVIDER_KINDS,
  type CapabilityName,
  type ProviderProfile,
} from '../services/providers/types';
import { createStyles } from './ProvidersScreen.styles';

type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'Providers'>;

const CAPABILITY_LABELS: Record<CapabilityName, string> = {
  chat: 'Chat',
  reasoning: 'Reasoning',
  vision: 'Vision',
  tts: 'Voice (TTS)',
  stt: 'Speech to text',
};

export const ProvidersScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const profiles = useProviderStore(state => state.profiles);
  const routes = useProviderStore(state => state.routes);
  const setRoute = useProviderStore(state => state.setRoute);
  const addProfile = useProviderStore(state => state.addProfile);
  const removeProfile = useProviderStore(state => state.removeProfile);

  const [picking, setPicking] = useState<CapabilityName | null>(null);
  const [routeNote, setRouteNote] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', baseUrl: '', modelId: '', apiKey: '' });
  const [formError, setFormError] = useState<string | null>(null);

  const byId = useMemo(() => new Map(profiles.map(profile => [profile.id, profile])), [profiles]);

  const nameFor = (capability: CapabilityName): string => {
    const assignment = routes[capability];
    const profile = byId.get(assignment.providerId);
    if (!profile) return byId.get(LOCAL_PROVIDER_FOR[capability])?.name ?? 'On-device';
    return assignment.modelId ? `${profile.name} · ${assignment.modelId}` : profile.name;
  };

  const checkRoutes = async () => {
    setRouteNote('Checking…');
    const resolved = await resolveAllCapabilities();
    const fellBack = Object.values(resolved).filter(route => route.fellBack);
    setRouteNote(
      fellBack.length === 0
        ? 'Every remote endpoint answers; the rest run on the phone.'
        : fellBack
            .map(route => `${CAPABILITY_LABELS[route.capability]} fell back to the phone: ${route.reason ?? 'no answer'}`)
            .join('\n'),
    );
  };

  const remove = async (profile: ProviderProfile) => {
    await removeProfile(profile.id);
    setRouteNote(`Removed ${profile.name}.`);
  };

  const submit = async () => {
    setFormError(null);
    if (!form.name.trim()) {
      setFormError('Give the provider a name.');
      return;
    }
    if (!/^https?:\/\//i.test(form.baseUrl.trim())) {
      setFormError('The address must start with http:// or https://.');
      return;
    }
    try {
      await addProfile({
        name: form.name,
        baseUrl: form.baseUrl,
        preset: presetForEndpoint(form.baseUrl),
        modelId: form.modelId,
        apiKey: form.apiKey || undefined,
      });
      setForm({ name: '', baseUrl: '', modelId: '', apiKey: '' });
      setAdding(false);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'The provider could not be saved.');
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top']} testID="providers-screen">
      <ScreenHeader title="Providers" onBack={() => navigation.goBack()} />
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.section} testID="capability-routes">
          <Text style={styles.sectionTitle}>Where each job runs</Text>
          <Text style={styles.sectionHint}>
            Everything starts on this phone. A remote endpoint is used only while it answers;
            otherwise the on-device engine takes over.
          </Text>
          {CAPABILITY_NAMES.map(capability => (
            <View key={capability}>
              <TouchableOpacity
                style={styles.capabilityRow}
                accessibilityRole="button"
                accessibilityLabel={`${CAPABILITY_LABELS[capability]}: ${nameFor(capability)}`}
                onPress={() => setPicking(current => (current === capability ? null : capability))}
                testID={`capability-${capability}`}
              >
                <Text style={styles.capabilityName} numberOfLines={1}>{CAPABILITY_LABELS[capability]}</Text>
                <View style={styles.capabilityTrigger}>
                  <Text style={styles.capabilityValue} numberOfLines={1} ellipsizeMode="tail">
                    {nameFor(capability)}
                  </Text>
                  <Icon name="chevron-down" size={14} color={colors.textMuted} />
                </View>
              </TouchableOpacity>
              {picking === capability && (
                <View style={styles.pickList} testID={`capability-picker-${capability}`}>
                  {profiles
                    .filter(profile => CAPABILITY_PROVIDER_KINDS[capability].includes(profile.kind))
                    .map(profile => {
                    const active = routes[capability].providerId === profile.id;
                    return (
                      <TouchableOpacity
                        key={profile.id}
                        style={[styles.pickRow, active && styles.pickRowActive]}
                        onPress={() => {
                          setRoute(capability, { providerId: profile.id, modelId: profile.modelId ?? '' });
                          setPicking(null);
                        }}
                        testID={`capability-${capability}-${profile.id}`}
                      >
                        <Text style={styles.pickText}>
                          {profile.name}
                          {profile.isLocal ? ' · on this phone' : profile.baseUrl ? ` · ${profile.baseUrl}` : ''}
                        </Text>
                        {active && <Icon name="check" size={14} color={colors.primary} />}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>
          ))}
          <View style={styles.actionsRow}>
            <Button title="Check routes" size="small" variant="secondary" onPress={checkRoutes} testID="provider-check-routes" />
          </View>
          {routeNote ? (
            <Text style={styles.status} testID="provider-route-note">{routeNote}</Text>
          ) : null}
        </View>

        <View style={styles.section} testID="provider-list">
          <Text style={styles.sectionTitle}>Providers</Text>
          <Text style={styles.sectionHint}>
            The phone's engines, plus any OpenAI-compatible endpoint: Ollama, LM Studio,
            OpenRouter, your computer, or your own hosted address.
          </Text>
          {profiles.map(profile => (
            <ProviderRow key={profile.id} profile={profile} styles={styles} onRemove={remove} />
          ))}

          {adding ? (
            <View style={styles.formBody} testID="provider-add-form">
              <Text style={styles.label}>Name</Text>
              <TextInput
                style={styles.input}
                value={form.name}
                onChangeText={name => setForm(value => ({ ...value, name }))}
                placeholder="Ollama on my PC"
                placeholderTextColor={colors.textMuted}
                testID="provider-form-name"
              />
              <Text style={styles.label}>Base URL</Text>
              <TextInput
                style={styles.input}
                value={form.baseUrl}
                onChangeText={baseUrl => setForm(value => ({ ...value, baseUrl }))}
                placeholder="http://192.168.1.50:11434"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                testID="provider-form-url"
              />
              <Text style={styles.label}>Model (optional)</Text>
              <TextInput
                style={styles.input}
                value={form.modelId}
                onChangeText={modelId => setForm(value => ({ ...value, modelId }))}
                placeholder="qwen3:8b"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                testID="provider-form-model"
              />
              <Text style={styles.label}>API key (optional, stored securely)</Text>
              <TextInput
                style={styles.input}
                value={form.apiKey}
                onChangeText={apiKey => setForm(value => ({ ...value, apiKey }))}
                placeholder="sk-…"
                placeholderTextColor={colors.textMuted}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                testID="provider-form-key"
              />
              {formError ? <Text style={styles.error}>{formError}</Text> : null}
              <View style={styles.actionsRow}>
                <Button title="Save provider" size="small" onPress={submit} testID="provider-form-save" />
                <Button title="Cancel" size="small" variant="ghost" onPress={() => setAdding(false)} />
              </View>
            </View>
          ) : (
            <View style={styles.actionsRow}>
              <Button title="Add provider" size="small" onPress={() => setAdding(true)} testID="provider-add" />
            </View>
          )}
        </View>

        <ProviderTransferSection styles={styles} />
      </ScrollView>
    </SafeAreaView>
  );
};
