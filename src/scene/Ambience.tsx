import { Circle, Group } from '@shopify/react-native-skia';
import { useEffect } from 'react';
import {
  cancelAnimation,
  Easing,
  type SharedValue,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import type { SeasonId } from '../core';
import type { DayPeriod } from './atmosphere';
import { GROUND_Y, LOT_WIDTH, lotX, SHOP_BASE_Y } from './layout';

const CLOUDS = [
  { x0: 0.08, y: 34, scale: 1.0, speed: 1 },
  { x0: 0.36, y: 56, scale: 0.78, speed: 0.75 },
  { x0: 0.65, y: 28, scale: 1.15, speed: 0.9 },
  { x0: 0.88, y: 64, scale: 0.7, speed: 1.1 },
];

const PARTICLES = [
  { xFrac: 0.07, yFrac: 0.28, seed: 0.1 },
  { xFrac: 0.19, yFrac: 0.52, seed: 0.37 },
  { xFrac: 0.31, yFrac: 0.36, seed: 0.62 },
  { xFrac: 0.44, yFrac: 0.64, seed: 0.84 },
  { xFrac: 0.58, yFrac: 0.42, seed: 0.23 },
  { xFrac: 0.71, yFrac: 0.58, seed: 0.51 },
  { xFrac: 0.83, yFrac: 0.32, seed: 0.77 },
  { xFrac: 0.94, yFrac: 0.49, seed: 0.93 },
];

/** Shared 0..1 loop on the UI thread for clouds, petals/fireflies, and Rush sparkles. */
export function useSkyClock(still: boolean): SharedValue<number> {
  const t = useSharedValue(0);
  useEffect(() => {
    if (still) {
      cancelAnimation(t);
      t.value = 0;
      return;
    }
    t.value = withRepeat(withTiming(1, { duration: 28_000, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(t);
  }, [still, t]);
  return t;
}

/** Soft layered clouds drifting slowly across the parallax sky. */
export function DriftingClouds({
  width,
  clock,
  period,
}: {
  width: number;
  clock: SharedValue<number>;
  period: DayPeriod;
}) {
  const color =
    period === 'evening'
      ? 'rgba(180, 192, 232, 0.18)'
      : period === 'sunset'
        ? 'rgba(255, 224, 198, 0.38)'
        : 'rgba(255, 250, 240, 0.42)';
  return (
    <Group>
      {CLOUDS.map((c, i) => (
        <Cloud key={i} x0={c.x0} y={c.y} scale={c.scale} speed={c.speed} width={width} clock={clock} color={color} />
      ))}
    </Group>
  );
}

function Cloud({
  x0,
  y,
  scale,
  speed,
  width,
  clock,
  color,
}: {
  x0: number;
  y: number;
  scale: number;
  speed: number;
  width: number;
  clock: SharedValue<number>;
  color: string;
}) {
  const span = width + 140;
  const transform = useDerivedValue(() => {
    const x = (((x0 + clock.value * speed) % 1) * span) - 70;
    return [{ translateX: x }, { translateY: y }, { scale }];
  });
  return (
    <Group transform={transform}>
      <Circle cx={-20} cy={4} r={14} color={color} />
      <Circle cx={0} cy={-2} r={19} color={color} />
      <Circle cx={22} cy={4} r={13} color={color} />
    </Group>
  );
}

/** Floating petals/leaves/snowflakes by season, or warm twinkling fireflies in summer/spring evening. */
export function StreetParticles({
  width,
  clock,
  period,
  season = 'summer',
  still,
}: {
  width: number;
  clock: SharedValue<number>;
  period: DayPeriod;
  season?: SeasonId;
  still: boolean;
}) {
  if (still) return null;
  const fireflies = period === 'evening' && (season === 'summer' || season === 'spring');
  return (
    <Group>
      {PARTICLES.map((p, i) => (
        <Particle
          key={i}
          index={i}
          xFrac={p.xFrac}
          yFrac={p.yFrac}
          seed={p.seed}
          width={width}
          clock={clock}
          firefly={fireflies}
          season={season}
        />
      ))}
    </Group>
  );
}

const AUTUMN_COLORS = ['#D96B27', '#E8A838', '#C4452B'];

function Particle({
  index,
  xFrac,
  yFrac,
  seed,
  width,
  clock,
  firefly,
  season,
}: {
  index: number;
  xFrac: number;
  yFrac: number;
  seed: number;
  width: number;
  clock: SharedValue<number>;
  firefly: boolean;
  season: SeasonId;
}) {
  const transform = useDerivedValue(() => {
    const speed = firefly ? 2 : season === 'winter' ? 2.4 : 3;
    const p = (clock.value * speed + seed) % 1;
    if (firefly) {
      const x = xFrac * width + Math.sin(p * Math.PI * 2 + seed * 10) * 18;
      const y = 70 + yFrac * (GROUND_Y - 70) + Math.cos(p * Math.PI * 2) * 14;
      return [{ translateX: x }, { translateY: y }];
    }
    const drift = season === 'winter' ? 0.05 : 0.14;
    const x = ((xFrac + p * drift) % 1) * width + Math.sin(p * Math.PI * 6) * 8;
    const y = 26 + p * (GROUND_Y - 16);
    return [{ translateX: x }, { translateY: y }];
  });
  const opacity = useDerivedValue(() => {
    const p = (clock.value * (firefly ? 4 : 3) + seed) % 1;
    if (firefly) return 0.25 + 0.7 * (0.5 + 0.5 * Math.sin(p * Math.PI * 2));
    return Math.sin(p * Math.PI) * (season === 'winter' ? 0.85 : 0.76);
  });

  const color =
    season === 'winter'
      ? '#FFFFFF'
      : season === 'autumn'
        ? AUTUMN_COLORS[index % AUTUMN_COLORS.length]
        : season === 'spring'
          ? index % 2 === 0
            ? '#F9A8C0'
            : '#FFD4E2'
          : '#FBD2DA';

  return (
    <Group transform={transform} opacity={opacity}>
      {firefly ? (
        <>
          <Circle cx={0} cy={0} r={7} color="rgba(255, 224, 120, 0.3)" />
          <Circle cx={0} cy={0} r={2.5} color="#FFF3B0" />
        </>
      ) : season === 'winter' ? (
        <>
          <Circle cx={0} cy={0} r={4.5} color="rgba(255,255,255,0.35)" />
          <Circle cx={0} cy={0} r={2.5} color={color} />
        </>
      ) : (
        <Circle cx={0} cy={0} r={season === 'autumn' ? 3.8 : 3.2} color={color} />
      )}
    </Group>
  );
}

/** Soft warm window glow on owned buildings at sunset/evening. */
export function EveningWindowGlow({ lots, lightsOn }: { lots: number[]; lightsOn: boolean }) {
  if (!lightsOn || lots.length === 0) return null;
  return (
    <Group>
      {lots.map((lot) => {
        const cx = lotX(lot) + LOT_WIDTH / 2;
        return (
          <Group key={`glow-${lot}`}>
            <Circle cx={cx} cy={SHOP_BASE_Y - 56} r={52} color="rgba(255, 210, 125, 0.14)" />
            <Circle cx={cx} cy={SHOP_BASE_Y - 56} r={26} color="rgba(255, 225, 145, 0.16)" />
          </Group>
        );
      })}
    </Group>
  );
}

/** Celebratory golden sparkles shimmering across open shops while Market Rush is active. */
export function RushSparkles({
  openLots,
  clock,
  active,
  still,
}: {
  openLots: number[];
  clock: SharedValue<number>;
  active: boolean;
  still: boolean;
}) {
  if (!active || still || openLots.length === 0) return null;
  return (
    <Group>
      {openLots.map((lot) => (
        <Group key={`rush-${lot}`}>
          <RushGlint x={lotX(lot) + 56} y={SHOP_BASE_Y - 172} seed={lot * 0.21} clock={clock} />
          <RushGlint x={lotX(lot) + LOT_WIDTH - 52} y={SHOP_BASE_Y - 148} seed={lot * 0.21 + 0.5} clock={clock} />
        </Group>
      ))}
    </Group>
  );
}

function RushGlint({ x, y, seed, clock }: { x: number; y: number; seed: number; clock: SharedValue<number> }) {
  const transform = useDerivedValue(() => {
    const p = (clock.value * 16 + seed) % 1;
    return [{ translateX: x }, { translateY: y - p * 26 }, { scale: 0.6 + Math.sin(p * Math.PI) * 0.7 }];
  });
  const opacity = useDerivedValue(() => {
    const p = (clock.value * 16 + seed) % 1;
    return Math.sin(p * Math.PI);
  });
  return (
    <Group transform={transform} opacity={opacity}>
      <Circle cx={0} cy={0} r={6} color="rgba(255, 220, 105, 0.45)" />
      <Circle cx={0} cy={0} r={2.8} color="#FFF8D6" />
    </Group>
  );
}
