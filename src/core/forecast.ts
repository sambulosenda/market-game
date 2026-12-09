import type { Content } from '../content/schema';

export type ForecastKind = 'sweet_tooth' | 'busy_cobblestones' | 'fair_festival' | 'rush_hour';

const ROTATION: ForecastKind[] = ['fair_festival', 'sweet_tooth', 'busy_cobblestones', 'rush_hour'];

export type ForecastView = {
  kind: ForecastKind;
  endsAt: number;
  remainingMs: number;
};

/**
 * Deterministic rotating 2-hour Market Forecast surge.
 * Gives every check-in a fresh tactical reason to serve cravings, tap regulars,
 * chase weekly Fair milestones, or unleash Market Rush.
 */
export function currentForecast(content: Content, now: number): ForecastView {
  const windowMs = content.economy.forecast.windowHours * 60 * 60 * 1000;
  const slot = Math.floor(Math.max(0, now) / windowMs);
  const kind = ROTATION[slot % ROTATION.length];
  const endsAt = (slot + 1) * windowMs;
  return {
    kind,
    endsAt,
    remainingMs: Math.max(0, endsAt - now),
  };
}
