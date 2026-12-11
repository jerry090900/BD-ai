const path = require('node:path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

// This checkout is STANDALONE: it has no sibling `../shared` monorepo. Every @offgrid/*
// package is implemented inside `stubs/offgrid/` and resolved here by absolute path, so
// the JS graph never depends on a checkout outside the repository. Subpaths (documents,
// adapters, the Notes webview, the JSX runtimes and the translated catalogs) are mapped
// explicitly rather than enabling `unstable_enablePackageExports` globally, which would
// change resolution for every dependency.
const stubsRoot = path.resolve(__dirname, 'stubs/offgrid');
const stub = (...parts) => path.resolve(stubsRoot, ...parts);

// The JSX runtime stands in for React's for this app's own code, so text children and
// readable props can be swapped per language. In English it hands React the same props.
// Library code under node_modules keeps React's runtime.
const i18nJsxRuntimes = {
  'react/jsx-runtime': stub('i18n/jsx-runtime.js'),
  'react/jsx-dev-runtime': stub('i18n/jsx-dev-runtime.js'),
};
// In front of it, the app's own runtime (src/i18n/jsxRuntime.js): "this device" instead
// of "this phone" on a wide window. Its own `react/jsx-runtime` is the i18n one above.
const appJsxRuntimes = {
  'react/jsx-runtime': path.resolve(__dirname, 'src/i18n/jsxRuntime.js'),
  'react/jsx-dev-runtime': path.resolve(__dirname, 'src/i18n/jsxDevRuntime.js'),
};
const appRuntimeFiles = new Set(Object.values(appJsxRuntimes));
// The stubs i18n directory must NOT go through the i18n runtime (its own jsx-runtime.js
// does `require('react/jsx-runtime')`). Exclude it exactly like main excludes the shared
// i18n package path, so the stub resolves to React's actual JSX runtime.
const stubsI18nPath = stub('i18n');
const usesI18nRuntime = (origin) =>
  !origin.startsWith(stubsI18nPath + path.sep) && !origin.includes(`${path.sep}node_modules${path.sep}`);

// Packages whose build used to live outside the root are now watched here. Metro indexes
// files by real path, so the stubs directory must be in watchFolders for Fast Refresh.
const stubWatchFolders = [
  'design', 'failures', 'features', 'i18n', 'models', 'notes', 'notes-editor',
  'rag', 'speech', 'sync', 'ui', 'writing',
].map((name) => stub(name));

const config = {
  watchFolders: stubWatchFolders,
  resolver: {
    // The archived iOS project is not part of the Android app: keep it out of the graph.
    blockList: [/\/_archive_ios\/.*/],
    // Metro falls back here so @babel/runtime and all other peer deps are found.
    nodeModulesPaths: [path.resolve(__dirname, 'node_modules')],
    resolveRequest: (context, moduleName, platform) => {
      const i18nRuntime = i18nJsxRuntimes[moduleName];
      if (i18nRuntime && usesI18nRuntime(context.originModulePath)) {
        const origin = context.originModulePath;
        // The app's runtime wraps the i18n one; everything else of the app's goes through the app's.
        const filePath = appRuntimeFiles.has(origin) ? i18nRuntime : appJsxRuntimes[moduleName];
        return { type: 'sourceFile', filePath };
      }
      // The translated catalogs (src/i18n/appLanguage.ts). They ship empty with the stubs;
      // setCatalog accepts the empty table and t() falls back to the source string.
      if (moduleName.startsWith('@offgrid/i18n/catalogs/')) {
        return { type: 'sourceFile', filePath: stub('i18n', moduleName.slice('@offgrid/i18n/'.length)) };
      }
      return context.resolveRequest(context, moduleName, platform);
    },
    extraNodeModules: {
      // stores, and registries without a circular package dependency.
      '@offgrid/core': path.resolve(__dirname, 'src'),
      '@offgrid/design': stub('design/index.js'),
      '@offgrid/failures': stub('failures/index.js'),
      '@offgrid/features': stub('features/index.js'),
      '@offgrid/i18n': stub('i18n/index.js'),
      '@offgrid/models': stub('models/index.js'),
      '@offgrid/notes': stub('notes/index.js'),
      // The private Pro bundle is not part of a standalone checkout. The existing stub
      // exports null, and both call sites (loadProFeatures, demoSeed) already guard on it.
      '@offgrid/pro': path.resolve(__dirname, 'src/bootstrap/proStub.js'),
      '@offgrid/notes-editor/webview-html': stub('notes-editor/webview-html.js'),
      '@offgrid/rag': stub('rag/index.js'),
      '@offgrid/rag/documents': stub('rag/documents/index.js'),
      '@offgrid/speech': stub('speech/index.js'),
      '@offgrid/sync': stub('sync/index.js'),
      '@offgrid/sync/rn': stub('sync/rn/index.js'),
      '@offgrid/sync/rn-discovery': stub('sync/rn-discovery/index.js'),
      '@offgrid/sync/portable': stub('sync/portable/index.js'),
      '@offgrid/ui': stub('ui/index.js'),
      '@offgrid/writing': stub('writing/index.js'),
      // Single source of truth for react-native-fs. The app imports 'react-native-fs',
      // but executorch's bare-resource-fetcher pulls the maintained fork
      // '@dr.pogodin/react-native-fs'. Shipping both produces duplicate RNFS Objective-C
      // symbols at link time on iOS, so alias the old name onto the fork.
      'react-native-fs': path.resolve(__dirname, 'src/shims/react-native-fs.ts'),
    },
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);