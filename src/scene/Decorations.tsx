import { Circle, Group, Line, Path, RoundedRect, Skia, vec } from '@shopify/react-native-skia';
import { useMemo } from 'react';

import { GROUND_Y, LOT_GAP, LOT_WIDTH, lotX, SHOP_BASE_Y } from './layout';

const BUNTING_COLORS = ['#D95B43', '#F2B84B', '#5C9E5A', '#5B8FB9', '#D97B93'];
const FLOWER_COLORS = ['#E85D75', '#F4B942', '#9B7EDE', '#FFF5E1', '#E08A2E'];

/**
 * Street decorations rendered directly in street coordinates on the Skia canvas.
 * Each owned decoration visibly enriches Market Street.
 */
export function StreetDecorations({
  decor,
  openLots,
  lotCount,
  lightsOn,
}: {
  decor: string[];
  openLots: number[];
  lotCount: number;
  lightsOn: boolean;
}) {
  const owned = useMemo(() => new Set(decor), [decor]);

  // Paths for draped bunting & fairy lights between neighbouring lots.
  const spans = useMemo(() => {
    const out: { x1: number; x2: number; cordPath: ReturnType<typeof Skia.PathBuilder.Make.prototype.detach> }[] = [];
    for (let lot = 0; lot < lotCount - 1; lot++) {
      const x1 = lotX(lot) + LOT_WIDTH - 14;
      const x2 = lotX(lot + 1) + 14;
      const mx = (x1 + x2) / 2;
      const cordPath = Skia.PathBuilder.Make().moveTo(x1, 78).quadTo(mx, 108, x2, 78).detach();
      out.push({ x1, x2, cordPath });
    }
    return out;
  }, [lotCount]);

  // Prebuilt arch path for the Grand market arch.
  const archPath = useMemo(() => {
    const x = lotX(0) - 8;
    return Skia.PathBuilder.Make()
      .moveTo(x, SHOP_BASE_Y)
      .lineTo(x, 86)
      .quadTo(x + LOT_WIDTH / 2 + 8, 34, x + LOT_WIDTH + 16, 86)
      .lineTo(x + LOT_WIDTH + 16, SHOP_BASE_Y)
      .detach();
  }, []);

  if (owned.size === 0) return null;

  return (
    <Group>
      {/* Grand market arch framing the entrance of Market Street */}
      {owned.has('golden_arch') && (
        <Group>
          <Path path={archPath} color="#C88B2B" style="stroke" strokeWidth={7} strokeCap="round" />
          <Path path={archPath} color="#F7D574" style="stroke" strokeWidth={2.5} strokeCap="round" />
          {lightsOn && (
            <Circle cx={lotX(0) + LOT_WIDTH / 2} cy={59} r={14} color="rgba(255, 224, 130, 0.35)" />
          )}
          <Circle cx={lotX(0) + LOT_WIDTH / 2} cy={59} r={6} color="#FFF3B8" />
        </Group>
      )}

      {/* Festive market bunting strung between lots */}
      {owned.has('market_bunting') &&
        spans.map((span, idx) => (
          <Group key={`bunt-${idx}`}>
            <Path path={span.cordPath} color="#7A5A3E" style="stroke" strokeWidth={1.5} />
            {[0.2, 0.4, 0.6, 0.8].map((t, i) => {
              const bx = span.x1 + (span.x2 - span.x1) * t;
              const sag = 4 * t * (1 - t) * 15;
              const by = 78 + sag;
              const flag = Skia.PathBuilder.Make()
                .moveTo(bx - 6, by)
                .lineTo(bx + 6, by)
                .lineTo(bx, by + 13)
                .close()
                .detach();
              return <Path key={i} path={flag} color={BUNTING_COLORS[(idx + i) % BUNTING_COLORS.length]} />;
            })}
          </Group>
        ))}

      {/* Twinkling fairy lights draped across the roofline */}
      {owned.has('fairy_lights') &&
        spans.map((span, idx) => (
          <Group key={`fairy-${idx}`}>
            <Path path={span.cordPath} color="#5C4433" style="stroke" strokeWidth={1} />
            {[0.12, 0.3, 0.5, 0.7, 0.88].map((t, i) => {
              const lx = span.x1 + (span.x2 - span.x1) * t;
              const ly = 78 + 4 * t * (1 - t) * 15 + 3;
              return (
                <Group key={i}>
                  {lightsOn && <Circle cx={lx} cy={ly} r={9} color="rgba(255, 224, 128, 0.32)" />}
                  <Circle cx={lx} cy={ly} r={3} color={lightsOn ? '#FFF4BD' : '#F4D37E'} />
                </Group>
              );
            })}
          </Group>
        ))}

      {/* Warm wrought-iron street lamps standing between lots */}
      {owned.has('street_lamps') &&
        Array.from({ length: lotCount - 1 }, (_, i) => {
          const lx = lotX(i) + LOT_WIDTH + LOT_GAP / 2;
          const topY = GROUND_Y - 82;
          return (
            <Group key={`lamp-${i}`}>
              <Line p1={vec(lx, SHOP_BASE_Y + 4)} p2={vec(lx, topY + 8)} color="#3D312A" strokeWidth={3.5} />
              <RoundedRect x={lx - 6} y={SHOP_BASE_Y} width={12} height={6} r={2} color="#3D312A" />
              {lightsOn && <Circle cx={lx} cy={topY + 2} r={26} color="rgba(255, 214, 120, 0.28)" />}
              <Circle cx={lx} cy={topY + 2} r={7.5} color={lightsOn ? '#FFF5C4' : '#F6E7C1'} />
              <Circle cx={lx} cy={topY + 2} r={7.5} color="#3D312A" style="stroke" strokeWidth={1.5} />
              <RoundedRect x={lx - 5} y={topY - 8} width={10} height={4} r={2} color="#3D312A" />
            </Group>
          );
        })}

      {/* Potted olive trees along the street */}
      {owned.has('olive_planters') &&
        openLots.map((lot) => {
          const px = lotX(lot) + 18;
          const base = SHOP_BASE_Y + 6;
          return (
            <Group key={`olive-${lot}`}>
              <RoundedRect x={px - 9} y={base - 15} width={18} height={15} r={3} color="#B85C38" />
              <RoundedRect x={px - 11} y={base - 18} width={22} height={5} r={2} color="#9E4A2A" />
              <Line p1={vec(px, base - 18)} p2={vec(px, base - 32)} color="#6B4A32" strokeWidth={3} />
              <Circle cx={px} cy={base - 38} r={12} color="#588B54" />
              <Circle cx={px - 7} cy={base - 34} r={8} color="#6BA063" />
              <Circle cx={px + 7} cy={base - 35} r={8} color="#4B7B47" />
            </Group>
          );
        })}

      {/* Flower boxes lining open shops */}
      {owned.has('flower_boxes') &&
        openLots.map((lot) => {
          const bx = lotX(lot) + LOT_WIDTH - 48;
          const base = SHOP_BASE_Y + 6;
          return (
            <Group key={`flower-${lot}`}>
              <RoundedRect x={bx} y={base - 12} width={38} height={12} r={3} color="#8D5A36" />
              <RoundedRect x={bx} y={base - 12} width={38} height={12} r={3} color="#5E3A21" style="stroke" strokeWidth={1.2} />
              <Circle cx={bx + 8} cy={base - 15} r={6} color="#5C9E5A" />
              <Circle cx={bx + 19} cy={base - 16} r={7} color="#4F8E4D" />
              <Circle cx={bx + 30} cy={base - 15} r={6} color="#5C9E5A" />
              {[6, 14, 22, 31].map((dx, i) => (
                <Circle
                  key={i}
                  cx={bx + dx}
                  cy={base - 17 - (i % 2) * 2}
                  r={3.2}
                  color={FLOWER_COLORS[(lot + i) % FLOWER_COLORS.length]}
                />
              ))}
            </Group>
          );
        })}
    </Group>
  );
}
