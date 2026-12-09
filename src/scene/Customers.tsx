/**
 * Draws the walking customers and keeps the crowd moving. React only hears
 * about a customer appearing, leaving or being tipped; where each one is in
 * between is worked out on the UI thread from a shared clock.
 */
import { Circle, Group, matchFont, RoundedRect, Text } from '@shopify/react-native-skia';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { type SharedValue, useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';

import { customerArt, goodArt, ui } from '../art';
import { colors } from '../ui/theme';
import {
  type Crowd,
  type Customer,
  CUSTOMER_BASE_Y,
  customerAt,
  customerPose,
  emptyCrowd,
  markTipped,
  stepCrowd,
} from './crowd';
import { Sprite } from './sprites';

const TICK_MS = 400;
const COIN = 20;
const CRAVING_W = 42;
const CRAVING_H = 38;
const CRAVING_Y = CUSTOMER_BASE_Y - 94;

const tipFont = matchFont({
  fontFamily: Platform.select({ ios: 'Helvetica Neue', default: 'sans-serif' }),
  fontSize: 13,
  fontWeight: 'bold',
});

function newCrowd(): Crowd {
  const now = Date.now();
  return emptyCrowd(now, now);
}

/**
 * The crowd on the street. `openLots` are the lots with an open shop; with
 * none, or with motion reduced, the street stays empty. `cravingPool` lists
 * goods customers may crave as they visit.
 */
export function useCrowd(openLots: number[], streetWidth: number, still: boolean, cravingPool: string[] = []) {
  const [crowd, setCrowd] = useState(newCrowd);
  const lotsKey = openLots.join(',');
  const cravingKey = cravingPool.join(',');

  useEffect(() => {
    if (still) return;
    const lots = lotsKey === '' ? [] : lotsKey.split(',').map(Number);
    const pool = cravingKey === '' ? [] : cravingKey.split(',');
    const id = setInterval(() => setCrowd((c) => stepCrowd(c, Date.now(), lots, streetWidth, pool)), TICK_MS);
    return () => clearInterval(id);
  }, [still, lotsKey, cravingKey, streetWidth]);

  const customers = still ? [] : crowd.customers;

  // One clock for every customer, ticking only while someone is on the street.
  const clock = useSharedValue(0);
  const frame = useFrameCallback(() => {
    clock.value = Date.now();
  }, false);
  const busy = customers.length > 0;
  useEffect(() => {
    frame.setActive(busy);
  }, [busy, frame]);

  /** Finds the customer under a tap without consuming them yet. */
  const hitAt = (x: number, y: number): Customer | null => {
    if (still) return null;
    return customerAt(crowd, x, y, Date.now());
  };

  /** Marks a customer as rewarded and floats `amount` coins above them. */
  const markRewarded = (id: number, amount?: number) => {
    setCrowd((c) => markTipped(c, id, Date.now(), amount));
  };

  return { customers, clock, hitAt, markRewarded };
}

/** Every customer, drawn in street coordinates in front of the shops. */
export function Customers({
  customers,
  clock,
  pantry,
  besties,
}: {
  customers: Customer[];
  clock: SharedValue<number>;
  pantry: Record<string, number>;
  besties?: Set<number>;
}) {
  return (
    <>
      {customers.map((customer) => (
        <CustomerSprite
          key={customer.id}
          customer={customer}
          clock={clock}
          canServe={!!customer.craving && (pantry[customer.craving] ?? 0) > 0}
          bestie={besties?.has(customer.look) ?? false}
        />
      ))}
    </>
  );
}

function CustomerSprite({
  customer,
  clock,
  canServe,
  bestie,
}: {
  customer: Customer;
  clock: SharedValue<number>;
  canServe: boolean;
  bestie: boolean;
}) {
  const stand = customerArt(customer.look, 'stand');
  const step = customerArt(customer.look, 'step');
  const cravingIcon = customer.craving ? goodArt(customer.craving) : undefined;

  const transform = useDerivedValue(() => {
    const pose = customerPose(customer, clock.value);
    return [{ translateX: pose.x }, { translateY: CUSTOMER_BASE_Y - pose.lift }, { scaleX: pose.facing }];
  });
  const standOpacity = useDerivedValue(() => {
    const pose = customerPose(customer, clock.value);
    return pose.visible && !pose.stepping ? 1 : 0;
  });
  const stepOpacity = useDerivedValue(() => {
    const pose = customerPose(customer, clock.value);
    return pose.visible && pose.stepping ? 1 : 0;
  });
  const bagOpacity = useDerivedValue(() => {
    const pose = customerPose(customer, clock.value);
    return pose.visible && pose.bag ? 1 : 0;
  });
  // Thought bubble floats gently above a craving customer until served or leaving.
  const cravingTransform = useDerivedValue(() => {
    const pose = customerPose(customer, clock.value);
    const bob = Math.sin(clock.value / 320 + customer.id) * 2.5;
    return [{ translateX: pose.x }, { translateY: CRAVING_Y + bob }];
  });
  const cravingOpacity = useDerivedValue(() => {
    const pose = customerPose(customer, clock.value);
    return pose.visible && !pose.bag ? 1 : 0;
  });
  // The tip floats straight up from the customer and fades. It is not mirrored with them.
  const tipTransform = useDerivedValue(() => {
    const pose = customerPose(customer, clock.value);
    return [{ translateX: pose.x }, { translateY: CUSTOMER_BASE_Y - 72 - 30 * Math.max(0, pose.tip) }];
  });
  const tipOpacity = useDerivedValue(() => {
    const { tip } = customerPose(customer, clock.value);
    return tip < 0 ? 0 : 1 - tip * tip;
  });

  if (!stand || !step) return null;
  const tipLabel = customer.tipAmount !== undefined ? `+${customer.tipAmount}` : '';
  const tipTextW = tipLabel ? tipFont.measureText(tipLabel).width : 0;
  const pillW = tipLabel ? COIN + tipTextW + 14 : COIN + 8;

  return (
    <>
      <Group transform={transform}>
        <Group opacity={standOpacity}>
          <Sprite art={stand} cx={0} baseY={0} />
        </Group>
        <Group opacity={stepOpacity}>
          <Sprite art={step} cx={0} baseY={0} />
        </Group>
        {/* The shopping they leave with: a small paper bag carried in front. */}
        <Group opacity={bagOpacity}>
          <RoundedRect x={8} y={-27} width={13} height={15} r={2.5} color={colors.secondary} />
          <RoundedRect
            x={8}
            y={-27}
            width={13}
            height={15}
            r={2.5}
            color={colors.secondaryEdge}
            style="stroke"
            strokeWidth={1.5}
          />
          <RoundedRect
            x={11.5}
            y={-32}
            width={6}
            height={7}
            r={3}
            color={colors.secondaryEdge}
            style="stroke"
            strokeWidth={1.5}
          />
        </Group>
        {bestie && (
          <Group>
            <Circle cx={-12} cy={-54} r={5.5} color={colors.primary} />
            <Circle cx={-12} cy={-54} r={5.5} color={colors.panel} style="stroke" strokeWidth={1.5} />
          </Group>
        )}
      </Group>
      {cravingIcon && customer.tippedAt === null && (
        <Group transform={cravingTransform} opacity={cravingOpacity}>
          <RoundedRect
            x={-CRAVING_W / 2}
            y={-CRAVING_H / 2}
            width={CRAVING_W}
            height={CRAVING_H}
            r={12}
            color={colors.panel}
          />
          <RoundedRect
            x={-CRAVING_W / 2}
            y={-CRAVING_H / 2}
            width={CRAVING_W}
            height={CRAVING_H}
            r={12}
            color={canServe ? colors.ring : colors.cardEdge}
            style="stroke"
            strokeWidth={canServe ? 3 : 2}
          />
          <Circle cx={0} cy={CRAVING_H / 2 + 4} r={3} color={colors.panel} />
          <Circle cx={0} cy={CRAVING_H / 2 + 4} r={3} color={canServe ? colors.ring : colors.cardEdge} style="stroke" strokeWidth={1.5} />
          <Sprite
            art={cravingIcon}
            cx={0}
            baseY={12}
            scale={26 / Math.max(cravingIcon.w, cravingIcon.h)}
          />
        </Group>
      )}
      {customer.tippedAt !== null && (
        <Group transform={tipTransform} opacity={tipOpacity}>
          <RoundedRect x={-pillW / 2} y={-14} width={pillW} height={26} r={13} color={colors.panel} />
          <RoundedRect
            x={-pillW / 2}
            y={-14}
            width={pillW}
            height={26}
            r={13}
            color={colors.cardEdge}
            style="stroke"
            strokeWidth={1.5}
          />
          <Sprite
            art={ui.ui_coin}
            cx={tipLabel ? -pillW / 2 + 6 + COIN / 2 : 0}
            baseY={9}
            scale={COIN / ui.ui_coin.h}
          />
          {tipLabel !== '' && (
            <Text x={-pillW / 2 + 8 + COIN} y={4} text={tipLabel} font={tipFont} color={colors.ink} />
          )}
        </Group>
      )}
    </>
  );
}
