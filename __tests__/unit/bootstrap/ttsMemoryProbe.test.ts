/**
 * The TTS low-RAM warning is only real if the phone's free-RAM reader is actually injected.
 * This pins the wiring: hardwareService stays out of the TTS modules, and the probe it installs
 * reads the hardware service's value.
 */
jest.mock('../../../src/services', () => ({
  hardwareService: { getAvailableMemoryGB: jest.fn(() => 0.5) },
}));

import { hardwareService } from '../../../src/services';
import { installTtsMemoryProbe } from '../../../src/bootstrap/ttsMemoryProbe';
import * as kokoro from '../../../src/services/kokoroTts';

describe('installTtsMemoryProbe', () => {
  afterEach(() => jest.restoreAllMocks());

  it('registers the hardware free-RAM reader as the TTS probe', () => {
    const spy = jest.spyOn(kokoro, 'setAvailableMemoryProbe').mockImplementation(() => undefined);
    installTtsMemoryProbe();
    expect(spy).toHaveBeenCalledWith(expect.any(Function));
    const probe = spy.mock.calls[0][0] as () => number;
    expect(probe()).toBe(0.5);
    expect(hardwareService.getAvailableMemoryGB).toHaveBeenCalled();
  });
});
