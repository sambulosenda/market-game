import { useEffect, useRef, useState } from 'react';
import { Dimensions, StyleSheet, View } from 'react-native';
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { onGameEvents } from '../../store';
import { Txt } from '../kit';
import { strings } from '../strings';
import { colors, fonts, radius, space } from '../theme';
import { useReduceMotion } from '../useReduceMotion';

type StreetPop = {
  id: number;
  text: string;
  tone: 'gold' | 'heart' | 'fresh';
  offsetX: number;
};

const FLOAT_MS = 1050;

/**
 * Tactile floating reward pills above the street whenever the player taps
 * a walking neighbour, pets a companion, or collects a Fresh-Baked batch.
 */
export function StreetPopFx() {
  const [pops, setPops] = useState<StreetPop[]>([]);
  const nextId = useRef(1);
  const reduceMotion = useReduceMotion();

  useEffect(() => {
    if (reduceMotion) return;
    return onGameEvents((events) => {
      const additions: StreetPop[] = [];
      for (const e of events) {
        if (e.type === 'customerTipped') {
          additions.push({
            id: nextId.current++,
            text: strings.streetPop.coins(e.coins),
            tone: 'gold',
            offsetX: ((nextId.current * 47) % 120) - 60,
          });
        } else if (e.type === 'customerServed') {
          additions.push({
            id: nextId.current++,
            text: strings.streetPop.heartCoins(e.coins),
            tone: 'heart',
            offsetX: ((nextId.current * 47) % 120) - 60,
          });
        } else if (e.type === 'petPetted') {
          additions.push({
            id: nextId.current++,
            text: strings.streetPop.petReward(e.coins, e.gems),
            tone: 'heart',
            offsetX: ((nextId.current * 53) % 120) - 60,
          });
        } else if (e.type === 'freshBaked') {
          additions.push({
            id: nextId.current++,
            text: strings.streetPop.fresh(e.coins),
            tone: 'fresh',
            offsetX: ((nextId.current * 37) % 100) - 50,
          });
        }
      }
      if (additions.length > 0) {
        setPops((current) => [...current.slice(-4), ...additions]);
      }
    });
  }, [reduceMotion]);

  const finish = (id: number) => setPops((current) => current.filter((p) => p.id !== id));

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants">
      {pops.map((pop) => (
        <FloatingPill key={pop.id} pop={pop} onDone={finish} />
      ))}
    </View>
  );
}

function FloatingPill({ pop, onDone }: { pop: StreetPop; onDone: (id: number) => void }) {
  const t = useSharedValue(0);
  const { width } = Dimensions.get('window');

  useEffect(() => {
    t.set(
      withTiming(1, { duration: FLOAT_MS, easing: Easing.out(Easing.cubic) }, (finished) => {
        'worklet';
        if (finished) scheduleOnRN(onDone, pop.id);
      }),
    );
  }, [t, pop.id, onDone]);

  const style = useAnimatedStyle(() => {
    const p = t.get();
    return {
      opacity: interpolate(p, [0, 0.14, 0.72, 1], [0, 1, 1, 0]),
      transform: [
        { translateX: width / 2 + pop.offsetX - 44 },
        { translateY: 268 - p * 64 },
        { scale: interpolate(p, [0, 0.18, 1], [0.7, 1.04, 0.96]) },
      ],
    };
  });

  const pillStyle = pop.tone === 'heart' ? styles.heart : pop.tone === 'fresh' ? styles.fresh : styles.gold;
  const darkText = pop.tone === 'gold';

  return (
    <Animated.View style={[styles.pill, pillStyle, style]}>
      <Txt variant="small" style={darkText ? styles.darkText : styles.lightText}>
        {pop.text}
      </Txt>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pill: {
    position: 'absolute',
    top: 0,
    left: 0,
    minWidth: 88,
    paddingHorizontal: space.sm + 2,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gold: {
    backgroundColor: '#FFF2C6',
    borderColor: colors.cardEdge,
  },
  heart: {
    backgroundColor: colors.primary,
    borderColor: colors.primaryEdge,
  },
  fresh: {
    backgroundColor: colors.good,
    borderColor: '#235222',
  },
  darkText: { color: colors.ink, fontFamily: fonts.bodyBold },
  lightText: { color: colors.inkOnDark, fontFamily: fonts.bodyBold },
});
