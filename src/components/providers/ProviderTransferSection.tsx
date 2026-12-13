/**
 * Settings → Providers → Move to another phone: export the endpoint presets as a QR code or
 * JSON, and import them back. API keys travel only when the person explicitly turns that on.
 */
import React, { Suspense, useState } from 'react';
import { Clipboard, Text, TextInput, View } from 'react-native';
import { Switch } from '../Touchable';
import { Button } from '../Button';
import { useTheme } from '../../theme';
import { useProviderStore } from '../../services/providers/providerStore';
import {
  decodeProviderConfig,
  encodeProviderConfig,
  toQrPayload,
} from '../../services/providers/qrConfigCodec';

// Loaded only when the QR code is shown: react-native-svg stays out of the app's boot.
const ProviderQrCode = React.lazy(() =>
  import('./ProviderQrCode').then(module => ({ default: module.ProviderQrCode })),
);

interface TransferStatus {
  text: string;
  error?: boolean;
}

export const ProviderTransferSection: React.FC<{ styles: Record<string, any> }> = ({ styles }) => {
  const { colors } = useTheme();
  const exportBundle = useProviderStore(state => state.exportBundle);
  const importBundle = useProviderStore(state => state.importBundle);
  const [includeRoutes, setIncludeRoutes] = useState(true);
  const [includeSecrets, setIncludeSecrets] = useState(false);
  const [qrPayload, setQrPayload] = useState<string | null>(null);
  const [importText, setImportText] = useState('');
  const [status, setStatus] = useState<TransferStatus | null>(null);

  const build = () => exportBundle({ includeRoutes, includeSecrets });

  const showQr = async () => {
    setStatus(null);
    try {
      setQrPayload(toQrPayload(await build()));
    } catch (error) {
      setQrPayload(null);
      setStatus({ text: error instanceof Error ? error.message : 'Could not build the QR code.', error: true });
    }
  };

  const copyJson = async () => {
    setStatus(null);
    try {
      Clipboard.setString(encodeProviderConfig(await build()));
      setStatus({ text: 'Configuration JSON copied.' });
    } catch (error) {
      setStatus({ text: error instanceof Error ? error.message : 'Could not copy.', error: true });
    }
  };

  const importConfig = async () => {
    setStatus(null);
    try {
      const result = await importBundle(decodeProviderConfig(importText));
      setStatus({
        text: `Imported: ${result.added} added, ${result.updated} updated, ${result.routed} capability choices.`,
      });
      setImportText('');
    } catch (error) {
      setStatus({ text: error instanceof Error ? error.message : 'Could not import.', error: true });
    }
  };

  return (
    <View style={styles.section} testID="provider-transfer">
      <Text style={styles.sectionTitle}>Move to another phone</Text>
      <Text style={styles.sectionHint}>
        Save your endpoints as a QR code or JSON and set them up on another device in one scan or paste.
      </Text>

      <View style={styles.row}>
        <View style={styles.rowText}>
          <Text style={styles.rowTitle}>Include capability choices</Text>
          <Text style={styles.rowHint}>Which provider serves chat, voice, and the rest.</Text>
        </View>
        <Switch value={includeRoutes} onValueChange={setIncludeRoutes} testID="provider-export-routes" />
      </View>
      <View style={styles.row}>
        <View style={styles.rowText}>
          <Text style={styles.rowTitle}>Include API keys</Text>
          <Text style={styles.rowHint}>Off by default. On, the QR or JSON contains your keys.</Text>
        </View>
        <Switch value={includeSecrets} onValueChange={setIncludeSecrets} testID="provider-export-secrets" />
      </View>
      {includeSecrets && (
        <Text style={styles.secretWarning}>
          The keys are in the code you share. Only show it to a device you trust.
        </Text>
      )}

      <View style={styles.actionsRow}>
        <Button title="Show QR" size="small" variant="secondary" onPress={showQr} testID="provider-show-qr" />
        <Button title="Copy JSON" size="small" variant="secondary" onPress={copyJson} testID="provider-copy-json" />
      </View>
      {qrPayload ? (
        <View style={styles.qrBox} testID="provider-qr">
          <Suspense fallback={<Text style={styles.status}>Building the QR code…</Text>}>
            <ProviderQrCode value={qrPayload} />
          </Suspense>
        </View>
      ) : null}

      <Text style={styles.label}>Import</Text>
      <TextInput
        testID="provider-import-text"
        style={[styles.input, styles.importInput]}
        value={importText}
        onChangeText={setImportText}
        placeholder="Paste the JSON or QR payload"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        multiline
      />
      <View style={styles.actionsRow}>
        <Button
          title="Import configuration"
          size="small"
          onPress={importConfig}
          disabled={!importText.trim()}
          testID="provider-import"
        />
      </View>
      {status ? (
        <Text style={status.error ? styles.error : styles.status} testID="provider-transfer-status">
          {status.text}
        </Text>
      ) : null}
    </View>
  );
};
