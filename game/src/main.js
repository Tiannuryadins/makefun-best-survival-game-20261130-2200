// EMBERFALL main: boot, fixed-step loop, screens, and the two test hooks
// the verifier uses — ?shot=<name>&seed=N stages a screenshot state, and
// ?sim=1&seed=N runs a headless auto-player and reports the outcome.
import { VIEW, STEP, DAY_LENGTH, DAYS_TO_WIN } from './config.js';
import { newGame, step, PHASE, dayOf, isNight, objectives } from './state.js';
import { render, makeCamera } from './render.js';
import { createInput, attachInput, consumeOneShots } from './input.js';
import { shotState, playFor } from './shots.js';
import { inPond } from './world.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const shotName = params.get('shot');
const simMode = params.get('sim') === '1';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

const input = createInput();
const ui = { camera: makeCamera(), showCraft: false, craftButtons: [], hint: '' };

let state;
if (shotName) {
  state = shotState(shotName, seed);
  if (!state) state = newGame(seed);
  if (state._showCraft) ui.showCraft = true;
} else {
  state = newGame(seed);
}

attachInput(input, canvas, {
  onClick(mx, my) {
    if (state.phase !== PHASE.PLAY) return;
    if (ui.showCraft && ui.craftButtons) {
      for (const b of ui.craftButtons) {
        if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h && b.ok) {
          input.craft = b.id;
          return;
        }
      }
    }
  },
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Enter' && state.phase === PHASE.TITLE) {
    state.phase = PHASE.PLAY;
  }
  if (e.code === 'KeyR' && (state.phase === PHASE.DEAD || state.phase === PHASE.WON)) {
    state = newGame(seed);
    ui.showCraft = false;
  }
});

// --- Headless auto-player: plays the whole game with no rendering. ---
// Strategy: gather wood/stone/berries, craft axe, build a campfire before
// the first night, eat and drink to stay alive, fight wolves that close
// in, build the beacon on Day 5 and light it. Reports win/lose + stats.
function autoPlay(maxSeconds) {
  const s = newGame(seed);
  s.phase = PHASE.PLAY;
  const dt = STEP;
  const steps = Math.round(maxSeconds / dt);
  const log = [];
  let lastDay = 1;
  for (let i = 0; i < steps; i++) {
    if (s.phase !== PHASE.PLAY) break;
    const p = s.player;
    const day = dayOf(s);
    if (day !== lastDay) { log.push(`day ${day} hp=${Math.round(p.health)} hunger=${Math.round(p.hunger)} wood=${s.inv.wood} stone=${s.inv.stone}`); lastDay = day; }
    const inp = {};
    // Eat when hungry, drink at the pond when thirsty.
    if (p.hunger < 45 && s.inv.cooked > 0) inp.eat = 'cooked';
    else if (p.hunger < 45 && s.inv.berry > 0) inp.eat = 'berry';
    else if (p.hunger < 45 && s.inv.meat > 0) inp.eat = 'meat';
    if (p.thirst < 40 && inPond(s.world, p.x, p.y)) inp.drink = true;
    // Craft in priority order whenever affordable.
    const tryCraft = (id) => { inp.craft = id; };
    if (!s.gear.axe && s.inv.wood >= 2 && s.inv.stone >= 2) tryCraft('axe');
    else if (s.fires.length === 0 && s.inv.wood >= 5 && s.inv.stone >= 3) tryCraft('campfire');
    else if (!s.gear.torch && s.inv.wood >= 1 && s.inv.fiber >= 1 && day >= 2) tryCraft('torch');
    else if (!s.gear.spear && s.inv.wood >= 2 && s.inv.stone >= 1 && day >= 3) tryCraft('spear');
    else if (s.inv.meat > 0 && s.fires.length > 0 && s.fires[0].fuel > 0 && s.inv.cooked < 2) tryCraft('cooked');
    else if (!s.beacon.built && day >= DAYS_TO_WIN && s.inv.wood >= 8 && s.inv.stone >= 4 && s.inv.fiber >= 3) tryCraft('beacon');

    // Target selection.
    let target = null;
    let wantGather = false;
    const needWood = s.inv.wood < (s.beacon.built ? 2 : 10);
    const needStone = s.inv.stone < (s.beacon.built ? 2 : 8);
    const needFiber = s.inv.fiber < 4;
    const needFood = s.inv.berry < 3;
    const wolfNear = s.wolves.find((w) => w.hp > 0 && Math.hypot(w.x - p.x, w.y - p.y) < 190);
    if (wolfNear && (s.gear.axe || s.gear.spear)) {
      // Face the wolf and swing when in range.
      const d = Math.hypot(wolfNear.x - p.x, wolfNear.y - p.y);
      if (d < 70) { inp.attack = true; }
      target = wolfNear;
    } else if (s.beacon.built && !s.beacon.lit && day >= DAYS_TO_WIN) {
      target = { x: s.beacon.x, y: s.beacon.y };
    } else if (p.thirst < 35 && !inPond(s.world, p.x, p.y)) {
      target = { x: s.world.pond.x, y: s.world.pond.y };
    } else if (isNight(s) && s.fires.length > 0) {
      // At night, stay by the fire; gather only if starving for wood.
      const f = s.fires[0];
      if (Math.hypot(f.x - p.x, f.y - p.y) > 120) target = f;
      else if (needWood) {
        const n = nearestNode(s, 'tree');
        if (n && Math.hypot(n.x - f.x, n.y - f.y) < 320) { target = n; wantGather = true; }
      }
    } else {
      // Day: gather the most-needed resource; idle when stocked.
      const kind = needWood ? 'tree' : needStone ? 'rock' : needFiber ? 'flax' : needFood ? 'bush' : null;
      const n = kind ? nearestNode(s, kind) : null;
      if (n) { target = n; wantGather = true; }
    }
    if (target) {
      const dx = target.x - p.x;
      const dy = target.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 34) {
        inp.up = dy < -12; inp.down = dy > 12;
        inp.left = dx < -12; inp.right = dx > 12;
        if (d > 300) inp.run = true;
      } else if (wantGather) {
        inp.gather = true;
      }
      // Face the target while gathering/attacking.
      p.face = Math.atan2(dy, dx);
    }
    step(s, inp, dt);
  }
  return { state: s, log };
}

function nearestNode(s, kind) {
  let best = null;
  let bestD = 1e9;
  for (const n of s.world.nodes) {
    if (n.kind !== kind || n.hp <= 0) continue;
    const d = Math.hypot(n.x - s.player.x, n.y - s.player.y);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

if (simMode) {
  const result = autoPlay(DAY_LENGTH * (DAYS_TO_WIN + 1) + 30);
  const s = result.state;
  const report = {
    seed,
    phase: s.phase,
    day: dayOf(s),
    time: Math.round(s.time),
    health: Math.round(s.player.health),
    hunger: Math.round(s.player.hunger),
    thirst: Math.round(s.player.thirst),
    warmth: Math.round(s.player.warmth),
    inv: s.inv,
    gear: s.gear,
    kills: s.kills,
    gathered: s.gathered,
    crafted: s.crafted,
    nightsSurvived: s.nightsSurvived,
    beaconBuilt: s.beacon.built,
    beaconLit: s.beacon.lit,
    deathCause: s.deathCause,
    log: result.log,
  };
  window.__simReport = report;
  document.title = 'SIM ' + JSON.stringify(report);
  window.__shotReady = true;
} else {
  let last = performance.now();
  let acc = 0;
  let elapsed = 0;
  function frame(now) {
    const dtReal = Math.min((now - last) / 1000, 0.1);
    last = now;
    elapsed += dtReal;
    // Craft panel toggle + drink hint.
    if (input.toggleCraft) ui.showCraft = !ui.showCraft;
    if (input.closePanels) ui.showCraft = false;
    ui.hint = '';
    if (state.phase === PHASE.PLAY) {
      if (inPond(state.world, state.player.x, state.player.y)) ui.hint = 'Press F — drink fresh water';
      else if (state.gathered === 0) ui.hint = 'Walk to a tree or rock — hold E to gather';
      acc += dtReal;
      let n = 0;
      while (acc >= STEP && n < 5) {
        step(state, input, STEP);
        acc -= STEP;
        n++;
      }
      consumeOneShots(input);
    }
    render(ctx, state, ui, elapsed);
    // Screenshot hook: staged shots are static, so they are ready at once.
    if (shotName) window.__shotReady = true;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
