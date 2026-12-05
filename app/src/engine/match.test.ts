import { expect, it } from 'vitest';
import type { Pass } from '@/types';
import { passForCapture } from './match';

const datetime = Date.parse('2026-12-01T16:29:39Z');
const capture = { collection: 'sentinel-2-l2a' as const, platform: 'sentinel-2c', datetime };
const pass = (norad: number, offsetMinutes: number) =>
  ({ norad, tClosest: datetime + offsetMinutes * 60_000 }) as Pass;

it('matches the closest pass of the same platform inside the Sentinel-2 window', () => {
  const candidate = pass(60989, 3);
  expect(passForCapture(capture, [pass(40697, 0), pass(60989, 10), candidate])).toBe(candidate);
  expect(passForCapture(capture, [pass(60989, -11), pass(60989, 61)])).toBeUndefined();
});
