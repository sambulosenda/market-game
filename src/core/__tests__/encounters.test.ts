import { describe, expect, it } from 'vitest';

import {
  createInitialState,
  deserializeSave,
  encounterReady,
  refreshEncounter,
  resolveEncounter,
  SAVE_VERSION,
  serializeSave,
  viewEncounter,
} from '..';
import { T0, testContent } from './fixtures';

const DAY = 24 * 60 * 60 * 1000;

describe('daily townsperson mini-stories', () => {
  it('stays locked at Level 1 and unlocks from Level 2 with a deterministic story and good', () => {
    const lv1 = refreshEncounter(createInitialState(testContent, T0, 5), testContent, T0, 0);
    expect(encounterReady(lv1, testContent)).toBe(false);
    expect(viewEncounter(lv1, testContent)).toBeNull();

    const lv2 = refreshEncounter({ ...lv1, level: 2 }, testContent, T0, 0);
    expect(encounterReady(lv2, testContent)).toBe(true);
    const view = viewEncounter(lv2, testContent)!;
    expect(view.look).toBeGreaterThanOrEqual(1);
    expect(view.look).toBeLessThanOrEqual(8);
    expect(testContent.goods[view.good]).toBeDefined();
    expect(view.resolved).toBeNull();
  });

  it('allows helping with a pantry good for generous coins, gems, hearts, and Rush charge', () => {
    const base = refreshEncounter({ ...createInitialState(testContent, T0, 5), level: 2 }, testContent, T0, 0);
    const view = viewEncounter(base, testContent)!;

    // Without the good in pantry, help fails cleanly with missing_goods.
    const fail = resolveEncounter(base, testContent, 'help', T0);
    expect(fail).toEqual({ ok: false, reason: 'missing_goods' });

    // With 1 of the requested good in pantry, help succeeds.
    const stocked = { ...base, pantry: { ...base.pantry, [view.good]: 1 } };
    const res = resolveEncounter(stocked, testContent, 'help', T0);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.pantry[view.good] ?? 0).toBe(0);
    expect(res.state.wallet.coins).toBe(base.wallet.coins + view.helpCoins);
    expect(res.state.wallet.gems).toBe(base.wallet.gems + view.helpGems);
    expect(res.state.friendship.hearts[String(view.look)]).toBe(view.helpHearts);
    expect(res.state.rush.charge).toBe(view.helpRushCharge);
    expect(res.state.album.customers).toContain(view.look);
    expect(encounterReady(res.state, testContent)).toBe(false);

    // Cannot resolve the same day's encounter twice.
    expect(resolveEncounter(res.state, testContent, 'cheer', T0)).toEqual({
      ok: false,
      reason: 'encounter_already_done',
    });
  });

  it('always allows the free warm-word choice and refreshes with a fresh story the next day', () => {
    const base = refreshEncounter({ ...createInitialState(testContent, T0, 5), level: 2 }, testContent, T0, 0);
    const view = viewEncounter(base, testContent)!;

    const res = resolveEncounter(base, testContent, 'cheer', T0);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.wallet.coins).toBe(base.wallet.coins + view.cheerCoins);
    expect(res.state.wallet.gems).toBe(base.wallet.gems);
    expect(res.state.friendship.hearts[String(view.look)]).toBe(view.cheerHearts);
    expect(res.state.encounter.resolved).toBe('cheer');

    // Next local day rotates to a fresh unresolved story.
    const tomorrow = refreshEncounter(res.state, testContent, T0 + DAY, 0);
    expect(encounterReady(tomorrow, testContent)).toBe(true);
    expect(tomorrow.encounter.day).toBe(res.state.encounter.day + 1);
    expect(tomorrow.encounter.storyIndex).not.toBe(res.state.encounter.storyIndex);
    expect(tomorrow.encounter.resolved).toBeNull();
  });

  it('migrates save v11 cleanly to v12 and round-trips through serialization', () => {
    const s = refreshEncounter({ ...createInitialState(testContent, T0, 5), level: 2 }, testContent, T0, 0);
    const json = serializeSave(s);
    const parsed = deserializeSave(json, testContent);
    expect(parsed.version).toBe(SAVE_VERSION);
    expect(parsed.encounter).toEqual(s.encounter);

    const v11 = JSON.parse(json) as Record<string, unknown>;
    v11.version = 11;
    delete v11.encounter;
    const migrated = deserializeSave(JSON.stringify(v11), testContent);
    expect(migrated.version).toBe(12);
    expect(migrated.encounter.resolved).toBeNull();
  });
});
