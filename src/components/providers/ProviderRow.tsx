/**
 * One provider in Settings → Providers: its endpoint, and the two checks that matter there -
 * is it reachable, and which models does it offer.
 */
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { TouchableOpacity } from '../Touchable';
import { useTheme } from '../../theme';
import { useProviderStore } from '../../services/providers/providerStore';
import type { ProviderProfile } from '../../services/providers/types';

interface ProviderRowProps {
  profile: ProviderProfile;
  styles: Record<string, any>;
  onRemove: (profile: ProviderProfile) => void;
}

export const ProviderRow: React.FC<ProviderRowProps> = ({ profile, styles, onRemove }) => {
  const { colors } = useTheme();
  const checkHealth = useProviderStore(state => state.checkHealth);
  const refreshModels = useProviderStore(state => state.refreshModels);
  const [status, setStatus] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<'test' | 'models' | null>(null);

  const test = async () => {
    setBusy('test');
    setFailed(false);
    try {
      const health = await checkHealth(profile.id);
      setFailed(!health.ok);
      const count = health.models?.length ? ` · ${health.models.length} models` : '';
      setStatus(
        health.ok
          ? `Reachable in ${health.latencyMs} ms${count}`
          : health.error ?? 'Not reachable.',
      );
    } catch (error) {
      setFailed(true);
      setStatus(error instanceof Error ? error.message : 'The check failed.');
    } finally {
      setBusy(null);
    }
  };

  const models = async () => {
    setBusy('models');
    setFailed(false);
    try {
      const list = await refreshModels(profile.id);
      setStatus(list.length ? `${list.length} models: ${list.slice(0, 4).join(', ')}${list.length > 4 ? '…' : ''}` : 'The server listed no models.');
    } catch (error) {
      setFailed(true);
      setStatus(error instanceof Error ? error.message : 'Could not list models.');
    } finally {
      setBusy(null);
    }
  };

  const hint = profile.isLocal
    ? 'Runs on this phone'
    : [profile.baseUrl, profile.modelId].filter(Boolean).join(' · ');

  return (
    <View style={styles.row} testID={`provider-row-${profile.id}`}>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{profile.name}</Text>
        {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
        {profile.hasApiKey ? <Text style={styles.rowHint}>API key stored securely</Text> : null}
        {status ? (
          <Text style={failed ? styles.error : styles.status} testID={`provider-status-${profile.id}`}>
            {status}
          </Text>
        ) : null}
      </View>
      {!profile.isLocal && (
        <View style={styles.rowActions}>
          <TouchableOpacity
            testID={`provider-test-${profile.id}`}
            accessibilityRole="button"
            accessibilityLabel={`Test ${profile.name}`}
            disabled={busy !== null}
            onPress={test}
          >
            <Icon name={busy === 'test' ? 'loader' : 'wifi'} size={16} color={colors.textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity
            testID={`provider-models-${profile.id}`}
            accessibilityRole="button"
            accessibilityLabel={`List models of ${profile.name}`}
            disabled={busy !== null}
            onPress={models}
          >
            <Icon name={busy === 'models' ? 'loader' : 'list'} size={16} color={colors.textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity
            testID={`provider-remove-${profile.id}`}
            accessibilityRole="button"
            accessibilityLabel={`Remove ${profile.name}`}
            onPress={() => onRemove(profile)}
          >
            <Icon name="trash-2" size={16} color={colors.error} />
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
};
