/**
 * The thread default is only real if the phone's recommendation is actually injected.
 * This pins the wiring: llmHelpers stays free of hardwareService, and the probe it installs
 * returns the resolved number synchronously (getRecommendedThreadCount itself is async).
 */
jest.mock('../../../src/services', () => ({
  hardwareService: { getRecommendedThreadCount: jest.fn(async () => 6) },
}));

import { hardwareService } from '../../../src/services';
import { installLlmThreadProbe } from '../../../src/bootstrap/llmThreadProbe';
import * as llmHelpers from '../../../src/services/llmHelpers';

describe('installLlmThreadProbe', () => {
  afterEach(() => jest.restoreAllMocks());

  it('registers the hardware thread recommendation as a synchronous probe', async () => {
    const spy = jest.spyOn(llmHelpers, 'setRecommendedThreadCountProbe').mockImplementation(() => undefined);
    await installLlmThreadProbe();
    expect(spy).toHaveBeenCalledWith(expect.any(Function));
    const probe = spy.mock.calls[0][0] as () => number;
    expect(probe()).toBe(6);
    expect(hardwareService.getRecommendedThreadCount).toHaveBeenCalled();
  });

  it('leaves the probe null when the hardware read fails instead of aborting boot', async () => {
    (hardwareService.getRecommendedThreadCount as jest.Mock).mockRejectedValueOnce(new Error('no sysfs'));
    const spy = jest.spyOn(llmHelpers, 'setRecommendedThreadCountProbe').mockImplementation(() => undefined);
    await expect(installLlmThreadProbe()).resolves.toBeUndefined();
    expect(spy).toHaveBeenLastCalledWith(null);
  });
});
