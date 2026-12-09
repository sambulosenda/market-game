import { describe, expect, it } from 'vitest';

import { streetAtmosphere } from '../atmosphere';

describe('streetAtmosphere', () => {
  it('maps local hours to morning, day, sunset, and evening lighting', () => {
    expect(streetAtmosphere(8)).toMatchObject({ period: 'morning', lightsOn: false });
    expect(streetAtmosphere(13)).toEqual({ period: 'day', skyTint: '', groundTint: '', lightsOn: false });
    expect(streetAtmosphere(18)).toMatchObject({ period: 'sunset', lightsOn: true });
    expect(streetAtmosphere(22)).toMatchObject({ period: 'evening', lightsOn: true });
    expect(streetAtmosphere(3)).toMatchObject({ period: 'evening', lightsOn: true });
    expect(streetAtmosphere(24 + 13).period).toBe('day');
  });
});
