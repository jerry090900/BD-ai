/**
 * A running download on the Downloads screen shows the bytes received so far.
 *
 * SPEC (BD user's view): while a model downloads, the Downloads screen counts up -
 * "500 MB / 940 MB" - the same live progress the Models screen shows as a percentage.
 * It once stayed at "0 B / 940 MB" for the whole download because the shared progress
 * projection passed the source's fields through without mapping them to the ones the
 * view reads.
 *
 * Real DownloadManagerScreen, download store and hydration; only the native
 * downloader is faked.
 */
import { installNativeBoundary, requireRTL } from '../../harness/nativeBoundary';

it('a running download shows the bytes received so far, not 0 B', async () => {
  const boundary = installNativeBoundary({
    download: true,
    ram: { platform: 'android', totalBytes: 8 * 1024 ** 3, availBytes: 4 * 1024 ** 3 },
  });
  const React = require('react');
  const { render, waitFor } = requireRTL();
  const { hydrateDownloadStore } = require('../../../src/services/downloadHydration');
  const { DownloadManagerScreen } = require('../../../src/screens/DownloadManagerScreen');
  boundary.download!.seedActive({
    downloadId: 'dl-1',
    fileName: 'Some-Model-Q4_K_M.gguf',
    modelId: 'org/Some-Model-GGUF',
    modelType: 'text',
    status: 'running',
    bytesDownloaded: 500 * 1024 ** 2,
    totalBytes: 940 * 1024 ** 2,
  });
  await hydrateDownloadStore();

  const view = render(React.createElement(DownloadManagerScreen, {}));

  await waitFor(() => expect(view.getByText(/500 MB \/ 940 MB/)).toBeTruthy());
  expect(view.queryByText(/^0 B \//)).toBeNull();
});
