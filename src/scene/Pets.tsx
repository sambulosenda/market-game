import { Circle, Group, Path, RoundedRect, Skia } from '@shopify/react-native-skia';
import { type SharedValue, useDerivedValue } from 'react-native-reanimated';

import type { PetId } from '../core';
import { colors } from '../ui/theme';
import { LOT_WIDTH, lotX, SHOP_BASE_Y } from './layout';

// Crisp hand-drawn vector heart so Skia never depends on system font heart glyphs.
const heartPath = Skia.PathBuilder.Make()
  .moveTo(0, 5)
  .cubicTo(-6.5, 0.5, -7, -5, -3.2, -5)
  .cubicTo(-1.2, -5, 0, -3.4, 0, -2.2)
  .cubicTo(0, -3.4, 1.2, -5, 3.2, -5)
  .cubicTo(7, -5, 6.5, 0.5, 0, 5)
  .close()
  .detach();

export type PetSpot = { id: PetId; x: number; y: number };

const SPOTS: Record<PetId, { x: number; y: number }> = {
  cat: { x: lotX(0) + 42, y: SHOP_BASE_Y + 26 },
  pup: { x: lotX(1) + 46, y: SHOP_BASE_Y + 28 },
  bird: { x: lotX(0) + LOT_WIDTH - 44, y: SHOP_BASE_Y - 178 },
};

const HIT_RADIUS = 28;

/** Returns the active street pet tapped at `(x, y)` in street coordinates, or null. */
export function petAt(pets: PetId[], x: number, y: number): PetId | null {
  for (const id of pets) {
    const s = SPOTS[id];
    if (Math.hypot(x - s.x, y - (s.y - 14)) <= HIT_RADIUS) return id;
  }
  return null;
}

const catEars = Skia.PathBuilder.Make()
  .moveTo(-11, -18)
  .lineTo(-14, -27)
  .lineTo(-5, -21)
  .moveTo(5, -21)
  .lineTo(14, -27)
  .lineTo(11, -18)
  .detach();

const catTail = Skia.PathBuilder.Make().moveTo(11, -6).quadTo(22, -14, 18, -24).detach();
const pupTail = Skia.PathBuilder.Make().moveTo(-12, -10).quadTo(-22, -18, -17, -24).detach();
const birdBeak = Skia.PathBuilder.Make().moveTo(9, -11).lineTo(15, -9).lineTo(9, -7).close().detach();

/** Cozy Skia street companions: Marmalade the Bakery Cat, Biscuit the Market Pup, and Pip the Songbird. */
export function StreetPets({
  pets,
  ready,
  clock,
  still,
}: {
  pets: PetId[];
  ready: Set<PetId>;
  clock: SharedValue<number>;
  still: boolean;
}) {
  if (pets.length === 0) return null;
  return (
    <Group>
      {pets.map((id) => (
        <PetSprite key={id} id={id} isReady={ready.has(id)} clock={clock} still={still} />
      ))}
    </Group>
  );
}

function PetSprite({
  id,
  isReady,
  clock,
  still,
}: {
  id: PetId;
  isReady: boolean;
  clock: SharedValue<number>;
  still: boolean;
}) {
  const spot = SPOTS[id];
  const breathe = useDerivedValue(() => {
    const p = still ? 0 : Math.sin(clock.value * Math.PI * 16 + (id === 'pup' ? 2 : id === 'bird' ? 4 : 0));
    return [
      { translateX: spot.x },
      { translateY: spot.y + (id === 'bird' ? p * 2 : 0) },
      { scaleY: 1 + p * 0.03 },
    ];
  });
  const bubbleTransform = useDerivedValue(() => {
    const bob = still ? 0 : Math.sin(clock.value * Math.PI * 24) * 2.5;
    return [{ translateX: spot.x }, { translateY: spot.y - (id === 'bird' ? 34 : 42) + bob }];
  });

  return (
    <>
      <Group transform={breathe}>
        {id === 'cat' && (
          <Group>
            {/* Marmalade the ginger Bakery Cat */}
            <Path path={catTail} color="#D87D36" style="stroke" strokeWidth={4} strokeCap="round" />
            <RoundedRect x={-13} y={-14} width={26} height={15} r={8} color="#E69249" />
            <Circle cx={0} cy={-16} r={11} color="#E69249" />
            <Path path={catEars} color="#D87D36" />
            <Circle cx={-4} cy={-17} r={1.8} color="#3D2A1E" />
            <Circle cx={4} cy={-17} r={1.8} color="#3D2A1E" />
            <Circle cx={0} cy={-13.5} r={1.5} color="#E86E7A" />
          </Group>
        )}
        {id === 'pup' && (
          <Group>
            {/* Biscuit the Market Pup */}
            <Path path={pupTail} color="#9C6A44" style="stroke" strokeWidth={4} strokeCap="round" />
            <RoundedRect x={-13} y={-16} width={26} height={16} r={7} color="#C99668" />
            <Circle cx={4} cy={-19} r={10.5} color="#D9AA7E" />
            <RoundedRect x={-6} y={-23} width={6} height={12} r={3} color="#8B5A36" />
            <RoundedRect x={10} y={-23} width={6} height={12} r={3} color="#8B5A36" />
            <Circle cx={2} cy={-20} r={1.8} color="#3D2A1E" />
            <Circle cx={8} cy={-20} r={1.8} color="#3D2A1E" />
            <Circle cx={5.5} cy={-16.5} r={2} color="#3D2A1E" />
            <RoundedRect x={-9} y={-10} width={18} height={3} r={1.5} color={colors.primary} />
          </Group>
        )}
        {id === 'bird' && (
          <Group>
            {/* Pip the Market Club Songbird */}
            <Circle cx={0} cy={-8} r={9} color="#5BA4CF" />
            <Circle cx={3} cy={-11} r={6.5} color="#6BB7E0" />
            <Circle cx={2} cy={-6} r={5} color="#F7D574" />
            <Path path={birdBeak} color="#E08A2E" />
            <Circle cx={5.5} cy={-12} r={1.4} color="#3D2A1E" />
          </Group>
        )}
      </Group>
      {isReady && (
        <Group transform={bubbleTransform}>
          <Circle cx={0} cy={0} r={11} color={colors.panel} />
          <Circle cx={0} cy={0} r={11} color={colors.primary} style="stroke" strokeWidth={2} />
          <Path path={heartPath} color={colors.primary} />
        </Group>
      )}
    </>
  );
}
