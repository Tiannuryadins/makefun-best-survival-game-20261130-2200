// EMBERFALL — a complete survival game on one island.
// THE GAME IN ONE PARAGRAPH: you wash up on Emberfall Isle with nothing.
// Survive 5 nights, then build and light the Signal Beacon at dawn of Day 5
// and a rescue boat comes for you. Every night the wolves hunt; every day
// you race the clock to gather what the night will demand.
// SYSTEMS (8, all interacting): (1) day-night cycle — 78 s daylight, 42 s
// night, real darkness with firelight pools; wolves hunt only after dark.
// (2) Four needs — health, hunger, thirst, warmth — with distinct death
// causes: starve, thirst, freeze, mauled. (3) Wolf-pack AI — stalk, circle,
// charge; campfire light repels them; they enrage when hurt or when you are
// hurt; a kill drops meat and hide. (4) Weather, rolled fresh each day —
// rain eats campfire fuel and chills you, fog cuts visibility, storm.
// (5) Gathering — trees, rocks, berry bushes, mushrooms, flax. (6) Crafting,
// 8 recipes that each answer a specific danger (see RECIPES). (7) Cooking —
// raw meat and mushrooms are a gamble, cooked meat heals. (8) Building —
// campfires burn down, palisades are chewed through, the beacon wins.
// WIN: light the beacon at dawn of Day 5. LOSE: wolves, hunger, thirst, cold.
// Every tuning number and colour in one place. The playfield is a 1280x720
// logical viewport; the camera scrolls over a larger island, so the danger
// is visible before it arrives. All numbers here are the game's rules.

export const VIEW = { width: 1280, height: 720 };
export const ISLAND = { width: 2560, height: 1760 };

export const STEP = 1 / 60;

// One full day is 120 seconds of play: 78 s of daylight, 42 s of night.
export const DAY_LENGTH = 120;
export const NIGHT_START = 78;
export const DAYS_TO_WIN = 5;

export const PLAYER = {
  radius: 16,
  walkSpeed: 205,
  runSpeed: 300, // hold Shift; drains stamina
  staminaMax: 100,
  staminaDrain: 22, // per second while running
  staminaRegen: 14,
  gatherRange: 62,
  gatherTime: 0.9, // seconds of holding E on a node (axe halves it)
  attackRange: 58,
  attackArc: 1.9, // radians
  attackCooldown: 0.45,
  axeDamage: 14,
  spearDamage: 26,
  spearRange: 92,
  fistDamage: 6,
};

// Survival meters. Hunger and thirst drain always; warmth drains at night
// and in rain, and is restored by firelight and torches.
export const NEEDS = {
  healthMax: 100,
  hungerMax: 100,
  thirstMax: 100,
  warmthMax: 100,
  hungerDrain: 100 / 240, // empty in 4 minutes without food
  thirstDrain: 100 / 200, // empty in ~3.3 minutes without water
  warmthDrainNight: 100 / 150,
  warmthDrainRain: 100 / 220,
  warmthRegenFire: 26, // per second inside a campfire's glow
  starveDamage: 2.2, // health per second while hunger is 0
  dehydrateDamage: 2.6,
  freezeDamage: 1.8,
  regenRate: 2.0, // health per second while fed, watered and warm
};

export const WOLF = {
  radius: 15,
  speed: 148,
  speedEnraged: 178, // below half health, or when the player is hurt
  damage: 9,
  attackCooldown: 1.1,
  health: 42,
  fearRadius: 170, // keeps this far from a lit campfire
  spawnPerNight: 3, // +1 each night after the first
  maxAlive: 7,
};

export const NODE_YIELD = {
  tree: { wood: 3 },
  rock: { stone: 3 },
  bush: { berry: 3 },
  mushroom: { mushroom: 2 },
  flax: { fiber: 3 },
};

// What each craft costs, and what it does. Gathering answers a danger:
// the axe answers wolves, the campfire answers the cold night, cooked meat
// answers hunger, the beacon answers the whole game.
export const RECIPES = [
  {
    id: 'axe', name: 'Stone Axe', icon: '🪓',
    cost: { wood: 2, stone: 2 },
    desc: 'Chop 2× as fast, hit 2× as hard.',
  },
  {
    id: 'spear', name: 'Wooden Spear', icon: '🔱',
    cost: { wood: 2, stone: 1 },
    desc: 'Long reach, heavy hit.',
  },
  {
    id: 'torch', name: 'Pine Torch', icon: '🔥',
    cost: { wood: 1, fiber: 1 },
    desc: 'Carry light. Warmth +8/s, wolves keep back.',
  },
  {
    id: 'campfire', name: 'Campfire', icon: '🔥',
    cost: { wood: 5, stone: 3 },
    desc: 'Warmth, cooking, wolves will not cross it.',
  },
  {
    id: 'cooked', name: 'Cooked Meat', icon: '🍖',
    cost: { meat: 1 },
    needsFire: true,
    desc: 'Roast at a campfire. +45 hunger, +10 health.',
  },
  {
    id: 'bandage', name: 'Moss Bandage', icon: '🩹',
    cost: { fiber: 2 },
    desc: 'Press on a wound. +25 health.',
  },
  {
    id: 'wall', name: 'Palisade', icon: '🪵',
    cost: { wood: 4 },
    desc: 'Wolves must chew through it first.',
  },
  {
    id: 'beacon', name: 'Signal Beacon', icon: '🗼',
    cost: { wood: 8, stone: 4, fiber: 3 },
    desc: 'Light it at dawn — the boat comes.',
  },
];

export const EAT = {
  berry: { hunger: 12, health: 0 },
  mushroom: { hunger: 9, health: -4 }, // raw mushrooms are a gamble
  cooked: { hunger: 45, health: 10 },
  meat: { hunger: 14, health: -6 }, // raw meat is risky
};

export const WEATHER = {
  clear: { label: 'Clear skies', rain: 0, fog: 0 },
  rain: { label: 'Rain', rain: 1, fog: 0.25 },
  fog: { label: 'Morning fog', rain: 0, fog: 0.7 },
  storm: { label: 'Storm', rain: 1, fog: 0.45 },
};

export const PALETTE = {
  daySky: '#8ec9e8',
  duskSky: '#e8975a',
  nightSky: '#0d1b33',
  grass: '#5da244',
  grassDark: '#4c8a38',
  grassDry: '#8aa84f',
  sand: '#d9c184',
  water: '#3f8fbf',
  waterDeep: '#2c6d9e',
  pine: '#2e6b34',
  pineDark: '#245628',
  oak: '#7a9b3a',
  rock: '#8d8d94',
  rockDark: '#6f6f76',
  wood: '#8a5a2b',
  hudPanel: 'rgba(24, 30, 18, 0.82)',
  hudEdge: '#d9c184',
  text: '#f5edd6',
  textDim: '#c9bd9a',
  danger: '#ff5a4e',
  ok: '#7ee081',
  gold: '#ffd166',
};
