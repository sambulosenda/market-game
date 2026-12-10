import { useEffect, useRef, useState } from 'react';
import { Dimensions, StyleSheet, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { onGameEvents } from '../../store';
import { useReduceMotion } from '../useReduceMotion';

const PALETTE = ['#D95D43', '#F5C344', '#6FA346', '#6AA8E2', '#F29BB2', '#FFF4DE'];
const PIECES = 22;
const DURATION_MS = 1250;

type ConfettiBurst = { id: number; seed: number };

const CELEBRATION_EVENTS = new Set([
  'levelUp',
  'shopBought',
  'shopUpgraded',
  'landmarkStageRestored',
  'fairMilestoneClaimed',
  'postcardReceived',
  'encounterResolved',
]);

/**
 * Storybook confetti petal burst on milestone moments (level-ups, new shops,
 * upgrades, restored landmarks, Fair milestones, and postcards). Never steals
 * touches and stays quiet when Reduce Motion is enabled.
 */
export function CelebrationFx() {
  const [bursts, setBursts] = useState<ConfettiBurst[]>([]);
  const nextId = useRef(1);
  const reduceMotion = useReduceMotion();

  useEffect(() => {
    if (reduceMotion) return;
    return onGameEvents((events) => {
      if (!events.some((e) => CELEBRATION_EVENTS.has(e.type))) return;
      const id = nextId.current++;
      setBursts((current) => [...current.slice(-2), { id, seed: id * 137 }]);
    });
  }, [reduceMotion]);

  const finish = (id: number) => setBursts((current) => current.filter((b) => b.id !== id));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants">
      {bursts.map((burst) => (
        <BurstLayer key={burst.id} burst={burst} onDone={finish} />
      ))}
    </View>
  );
}

function BurstLayer({ burst, onDone }: { burst: ConfettiBurst; onDone: (id: number) => void }) {
  const { width, height } = Dimensions.get('window');
  const originX = width / 2;
  const originY = Math.min(240, height * 0.3);

  return (
    <View style={StyleSheet.absoluteFill}>
      {Array.from({ length: PIECES }, (_, i) => (
        <ConfettiPiece
          key={i}
          index={i}
          seed={burst.seed}
          originX={originX}
          originY={originY}
          onDone={i === PIECES - 1 ? () => onDone(burst.id) : undefined}
        />
      ))}
    </View>
  );
}

function ConfettiPiece({
  index,
  seed,
  originX,
  originY,
  onDone,
}: {
  index: number;
  seed: number;
  originX: number;
  originY: number;
  onDone?: () => void;
}) {
  const t = useSharedValue(0);
  // Deterministic spread per piece so the worklet stays pure and lightweight.
  const h1 = ((index * 73 + seed) % 97) / 97;
  const h2 = ((index * 41 + seed * 3) % 89) / 89;
  const angle = -Math.PI * (0.12 + 0.76 * (index / (PIECES - 1)));
  const speed = 110 + h1 * 130;
  const dx = Math.cos(angle) * speed;
  const peakY = Math.sin(angle) * speed;
  const dropY = 170 + h2 * 140;
  const spin = (index % 2 === 0 ? 1 : -1) * (240 + h1 * 260);
  const color = PALETTE[index % PALETTE.length];
  const size = 7 + (index % 3) * 2;
  const delay = (index % 5) * 24;

  useEffect(() => {
    t.set(
      withDelay(
        delay,
        withTiming(1, { duration: DURATION_MS, easing: Easing.out(Easing.quad) }, (finished) => {
          'worklet';
          if (finished && onDone) scheduleOnRN(onDone);
        }),
      ),
    );
  }, [t, delay, onDone]);

  const style = useAnimatedStyle(() => {
    const p = t.get();
    const x = originX + dx * p;
    const y = originY + peakY * Math.sin(p * Math.PI * 0.7) + dropY * p * p;
    const opacity = interpolate(p, [0, 0.08, 0.72, 1], [0, 1, 1, 0]);
    return {
      opacity,
      transform: [{ translateX: x }, { translateY: y }, { rotate: `${spin * p}deg` }],
    };
  });

  return (
    <Animated.View
      style={[
        styles.piece,
        {
          width: size,
          height: size * 0.65,
          borderRadius: size * 0.35,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  piece: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
});
