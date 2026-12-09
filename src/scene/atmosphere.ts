import type { SeasonId } from '../core';

export type DayPeriod = 'morning' | 'day' | 'sunset' | 'evening';

export type Atmosphere = {
  period: DayPeriod;
  /** Soft translucent wash drawn over the sky and rooftops. Empty string during bright midday. */
  skyTint: string;
  /** Subtle warm ground tint at sunset/evening. */
  groundTint: string;
  /** True during golden hour, evening, or winter, lighting up street lamps and fairy lights. */
  lightsOn: boolean;
};

/** Optional seasonal tint overlay layered softly over the street sky. */
export function seasonOverlayTint(season: SeasonId): string {
  switch (season) {
    case 'spring':
      return 'rgba(255, 200, 218, 0.12)';
    case 'autumn':
      return 'rgba(222, 134, 48, 0.16)';
    case 'winter':
      return 'rgba(176, 208, 240, 0.2)';
    case 'summer':
      return '';
  }
}

/**
 * Cozy time-of-day atmosphere derived from the local hour (0..23).
 * Pure so it can be tested and previewed deterministically.
 */
export function streetAtmosphere(hour: number): Atmosphere {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 6 && h < 10) {
    return {
      period: 'morning',
      skyTint: 'rgba(255, 224, 178, 0.14)',
      groundTint: '',
      lightsOn: false,
    };
  }
  if (h >= 10 && h < 17) {
    return {
      period: 'day',
      skyTint: '',
      groundTint: '',
      lightsOn: false,
    };
  }
  if (h >= 17 && h < 20) {
    return {
      period: 'sunset',
      skyTint: 'rgba(232, 118, 68, 0.24)',
      groundTint: 'rgba(218, 120, 62, 0.08)',
      lightsOn: true,
    };
  }
  return {
    period: 'evening',
    skyTint: 'rgba(34, 42, 86, 0.34)',
    groundTint: 'rgba(24, 30, 64, 0.14)',
    lightsOn: true,
  };
}
