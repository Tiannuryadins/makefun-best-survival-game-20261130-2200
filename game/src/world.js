// The island: one seeded generation, no canvas anywhere. Everything the
// player can gather, hide behind or drink from lives here as plain data,
// so the headless simulator can play the same world the browser draws.
import { ISLAND } from './config.js';
import { makeRng, dist } from './random.js';

const MARGIN = 90;

function scatter(rng, count, minGap, placed, tryPlace) {
  let made = 0;
  for (let tries = 0; tries < count * 14 && made < count; tries++) {
    const x = rng.range(MARGIN, ISLAND.width - MARGIN);
    const y = rng.range(MARGIN, ISLAND.height - MARGIN);
    if (placed.some((p) => dist(p.x, p.y, x, y) < minGap)) continue;
    if (tryPlace(x, y)) { placed.push({ x, y }); made++; }
  }
  return made;
}

export function generateWorld(seed) {
  const rng = makeRng(seed);
  const nodes = [];
  const walls = [];
  const placed = [];

  // The pond: the island's only fresh water, north-west.
  const pond = { x: 430, y: 360, rx: 190, ry: 130 };

  // The beacon clearing: flat ground south-east, where the rescue is won.
  const beaconSite = { x: ISLAND.width - 420, y: ISLAND.height - 380 };

  // Player washes up on the south beach.
  const spawn = { x: ISLAND.width / 2, y: ISLAND.height - 170 };

  const farFrom = (x, y) =>
    dist(x, y, pond.x, pond.y) > pond.rx + 90 &&
    dist(x, y, beaconSite.x, beaconSite.y) > 170 &&
    dist(x, y, spawn.x, spawn.y) > 130;

  let id = 0;
  const addNode = (kind, x, y) => {
    nodes.push({ id: id++, kind, x, y, hp: kind === 'rock' ? 3 : kind === 'tree' ? 3 : 1, maxHp: kind === 'rock' ? 3 : kind === 'tree' ? 3 : 1, sway: rng.range(0, Math.PI * 2), size: rng.range(0.85, 1.25) });
  };

  scatter(rng, 46, 78, placed, (x, y) => {
    if (!farFrom(x, y)) return false;
    addNode('tree', x, y); return true;
  });
  scatter(rng, 22, 110, placed, (x, y) => {
    if (!farFrom(x, y)) return false;
    addNode('rock', x, y); return true;
  });
  scatter(rng, 16, 90, placed, (x, y) => {
    if (!farFrom(x, y)) return false;
    addNode('bush', x, y); return true;
  });
  scatter(rng, 12, 90, placed, (x, y) => {
    if (!farFrom(x, y)) return false;
    addNode('flax', x, y); return true;
  });
  scatter(rng, 10, 100, placed, (x, y) => {
    if (!farFrom(x, y)) return false;
    addNode('mushroom', x, y); return true;
  });

  // First-gather guarantee: a tree, a rock and a berry bush within a short
  // walk of the beach, so the first 30 seconds teach gathering.
  addNode('tree', spawn.x - 70, spawn.y - 110);
  addNode('rock', spawn.x + 90, spawn.y - 90);
  addNode('bush', spawn.x + 40, spawn.y - 150);

  // Decorative grass tufts and flowers: pure scenery, never gathered.
  const decor = [];
  for (let i = 0; i < 260; i++) {
    decor.push({
      x: rng.range(40, ISLAND.width - 40),
      y: rng.range(40, ISLAND.height - 40),
      kind: rng.pick(['tuft', 'tuft', 'tuft', 'flower', 'pebble']),
      s: rng.range(0.7, 1.4),
      ph: rng.range(0, Math.PI * 2),
    });
  }

  return {
    seed,
    nodes,
    walls,
    decor,
    pond,
    beaconSite,
    spawn,
    // Weather is rolled once per day from this stream.
    weatherSeed: seed * 7 + 13,
  };
}

export function nodeAt(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const n of world.nodes) {
    if (n.hp <= 0) continue;
    const d = dist(n.x, n.y, x, y);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

export function countNodes(world, kind) {
  return world.nodes.filter((n) => n.kind === kind && n.hp > 0).length;
}

export function inPond(world, x, y) {
  const dx = (x - world.pond.x) / world.pond.rx;
  const dy = (y - world.pond.y) / world.pond.ry;
  return dx * dx + dy * dy < 1;
}

export function onIsland(x, y) {
  return x > 46 && x < ISLAND.width - 46 && y > 46 && y < ISLAND.height - 46;
}
