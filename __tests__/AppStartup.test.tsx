/**
 * Root startup smoke test: the real entry (index.js) runs end to end.
 *
 * This is the guard for the launch crash that shows "BD has not been registered": if the name the
 * JS entry registers (app.json) ever drifts from the name MainActivity launches, or if any
 * top-level import of the entry throws, this fails in Jest before an APK is built. The second
 * test mounts the App the entry registered, so provider initialization crashes fail here too.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { AppRegistry } from 'react-native';
import { installNativeBoundary, requireRTL } from './harness/nativeBoundary';

jest.mock('react-native-bootsplash', () => ({ hide: jest.fn(async () => {}) }), { virtual: true });

const ROOT = path.join(__dirname, '..');

/** The component name MainActivity launches, read from the Kotlin source itself. */
function mainComponentName(): string | null {
  const source = fs.readFileSync(
    path.join(ROOT, 'android/app/src/main/java/com/jerry090900/bd/MainActivity.kt'),
    'utf8',
  );
  return /getMainComponentName\(\)\s*:\s*String\s*=\s*"([^"]+)"/.exec(source)?.[1] ?? null;
}

describe('root startup', () => {
  jest.setTimeout(60_000);

  it('registers the component MainActivity launches, from the real entry', () => {
    require('../index');
    const appName = require('../app.json').name as string;
    // The exact launch crash: MainActivity runs "BD" while the bundle registered something else.
    expect(appName).toBe(mainComponentName());
    expect(AppRegistry.getAppKeys()).toContain(appName);
  });

  it('mounts the App the entry registered', async () => {
    installNativeBoundary({ fs: true });
    require('../index');
    const appName = require('../app.json').name as string;
    expect(AppRegistry.getAppKeys()).toContain(appName);

    // The entry's provider is `() => App`; App itself is what mounts below.
    const App = require('../App').default;
    expect(App).toBeTruthy();

    const rtl = requireRTL();
    const view = rtl.render(React.createElement(App));
    // The first frame is the app's own tree, not an error screen.
    expect(view.toJSON()).toBeTruthy();
    view.unmount();
  });
});
