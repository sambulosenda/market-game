/**
 * Subtle, joyful Skia animations that bring restored landmarks and floral
 * shops to life: sparkling fountain water, clocktower chime shimmer, floating
 * music notes from the bandstand, fluttering butterflies over flowers and the
 * glass greenhouse, and breathing harbour lanterns.
 *
 * All motion runs on the UI thread via Reanimated derived values and stops
 * completely when reduce motion (`still`) is enabled.
 */
import { Circle, Group, Path, Skia } from '@shopify/react-native-skia';
import { type SharedValue, useDerivedValue } from 'react-native-reanimated';

import { LOT_WIDTH, SHOP_BASE_Y } from './layout';

const CX = LOT_WIDTH / 2;
const TAU = Math.PI * 2;

// Tiny hand-drawn eighth note path (12×16) for the restored Bandstand.
const notePath = Skia.PathBuilder.Make()
  .addOval({ x: 0, y: 10, width: 7, height: 5 })
  .moveTo(6.5, 12)
  .lineTo(6.5, 1)
  .lineTo(13, 3.5)
  .lineTo(13, 6.5)
  .lineTo(6.5, 4)
  .detach();

// Tiny 4-point star glint for chimes, fountain sparkles, and harbour finial.
const starPath = Skia.PathBuilder.Make()
  .moveTo(0, -6)
  .lineTo(1.7, -1.7)
  .lineTo(6, 0)
  .lineTo(1.7, 1.7)
  .lineTo(0, 6)
  .lineTo(-1.7, 1.7)
  .lineTo(-6, 0)
  .lineTo(-1.7, -1.7)
  .close()
  .detach();

// Butterfly wing silhouette (left + right symmetric wings).
const butterflyPath = Skia.PathBuilder.Make()
  .moveTo(0, 0)
  .cubicTo(-3, -6, -9, -5, -7, 0)
  .cubicTo(-9, 4, -3, 5, 0, 1)
  .cubicTo(3, 5, 9, 4, 7, 0)
  .cubicTo(9, -5, 3, -6, 0, 0)
  .close()
  .detach();

/** Animated magic overlay for a fully restored landmark (stage >= 3). */
export function LandmarkMagic({
  landmarkId,
  stage,
  phase,
  still,
}: {
  landmarkId: string;
  stage: number;
  phase: SharedValue<number>;
  still: boolean;
}) {
  if (stage < 3 || still) return null;
  switch (landmarkId) {
    case 'fountain':
      return <FountainSplash phase={phase} />;
    case 'clocktower':
      return <ClockChime phase={phase} />;
    case 'bandstand':
      return <BandstandNotes phase={phase} />;
    case 'greenhouse':
      return <Butterflies phase={phase} baseY={SHOP_BASE_Y - 120} spread={68} />;
    case 'harbour_arch':
      return <HarbourGlow phase={phase} />;
    default:
      return null;
  }
}

/** Fluttering butterflies above an owned Flower stall. */
export function ShopFloraMagic({
  shopId,
  phase,
  still,
}: {
  shopId: string;
  phase: SharedValue<number>;
  still: boolean;
}) {
  if (still || shopId !== 'flowers') return null;
  return <Butterflies phase={phase} baseY={SHOP_BASE_Y - 110} spread={54} />;
}

function FountainSplash({ phase }: { phase: SharedValue<number> }) {
  const drops = [
    { originY: SHOP_BASE_Y - 156, dir: -1, offset: 0.0, arc: 22 },
    { originY: SHOP_BASE_Y - 156, dir: 1, offset: 0.25, arc: 22 },
    { originY: SHOP_BASE_Y - 104, dir: -1, offset: 0.5, arc: 28 },
    { originY: SHOP_BASE_Y - 104, dir: 1, offset: 0.75, arc: 28 },
    { originY: SHOP_BASE_Y - 56, dir: -1, offset: 0.15, arc: 18 },
    { originY: SHOP_BASE_Y - 56, dir: 1, offset: 0.62, arc: 18 },
  ];
  return (
    <Group>
      {drops.map((d, idx) => (
        <WaterDrop key={idx} phase={phase} {...d} />
      ))}
    </Group>
  );
}

function WaterDrop({
  phase,
  originY,
  dir,
  offset,
  arc,
}: {
  phase: SharedValue<number>;
  originY: number;
  dir: number;
  offset: number;
  arc: number;
}) {
  const cx = useDerivedValue(() => {
    const t = (phase.value * 2 + offset) % 1;
    return CX + dir * (4 + t * arc);
  });
  const cy = useDerivedValue(() => {
    const t = (phase.value * 2 + offset) % 1;
    return originY - Math.sin(t * Math.PI) * 18 + t * t * 14;
  });
  const opacity = useDerivedValue(() => {
    const t = (phase.value * 2 + offset) % 1;
    return Math.sin(t * Math.PI) * 0.85;
  });
  return <Circle cx={cx} cy={cy} r={2.8} color="#E6F7FF" opacity={opacity} />;
}

function ClockChime({ phase }: { phase: SharedValue<number> }) {
  const haloOpacity = useDerivedValue(() => 0.14 + 0.14 * Math.sin(phase.value * TAU * 2));
  const haloR = useDerivedValue(() => 24 + 5 * Math.sin(phase.value * TAU * 2));
  const glint1 = useDerivedValue(() => [
    { translateX: CX - 26 },
    { translateY: SHOP_BASE_Y - 188 },
    { scale: 0.55 + 0.45 * Math.sin(phase.value * TAU * 2) },
  ]);
  const glint2 = useDerivedValue(() => [
    { translateX: CX + 28 },
    { translateY: SHOP_BASE_Y - 166 },
    { scale: 0.55 + 0.45 * Math.sin(phase.value * TAU * 2 + Math.PI) },
  ]);
  return (
    <Group>
      <Circle cx={CX} cy={SHOP_BASE_Y - 178} r={haloR} color="#FFE48F" opacity={haloOpacity} />
      <Group transform={glint1}>
        <Path path={starPath} color="#FFF6C4" opacity={0.85} />
      </Group>
      <Group transform={glint2}>
        <Path path={starPath} color="#FFF6C4" opacity={0.85} />
      </Group>
    </Group>
  );
}

function BandstandNotes({ phase }: { phase: SharedValue<number> }) {
  return (
    <Group>
      <FloatingNote phase={phase} offset={0.0} xShift={-28} color="#F7C948" />
      <FloatingNote phase={phase} offset={0.33} xShift={6} color="#FFF4CC" />
      <FloatingNote phase={phase} offset={0.66} xShift={32} color="#F29B6B" />
    </Group>
  );
}

function FloatingNote({
  phase,
  offset,
  xShift,
  color,
}: {
  phase: SharedValue<number>;
  offset: number;
  xShift: number;
  color: string;
}) {
  const transform = useDerivedValue(() => {
    const t = (phase.value + offset) % 1;
    const x = CX + xShift + Math.sin(t * TAU * 1.5) * 10;
    const y = SHOP_BASE_Y - 148 - t * 76;
    const s = 0.75 + Math.sin(t * Math.PI) * 0.35;
    return [{ translateX: x }, { translateY: y }, { scale: s }];
  });
  const opacity = useDerivedValue(() => {
    const t = (phase.value + offset) % 1;
    return Math.sin(t * Math.PI) * 0.9;
  });
  return (
    <Group transform={transform} opacity={opacity}>
      <Path path={notePath} color={color} />
    </Group>
  );
}

function Butterflies({ phase, baseY, spread }: { phase: SharedValue<number>; baseY: number; spread: number }) {
  return (
    <Group>
      <Butterfly phase={phase} offset={0.0} baseY={baseY} spread={spread} color="#F7B733" />
      <Butterfly phase={phase} offset={0.5} baseY={baseY - 26} spread={spread * 0.85} color="#7CB8F7" />
    </Group>
  );
}

function Butterfly({
  phase,
  offset,
  baseY,
  spread,
  color,
}: {
  phase: SharedValue<number>;
  offset: number;
  baseY: number;
  spread: number;
  color: string;
}) {
  const transform = useDerivedValue(() => {
    const a = ((phase.value + offset) % 1) * TAU;
    const x = CX + Math.sin(a) * spread;
    const y = baseY + Math.sin(a * 2) * 18;
    const flap = 0.35 + 0.65 * Math.abs(Math.sin(a * 9));
    return [{ translateX: x }, { translateY: y }, { scaleX: flap }];
  });
  return (
    <Group transform={transform}>
      <Path path={butterflyPath} color={color} />
    </Group>
  );
}

function HarbourGlow({ phase }: { phase: SharedValue<number> }) {
  const glowOpacity = useDerivedValue(() => 0.16 + 0.14 * Math.sin(phase.value * TAU * 2));
  const finialTransform = useDerivedValue(() => [
    { translateX: CX },
    { translateY: SHOP_BASE_Y - 222 },
    { scale: 0.6 + 0.5 * Math.sin(phase.value * TAU * 2) },
  ]);
  return (
    <Group>
      <Circle cx={CX - 54} cy={SHOP_BASE_Y - 118} r={22} color="#FFE48F" opacity={glowOpacity} />
      <Circle cx={CX + 54} cy={SHOP_BASE_Y - 118} r={22} color="#FFE48F" opacity={glowOpacity} />
      <Group transform={finialTransform}>
        <Path path={starPath} color="#FFF6C4" opacity={0.9} />
      </Group>
    </Group>
  );
}
