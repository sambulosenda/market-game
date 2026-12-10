import { Canvas, Circle, Group, matchFont, Path, Rect, RoundedRect, Skia, Text } from '@shopify/react-native-skia';
import { useEffect, useMemo, useRef } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import {
  cancelAnimation,
  type SharedValue,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  withDecay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { backgrounds, emptyPlotArt, goodArt, landmarkArt, shopArt, signArt, ui } from '../art';
import { content } from '../content';
import {
  activePets,
  activeSeason,
  canAffordShop,
  canRestoreLandmark,
  canUpgradeShop,
  cravingCoins,
  isBestie,
  isRushActive,
  orderableGoods,
  petCooldownMs,
  type ShopView,
  tipCoins,
  viewShop,
} from '../core';
import { gameStore, useGame } from '../store';
import { haptics } from '../ui/haptics';
import { tapLot } from '../ui/lotActions';
import { goToShopForGood } from '../ui/navigation';
import { strings } from '../ui/strings';
import { colors } from '../ui/theme';
import { toast } from '../ui/uiStore';
import { useNow } from '../ui/useNow';
import { useReduceMotion } from '../ui/useReduceMotion';
import { DriftingClouds, EveningWindowGlow, RushSparkles, StreetParticles, useSkyClock } from './Ambience';
import { registerShopAnchor, registerStreetScroller } from './anchors';
import { seasonOverlayTint, streetAtmosphere } from './atmosphere';
import { Customers, useCrowd } from './Customers';
import { StreetDecorations } from './Decorations';
import { LandmarkMagic, ShopFloraMagic } from './LandmarkMagic';
import { GROUND_Y, LOT_WIDTH, lotAt, lotX, PARALLAX, SCENE_HEIGHT, SHOP_BASE_Y, streetWidth } from './layout';
import { petAt, StreetPets } from './Pets';
import { Sprite, TiledBand } from './sprites';
import { Smoke, Structure, Swinging, useAmbientPhase } from './Structure';

const RING_RADIUS = 24;
const BUBBLE = ui.ui_ready_bubble;
/** Where the rooftops and street strips sit, from the top of the scene. */
const ROOFTOPS_Y = GROUND_Y - 2 - backgrounds.bg_rooftops.h;
const STREET_Y = SCENE_HEIGHT - backgrounds.bg_street.h;

/** From level 2 a shop is a building with a chimney, this far across its art. Level 1 is a market stall. */
const CHIMNEY_X = 0.805;
const hasChimney = (level: number) => level >= 2;

const font = matchFont({
  fontFamily: Platform.select({ ios: 'Helvetica Neue', default: 'sans-serif' }),
  fontSize: 14,
  fontWeight: 'bold',
});

const ringPath = Skia.PathBuilder.Make().addCircle(0, 0, RING_RADIUS).detach();

/** The y of the centre of a shop's indicator: just above the building, kept on screen. */
function indicatorY(shopHeight: number): number {
  return Math.max(BUBBLE.h / 2 + 4, SHOP_BASE_Y - shopHeight - BUBBLE.h / 2 - 2);
}

/**
 * The street: one Skia canvas the width of the screen. A pan gesture moves a
 * scroll offset on the UI thread, and three layers follow it at different
 * speeds for parallax. Taps are mapped back to street coordinates to find
 * the lot underneath.
 */
export function Street() {
  const { width } = useWindowDimensions();
  const lotCount = content.street.lotCount;
  const fullWidth = streetWidth(lotCount);
  const maxScroll = Math.max(0, fullWidth - width);

  const game = useGame((s) => s.game);
  const now = useNow(1000);
  const still = useReduceMotion();
  const season = activeSeason(game, content);
  const seasonTint = seasonOverlayTint(season);
  const atmosphere = useMemo(() => streetAtmosphere(new Date(now).getHours()), [now]);
  const lightsOn = atmosphere.lightsOn || season === 'winter';
  const skyClock = useSkyClock(still);
  const rushActive = isRushActive(game, now);
  const pets = useMemo(() => activePets(game, content), [game]);
  const readyPets = useMemo(
    () => new Set(pets.filter((id) => petCooldownMs(game, content, id, now) === 0)),
    [game, pets, now],
  );
  const besties = useMemo(() => {
    const set = new Set<number>();
    for (let look = 1; look <= content.economy.collections.customerLooks; look++) {
      if (isBestie(game, content, look)) set.add(look);
    }
    return set;
  }, [game]);

  const shopsByLot = useMemo(() => {
    const map = new Map<number, string>();
    for (const shop of Object.values(content.shops)) map.set(shop.lot, shop.id);
    return map;
  }, []);

  const landmarksByLot = useMemo(() => {
    const map = new Map<number, string>();
    for (const landmark of Object.values(content.landmarks)) map.set(landmark.lot, landmark.id);
    return map;
  }, []);

  const views = useMemo(() => {
    const out: Record<string, ShopView> = {};
    for (const id of Object.keys(game.shops)) out[id] = viewShop(game, content, id, now);
    return out;
  }, [game, now]);

  // --- walking customers ---------------------------------------------------
  const openLots = useMemo(
    () =>
      Object.keys(game.shops)
        .map((id) => content.shops[id]?.lot)
        .filter((lot) => lot !== undefined)
        .sort((a, b) => a - b),
    [game.shops],
  );
  const cravingPool = useMemo(() => orderableGoods(game, content), [game]);
  const crowd = useCrowd(openLots, fullWidth, still, cravingPool);

  // --- scrolling ---------------------------------------------------------
  const scrollX = useSharedValue(0);
  const panStart = useSharedValue(0);
  const pan = usePanGesture({
    activeOffsetX: [-8, 8],
    onActivate: () => {
      'worklet';
      cancelAnimation(scrollX);
      panStart.value = scrollX.value;
    },
    onUpdate: (e) => {
      'worklet';
      scrollX.value = Math.min(maxScroll, Math.max(0, panStart.value - e.translationX));
    },
    onDeactivate: (e) => {
      'worklet';
      scrollX.value = withDecay({
        velocity: -e.velocityX,
        clamp: [0, maxScroll],
      });
    },
  });

  // --- tapping -----------------------------------------------------------
  // Every lot gives tap feedback: a short squash and spring back, plus a haptic.
  const pressedLot = useSharedValue(-1);
  const bounce = useSharedValue(1);
  const tap = useTapGesture({
    runOnJS: true,
    onActivate: (e) => {
      const tapX = e.x + scrollX.value;
      // Check street pets first so tapping Marmalade, Biscuit, or Pip feels effortless.
      const hitPet = petAt(pets, tapX, e.y);
      if (hitPet) {
        const store = gameStore.getState();
        const cfg = content.economy.pets.find((p) => p.id === hitPet);
        const failed = store.petCompanion(hitPet);
        if (failed === null) {
          haptics.success();
        } else if (cfg) {
          haptics.light();
          const left = petCooldownMs(store.game, content, hitPet, Date.now());
          toast(strings.pets.sleeping(cfg.name, strings.remaining(left)));
        }
        return;
      }
      // A customer stands in front of the shops, so a tap on one is theirs.
      const hit = crowd.hitAt(tapX, e.y);
      if (hit) {
        const store = gameStore.getState();
        const tapNow = Date.now();
        if (hit.craving) {
          const goodName = content.goods[hit.craving]?.name ?? hit.craving;
          const who = strings.customerName(hit.look);
          const coins = cravingCoins(content, hit.craving, store.game, tapNow);
          const served = store.serveCustomer(hit.craving, hit.look);
          if (served === null) {
            crowd.markRewarded(hit.id, coins);
            haptics.success();
            toast(strings.customer.served(who, goodName, coins));
          } else {
            haptics.light();
            toast(strings.customer.wants(who, goodName));
            goToShopForGood(hit.craving);
          }
          return;
        }
        const coins = tipCoins(store.game, content, hit.look, tapNow);
        crowd.markRewarded(hit.id, coins);
        haptics.light();
        store.tipCustomer(hit.look);
        return;
      }
      const lot = lotAt(tapX, e.y, lotCount);
      if (lot === null) return;
      pressedLot.value = lot;
      bounce.value = withSequence(withTiming(0.93, { duration: 70 }), withSpring(1, { damping: 8, stiffness: 300 }));
      tapLot(lot);
    },
  });
  const gesture = useCompetingGestures(pan, tap);

  // --- where shops are on screen, for effects drawn above the canvas -------
  const container = useRef<React.ComponentRef<typeof View>>(null);
  useEffect(() => {
    registerShopAnchor(
      (shopId) =>
        new Promise((resolve) => {
          const shop = content.shops[shopId];
          const node = container.current;
          if (!shop || !node) return resolve(null);
          node.measureInWindow((x, y) => {
            const cx = lotX(shop.lot) + LOT_WIDTH / 2 - scrollX.value;
            const owned = gameStore.getState().game.shops[shopId];
            const height = owned ? (shopArt(shopId, owned.level)?.h ?? 0) : emptyPlotArt.h;
            resolve({
              x: x + Math.min(width, Math.max(0, cx)),
              y: y + indicatorY(height),
            });
          });
        }),
    );
    return () => registerShopAnchor(null);
  }, [scrollX, width]);

  useEffect(() => {
    registerStreetScroller((lot) => {
      const target = Math.min(maxScroll, Math.max(0, lotX(lot) + LOT_WIDTH / 2 - width / 2));
      cancelAnimation(scrollX);
      if (still) scrollX.value = target;
      else scrollX.value = withSpring(target, { damping: 20, stiffness: 180 });
    });
    return () => registerStreetScroller(null);
  }, [scrollX, width, maxScroll, still]);

  // --- layer transforms ----------------------------------------------------
  const skyTransform = useDerivedValue(() => [{ translateX: -scrollX.value * PARALLAX.sky }]);
  const roofTransform = useDerivedValue(() => [{ translateX: -scrollX.value * PARALLAX.rooftops }]);
  const streetTransform = useDerivedValue(() => [{ translateX: -scrollX.value * PARALLAX.street }]);

  const readySummary = Object.entries(views)
    .map(([id, v]) => strings.a11y.shopLot(content.shops[id].name, v.readyCount))
    .join('. ');

  return (
    <View
      ref={container}
      style={styles.container}
      accessible
      accessibilityLabel={`${strings.a11y.street} ${readySummary}`}
    >
      <GestureDetector gesture={gesture}>
        <Canvas style={{ width, height: SCENE_HEIGHT }}>
          <Group transform={skyTransform}>
            <TiledBand art={backgrounds.bg_sky} y={0} width={width + maxScroll * PARALLAX.sky} />
            <DriftingClouds width={width + maxScroll * PARALLAX.sky} clock={skyClock} period={atmosphere.period} />
          </Group>
          {atmosphere.skyTint !== '' && (
            <Rect x={0} y={0} width={width} height={GROUND_Y} color={atmosphere.skyTint} />
          )}
          {seasonTint !== '' && <Rect x={0} y={0} width={width} height={GROUND_Y} color={seasonTint} />}
          <Group transform={roofTransform}>
            <TiledBand art={backgrounds.bg_rooftops} y={ROOFTOPS_Y} width={width + maxScroll * PARALLAX.rooftops} />
          </Group>
          {atmosphere.skyTint !== '' && (
            <Rect x={0} y={ROOFTOPS_Y} width={width} height={GROUND_Y - ROOFTOPS_Y} color={atmosphere.skyTint} />
          )}
          <Group transform={streetTransform}>
            <TiledBand art={backgrounds.bg_street} y={STREET_Y} width={fullWidth} />
            {atmosphere.groundTint !== '' && (
              <Rect x={0} y={GROUND_Y} width={fullWidth} height={SCENE_HEIGHT - GROUND_Y} color={atmosphere.groundTint} />
            )}
            {Array.from({ length: lotCount }, (_, lot) => {
              const shopId = shopsByLot.get(lot);
              const owned = shopId ? game.shops[shopId] : undefined;
              const building = shopId && owned ? shopArt(shopId, owned.level) : undefined;
              const view = shopId ? views[shopId] : undefined;
              // A landmark shows, in ruins, from the level that unlocks it.
              const landmarkId = landmarksByLot.get(lot);
              const landmark =
                landmarkId && game.level >= content.unlockLevel.landmarks[landmarkId]
                  ? landmarkArt(landmarkId, game.landmarks[landmarkId]?.stage ?? 0)
                  : undefined;
              const art = building ?? landmark ?? emptyPlotArt;
              const stage = owned?.level ?? (landmarkId ? (game.landmarks[landmarkId]?.stage ?? 0) : 0);
              // Neighbouring shops loop out of step with each other.
              const offset = (lot * 0.37) % 1;
              return (
                <Lot
                  key={lot}
                  lot={lot}
                  pressedLot={pressedLot}
                  bounce={bounce}
                  scrollX={scrollX}
                  viewWidth={width}
                  still={still}
                >
                  {(phase) => (
                    <>
                      <Structure
                        art={art}
                        stage={stage}
                        phase={phase}
                        offset={offset}
                        sway={!!building && !hasChimney(owned?.level ?? 0)}
                        still={still}
                      >
                        {shopId && building && (
                          <>
                            {hasChimney(owned?.level ?? 0) && (
                              <Smoke
                                x={(LOT_WIDTH - building.w) / 2 + building.w * CHIMNEY_X}
                                y={SHOP_BASE_Y - building.h + 4}
                                phase={phase}
                                offset={offset}
                                still={still}
                              />
                            )}
                            <ShopSign
                              shopId={shopId}
                              shopWidth={building.w}
                              shopHeight={building.h}
                              phase={phase}
                              offset={offset}
                              still={still}
                            />
                            <ShopFloraMagic shopId={shopId} phase={phase} still={still} />
                          </>
                        )}
                        {landmarkId && landmark && (
                          <LandmarkMagic landmarkId={landmarkId} stage={stage} phase={phase} still={still} />
                        )}
                      </Structure>
                      {shopId && building && view && (
                        <Group transform={[{ translateX: LOT_WIDTH / 2 }, { translateY: indicatorY(building.h) }]}>
                          <ShopIndicator view={view} clock={game.clock} phase={phase} still={still} />
                        </Group>
                      )}
                      {shopId && building && canUpgradeShop(game, content, shopId) && (
                        <ActionBadge
                          x={(LOT_WIDTH + building.w) / 2 - 14}
                          y={SHOP_BASE_Y - building.h + 14}
                        />
                      )}
                      {landmarkId && landmark && canRestoreLandmark(game, content, landmarkId) && (
                        <ActionBadge x={LOT_WIDTH / 2 + 54} y={SHOP_BASE_Y - landmark.h + 18} />
                      )}
                      {!building && !landmark && shopId && (
                        <PlotTag
                          shopId={shopId}
                          level={game.level}
                          affordable={canAffordShop(game, content, shopId)}
                        />
                      )}
                      {!building && !landmark && landmarkId && <LockTag />}
                    </>
                  )}
                </Lot>
              );
            })}
            <EveningWindowGlow lots={openLots} lightsOn={lightsOn} />
            <StreetDecorations
              decor={game.decor}
              openLots={openLots}
              lotCount={lotCount}
              lightsOn={lightsOn}
            />
            <RushSparkles openLots={openLots} clock={skyClock} active={rushActive} still={still} />
            <StreetPets pets={pets} ready={readyPets} clock={skyClock} still={still} />
            <Customers customers={crowd.customers} clock={crowd.clock} pantry={game.pantry} besties={besties} />
          </Group>
          <StreetParticles width={width} clock={skyClock} period={atmosphere.period} season={season} still={still} />
        </Canvas>
      </GestureDetector>
    </View>
  );
}

/** One lot. Scales about the middle of its base while it is the lot being pressed. */
function Lot({
  lot,
  pressedLot,
  bounce,
  scrollX,
  viewWidth,
  still,
  children,
}: {
  lot: number;
  pressedLot: SharedValue<number>;
  bounce: SharedValue<number>;
  scrollX: SharedValue<number>;
  viewWidth: number;
  still: boolean;
  /** Draws the lot, given the phase of its ambient loop. */
  children: (phase: SharedValue<number>) => React.ReactNode;
}) {
  const phase = useAmbientPhase(lot, scrollX, viewWidth, still);
  // Plain numbers only inside worklets: they run on the UI thread and cannot call ordinary JS functions.
  const x = lotX(lot);
  const transform = useDerivedValue(() => {
    const scale = pressedLot.value === lot ? bounce.value : 1;
    return [
      { translateX: x + LOT_WIDTH / 2 },
      { translateY: SHOP_BASE_Y },
      { scale },
      { translateX: -LOT_WIDTH / 2 },
      { translateY: -SHOP_BASE_Y },
    ];
  });
  return <Group transform={transform}>{children(phase)}</Group>;
}

/** The hanging sign, a separate layer from the building, swinging from its top-left corner. */
function ShopSign({
  shopId,
  shopWidth,
  shopHeight,
  phase,
  offset,
  still,
}: {
  shopId: string;
  shopWidth: number;
  shopHeight: number;
  phase: SharedValue<number>;
  offset: number;
  still: boolean;
}) {
  const art = signArt(shopId);
  if (!art) return null;
  const left = (LOT_WIDTH - shopWidth) / 2;
  return (
    <Swinging
      art={art}
      x={left + 4}
      y={SHOP_BASE_Y - shopHeight - art.h * 0.45}
      phase={phase}
      offset={offset}
      still={still}
    />
  );
}

const TAG_Y = SHOP_BASE_Y - emptyPlotArt.h / 2;

function LockTag() {
  return <Sprite art={ui.ui_lock} cx={LOT_WIDTH / 2} baseY={TAG_Y + ui.ui_lock.h * 0.4} scale={0.8} />;
}

/** A small circular badge indicating a shop can be upgraded or a landmark stage restored. */
function ActionBadge({ x, y }: { x: number; y: number }) {
  const label = '↑';
  const labelWidth = font.measureText(label).width;
  return (
    <Group transform={[{ translateX: x }, { translateY: y }]}>
      <Circle cx={0} cy={0} r={13} color={colors.ring} />
      <Circle cx={0} cy={0} r={13} color={colors.panel} style="stroke" strokeWidth={2.5} />
      <Text x={-labelWidth / 2} y={5} text={label} font={font} color={colors.inkOnDark} />
    </Group>
  );
}

/** What stands on a shop's plot before it is bought: a lock, or its price once the level is reached. */
function PlotTag({ shopId, level, affordable }: { shopId: string; level: number; affordable: boolean }) {
  if (level < content.unlockLevel.shops[shopId]) return <LockTag />;
  const label = strings.number(content.shops[shopId].levels[0].cost);
  const textWidth = font.measureText(label).width;
  const coin = 22;
  const width = coin + 6 + textWidth + 24;
  const x = (LOT_WIDTH - width) / 2;
  return (
    <Group>
      <RoundedRect
        x={x}
        y={TAG_Y - 18}
        width={width}
        height={36}
        r={18}
        color={affordable ? colors.ring : colors.panel}
      />
      <RoundedRect
        x={x}
        y={TAG_Y - 18}
        width={width}
        height={36}
        r={18}
        color={affordable ? colors.panel : colors.cardEdge}
        style="stroke"
        strokeWidth={affordable ? 2.5 : 2}
      />
      <Sprite art={ui.ui_coin} cx={x + 12 + coin / 2} baseY={TAG_Y + coin / 2} scale={coin / ui.ui_coin.h} />
      <Text
        x={x + 12 + coin + 6}
        y={TAG_Y + 5}
        text={label}
        font={font}
        color={affordable ? colors.inkOnDark : colors.ink}
      />
    </Group>
  );
}

/** A progress ring while baking, a bobbing ready bubble when done, or a gentle idle cue when empty. */
function ShopIndicator({
  view,
  clock,
  phase,
  still,
}: {
  view: ShopView;
  clock: number;
  phase: SharedValue<number>;
  still: boolean;
}) {
  const start = useSharedValue(0);
  const floor = useSharedValue(clock);
  const duration = useSharedValue(1);
  const wallClock = useSharedValue(clock);

  const active = view.active;
  useEffect(() => {
    start.value = active?.batch.startAt ?? 0;
    duration.value = active?.batch.durationMs ?? 1;
    floor.value = clock;
  }, [active?.batch.startAt, active?.batch.durationMs, clock, start, duration, floor]);

  // Runs on the UI thread each frame, so the ring fills smoothly at 60 fps
  // without re-rendering React. Paused when nothing is baking.
  const frame = useFrameCallback(() => {
    // Never step backwards, even if the device clock does mid-bake.
    wallClock.value = Math.max(wallClock.value, Date.now());
  }, false);
  useEffect(() => {
    frame.setActive(!!active);
  }, [active, frame]);

  const progress = useDerivedValue(() =>
    // Never earlier than the last time the game saw: a clock set backwards grants no progress.
    Math.min(1, Math.max(0, (Math.max(wallClock.value, floor.value) - start.value) / duration.value)),
  );
  const bobTransform = useDerivedValue(() => [
    { translateY: still ? 0 : Math.sin(phase.value * Math.PI * 4) * 3.5 },
  ]);

  if (view.readyCount > 0) {
    const first = view.batches.find((b) => b.status === 'ready');
    const icon = first ? goodArt(content.recipes[first.batch.recipe].output) : undefined;
    const label = `${view.readyCount}`;
    const labelWidth = font.measureText(label).width;
    // The bubble's tail takes roughly the bottom fifth, so the icon sits a little above centre.
    return (
      <Group transform={bobTransform}>
        <Sprite art={BUBBLE} cx={0} baseY={BUBBLE.h / 2} />
        {icon && <Sprite art={icon} cx={0} baseY={BUBBLE.h * 0.5 - 16} scale={30 / Math.max(icon.w, icon.h)} />}
        <Circle cx={BUBBLE.w / 2 - 6} cy={-BUBBLE.h / 2 + 6} r={11} color={colors.accent} />
        <Text
          x={BUBBLE.w / 2 - 6 - labelWidth / 2}
          y={-BUBBLE.h / 2 + 11}
          text={label}
          font={font}
          color={colors.inkOnDark}
        />
      </Group>
    );
  }

  if (!active) {
    // Subtle idle cue so empty shops are easy to spot while scrolling the street.
    const plus = '+';
    const plusW = font.measureText(plus).width;
    return (
      <Group>
        <Circle cx={0} cy={4} r={14} color={colors.panel} />
        <Circle cx={0} cy={4} r={14} color={colors.panelEdge} style="stroke" strokeWidth={2} />
        <Text x={-plusW / 2} y={9} text={plus} font={font} color={colors.inkSoft} />
      </Group>
    );
  }
  const icon = goodArt(content.recipes[active.batch.recipe].output);
  return (
    <Group>
      <Circle cx={0} cy={0} r={RING_RADIUS + 5} color={colors.panel} />
      {icon && <Sprite art={icon} cx={0} baseY={14} scale={28 / Math.max(icon.w, icon.h)} />}
      <Path path={ringPath} color={colors.panelEdge} style="stroke" strokeWidth={6} />
      <Group transform={[{ rotate: -Math.PI / 2 }]}>
        <Path path={ringPath} color={colors.ring} style="stroke" strokeWidth={6} strokeCap="round" end={progress} />
      </Group>
    </Group>
  );
}

const styles = StyleSheet.create({
  container: { height: SCENE_HEIGHT, backgroundColor: colors.sky },
});
