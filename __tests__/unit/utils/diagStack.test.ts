/**
 * compactStack — the one-line call stack used by the `[DIAG]` readiness/unload traces.
 * The Debug Logs ring keeps 500 entries, so a stack must stay on a single bounded line.
 */
import { compactStack } from '../../../src/utils/diagStack';

describe('compactStack', () => {
  it('joins the top frames on one line and honours the limit', () => {
    const stack = compactStack(4);
    expect(stack).not.toContain('\n');
    expect(stack.split(' <- ').length).toBeLessThanOrEqual(4);
    expect(stack.length).toBeGreaterThan(0);
  });

  it('caps the total length', () => {
    expect(compactStack(200).length).toBeLessThanOrEqual(700);
  });
});
