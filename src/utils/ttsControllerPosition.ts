/**
 * Keeping the floating read-aloud pill inside the usable screen area.
 *
 * Pure so the clamp math (drag, orientation change, layout) is tested without gestures or a
 * native window.
 */

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** The nearest point that keeps a `size` box fully inside `bounds`. */
export function clampPosition(position: Point, size: Size, bounds: Bounds): Point {
  const maxX = Math.max(bounds.minX, bounds.maxX - size.width);
  const maxY = Math.max(bounds.minY, bounds.maxY - size.height);
  return {
    x: Math.min(Math.max(bounds.minX, position.x), maxX),
    y: Math.min(Math.max(bounds.minY, position.y), maxY),
  };
}
