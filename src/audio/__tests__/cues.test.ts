import { describe, expect, it } from 'vitest';

import { cueForEvents } from '../cues';

describe('audio cues', () => {
  it('maps game events to fitting sound cues', () => {
    expect(cueForEvents([])).toBeNull();
    expect(cueForEvents([{ type: 'batchStarted', shop: 'bakery', recipe: 'loaf', batchId: 1, endsAt: 10 }])).toBe(
      'pop',
    );
    expect(cueForEvents([{ type: 'batchCollected', shop: 'bakery', good: 'loaf', qty: 2 }])).toBe('collect');
    expect(cueForEvents([{ type: 'orderFilled', orderId: 1, coins: 10, xp: 4 }])).toBe('coin');
    expect(cueForEvents([{ type: 'shopBought', shop: 'dairy' }])).toBe('build');
    expect(cueForEvents([{ type: 'decorBought', decor: 'flower_boxes', coins: 250 }])).toBe('build');
    expect(cueForEvents([{ type: 'rushStarted', endsAt: 1000 }])).toBe('rush');
    expect(cueForEvents([{ type: 'fairMilestoneClaimed', index: 2, coins: 100, gems: 6, ribbon: true }])).toBe(
      'fanfare',
    );
    expect(cueForEvents([{ type: 'batchCancelled', shop: 'bakery', recipe: 'loaf', batchId: 2 }])).toBe('cancel');
  });

  it('picks the highest-priority celebratory cue when several events fire together', () => {
    expect(
      cueForEvents([
        { type: 'orderFilled', orderId: 1, coins: 20, xp: 10 },
        { type: 'levelUp', level: 2, gems: 3, unlocks: { shops: [], recipes: [], landmarks: [] } },
      ]),
    ).toBe('fanfare');
    expect(
      cueForEvents([
        { type: 'batchCollected', shop: 'bakery', good: 'loaf', qty: 1 },
        { type: 'masteryStarEarned', good: 'loaf', stars: 1 },
      ]),
    ).toBe('fanfare');
  });
});
