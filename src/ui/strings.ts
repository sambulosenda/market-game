import type { FailReason } from '../core';

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/**
 * Every player-facing string lives here, ready for translation later.
 * Good, shop and landmark names come from the content config.
 */
export const strings = {
  number: (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','),
  close: 'Close',
  ok: 'Lovely',
  level: (n: number) => `Level ${n}`,

  // Timers
  duration: (sec: number) => {
    const s = Math.max(1, Math.round(sec));
    if (s < 60) return `${s}s`;
    if (s < 3600) return s % 60 === 0 ? `${s / 60}m` : `${Math.floor(s / 60)}m ${s % 60}s`;
    const m = Math.round((s % 3600) / 60);
    return m === 0 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 3600)}h ${m}m`;
  },
  remaining: (ms: number) => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    if (s >= 3600)
      return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  },

  // Shop sheet
  shopLevel: (level: number, max: number) => `Level ${level} of ${max}`,
  queue: (used: number, size: number) => `Queue ${used}/${size}`,
  queueNeeded: 'Queue needed',
  collect: (n: number) => (n === 1 ? 'Collect 1' : `Collect ${n}`),
  collectAll: (n: number) => `Collect all (${n})`,
  freshBaked: (coins: number) => `Fresh out of the oven! +${coins} bonus coins!`,
  streetPop: {
    coins: (n: number) => `+${n}`,
    heartCoins: (n: number) => `♥ +${n}`,
    fresh: (n: number) => `Fresh! +${n}`,
    petReward: (coins: number, gems: number) => {
      const parts = [coins > 0 ? `+${coins}` : '', gems > 0 ? `+${gems} ${plural(gems, 'gem', 'gems')}` : ''].filter(
        Boolean,
      );
      return parts.length > 0 ? `♥ ${parts.join(' · ')}` : '♥';
    },
  },
  queueFull: 'The queue is full. Collect something to make room.',
  queueCancelHint: 'Tap an up-next slot to cancel and return its ingredients.',
  batchCancelled: 'Removed from queue. Ingredients returned.',
  ready: 'Ready',
  waiting: 'Up next',
  emptySlot: 'Empty',
  recipes: 'Make',
  needBadge: (n: number) => `Need ${n}`,
  queuedBadge: 'On order',
  needs: 'Needs',
  have: (owned: number, needed: number) => `${owned}/${needed}`,
  recipeAtLevel: (level: number) => `Unlocks at level ${level}`,
  recipeAtShopLevel: (level: number) => `Needs shop level ${level}`,
  upgrade: 'Upgrade',
  upgradeShopGain: (queue: number, fasterPercent: number, recipes: string[]) =>
    [
      `Queue of ${queue}`,
      fasterPercent > 0 ? `${fasterPercent}% faster` : '',
      recipes.length ? `New: ${recipes.join(', ')}` : '',
    ]
      .filter(Boolean)
      .join(' · '),
  shopMaxLevel: 'This shop is at its top level.',
  buyShop: 'Open shop',
  shopForSale: 'This plot is ready for a new shop.',
  shopLocked: (level: number) => `Opens at level ${level}`,
  shopMakes: 'Makes',

  // Order board
  orders: 'Orders',
  fill: 'Fill',
  skip: 'Skip',
  skipConfirm: 'Skip?',
  specialOrder: 'Special',
  specialOrderBy: (name: string) => `${name}'s Special`,
  orderReady: 'Ready to fill',
  nextOrderIn: (time: string) => `New order in ${time}`,
  ordersHint: 'Tap any missing item to open its shop. Tap neighbours on the street for tips.',
  guide: {
    bake: (shop: string) => `Tap the ${shop} above to start baking.`,
    collect: (shop: string) => `Ready to pick up! Tap the ${shop} to collect.`,
    fill: 'Order ready — tap Fill below to earn coins and XP!',
    waiting: 'Baking now. Tap neighbours walking on the street for bonus coins.',
    buySecond: (shop: string) => `Enough coins! Swipe right to open the ${shop}.`,
    meetNeighbours: 'Tip: tap neighbours on the street to serve cravings and collect tips.',
  },

  // Market Rush & Streaks
  rush: {
    title: 'Market Rush',
    charge: (n: number, needed: number) => `${n}/${needed}`,
    start: 'Start Market Rush!',
    hint: (speed: number, coins: number) => `${speed}% faster baking · +${coins}% order coins`,
    active: (time: string) => `Market Rush · ${time}`,
    started: (speed: number, coins: number) => `Market Rush! ${speed}% faster & +${coins}% coins!`,
    streak: (n: number) => `${n}× streak`,
  },

  // Street customers & named townspeople
  townspeople: [
    { name: 'Clara', bio: 'Never misses morning scones.' },
    { name: 'Arthur', bio: 'Collects antique teapots.' },
    { name: 'Mei', bio: 'Knows every recipe in town.' },
    { name: 'Barnaby', bio: 'Always saves room for cake.' },
    { name: 'Nora', bio: 'Paints the street at sunset.' },
    { name: 'Theo', bio: 'Hurrying to catch the 8:15.' },
    { name: 'Poppy', bio: 'Brings home lavender every week.' },
    { name: 'Gideon', bio: 'Retired baker with high standards.' },
  ] as const,
  customerName: (look: number) => strings.townspeople[(look - 1) % strings.townspeople.length]?.name ?? `Customer ${look}`,
  customerBio: (look: number) => strings.townspeople[(look - 1) % strings.townspeople.length]?.bio ?? '',
  customer: {
    served: (who: string, good: string, coins: number) => `Served ${who}'s ${good} for ${coins} coins!`,
    wants: (who: string, good: string) => `${who} is craving ${good}.`,
  },

  // Street decorations
  decor: {
    button: 'Decor',
    title: 'Street decor',
    subtitle: (owned: number, total: number) => `${owned} of ${total} placed`,
    hint: 'Decorate your street with permanent charm upgrades and active-play bonuses.',
    sectionDecor: 'Street charm',
    sectionSeasons: 'Street seasons',
    seasonsHint: 'Switch seasons anytime once unlocked via Fair Ribbons, coins, or Market Club.',
    seasonActive: 'Active',
    seasonUse: 'Use',
    seasonRibbonHint: (ribbons: number) => `Free at ${ribbons} ${plural(ribbons, 'Fair Ribbon', 'Fair Ribbons')}`,
    sectionPets: 'Street pets',
    petsHint: 'Adopt cozy companions that live on your street and share gifts when petted.',
    buy: 'Place',
    placed: 'Placed',
    unlocksAt: (level: number) => `Unlocks at level ${level}`,
    placedToast: (name: string) => `${name} added to your street!`,
    bonus: {
      tip_coins: (percent: number) => `Customer tips pay ${percent}% more coins`,
      craving_coins: (percent: number) => `Street cravings pay ${percent}% more coins`,
      rush_duration: (percent: number) => `Market Rush lasts ${percent}% longer`,
      rush_coins: (percent: number) => `Market Rush adds +${percent}% extra order coins`,
      rush_speed: (percent: number) => `Market Rush bakes ${percent}% faster`,
      fair_gems: (gems: number) => `+${gems} bonus ${plural(gems, 'gem', 'gems')} on weekly Fair completion`,
    },
  },

  // Cozy street pets
  pets: {
    adopt: 'Adopt',
    clubBadge: 'Market Club',
    petNow: 'Pet ♥',
    readyIn: (time: string) => `Ready in ${time}`,
    adopted: (name: string) => `${name} moved onto Market Street!`,
    sleeping: (name: string, time: string) => `${name} is napping · ready in ${time}`,
    petted: (name: string, coins: number, gems: number, rush: number) => {
      const parts = [
        coins > 0 ? `+${coins} coins` : '',
        gems > 0 ? `+${gems} ${plural(gems, 'gem', 'gems')}` : '',
        rush > 0 ? `+${rush} Rush` : '',
      ].filter(Boolean);
      return `${name} loved that! ${parts.join(' · ')}`;
    },
    desc: {
      cat: 'Bakery Cat · Naps by the Bakery',
      pup: 'Market Pup · Trots along the street',
      bird: 'Songbird · Perches on shop signs',
    } as Record<string, string>,
  },

  // Live 2-hour Market Forecast surges
  forecast: {
    sweet_tooth: {
      title: 'Sweet Tooth',
      short: (percent: number) => `+${percent}% cravings`,
      desc: (percent: number) => `Street cravings pay +${percent}% coins`,
    },
    busy_cobblestones: {
      title: 'Busy Street',
      short: (mult: number, hearts: number) => `${mult}× tips · +${hearts} ♥`,
      desc: (mult: number, hearts: number) => `${mult}× street tips & +${hearts} extra Friendship heart`,
    },
    fair_festival: {
      title: 'Fair Hour',
      short: (pts: number) => `+${pts} Fair pts`,
      desc: (pts: number) => `+${pts} bonus Weekly Fair points per order`,
    },
    rush_hour: {
      title: 'Rush Hour',
      short: (speed: number, coins: number) => `+${speed}% speed · +${coins}% coins`,
      desc: (speed: number, coins: number) => `Market Rush gains +${speed}% speed & +${coins}% coins`,
    },
  },

  // Weekly Market Fair
  fair: {
    button: 'Fair',
    endsIn: (time: string) => `Ends in ${time}`,
    featured: (shopName: string) => `Featured shop: ${shopName}`,
    howToEarn: (order: number, special: number, craving: number, themed: number, shopName: string) =>
      `+${order} pts per order · +${special} special · +${craving} craving · +${themed} per ${shopName} good`,
    points: (n: number, max: number) => `${n} / ${max} pts`,
    milestone: (pts: number) => `${pts} points`,
    ribbonBonus: '+1 Fair Ribbon',
    ribbons: (n: number) => `${n} ${plural(n, 'Fair Ribbon', 'Fair Ribbons')}`,
    claim: 'Claim',
    claimed: 'Claimed',
    ribbonWon: 'Weekly Market Fair complete! You earned a Fair Ribbon!',
  },

  // Level progress preview popup
  levelPreview: {
    title: (level: number) => `Level ${level}`,
    xpProgress: (xp: number, next: number) => `${strings.number(xp)} / ${strings.number(next)} XP`,
    maxLevel: 'You reached the top level of Market Street!',
    nextUp: (nextLevel: number) => `Coming at Level ${nextLevel}`,
    streetStats: (decorOwned: number, decorTotal: number, ribbons: number) =>
      `Decor: ${decorOwned}/${decorTotal} · ${strings.fair.ribbons(ribbons)}`,
  },

  // Townsperson friendship levels
  friendship: {
    titles: ['Acquaintance', 'Neighbor', 'Regular', 'Bestie', 'Close Friend', 'Beloved'],
    level: (lv: number, title: string) => `♥ Lv ${lv} · ${title}`,
    hearts: (n: number, next: number) => `${n}/${next} ♥`,
    maxed: 'Max friendship ♥',
    bestiePerk: (percent: number) => `Bestie · +${percent}% tips`,
    claim: 'Claim',
    levelUp: (name: string, lv: number) => `${name} reached Friendship Lv ${lv}! Check Album for gems.`,
  },

  // Daily cozy townsperson mini-stories
  encounter: {
    banner: (name: string) => `${name} stopped by for a chat!`,
    visit: 'Chat',
    subtitle: 'Daily street visit',
    helpTitle: (good: string) => `Share 1× ${good}`,
    helpAction: (good: string) => `Share ${good}`,
    makeAt: (shop: string) => `Make at ${shop} ›`,
    cheerTitle: 'Share a warm word',
    cheerSubtitle: 'Free · Always brightens their day',
    cheerAction: 'Encourage',
    heartsBadge: (n: number) => `+${n} ♥`,
    rushBadge: (n: number) => `+${n} Rush`,
    doneHeading: (name: string) => `${name} smiles warmly`,
    doneTomorrow: 'Another neighbour will stop by tomorrow.',
    stories: {
      clara_oven: {
        title: 'Morning oven trouble',
        body: (good: string) =>
          `My oven latch jammed right before my grandchildren arrive for breakfast! Could you spare a fresh ${good} to save the table?`,
        helpReply: 'Oh, you absolute treasure! The children are going to cheer when they see this on the table.',
        cheerReply: 'Thank you, dear — a deep breath and a kind word always fix a stubborn morning!',
      },
      arthur_teapot: {
        title: 'The antique teapot parcel',
        body: (good: string) =>
          `A rare willow-pattern teapot arrived for my tea club, and I completely forgot to pick up a treat. Would you happen to have ${good}?`,
        helpReply: 'Splendid! Wait until the tea club pairs this with the new teapot — pure perfection.',
        cheerReply: 'Quite right, my friend! Good company matters far more than a fancy spread.',
      },
      mei_recipe: {
        title: "Grandma's margin note",
        body: (good: string) =>
          `I'm decoding my grandmother's old handwritten recipe book, and her side note calls for ${good} to taste-test the balance!`,
        helpReply: 'Aha! One bite and it all clicks — I finally know her secret seasoning!',
        cheerReply: 'You always know how to cheer me on. I’ll keep tinkering and bring you a sample soon!',
      },
      barnaby_picnic: {
        title: 'Caught in a sun-shower',
        body: (good: string) =>
          `A cheeky rain cloud chased me right out of the park! Nothing would dry my spirits faster than a cozy ${good} under your awning.`,
        helpReply: 'Best rained-out picnic I have ever had! Market Street beats the park any day.',
        cheerReply: 'Ha, you’re right — watching the rain glisten on the cobblestones is rather lovely.',
      },
      nora_sunset: {
        title: 'Golden hour sketchbook',
        body: (good: string) =>
          `I got so swept up painting the rooftops at sunset that I forgot lunch! If you have ${good} handy, I'll paint your shop extra bright.`,
        helpReply: 'Delicious! Watch the lane glow — I’m adding extra gold leaf to your awning tonight.',
        cheerReply: 'Thank you! Just pausing to chat with you gave me the exact warm tone I needed.',
      },
      theo_train: {
        title: 'Missed the 8:15',
        body: (good: string) =>
          `First time all year I missed the 8:15 train — and honestly, it feels nice to slow down! Might I grab ${good} while I wait for the next one?`,
        helpReply: 'Worth missing the train for! I think I might take the later train on purpose next week.',
        cheerReply: 'You’re right — ten quiet minutes on Market Street is better than rushing anywhere.',
      },
      poppy_choir: {
        title: 'Village choir thank-yous',
        body: (good: string) =>
          `I'm tying lavender thank-you bundles for our little choir rehearsal tonight and wanted to tuck ${good} into the basket!`,
        helpReply: 'How sweet! Everyone is going to sing twice as brightly tonight.',
        cheerReply: 'Aww, thank you! I’ll hum our favourite harmony down the lane just for you.',
      },
      gideon_apprentice: {
        title: 'A nervous young baker',
        body: (good: string) =>
          `A young apprentice down the road is fretting over their first batch. Showing them a fine Market Street ${good} would lift their confidence.`,
        helpReply: 'Masterful craft! Seeing work this warm will remind them why we love this trade.',
        cheerReply: 'Wise words indeed. I’ll pass along your kindness — every great baker starts with heart.',
      },
    } as Record<string, { title: string; body: (good: string) => string; helpReply: string; cheerReply: string }>,
  },

  // Daily Market Cart (traveling merchant)
  cart: {
    button: 'Cart',
    title: 'Market cart',
    newIn: (time: string) => `Fresh stock in ${time}`,
    freeTitle: 'Daily mystery gift',
    freeClubNote: 'Market Club bonus: +1 extra gem!',
    claimFree: 'Open gift',
    claimed: 'Taken',
    dealsHeading: "Today's deals",
    buyGood: (qty: number, name: string) => `${qty}× ${name}`,
    tradeGood: (qty: number, name: string) => `Trade ${qty}× ${name}`,
    buy: 'Buy',
    trade: 'Trade',
    done: 'Done',
    giftOpened: (coins: number, gems: number) => `Opened daily gift: +${coins} coins & +${gems} gems!`,
  },

  // Pantry
  pantry: 'Pantry',
  pantryEmpty: 'Nothing yet. Make something!',
  pantryCount: (n: number, capacity: number) => `${n}/${capacity}`,
  pantryFull: 'Your pantry is full. Fill an order or sell surplus goods to make room.',
  pantrySellHint: 'Tap a good to sell surplus stock for coins.',
  pantryNeededWarning: (n: number) => `Needed by open orders/landmarks (${n})`,
  sellOne: (coins: number) => `Sell 1 for ${coins}`,
  soldGood: (name: string, coins: number) => `Sold ${name} for ${coins} coins.`,
  pantryUpgradeGain: (capacity: number) => `Room for ${capacity}`,
  pantryMaxLevel: 'Your pantry is as big as it gets.',

  // Landmarks
  landmarkStage: (done: number, total: number) => `Stage ${Math.min(done + 1, total)} of ${total}`,
  landmarkStagesDone: (done: number, total: number) => `${done} of ${total} stages restored`,
  landmarkRestore: 'Restore',
  landmarkRestored: 'Fully restored',
  landmarkCost: 'This stage needs',
  landmarkGives: 'When restored',
  landmarkLocked: (name: string, level: number) => `The ${name.toLowerCase()} can be restored from level ${level}.`,
  bonus: {
    order_coins: (percent: number) => `Orders pay ${percent}% more coins`,
    batch_speed: (percent: number) => `Everything is made ${percent}% faster`,
    order_slots: (slots: number) => `${slots} more order ${plural(slots, 'slot', 'slots')}`,
  },

  // Level-up
  levelUpTitle: (level: number) => `Level ${level}!`,
  levelUpBody: 'Your street is growing.',
  levelUpNothing: 'Keep going. More is on the way.',
  unlockedShop: (name: string) => `New shop: ${name}`,
  unlockedRecipe: (name: string) => `New recipe: ${name}`,
  unlockedLandmark: (name: string) => `New landmark: ${name}`,
  unlockedSlot: 'One more order slot',
  levelUpGems: (n: number) => `${n} ${plural(n, 'gem', 'gems')}`,

  // Welcome back
  welcomeBackTitle: 'Welcome back!',
  welcomeBackBody: 'While you were away, your street made:',
  goodTimes: (name: string, n: number) => `${name} × ${n}`,

  // Spending gems
  gems: {
    skip: 'Finish now',
    slot: 'Add a slot',
    skipTitle: 'Finish it now?',
    skipBody: (good: string, gems: number) =>
      `${good} will be ready straight away for ${gems} ${plural(gems, 'gem', 'gems')}.`,
    slotTitle: 'Add a queue slot?',
    slotBody: (shop: string, gems: number) =>
      `The ${shop.toLowerCase()} will hold one more thing in its queue, for good, for ${gems} ${plural(gems, 'gem', 'gems')}.`,
    spend: 'Spend',
    keep: 'Keep my gems',
    getGems: 'Get gems',
    short: (have: number) => `You have ${have} ${plural(have, 'gem', 'gems')}.`,
    refreshOrder: 'Now',
    instantRush: 'Rush now',
  },

  // Daily goals and the gift calendar
  daily: {
    button: 'Goals',
    title: "Today's goals",
    newIn: (time: string) => `New goals in ${time}`,
    goal: {
      fill_orders: (n: number) => `Fill ${n} ${plural(n, 'order', 'orders')}`,
      collect_goods: (n: number) => `Collect ${n} ${plural(n, 'good', 'goods')}`,
      earn_coins: (n: number): string => `Earn ${strings.number(n)} coins from orders`,
      start_batches: (n: number) => `Start making ${n} ${plural(n, 'thing', 'things')}`,
    },
    claim: 'Claim',
    claimed: 'Claimed',
    bonus: 'Claim all three for a bonus',
    bonusDone: 'Bonus claimed',
    bonusCount: (done: number, total: number) => `${done} of ${total} claimed`,
    calendarTitle: 'Daily gift',
    calendarHint: 'One gift each day you visit. Missing a day never sets you back.',
    day: (n: number) => `Day ${n}`,
    claimGift: "Take today's gift",
    giftTaken: 'Come back tomorrow',
  },

  // Settings
  settings: {
    title: 'Settings',
    music: 'Music',
    sound: 'Sound effects',
    haptics: 'Vibration',
    notifications: 'Notifications',
    reduceMotion: 'Reduce motion',
    hints: {
      notifications: 'A nudge when your goods are ready. Two a day at most, never at night.',
      reduceMotion: 'Fewer moving effects. Buttons still respond to taps.',
    } as Partial<Record<string, string>>,
    privacy: 'Privacy',
    terms: 'Terms',
    support: 'Help',
    linkFailed: 'That page could not be opened.',
    deleteData: 'Delete my data',
    deleteHint: 'Your game is saved on this device only.',
    playerId: (id: string) => `Player ID: ${id}`,
    deleteTitle: 'Delete everything?',
    deleteBody: 'Your street, coins, gems and settings will be gone for good. This cannot be undone.',
    deleteKeep: 'Keep my street',
    deleteConfirm: 'Delete everything',
    devTitle: 'Playtest tools (Dev only)',
    devHint: 'Jump anywhere to test District 2, timers, or Market Club. Hidden in release builds.',
    devDistrict2: 'Jump to District 2 (Lv 26)',
    devShowcase: 'Full Street Showcase (Lv 40)',
    devFinishBaking: 'Finish all baking now',
    devCurrency: '+50k coins & +200 gems',
    devClubOn: 'Enable Market Club VIP',
    devClubOff: 'Disable Market Club VIP',
    devApplied: (what: string) => `Playtest: ${what}`,
  },

  // The gem shop & Market Club
  gemShop: {
    button: 'Club',
    title: 'Market Club & Shop',
    subtitle: 'Support Market Street & save time',
    loading: 'Opening the shop…',
    unreachable: 'The shop cannot be reached right now. Check your connection and try again.',
    bundle: 'Starter bundle',
    pack: 'Gems',
    products: {
      'marketstreet.starter_bundle': 'Starter bundle',
      'marketstreet.baker_bundle': 'Master Baker bundle',
      'marketstreet.gems_small': 'Handful of gems',
      'marketstreet.gems_medium': 'Pouch of gems',
      'marketstreet.gems_large': 'Chest of gems',
      'marketstreet.club_monthly': 'Monthly Club',
      'marketstreet.club_annual': 'Annual Club',
    } as Record<string, string>,
    badges: {
      starter: 'Best starter deal',
      popular: 'Most popular',
      best_value: 'Best value',
      annual: 'Save 50%',
    },
    club: {
      title: 'Market Club',
      activeTitle: 'Market Club active',
      tagline: 'Cozy VIP perks for your whole street',
      perks: (slots: number, dailyGems: number, fairMult: number, fairBonus: number) => [
        `+${slots} free queue slot in every shop`,
        `+${dailyGems} daily gems to claim every day`,
        `${fairMult}× Weekly Fair gems & +${fairBonus}% Fair points`,
        'Faster Market Rush charging on every streak',
        'All 4 seasonal street themes & Pip the Songbird',
      ],
      monthly: 'Monthly',
      annual: 'Annual',
      claimDaily: (gems: number) => `Claim +${gems} daily gems`,
      claimedToday: 'Daily Club gems claimed ✓',
      fairUpsell: 'Market Club members earn 2× Fair gems & +50% points',
      fairActive: 'Market Club active: 2× Fair gems & +50% points ✓',
      joined: 'Welcome to Market Club! Your street perks are active.',
      legal: 'Subscriptions renew automatically unless cancelled in your App Store / Google Play settings at least 24 hours before renewal.',
    },
    sectionBundles: 'Special bundles',
    sectionPacks: 'Gem packs',
    once: 'One per player',
    owned: 'Owned',
    thanks: 'Thank you! Your purchase has been added.',
    failed: 'The purchase did not go through. You have not been charged.',
    note: 'Everything in the game can be earned by playing. Purchases support our tiny studio and save time.',
    restore: 'Restore purchases',
    restored: 'Your purchases have been restored.',
    nothingToRestore: 'There was nothing to restore.',
    restoreFailed: 'Purchases could not be restored. Try again later.',
  },

  // Milestone townsperson postcards
  postcards: {
    sectionTitle: 'Postcards',
    badge: 'New postcard!',
    from: (name: string) => `From ${name}`,
    keep: (gems: number) => (gems > 0 ? `Keep postcard (+${gems} gems)` : 'Keep postcard'),
    claim: 'Claim',
    locked: 'Keep growing your street to receive more postcards.',
    notes: {
      dairy_opened: {
        title: 'Fresh milk on the lane!',
        body: 'Nothing beats fresh butter right next to the bakery. I already told half the neighbourhood to queue up!',
      },
      fountain_restored: {
        title: 'Water in the square again',
        body: 'I brought my sketchbook as soon as I heard the fountain running. Market Street is starting to feel magical.',
      },
      flowers_opened: {
        title: 'Petals down the pavement',
        body: 'The whole street smells like lavender and fresh roses now. You have turned this little corner into my favourite place.',
      },
      first_decor: {
        title: 'Looking proper festive!',
        body: 'Spotted your new street decor on my walk over for cake. The neighbours have not stopped smiling all morning.',
      },
      preserves_opened: {
        title: 'Jars glowing in the window',
        body: 'Strawberry jam, honey, and marmalade lined up like jewels! Save a jar of lemon curd for me next batch.',
      },
      clocktower_restored: {
        title: 'Right on the chime',
        body: 'For the first time all year I caught the 8:15 without sprinting. Thank you for bringing the old clock back to life!',
      },
      cafe_opened: {
        title: 'Coffee & morning scones',
        body: 'Sitting by the café window with a warm latte feels like home. Here is to many more cosy mornings on Market Street!',
      },
      bandstand_restored: {
        title: 'Music on Market Street',
        body: 'Forty years ago I baked my first loaf across from this bandstand. Hearing music fill the square again brings a tear to my eye.',
      },
      chocolatier_opened: {
        title: 'Warm cocoa down the lane',
        body: 'You can smell toasted hazelnuts and dark chocolate all the way from the square! Save a box of truffles for my tea table.',
      },
      greenhouse_restored: {
        title: 'Sunbeams under glass',
        body: 'The citrus trees and orchids inside the old conservatory are blooming again. Every walk down District 2 feels like spring.',
      },
      gelato_opened: {
        title: 'Scoops on a sunny afternoon',
        body: 'A waffle cone of vanilla gelato right after morning scones? Market Street has officially thought of everything.',
      },
      bookshop_opened: {
        title: 'Quiet shelves & warm lamps',
        body: 'Found a first-edition teapot almanac tucked by the window lamp! I could happily lose whole afternoons in this bookshop.',
      },
      harbour_arch_restored: {
        title: 'The golden arch shines again',
        body: 'I painted the Harbour Arch just as the evening lanterns flickered on. Market Street has never looked more magical.',
      },
    } as Record<string, { title: string; body: string }>,
  },

  // The album of goods and customers
  album: {
    button: 'Album',
    title: 'Album',
    found: (found: number, total: number) => `${found} of ${total} found`,
    hint: 'Make a good to add it. Tap a customer on the street to add them. Finish a set for gems.',
    customers: 'Customers',
    customer: (n: number) => `Customer ${n}`,
    unknown: '???',
    claim: 'Claim',
    claimed: 'Claimed',
    newCustomer: (name: string) => `${name} joined your album!`,
  },

  // Shop mastery: stars a good earns for being made
  mastery: {
    hint: (percent: number) => `Each star a good earns makes it ${percent}% quicker to make.`,
    golden: (percent: number) => `Golden · +${percent}% coins`,
    count: (made: number, nextAt: number) => `${made}/${nextAt}`,
    earned: (good: string, stars: number, percent: number) =>
      `${good} earned ${stars === 1 ? 'its first star' : `star ${stars}`}. Now ${percent}% quicker to make.`,
    a11y: (m: { made: number; stars: number; maxStars: number; nextAt: number | null }) =>
      m.nextAt === null
        ? `All ${m.maxStars} stars earned`
        : `${m.stars} of ${m.maxStars} stars, ${m.made} of ${m.nextAt} made for the next`,
  },

  // Notifications sent while the player is away
  notifications: {
    channel: 'Reminders',
    blocked: 'Notifications are turned off for Market Street in your phone settings.',
    text: {
      goods_ready: { title: 'Your goods are ready', body: 'Everything you were making is waiting to be collected.' },
      daily_goals: { title: 'A new day on Market Street', body: 'Fresh goals and a gift are waiting for you.' },
    },
  },

  // Why an action did not happen
  fail: {
    queue_full: 'The queue is full.',
    missing_inputs: 'You need more ingredients for that.',
    pantry_full: 'Your pantry is full. Fill an order to make room.',
    not_enough_coins: 'You need more coins for that.',
    not_enough_gems: 'You need more gems for that.',
    nothing_baking: 'Nothing is being made right now.',
    missing_goods: 'You do not have all the goods yet.',
    goal_not_done: 'That goal is not finished yet.',
    set_not_complete: 'That set is not finished yet.',
    already_claimed: 'You have already claimed that.',
    level_too_low: 'You need a higher level for that.',
    recipe_locked: 'That recipe is still locked.',
    batch_already_started: 'That batch has already started.',
    rush_not_ready: 'Fill more orders to charge Market Rush.',
    rush_already_active: 'Market Rush is already active.',
    milestone_not_done: 'Earn more Fair points to unlock that reward.',
    club_not_active: 'Join Market Club to claim daily Club gems.',
    slot_not_waiting: 'That order slot is already ready.',
    nothing_needed: 'Orders and landmarks do not need anything from this shop right now.',
    reward_not_ready: 'Earn more friendship hearts first.',
    season_locked: 'Unlock that season with coins, Fair Ribbons, or Market Club.',
    pet_on_cooldown: 'Your companion is resting right now.',
    encounter_unavailable: 'No neighbour is visiting for a chat right now.',
    encounter_already_done: 'You already caught up with today’s visitor.',
  } as Partial<Record<FailReason, string>>,
  failOther: 'That did not work. Try again.',

  a11y: {
    street: 'The street. Swipe sideways to look around.',
    settingsButton: 'Settings',
    gemShopButton: (gems: number) => `${gems} ${plural(gems, 'gem', 'gems')}. Open the gem shop`,
    buyProduct: (name: string, gems: number, coins: number, price: string) =>
      `Buy ${name}: ${[gems > 0 ? `${gems} gems` : '', coins > 0 ? `${coins} coins` : ''].filter(Boolean).join(' and ')}, for ${price}`,
    albumButton: (waiting: number) =>
      waiting > 0 ? `Album, ${waiting} ${plural(waiting, 'reward', 'rewards')} to claim` : 'Album',
    albumItem: (name: string, found: boolean) => (found ? `${name}, found` : `${name}, not found yet`),
    dailyButton: (waiting: number) =>
      waiting > 0 ? `Daily goals, ${waiting} ${plural(waiting, 'reward', 'rewards')} to claim` : 'Daily goals',
    dailyGoal: (label: string, progress: number, target: number) => `${label}, ${progress} of ${target}`,
    calendarDay: (day: number, coins: number, gems: number, taken: boolean) =>
      [
        `Day ${day}`,
        coins > 0 ? `${coins} ${plural(coins, 'coin', 'coins')}` : '',
        gems > 0 ? `${gems} ${plural(gems, 'gem', 'gems')}` : '',
        taken ? 'taken' : '',
      ]
        .filter(Boolean)
        .join(', '),
    places: 'Places on the street',
    shopForSale: (name: string, coins: number) => `${name}, not open yet. Costs ${coins} coins.`,
    shopLocked: (name: string, level: number) => `${name}, opens at level ${level}`,
    landmark: (name: string, done: number, total: number) => `${name}, ${done} of ${total} stages restored`,
    landmarkLocked: (name: string, level: number) => `${name}, from level ${level}`,
    shopLot: (name: string, ready: number) => (ready > 0 ? `${name}, ${ready} ready to collect` : name),
    amount: {
      coins: (n: number) => `${n} ${plural(n, 'coin', 'coins')}`,
      gems: (n: number) => `${n} ${plural(n, 'gem', 'gems')}`,
      xp: (n: number) => `${n} XP`,
    },
    levelProgress: (level: number, xp: number, next: number | null) =>
      next === null ? `Level ${level}, top level` : `Level ${level}, ${xp} of ${next} XP`,
    pantryButton: (n: number, capacity: number) => `Pantry, ${n} of ${capacity} goods. Opens the pantry.`,
    pantryItem: (name: string, n: number) => `${name}, ${n}`,
    makeRecipe: (name: string, duration: string) => `Make ${name}, takes ${duration}`,
    cancelBatch: (name: string) => `Cancel queued ${name} and return ingredients`,
    goToShopFor: (name: string, shop: string) => `${name}. Tap to open ${shop}`,
    streetDock: 'Quick jump to shops and landmarks',
    rushActivate: 'Start Market Rush boost',
    collectAllButton: (n: number) => `Collect all ${n} ready ${plural(n, 'good', 'goods')}`,
    decorButton: (affordable: number) =>
      affordable > 0 ? `Street decor, ${affordable} ready to buy` : 'Street decor',
    fairButton: (waiting: number) =>
      waiting > 0 ? `Market Fair, ${waiting} ${plural(waiting, 'reward', 'rewards')} to claim` : 'Market Fair',
    shopButton: (waiting: number) =>
      waiting > 0 ? 'Market shop, daily Club gems ready to claim' : 'Market shop',
    cartButton: (waiting: number) =>
      waiting > 0 ? 'Market cart, free daily gift waiting' : 'Market cart',
    lockedRecipe: (name: string, why: string) => `${name}, locked. ${why}`,
    need: (name: string, owned: number, needed: number) => `${name}, have ${owned}, need ${needed}`,
    orderItem: (name: string, qty: number, owned: number) => `${qty} ${name}, you have ${owned}`,
    fillOrder: (coins: number, xp: number) => `Fill order for ${coins} coins and ${xp} XP`,
    skipOrder: 'Skip this order',
    skipOrderConfirm: 'Tap again to skip this order and wait for a new one',
    bottomNav: 'Street menu',
    forecastBanner: (title: string, desc: string, time: string) => `${title}: ${desc}. ${time} left.`,
    cost: (coins: number) => `costs ${coins} ${plural(coins, 'coin', 'coins')}`,
  },
};

export function failText(reason: FailReason): string {
  return strings.fail[reason] ?? strings.failOther;
}
