/**
 * API keys for provider profiles.
 *
 * A key is a secret, so it lives only in the OS keychain (Android Keystore / iOS Keychain),
 * one entry per profile. The persisted profile record carries `hasApiKey`, never the key.
 */
import * as Keychain from 'react-native-keychain';
import logger from '../../utils/logger';

const KEYCHAIN_SERVICE = 'com.jerry090900.bd.providers';

/** Save (or replace) a profile's key. Throws when the keychain refuses, so the UI can say so. */
export async function storeProviderApiKey(profileId: string, apiKey: string): Promise<void> {
  await Keychain.setGenericPassword(`provider_${profileId}`, apiKey, {
    service: `${KEYCHAIN_SERVICE}.${profileId}`,
    accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED,
  });
  logger.log('[Providers] API key stored for', profileId);
}

/** A profile's key, or null when none is stored (or the keychain cannot be read). */
export async function getProviderApiKey(profileId: string): Promise<string | null> {
  try {
    const credentials = await Keychain.getGenericPassword({
      service: `${KEYCHAIN_SERVICE}.${profileId}`,
    });
    return credentials ? credentials.password : null;
  } catch (error) {
    logger.warn('[Providers] could not read an API key:', error);
    return null;
  }
}

/** Forget a profile's key (when it is removed, or its endpoint changes). */
export async function removeProviderApiKey(profileId: string): Promise<void> {
  try {
    await Keychain.resetGenericPassword({
      service: `${KEYCHAIN_SERVICE}.${profileId}`,
    });
  } catch (error) {
    logger.warn('[Providers] could not remove an API key:', error);
  }
}
