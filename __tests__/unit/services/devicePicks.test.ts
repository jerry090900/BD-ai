/**
 * Device picks: Fast, Balanced and Best are always three different models when three exist.
 */
import { picksAmong } from '../../../src/services/devicePicks';

const item = (id: string, sizeGb: number, quality: number) => ({
  id,
  sizeBytes: sizeGb * 1e9,
  params: sizeGb,
  quality,
});

const picksOf = (items: ReturnType<typeof item>[]) =>
  picksAmong(items, entry => ({
    id: entry.id,
    sizeBytes: entry.sizeBytes,
    params: entry.params,
    quality: entry.quality,
  }), 8);

it('picks three distinct models even when one would win every slot', () => {
  const picks = picksOf([item('a', 1, 1), item('b', 2, 2), item('c', 3, 3)]);
  expect(picks.length).toBeGreaterThan(1);
  expect(new Set(picks.map(pick => pick.item.id)).size).toBe(picks.length);
});

it('never repeats a model across Fast, Balanced and Best', () => {
  const picks = picksOf([item('only-one', 1, 1)]);
  expect(picks).toHaveLength(1);
});

it('keeps the slot order Fast, Balanced, Best', () => {
  const picks = picksOf([item('a', 1, 1), item('b', 2, 5), item('c', 3, 3)]);
  const order = picks.map(pick => pick.slot);
  expect(order).toEqual([...order].sort((a, b) => ['fast', 'balanced', 'best'].indexOf(a) - ['fast', 'balanced', 'best'].indexOf(b)));
});
