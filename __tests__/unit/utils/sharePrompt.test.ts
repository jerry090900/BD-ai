import { Linking, Platform } from 'react-native';
import {
  maybeScheduleSharePrompt,
  noteTurnNotGood,
  resetSharePromptSession,
  subscribeSharePrompt,
  emitSharePrompt,
  rateOnStore,
} from '../../../src/utils/sharePrompt';
import { getInstallerPackageName } from 'react-native-device-info';

describe('maybeScheduleSharePrompt - the rating ask is removed', () => {
  it('never emits a prompt, however many good turns there are', () => {
    jest.useFakeTimers();
    try {
      resetSharePromptSession();
      const emits: string[] = [];
      const unsubscribe = subscribeSharePrompt(variant => emits.push(variant));
      for (let i = 0; i < 20; i += 1) maybeScheduleSharePrompt({ variant: 'text', hasEngaged: false, delayMs: 0 });
      noteTurnNotGood();
      for (let i = 0; i < 20; i += 1) maybeScheduleSharePrompt({ variant: 'image', hasEngaged: false, delayMs: 0 });
      jest.runOnlyPendingTimers();
      expect(emits).toEqual([]);
      unsubscribe();
    } finally {
      jest.useRealTimers();
    }
  });
});

const PLAY_APP = 'market://details?id=com.jerry090900.bd';
const PLAY_WEB = 'https://play.google.com/store/apps/details?id=com.jerry090900.bd';
const APP_STORE = 'https://apps.apple.com/app/id6759299882?action=write-review';
const GALAXY_APP = 'samsungapps://ProductDetail/com.jerry090900.bd';

describe('rateOnStore - the store that installed the app', () => {
  const openURL = Linking.openURL as jest.Mock;
  const installer = getInstallerPackageName as jest.Mock;
  const originalPlatform = Platform.OS;
  const setOS = (os: string) => Object.defineProperty(Platform, 'OS', { configurable: true, value: os });

  beforeEach(() => {
    openURL.mockReset().mockResolvedValue(undefined);
    installer.mockReset().mockResolvedValue('com.android.vending');
  });

  afterAll(() => setOS(originalPlatform));

  it('opens the App Store review page on iOS', async () => {
    setOS('ios');
    await rateOnStore();
    expect(openURL.mock.calls).toEqual([[APP_STORE]]);
  });

  it('opens the Play app for a Play install', async () => {
    setOS('android');
    await rateOnStore();
    expect(openURL.mock.calls).toEqual([[PLAY_APP]]);
  });

  it('opens the Play web page when no app takes the Play link', async () => {
    setOS('android');
    openURL.mockImplementation(async (url: string) => {
      if (url === PLAY_APP) throw new Error('No Activity found');
    });
    await rateOnStore();
    expect(openURL.mock.calls).toEqual([[PLAY_APP], [PLAY_WEB]]);
  });

  it('opens the Galaxy Store for a Galaxy Store install, never Play', async () => {
    setOS('android');
    installer.mockResolvedValue('com.sec.android.app.samsungapps');
    await rateOnStore();
    expect(openURL.mock.calls).toEqual([[GALAXY_APP]]);
  });
});

describe('sharePrompt pub/sub', () => {
  it('notifies listeners when emitSharePrompt is called', () => {
    const listener = jest.fn();
    subscribeSharePrompt(listener);
    emitSharePrompt('text');
    expect(listener).toHaveBeenCalledWith('text');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('unsubscribes correctly', () => {
    const listener = jest.fn();
    const unsub = subscribeSharePrompt(listener);
    unsub();
    emitSharePrompt('image');
    expect(listener).not.toHaveBeenCalled();
  });

  it('supports multiple listeners', () => {
    const listener1 = jest.fn();
    const listener2 = jest.fn();
    subscribeSharePrompt(listener1);
    subscribeSharePrompt(listener2);
    emitSharePrompt('image');
    expect(listener1).toHaveBeenCalledWith('image');
    expect(listener2).toHaveBeenCalledWith('image');
  });
});
