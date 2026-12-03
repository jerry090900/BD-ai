import { useCallback } from 'react';
import { useAppNavigate } from '../navigation/useAppNavigate';
import { useGetPro } from './useGetPro';

/**
 * Single navigation gate for the Sync control center. Sync is a normal part of this
 * build now, so the control center opens directly when its screens are mounted.
 */
export function useOpenSync(): {
  isSyncUnlocked: boolean;
  openSync: () => void;
  openSyncNotifications: () => void;
} {
  const navigate = useAppNavigate();
  const getPro = useGetPro();
  const openSync = useCallback(() => {
    try {
      navigate('Sync');
    } catch {
      getPro('sync');
    }
  }, [navigate, getPro]);
  const openSyncNotifications = useCallback(() => {
    try {
      navigate('Notifications');
    } catch {
      getPro('sync-notifications');
    }
  }, [navigate, getPro]);

  return { isSyncUnlocked: true, openSync, openSyncNotifications };
}
