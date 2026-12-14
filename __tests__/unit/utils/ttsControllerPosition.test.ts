/**
 * Floating read-aloud pill: the pure clamp math for drag, layout and orientation changes.
 */
import { clampPosition } from '../../../src/utils/ttsControllerPosition';

const bounds = { minX: 0, minY: 40, maxX: 400, maxY: 800 };
const size = { width: 320, height: 60 };

describe('clampPosition', () => {
  it('keeps an inside point as it is', () => {
    expect(clampPosition({ x: 20, y: 100 }, size, bounds)).toEqual({ x: 20, y: 100 });
  });

  it('pulls a dragged point back inside every edge', () => {
    expect(clampPosition({ x: -30, y: -10 }, size, bounds)).toEqual({ x: 0, y: 40 });
    expect(clampPosition({ x: 500, y: 900 }, size, bounds)).toEqual({ x: 80, y: 740 });
  });

  it('never goes past a bound smaller than the pill (tiny window)', () => {
    const tiny = { minX: 0, minY: 0, maxX: 100, maxY: 50 };
    expect(clampPosition({ x: 80, y: 40 }, size, tiny)).toEqual({ x: 0, y: 0 });
  });
});
