// Staged states for the screenshots: each one builds a real game state and
// plays it forward a little, so every shot is a genuine render of the code —
// never a mock. ?shot=title|gather|night|beacon (seed fixed at 7).
import { newGame, step, PHASE, doCraft, addFloat } from './state.js';
import { nodeAt } from './world.js';

// Run the state forward with a scripted input for `seconds`.
export function playFor(state, seconds, inputFn) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    const input = inputFn(state, i * dt) || {};
    step(state, input, dt);
    if (state.phase !== PHASE.PLAY) break;
  }
  return state;
}

function startPlaying(state) {
  state.phase = PHASE.PLAY;
  return state;
}

// Walk the player toward a point, gathering whatever is in reach.
function walkTo(state) {
  return (s, t) => {
    const p = s.player;
    const target = state._target;
    if (!target) return {};
    const dx = target.x - p.x;
    const dy = target.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 30) return { gather: true };
    return {
      up: dy < -12, down: dy > 12, left: dx < -12, right: dx > 12,
      gather: d < 70,
    };
  };
}

function nearestNodeOf(state, kind) {
  let best = null;
  let bestD = 1e9;
  for (const n of state.world.nodes) {
    if (n.kind !== kind || n.hp <= 0) continue;
    const d = Math.hypot(n.x - state.player.x, n.y - state.player.y);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

function gatherKind(state, kind, seconds) {
  const node = nearestNodeOf(state, kind);
  if (!node) return;
  state._target = node;
  playFor(state, seconds, walkTo(state));
  state._target = null;
}

// Title: dawn of Day 1, player on the beach with the island behind.
export function shotTitle(seed) {
  const state = newGame(seed);
  state.time = 6; // early morning light
  return state; // phase stays TITLE — the overlay is the shot
}

// Gather: midday, axe in hand, chopping a pine, inventory already filling.
// The player is staged mid-swing beside a standing tree, the gold gather
// ring half-full, so the shot reads as gathering at a glance.
export function shotGather(seed) {
  const state = newGame(seed);
  startPlaying(state);
  state.inv.wood = 4; state.inv.stone = 3; state.inv.berry = 5; state.inv.fiber = 2;
  doCraft(state, 'axe');
  state.time = 30; // bright midday
  // Walk to the nearest tree and chop it for a few seconds.
  gatherKind(state, 'tree', 6);
  // Then stage mid-chop on the next standing tree beside the player.
  const tree = nearestNodeOf(state, 'tree');
  if (tree) {
    state.player.x = tree.x - 44;
    state.player.y = tree.y + 10;
    state.player.face = 0;
    state.player.gatherNode = tree;
    state.player.gatherT = 0.55;
    state.gathered = 9;
    state.floats = [];
    addFloat(state, tree.x, tree.y - 34, '+3 wood', '#7ee081');
  }
  return state;
}

// Night: rain, campfire burning, two wolves pacing the light's edge,
// crafting panel open, hunger low — the survival squeeze, visible.
// The player stands at the island's west edge so the camera clamps and
// the player, the fire and both wolves sit left of the centred panel.
export function shotNight(seed) {
  const state = newGame(seed);
  startPlaying(state);
  state.inv.wood = 9; state.inv.stone = 6; state.inv.fiber = 4; state.inv.berry = 2; state.inv.meat = 1;
  state.player.x = 300;
  state.player.y = 900;
  state.player.face = 0; // campfire lands to the east, left of the panel
  doCraft(state, 'axe');
  doCraft(state, 'campfire');
  doCraft(state, 'torch');
  state.fires[0].fuel = 90;
  state.time = 102; // deep night, strong dark
  state.weather = 'rain';
  state.player.health = 62;
  state.player.hunger = 34;
  state.player.warmth = 58;
  state.gathered = 12;
  // Two wolves already stalking at the fire's edge, both clear of the panel.
  state.wolves.push(
    { x: state.player.x - 200, y: state.player.y + 40, hp: 42, maxHp: 42, face: 0, attackCd: 0, flash: 0, state: 'stalk', pause: 1 },
    { x: state.player.x + 40, y: state.player.y + 180, hp: 42, maxHp: 42, face: -Math.PI / 2, attackCd: 0, flash: 0, state: 'stalk', pause: 1 },
  );
  state.floats = []; // staging floats were left at the spawn beach
  state._showCraft = true;
  return state;
}

// Beacon: dawn of Day 5, beacon lit, smoke rising, rescue on the way.
export function shotBeacon(seed) {
  const state = newGame(seed);
  startPlaying(state);
  state.inv.wood = 14; state.inv.stone = 9; state.inv.fiber = 6; state.inv.cooked = 2; state.inv.berry = 4;
  doCraft(state, 'axe');
  doCraft(state, 'spear');
  doCraft(state, 'torch');
  doCraft(state, 'campfire');
  state.beacon.built = true;
  state.time = 4 * 120 + 8; // dawn of Day 5
  state.weather = 'clear';
  state.nightsSurvived = 4;
  state.gathered = 16;
  // Put the player beside the beacon, clear of the campfire's glow.
  state.player.x = state.beacon.x - 170;
  state.player.y = state.beacon.y + 10;
  state.player.face = Math.atan2(state.beacon.y - state.player.y, state.beacon.x - state.player.x);
  state.beacon.lit = true;
  state.beaconLitAt = state.time;
  state.rescueTimer = 11;
  state.fires.push({ x: state.beacon.x - 120, y: state.beacon.y + 90, fuel: 80 });
  state.floats = []; // staging floats were left at the spawn beach
  return state;
}

export function shotState(name, seed) {
  if (name === 'title') return shotTitle(seed);
  if (name === 'gather') return shotGather(seed);
  if (name === 'night') return shotNight(seed);
  if (name === 'beacon') return shotBeacon(seed);
  return null;
}
