import { useCallback } from 'react';
import { Alert } from 'react-native';

/**
 * The app no longer has a paid tier. A few older surfaces still ask for "Pro" when a
 * capability is not present in this build; this answers them in place instead of opening
 * a checkout page that no longer exists.
 */
export function useGetPro(): (medium: string) => void {
  return useCallback((_medium: string) => {
    Alert.alert(
      'Not available',
      'This capability is not part of this build.',
      [{ text: 'OK' }],
    );
  }, []);
}
