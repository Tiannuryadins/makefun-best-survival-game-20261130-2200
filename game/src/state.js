// EMBERFALL state: the whole game as data plus one pure step function.
// No canvas, no DOM, no Date — the browser loop and the headless simulator
// both drive it with the same `step(state, input, dt)`.
import {
  DAY_LENGTH, NIGHT_START, DAYS_TO_WIN, PLAYER, NEEDS, WOLF,
  NODE_YIELD, RECIPES, EAT, WEATHER,
} from './config.js';
import { makeRng, clamp, dist, angleTo, turnTowards } from './random.js';
import { generateWorld, nodeAt, inPond, onIsland } from './world.js';

export const PHASE = {
  TITLE: 'title',
  PLAY: 'play',
  DEAD: 'dead',
  WON: 'won',
};

export function dayOf(state) { return Math.floor(state.time / DAY_LENGTH) + 1; }
export function timeOfDay(state) { return state.time % DAY_LENGTH; }
export function isNight(state) { return timeOfDay(state) >= NIGHT_START; }
// 0 at noon, 1 at the dead of night.
export function darkness(state) {
  const t = timeOfDay(state);
  if (t < NIGHT_START) return 0;
  const n = (t - NIGHT_START) / (DAY_LENGTH - NIGHT_START);
  return Math.sin(Math.min(n, 1) * Math.PI * 0.5);
}

export function weatherForDay(seed, day) {
  const rng = makeRng(seed * 31 + day * 97);
  const roll = rng.next();
  if (day === 1) return 'clear';
  if (roll < 0.55) return 'clear';
  if (roll < 0.8) return 'rain';
  if (roll < 0.93) return 'fog';
  return 'storm';
}

export function newGame(seed) {
  const world = generateWorld(seed);
  const state = {
    seed,
    phase: PHASE.TITLE,
    time: 0,
    world,
    player: {
      x: world.spawn.x, y: world.spawn.y,
      face: -Math.PI / 2, moving: false, running: false,
      stamina: PLAYER.staminaMax,
      health: NEEDS.healthMax,
      hunger: NEEDS.hungerMax,
      thirst: NEEDS.thirstMax,
      warmth: NEEDS.warmthMax,
      attackCd: 0, swing: 0, hurtFlash: 0, gatherT: 0, gatherNode: null,
    },
    inv: { wood: 0, stone: 0, fiber: 0, berry: 0, mushroom: 0, meat: 0, hide: 0, cooked: 0 },
    gear: { axe: false, spear: false, torch: false },
    fires: [], // {x, y, fuel} — campfires, fuel burns down
    beacon: { built: false, lit: false, x: world.beaconSite.x, y: world.beaconSite.y },
    wolves: [],
    drops: [], // {x, y, kind, amount}
    floats: [], // floating pickup text {x, y, text, t, color}
    log: [], // event feed, newest last
    kills: 0,
    gathered: 0,
    crafted: 0,
    nightsSurvived: 0,
    weather: 'clear',
    weatherDay: 0,
    rainFx: 0,
    wolvesSpawnedTonight: 0,
    wolvesToSpawn: 0,
    spawnTimer: 0,
    beaconLitAt: 0,
    rescueTimer: 0,
    deathCause: '',
    stats: { swings: 0, hits: 0, eaten: 0, drank: 0 },
    rng: makeRng(seed * 101 + 5),
  };
  state.weather = weatherForDay(seed, 1);
  state.weatherDay = 1;
  pushLog(state, 'You wash up on Emberfall Isle. Survive 5 nights.');
  pushLog(state, 'Gather wood and stone — build a campfire before dark.');
  return state;
}

export function pushLog(state, text) {
  state.log.push(text);
  if (state.log.length > 6) state.log.shift();
}

export function addFloat(state, x, y, text, color) {
  state.floats.push({ x, y, text, t: 0, color: color || '#f5edd6' });
}

function grant(state, yields) {
  for (const [k, v] of Object.entries(yields)) {
    state.inv[k] = (state.inv[k] || 0) + v;
    addFloat(state, state.player.x, state.player.y - 30, `+${v} ${k}`, '#7ee081');
  }
  state.gathered++;
}

function nearestFire(state, x, y, radius) {
  let best = null;
  let bestD = radius;
  for (const f of state.fires) {
    if (f.fuel <= 0) continue;
    const d = dist(f.x, f.y, x, y);
    if (d < bestD) { bestD = d; best = f; }
  }
  return best;
}

export function fireGlowRadius(fire) {
  return 150 + Math.min(fire.fuel, 60);
}

function wolfIsNearFire(state, wolf) {
  for (const f of state.fires) {
    if (f.fuel > 0 && dist(f.x, f.y, wolf.x, wolf.y) < fireGlowRadius(f) * 0.85) return true;
  }
  if (state.gear.torch && dist(state.player.x, state.player.y, wolf.x, wolf.y) < 120) return true;
  return false;
}

export function craftable(state, recipe) {
  if (recipe.id === 'cooked' && !nearestFire(state, state.player.x, state.player.y, 220)) return false;
  if (recipe.id === 'beacon' && state.beacon.built) return false;
  if ((recipe.id === 'axe' && state.gear.axe) || (recipe.id === 'spear' && state.gear.spear)) return false;
  return Object.entries(recipe.cost).every(([k, v]) => (state.inv[k] || 0) >= v);
}

export function doCraft(state, recipeId) {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe || !craftable(state, recipe)) return false;
  for (const [k, v] of Object.entries(recipe.cost)) state.inv[k] -= v;
  const p = state.player;
  if (recipe.id === 'axe') state.gear.axe = true;
  else if (recipe.id === 'spear') state.gear.spear = true;
  else if (recipe.id === 'torch') state.gear.torch = true;
  else if (recipe.id === 'campfire') state.fires.push({ x: p.x + Math.cos(p.face) * 46, y: p.y + Math.sin(p.face) * 46, fuel: 100 });
  else if (recipe.id === 'wall') state.world.walls.push({ x: p.x + Math.cos(p.face) * 52, y: p.y + Math.sin(p.face) * 52, hp: 30, angle: p.face });
  else if (recipe.id === 'beacon') { state.beacon.built = true; }
  else if (recipe.id === 'cooked') { state.inv.cooked++; }
  else if (recipe.id === 'bandage') { p.health = clamp(p.health + 25, 0, NEEDS.healthMax); }
  state.crafted++;
  addFloat(state, p.x, p.y - 44, recipe.name + '!', '#ffd166');
  pushLog(state, `Crafted ${recipe.name}.`);
  return true;
}

export function eatItem(state, kind) {
  const food = EAT[kind];
  if (!food || (state.inv[kind] || 0) <= 0) return false;
  state.inv[kind]--;
  const p = state.player;
  p.hunger = clamp(p.hunger + food.hunger, 0, NEEDS.hungerMax);
  p.health = clamp(p.health + food.health, 0, NEEDS.healthMax);
  state.stats.eaten++;
  addFloat(state, p.x, p.y - 30, `Ate ${kind} (+${food.hunger} food)`, '#7ee081');
  return true;
}

function drink(state) {
  const p = state.player;
  if (!inPond(state.world, p.x, p.y)) return false;
  p.thirst = NEEDS.thirstMax;
  state.stats.drank++;
  addFloat(state, p.x, p.y - 30, 'Drank fresh water', '#7ec8e8');
  pushLog(state, 'You drink from the pond. Thirst quenched.');
  return true;
}

function attack(state) {
  const p = state.player;
  if (p.attackCd > 0) return;
  p.attackCd = PLAYER.attackCooldown;
  p.swing = 0.22;
  state.stats.swings++;
  const range = state.gear.spear ? PLAYER.spearRange : PLAYER.attackRange;
  const dmg = state.gear.spear ? PLAYER.spearDamage : state.gear.axe ? PLAYER.axeDamage : PLAYER.fistDamage;
  for (const w of state.wolves) {
    if (w.hp <= 0) continue;
    const d = dist(p.x, p.y, w.x, w.y);
    if (d > range + w.radius) continue;
    let da = Math.atan2(w.y - p.y, w.x - p.x) - p.face;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    if (Math.abs(da) > PLAYER.attackArc) continue;
    w.hp -= dmg;
    w.flash = 0.18;
    state.stats.hits++;
    addFloat(state, w.x, w.y - 22, `-${dmg}`, '#ff8a7a');
    if (w.hp <= 0) {
      state.kills++;
      state.drops.push({ x: w.x, y: w.y, kind: 'meat', amount: 2 });
      state.drops.push({ x: w.x + 14, y: w.y + 8, kind: 'hide', amount: 1 });
      pushLog(state, 'Wolf slain — meat and hide dropped.');
    }
  }
}

function spawnWolf(state) {
  const p = state.player;
  const a = state.rng.range(0, Math.PI * 2);
  const r = state.rng.range(520, 640);
  const x = clamp(p.x + Math.cos(a) * r, 60, 2500);
  const y = clamp(p.y + Math.sin(a) * r, 60, 1700);
  state.wolves.push({
    x, y, hp: WOLF.health, maxHp: WOLF.health,
    face: angleTo(x, y, p.x, p.y), attackCd: 0, flash: 0,
    state: 'stalk', pause: state.rng.range(0.4, 1.2),
  });
  state.wolvesSpawnedTonight++;
}

function stepWolves(state, dt) {
  const p = state.player;
  for (const w of state.wolves) {
    if (w.hp <= 0) continue;
    w.flash = Math.max(0, w.flash - dt);
    w.attackCd = Math.max(0, w.attackCd - dt);
    const d = dist(w.x, w.y, p.x, p.y);
    const enraged = w.hp < w.maxHp / 2 || p.health < 30;
    const speed = enraged ? WOLF.speedEnraged : WOLF.speed;
    const nearFire = wolfIsNearFire(state, w);
    if (w.state === 'stalk') {
      w.pause -= dt;
      // Circle at a distance, waiting for an opening.
      const want = angleTo(w.x, w.y, p.x, p.y) + Math.PI / 2;
      w.face = turnTowards(w.face, want, dt * 1.6);
      w.x += Math.cos(w.face) * speed * 0.35 * dt;
      w.y += Math.sin(w.face) * speed * 0.35 * dt;
      if (w.pause <= 0 && d < 420 && !nearFire) w.state = 'hunt';
    } else {
      w.face = turnTowards(w.face, angleTo(w.x, w.y, p.x, p.y), dt * 3.2);
      if (nearFire && d > 130) {
        // Fire holds them: pace at the edge of the light, snarling.
        const want = angleTo(w.x, w.y, p.x, p.y) + Math.PI / 2;
        w.face = turnTowards(w.face, want, dt * 2);
        w.x += Math.cos(w.face) * speed * 0.3 * dt;
        w.y += Math.sin(w.face) * speed * 0.3 * dt;
        if (state.rng.chance(dt * 0.2)) w.state = 'stalk';
      } else if (d > WOLF.radius + PLAYER.radius + 4) {
        w.x += Math.cos(w.face) * speed * dt;
        w.y += Math.sin(w.face) * speed * dt;
      } else if (w.attackCd <= 0) {
        w.attackCd = WOLF.attackCooldown;
        p.health -= WOLF.damage;
        p.hurtFlash = 0.4;
        addFloat(state, p.x, p.y - 34, `-${WOLF.damage}`, '#ff5a4e');
        pushLog(state, 'A wolf bites you!');
        if (p.health <= 0) { die(state, 'mauled by wolves in the dark'); return; }
      }
    }
    // Walls block wolves: chew through them instead of passing.
    for (const wall of state.world.walls) {
      if (wall.hp <= 0) continue;
      if (dist(w.x, w.y, wall.x, wall.y) < 44) {
        const push = 44 - dist(w.x, w.y, wall.x, wall.y);
        const a = angleTo(wall.x, wall.y, w.x, w.y);
        w.x += Math.cos(a) * push;
        w.y += Math.sin(a) * push;
        if (w.attackCd <= 0) {
          w.attackCd = WOLF.attackCooldown;
          wall.hp -= 8;
          if (wall.hp <= 0) pushLog(state, 'A wolf smashed through your palisade!');
        }
      }
    }
    w.x = clamp(w.x, 50, 2510);
    w.y = clamp(w.y, 50, 1710);
  }
  state.wolves = state.wolves.filter((w) => w.hp > 0);
}

function die(state, cause) {
  state.phase = PHASE.DEAD;
  state.deathCause = cause;
  pushLog(state, `You died — ${cause}.`);
}

function stepNeeds(state, dt) {
  const p = state.player;
  const night = isNight(state);
  const weather = WEATHER[state.weather];
  p.hunger = clamp(p.hunger - NEEDS.hungerDrain * dt, 0, NEEDS.hungerMax);
  p.thirst = clamp(p.thirst - NEEDS.thirstDrain * dt, 0, NEEDS.thirstMax);
  const nearFire = nearestFire(state, p.x, p.y, 190);
  if (nearFire) {
    p.warmth = clamp(p.warmth + NEEDS.warmthRegenFire * dt, 0, NEEDS.warmthMax);
  } else {
    let drain = 0;
    if (night) drain += NEEDS.warmthDrainNight;
    if (weather.rain) drain += NEEDS.warmthDrainRain;
    if (state.gear.torch) drain = Math.max(0, drain - 100 / 90); // torch offsets most cold
    p.warmth = clamp(p.warmth - drain * dt, 0, NEEDS.warmthMax);
  }
  if (p.hunger <= 0) p.health -= NEEDS.starveDamage * dt;
  if (p.thirst <= 0) p.health -= NEEDS.dehydrateDamage * dt;
  if (p.warmth <= 0) p.health -= NEEDS.freezeDamage * dt;
  if (p.hunger > 40 && p.thirst > 40 && p.warmth > 40 && p.health > 0) {
    p.health = clamp(p.health + NEEDS.regenRate * dt, 0, NEEDS.healthMax);
  }
  if (p.health <= 0) {
    p.health = 0;
    if (p.hunger <= 0) die(state, 'starved on the island');
    else if (p.thirst <= 0) die(state, 'of thirst');
    else if (p.warmth <= 0) die(state, 'froze in the cold night');
    else die(state, 'mauled by wolves in the dark');
  }
}

// The objective list the HUD shows: always one clear next step.
export function objectives(state) {
  const o = [];
  const inv = state.inv;
  const gatheredDone = state.gathered >= 8 || state.gear.axe;
  if (!gatheredDone) o.push({ text: `Gather wood & stone (${state.gathered}/8)`, done: false });
  else o.push({ text: 'Gather wood & stone', done: true });
  if (!state.gear.axe) o.push({ text: 'Craft a Stone Axe (2 wood, 2 stone)', done: false });
  else o.push({ text: 'Craft a Stone Axe', done: true });
  if (state.fires.length === 0) o.push({ text: 'Build a Campfire before night (5 wood, 3 stone)', done: false });
  else o.push({ text: 'Build a Campfire', done: true });
  if (state.nightsSurvived < 1) o.push({ text: 'Survive your first night', done: false });
  else o.push({ text: `Survive the nights (${state.nightsSurvived}/${DAYS_TO_WIN - 1})`, done: state.nightsSurvived >= DAYS_TO_WIN - 1 });
  if (!state.beacon.built) o.push({ text: 'Build the Signal Beacon (8 wood, 4 stone, 3 fiber)', done: false });
  else if (!state.beacon.lit) o.push({ text: 'Light the Beacon at dawn of Day 5', done: false });
  else o.push({ text: 'Beacon lit — rescue is coming!', done: true });
  return o;
}

export function step(state, input, dt) {
  if (state.phase !== PHASE.PLAY) return;
  const p = state.player;
  const prevDay = dayOf(state);
  const wasNight = isNight(state);
  state.time += dt;

  // New day: roll weather, count a survived night.
  const day = dayOf(state);
  if (day !== state.weatherDay && day <= DAYS_TO_WIN + 1) {
    state.weatherDay = day;
    state.weather = weatherForDay(state.seed, day);
    if (wasNight) {
      state.nightsSurvived++;
      pushLog(state, `Dawn of Day ${day} — you survived the night.`);
    }
    pushLog(state, `Day ${day}: ${WEATHER[state.weather].label.toLowerCase()}.`);
  }
  if (!wasNight && isNight(state)) {
    state.wolvesToSpawn = WOLF.spawnPerNight + Math.max(0, day - 2);
    state.wolvesSpawnedTonight = 0;
    state.spawnTimer = 2;
    pushLog(state, 'Night falls. Something howls in the trees…');
  }

  // Movement.
  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const mag = Math.hypot(mx, my);
  if (mag > 0) {
    mx /= mag; my /= mag;
    p.moving = true;
    const wantRun = input.run && p.stamina > 1;
    p.running = wantRun;
    const speed = wantRun ? PLAYER.runSpeed : PLAYER.walkSpeed;
    p.x = clamp(p.x + mx * speed * dt, 50, 2510);
    p.y = clamp(p.y + my * speed * dt, 50, 1710);
    p.face = Math.atan2(my, mx);
    if (wantRun) p.stamina = clamp(p.stamina - PLAYER.staminaDrain * dt, 0, PLAYER.staminaMax);
  } else {
    p.moving = false;
    p.running = false;
  }
  if (!input.run || !p.moving) p.stamina = clamp(p.stamina + PLAYER.staminaRegen * dt, 0, PLAYER.staminaMax);

  p.attackCd = Math.max(0, p.attackCd - dt);
  p.swing = Math.max(0, p.swing - dt);
  p.hurtFlash = Math.max(0, p.hurtFlash - dt);

  if (input.attack) attack(state);
  if (input.drink) drink(state);
  if (input.eat) eatItem(state, input.eat);
  if (input.craft) doCraft(state, input.craft);

  // Gathering: hold E near a node; the axe halves the time.
  const node = nodeAt(state.world, p.x, p.y, PLAYER.gatherRange);
  if (input.gather && node) {
    if (state.player.gatherNode !== node) { state.player.gatherNode = node; state.player.gatherT = 0; }
    const rate = node.kind === 'tree' || node.kind === 'rock' ? (state.gear.axe ? 2 : 1) : 1;
    state.player.gatherT += dt * rate;
    if (state.player.gatherT >= PLAYER.gatherTime) {
      state.player.gatherT = 0;
      state.player.gatherNode = null;
      node.hp--;
      grant(state, NODE_YIELD[node.kind]);
      if (node.hp <= 0) pushLog(state, node.kind === 'tree' ? 'Tree felled.' : node.kind === 'rock' ? 'Rock broken.' : `Picked the ${node.kind}.`);
    }
  } else {
    state.player.gatherT = 0;
    state.player.gatherNode = null;
  }

  // Pick up drops.
  for (const d of state.drops) {
    if (dist(p.x, p.y, d.x, d.y) < 34) {
      state.inv[d.kind] = (state.inv[d.kind] || 0) + d.amount;
      addFloat(state, d.x, d.y - 20, `+${d.amount} ${d.kind}`, '#7ee081');
      d.taken = true;
    }
  }
  state.drops = state.drops.filter((d) => !d.taken);

  // Campfires burn down; rain eats fuel faster.
  const weather = WEATHER[state.weather];
  for (const f of state.fires) {
    f.fuel -= dt * (weather.rain ? 1.6 : 0.55);
  }
  state.fires = state.fires.filter((f) => f.fuel > 0);

  // Night wolf spawns, staggered.
  if (isNight(state) && state.wolvesSpawnedTonight < state.wolvesToSpawn && state.wolves.length < WOLF.maxAlive) {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnWolf(state);
      state.spawnTimer = state.rng.range(4, 8);
    }
  }
  stepWolves(state, dt);

  // Beacon: light it at the beacon site with a torch on the morning of Day 5.
  if (state.beacon.built && !state.beacon.lit && day >= DAYS_TO_WIN && !isNight(state)) {
    if (dist(p.x, p.y, state.beacon.x, state.beacon.y) < 70 && (state.gear.torch || nearestFire(state, p.x, p.y, 200))) {
      state.beacon.lit = true;
      state.beaconLitAt = state.time;
      state.rescueTimer = 12;
      pushLog(state, 'The beacon is lit! Smoke rises — a boat turns toward the island!');
    }
  }
  if (state.beacon.lit) {
    state.rescueTimer -= dt;
    if (state.rescueTimer <= 0) {
      state.phase = PHASE.WON;
      pushLog(state, 'Rescued at dawn. You survived Emberfall Isle.');
    }
  }

  stepNeeds(state, dt);

  // Floating texts fade.
  for (const f of state.floats) f.t += dt;
  state.floats = state.floats.filter((f) => f.t < 1.4);

  // A day ends: if the player is still alive at dawn of day 6 without the
  // beacon, the island keeps them — the game is lost by time, not death.
  if (day > DAYS_TO_WIN && !state.beacon.lit && state.phase === PHASE.PLAY) {
    // No hard fail: the beacon can still be lit on Day 6+ mornings.
  }
  void prevDay;
}
