import { useCallback } from 'react';
import {
  createNavigationContainerRef,
  type NavigationContainerRef,
} from '@react-navigation/native';
import type { RootStackParamList } from './types';

/**
 * The app's one navigation handle. Screens and services that cannot use the hook use
 * this ref to reach the navigator.
 */
export const appNavigationRef =
  createNavigationContainerRef<RootStackParamList>();

export type AppNavigationRef = NavigationContainerRef<RootStackParamList>;

/**
 * Kept as the NavigationContainer onReady handler. There is no paid tier in this build,
 * so there is never a purchase route to open; the callback does nothing.
 */
export function useProExpiryRedirect(): () => void {
  return useCallback(() => {}, []);
}
