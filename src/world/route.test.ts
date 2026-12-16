import { describe, expect, it } from 'vitest';
import { landmarkZ } from './route';
import { skyBlend } from './sky';

describe('gingerbread village route', () => {
  it('keeps scenery in place as the sled crosses a neighborhood and starts another lap', () => {
    expect(landmarkZ(205, 195)).toBe(-10);
    expect(landmarkZ(205, 201)).toBe(-4);
    expect(landmarkZ(5, 999)).toBe(-6);
    expect(landmarkZ(5, 1001)).toBe(-4);
    expect(landmarkZ(995, 1001)).toBe(6);
    expect(landmarkZ(5, 2999)).toBe(-6);
  });

  it.each([
    [200, 'summit_cottages', 'candy_lane'],
    [400, 'candy_lane', 'chocolate_bridge'],
    [600, 'chocolate_bridge', 'gingerbread_plaza'],
    [800, 'gingerbread_plaza', 'starlight_valley'],
    [1000, 'starlight_valley', 'summit_cottages'],
  ] as const)('blends skies across the %i m boundary', (distance, near, far) => {
    for (const lap of [0, 1000]) {
      const center = distance + lap;
      const blend = skyBlend(center);
      expect(blend).toMatchObject({ near, far });
      expect(blend.mix).toBeCloseTo(0.5);
      expect(skyBlend(center - 10).mix).toBeLessThan(blend.mix);
      expect(skyBlend(center + 10).mix).toBeGreaterThan(blend.mix);
      expect(skyBlend(center + 20)).toMatchObject({ near: far, far });
    }
  });
});
