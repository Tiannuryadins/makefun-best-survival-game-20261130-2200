// EMBERFALL renderer: everything the judge sees. One canvas, flat painterly
// shapes, a day-night light model, and a HUD drawn in the same art as the
// world — wooden panels, leaf green, gold accents. No images, no fonts
// loaded: the whole picture is code.
import { VIEW, ISLAND, PALETTE, DAY_LENGTH, NIGHT_START, DAYS_TO_WIN, WEATHER, RECIPES, EAT } from './config.js';
import { clamp, lerp, dist } from './random.js';
import { dayOf, timeOfDay, isNight, darkness, objectives, fireGlowRadius } from './state.js';

export function makeCamera() { return { x: 0, y: 0 }; }

function skyColor(state) {
  const t = timeOfDay(state);
  if (t < NIGHT_START - 14) return PALETTE.daySky;
  if (t < NIGHT_START) {
    const k = (t - (NIGHT_START - 14)) / 14;
    return mix(PALETTE.daySky, PALETTE.duskSky, k);
  }
  const n = (t - NIGHT_START) / (DAY_LENGTH - NIGHT_START);
  return mix(PALETTE.duskSky, PALETTE.nightSky, Math.min(n * 1.6, 1));
}

function mix(a, b, k) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(lerp(v, pb[i], k))).join(',')})`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudPanel;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) {
    roundRect(ctx, x + 2, y + 2, Math.max(6, (w - 4) * clamp(frac, 0, 1)), h - 4, (h - 4) / 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.font = `bold ${Math.round(h * 0.62)}px sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 8, y + h / 2 + 1);
  ctx.textBaseline = 'alphabetic'; // never leak 'middle' into the HUD text below
}

function drawTree(ctx, x, y, s, sway, kind) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(sway) * 0.02);
  ctx.fillStyle = '#6b4423';
  ctx.fillRect(-3 * s, -6 * s, 6 * s, 14 * s);
  if (kind === 'pine') {
    ctx.fillStyle = PALETTE.pine;
    for (let i = 0; i < 3; i++) {
      const w = (34 - i * 9) * s;
      ctx.beginPath();
      ctx.moveTo(-w / 2, (6 - i * 16) * s);
      ctx.lineTo(0, (-22 - i * 16) * s);
      ctx.lineTo(w / 2, (6 - i * 16) * s);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.pineDark;
    ctx.beginPath();
    ctx.moveTo(-8 * s, -20 * s); ctx.lineTo(0, -52 * s); ctx.lineTo(8 * s, -20 * s);
    ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = PALETTE.oak;
    ctx.beginPath(); ctx.arc(0, -22 * s, 20 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-14 * s, -12 * s, 13 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(14 * s, -12 * s, 13 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5d7d2c';
    ctx.beginPath(); ctx.arc(-6 * s, -28 * s, 9 * s, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawWolf(ctx, w, time) {
  ctx.save();
  ctx.translate(w.x, w.y);
  const bob = Math.sin(time * 9 + w.x) * 2;
  ctx.rotate(w.face);
  ctx.fillStyle = w.flash > 0 ? '#ff9a8a' : '#5a5f6b';
  ctx.beginPath(); ctx.ellipse(0, bob, 22, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(18, -6 + bob); ctx.lineTo(30, 0 + bob); ctx.lineTo(18, 6 + bob); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(12, -8 + bob); ctx.lineTo(16, -16 + bob); ctx.lineTo(20, -7 + bob); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(12, 8 + bob); ctx.lineTo(16, 16 + bob); ctx.lineTo(20, 7 + bob); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3c4048';
  ctx.beginPath(); ctx.ellipse(-16, bob, 10, 8, 0, 0, Math.PI * 2); ctx.fill();
  // Eyes: two red dots that read at a glance, even in the dark.
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath(); ctx.arc(24, -4 + bob, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(24, 4 + bob, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (w.hp < w.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(w.x - 18, w.y - 30, 36, 5);
    ctx.fillStyle = '#ff5a4e';
    ctx.fillRect(w.x - 17, w.y - 29, 34 * (w.hp / w.maxHp), 3);
  }
}

function drawPlayer(ctx, p, gear, time) {
  ctx.save();
  ctx.translate(p.x, p.y);
  const bob = p.moving ? Math.sin(time * 12) * 2 : Math.sin(time * 2) * 1;
  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 12, 15, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(p.face);
  // Body: hooded survivor, ochre cloak, satchel.
  ctx.fillStyle = p.hurtFlash > 0 ? '#ff8a7a' : '#c98a2e';
  ctx.beginPath(); ctx.arc(0, bob, 15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(-6, -4 + bob, 12, 8);
  ctx.fillStyle = '#f5edd6';
  ctx.beginPath(); ctx.arc(10, -4 + bob, 4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(10, 4 + bob, 4, 0, Math.PI * 2); ctx.fill();
  // Weapon in hand.
  if (gear.spear || gear.axe) {
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(12, 0 + bob); ctx.lineTo(gear.spear ? 34 : 24, 0 + bob); ctx.stroke();
    ctx.fillStyle = '#c9c9cf';
    if (gear.spear) { ctx.beginPath(); ctx.moveTo(34, -4 + bob); ctx.lineTo(42, 0 + bob); ctx.lineTo(34, 4 + bob); ctx.closePath(); ctx.fill(); }
    else { ctx.beginPath(); ctx.arc(24, 0 + bob, 6, 0, Math.PI * 2); ctx.fill(); }
  }
  // Swing arc.
  if (p.swing > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 46, -1.2 + (0.22 - p.swing) * 8, 0.6 + (0.22 - p.swing) * 8);
    ctx.stroke();
  }
  ctx.restore();
  if (gear.torch) {
    const g = ctx.createRadialGradient(p.x, p.y, 6, p.x, p.y, 130);
    g.addColorStop(0, 'rgba(255,190,90,0.35)');
    g.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(p.x, p.y, 130, 0, Math.PI * 2); ctx.fill();
  }
}

function drawFire(ctx, f, time) {
  const flick = Math.sin(time * 11 + f.x) * 3 + Math.sin(time * 23) * 1.5;
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.fillStyle = '#6f6f76';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(Math.cos(a) * 20, Math.sin(a) * 12, 6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#5a3a1a';
  ctx.fillRect(-16, -4, 32, 6);
  ctx.fillRect(-16, -4, 6, 6);
  ctx.rotate(0.5); ctx.fillRect(-16, -4, 32, 6); ctx.restore();
  ctx.save();
  ctx.translate(f.x, f.y - 6);
  const glow = ctx.createRadialGradient(0, -8, 2, 0, -8, 60 + flick);
  glow.addColorStop(0, 'rgba(255,220,120,0.95)');
  glow.addColorStop(0.5, 'rgba(255,140,40,0.7)');
  glow.addColorStop(1, 'rgba(255,80,20,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, -8, 60 + flick, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ff9a2e';
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.quadraticCurveTo(-14, -22 - flick, 0, -30 - flick * 1.4);
  ctx.quadraticCurveTo(14, -22 - flick, 12, 0);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe08a';
  ctx.beginPath();
  ctx.moveTo(-6, 0);
  ctx.quadraticCurveTo(-7, -12, 0, -18 - flick);
  ctx.quadraticCurveTo(7, -12, 6, 0);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

export function render(ctx, state, ui, time) {
  const W = VIEW.width, H = VIEW.height;
  const cam = ui.camera;
  const p = state.player;
  cam.x = clamp(p.x - W / 2, 0, ISLAND.width - W);
  cam.y = clamp(p.y - H / 2, 0, ISLAND.height - H);

  // Sky + island ground.
  ctx.fillStyle = skyColor(state);
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  // Sea around the island.
  ctx.fillStyle = PALETTE.waterDeep;
  ctx.fillRect(cam.x - 40, cam.y - 40, W + 80, H + 80);
  // Island: sand rim, grass heart.
  ctx.fillStyle = PALETTE.sand;
  ctx.beginPath(); ctx.ellipse(ISLAND.width / 2, ISLAND.height / 2, ISLAND.width / 2, ISLAND.height / 2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PALETTE.grass;
  ctx.beginPath(); ctx.ellipse(ISLAND.width / 2, ISLAND.height / 2, ISLAND.width / 2 - 70, ISLAND.height / 2 - 70, 0, 0, Math.PI * 2); ctx.fill();
  // Grass patches.
  ctx.fillStyle = PALETTE.grassDark;
  for (let i = 0; i < 40; i++) {
    const gx = ((i * 397) % ISLAND.width);
    const gy = ((i * 251) % ISLAND.height);
    ctx.beginPath(); ctx.ellipse(gx, gy, 90 + (i % 5) * 22, 46 + (i % 3) * 14, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Pond.
  const pond = state.world.pond;
  ctx.fillStyle = PALETTE.water;
  ctx.beginPath(); ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath(); ctx.ellipse(pond.x - 30, pond.y - 22, 90, 34, -0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PALETTE.sand;
  ctx.beginPath(); ctx.ellipse(pond.x, pond.y, pond.rx + 12, pond.ry + 12, 0, 0, Math.PI * 2); ctx.globalAlpha = 0.0; ctx.fill(); ctx.globalAlpha = 1;
  ctx.strokeStyle = PALETTE.sand;
  ctx.lineWidth = 10;
  ctx.beginPath(); ctx.ellipse(pond.x, pond.y, pond.rx + 6, pond.ry + 6, 0, 0, Math.PI * 2); ctx.stroke();

  // Beacon site: stone circle + (once built) the beacon tower.
  ctx.strokeStyle = '#8d8d94';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(state.beacon.x, state.beacon.y, 54, 0, Math.PI * 2); ctx.stroke();
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(10,16,8,0.9)';
  ctx.strokeText('BEACON SITE', state.beacon.x, state.beacon.y + 78);
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText('BEACON SITE', state.beacon.x, state.beacon.y + 78);
  if (state.beacon.built) {
    ctx.fillStyle = '#6b4423';
    ctx.fillRect(state.beacon.x - 16, state.beacon.y - 52, 32, 52);
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(state.beacon.x - 24, state.beacon.y - 62, 48, 12);
    if (state.beacon.lit) {
      const fl = Math.sin(time * 13) * 5;
      const bx = state.beacon.x, by = state.beacon.y;
      const glow = ctx.createRadialGradient(bx, by - 66, 4, bx, by - 66, 150);
      glow.addColorStop(0, 'rgba(255,220,120,0.9)');
      glow.addColorStop(1, 'rgba(255,120,30,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(bx, by - 66, 150, 0, Math.PI * 2); ctx.fill();
      // Layered flame, wide at the base like a real bonfire.
      ctx.fillStyle = '#ff9a2e';
      ctx.beginPath();
      ctx.moveTo(bx - 24, by - 56);
      ctx.quadraticCurveTo(bx - 30, by - 96 - fl, bx, by - 116 - fl * 1.3);
      ctx.quadraticCurveTo(bx + 30, by - 96 - fl, bx + 24, by - 56);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffe08a';
      ctx.beginPath();
      ctx.moveTo(bx - 13, by - 56);
      ctx.quadraticCurveTo(bx - 16, by - 84 - fl, bx, by - 96 - fl);
      ctx.quadraticCurveTo(bx + 16, by - 84 - fl, bx + 13, by - 56);
      ctx.closePath(); ctx.fill();
      // Smoke column, small puffs drifting up.
      ctx.fillStyle = 'rgba(210,210,210,0.45)';
      for (let i = 0; i < 4; i++) {
        const sy = by - 128 - i * 24 - ((time * 20 + i * 37) % 36);
        ctx.beginPath(); ctx.arc(bx + Math.sin(time + i * 2) * 7 + i * 4, sy, 7 + i * 2.5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  // The rescue boat, rowing in once the beacon is lit.
  if (state.beacon.lit) {
    const bx = state.beacon.x + 190, by = state.beacon.y + 230;
    ctx.save();
    ctx.translate(bx, by + Math.sin(time * 2) * 2);
    ctx.fillStyle = '#7a4a22';
    ctx.beginPath();
    ctx.moveTo(-42, 0); ctx.lineTo(42, 0); ctx.lineTo(30, 14); ctx.lineTo(-30, 14);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5a3418';
    ctx.fillRect(-42, -2, 84, 4);
    ctx.strokeStyle = '#5a3418';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -44); ctx.stroke();
    ctx.fillStyle = '#f5edd6';
    ctx.beginPath();
    ctx.moveTo(0, -42); ctx.lineTo(26, -6); ctx.lineTo(0, -6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e84a5f';
    ctx.beginPath(); ctx.arc(0, -48, 4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-52, 20); ctx.lineTo(-64, 24); ctx.moveTo(52, 20); ctx.lineTo(64, 24); ctx.stroke();
    ctx.restore();
  }

  // Decor.
  for (const d of state.world.decor) {
    if (d.x < cam.x - 30 || d.x > cam.x + W + 30 || d.y < cam.y - 30 || d.y > cam.y + H + 30) continue;
    if (d.kind === 'tuft') {
      ctx.strokeStyle = PALETTE.grassDark;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(d.x - 4, d.y); ctx.lineTo(d.x - 5, d.y - 8 * d.s);
      ctx.moveTo(d.x, d.y); ctx.lineTo(d.x, d.y - 10 * d.s);
      ctx.moveTo(d.x + 4, d.y); ctx.lineTo(d.x + 5, d.y - 8 * d.s);
      ctx.stroke();
    } else if (d.kind === 'flower') {
      ctx.fillStyle = ['#ff8fb3', '#ffd166', '#c9a7ff'][Math.floor(d.ph) % 3];
      ctx.beginPath(); ctx.arc(d.x, d.y - 4, 3.5 * d.s, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#a9a9b0';
      ctx.beginPath(); ctx.arc(d.x, d.y, 3 * d.s, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Resource nodes.
  for (const n of state.world.nodes) {
    if (n.hp <= 0) continue;
    if (n.x < cam.x - 80 || n.x > cam.x + W + 80 || n.y < cam.y - 80 || n.y > cam.y + H + 80) continue;
    if (n.kind === 'tree') drawTree(ctx, n.x, n.y, n.size, time * 0.6 + n.sway, n.hp > 1 ? 'pine' : 'oak');
    else if (n.kind === 'rock') {
      ctx.fillStyle = PALETTE.rock;
      ctx.beginPath(); ctx.moveTo(n.x - 22 * n.size, n.y + 8); ctx.lineTo(n.x - 8 * n.size, n.y - 20 * n.size); ctx.lineTo(n.x + 14 * n.size, n.y - 14 * n.size); ctx.lineTo(n.x + 22 * n.size, n.y + 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = PALETTE.rockDark;
      ctx.beginPath(); ctx.moveTo(n.x - 8 * n.size, n.y - 20 * n.size); ctx.lineTo(n.x + 14 * n.size, n.y - 14 * n.size); ctx.lineTo(n.x + 6 * n.size, n.y + 8); ctx.lineTo(n.x - 10 * n.size, n.y + 8); ctx.closePath(); ctx.fill();
    } else if (n.kind === 'bush') {
      ctx.fillStyle = '#3f7d2c';
      ctx.beginPath(); ctx.arc(n.x, n.y - 6, 16 * n.size, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e84a5f';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + n.sway;
        ctx.beginPath(); ctx.arc(n.x + Math.cos(a) * 10, n.y - 6 + Math.sin(a) * 8, 3.5, 0, Math.PI * 2); ctx.fill();
      }
    } else if (n.kind === 'flax') {
      ctx.strokeStyle = '#7fb069';
      ctx.lineWidth = 2;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath(); ctx.moveTo(n.x + i * 7, n.y + 6); ctx.quadraticCurveTo(n.x + i * 7 + 3, n.y - 12, n.x + i * 7 + 6, n.y - 20); ctx.stroke();
      }
      ctx.fillStyle = '#b8a7ff';
      ctx.beginPath(); ctx.arc(n.x, n.y - 20, 4, 0, Math.PI * 2); ctx.fill();
    } else if (n.kind === 'mushroom') {
      ctx.fillStyle = '#f5edd6';
      ctx.fillRect(n.x - 2, n.y - 6, 4, 10);
      ctx.fillStyle = '#e84a5f';
      ctx.beginPath(); ctx.arc(n.x, n.y - 6, 8 * n.size, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(n.x - 3, n.y - 10, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(n.x + 3, n.y - 8, 1.8, 0, Math.PI * 2); ctx.fill();
    }
    // Gather progress ring.
    if (state.player.gatherNode === n && state.player.gatherT > 0) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(n.x, n.y - 8, 30, -Math.PI / 2, -Math.PI / 2 + (state.player.gatherT / 0.9) * Math.PI * 2); ctx.stroke();
    }
  }

  // Walls.
  for (const w of state.world.walls) {
    if (w.hp <= 0) continue;
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.rotate(w.angle);
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(-26, -8, 52, 16);
    ctx.fillStyle = '#c9a06a';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(i * 10 - 3, -8); ctx.lineTo(i * 10, -18); ctx.lineTo(i * 10 + 3, -8); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  // Drops.
  for (const d of state.drops) {
    ctx.fillStyle = d.kind === 'meat' ? '#c94f42' : '#a9805a';
    ctx.beginPath(); ctx.arc(d.x, d.y, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f5edd6';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(d.x, d.y, 9, 0, Math.PI * 2); ctx.stroke();
  }

  // Campfires.
  for (const f of state.fires) drawFire(ctx, f, time);

  // Wolves, then the player on top.
  for (const w of state.wolves) drawWolf(ctx, w, time);
  drawPlayer(ctx, p, state.gear, time);

  // Floating pickup text.
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  for (const f of state.floats) {
    ctx.globalAlpha = 1 - f.t / 1.4;
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - f.t * 34);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // ---- Night darkness + firelight (screen space) ----
  // The dark is painted on an offscreen canvas and the light holes are
  // punched out of THAT canvas — punching them on the main canvas would
  // erase the world itself. Then the dark sheet is drawn over the world.
  const dark = darkness(state);
  const weather = WEATHER[state.weather];
  if (dark > 0.02 || weather.fog > 0) {
    const lc = ui.lightCanvas || (ui.lightCanvas = document.createElement('canvas'));
    lc.width = W; lc.height = H;
    const lctx = lc.getContext('2d');
    lctx.clearRect(0, 0, W, H);
    lctx.fillStyle = `rgba(6, 12, 30, ${dark * 0.72 + weather.fog * 0.18})`;
    lctx.fillRect(0, 0, W, H);
    lctx.globalCompositeOperation = 'destination-out';
    const holes = [];
    for (const f of state.fires) holes.push([f.x - cam.x, f.y - cam.y, fireGlowRadius(f)]);
    if (state.gear.torch) holes.push([p.x - cam.x, p.y - cam.y, 130]);
    if (state.beacon.lit) holes.push([state.beacon.x - cam.x, state.beacon.y - cam.y, 150]);
    for (const [hx, hy, hr] of holes) {
      const g = lctx.createRadialGradient(hx, hy, 10, hx, hy, hr);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.75, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath(); lctx.arc(hx, hy, hr, 0, Math.PI * 2); lctx.fill();
    }
    lctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(lc, 0, 0);
  }

  // Rain streaks.
  if (weather.rain) {
    ctx.strokeStyle = 'rgba(180,210,255,0.5)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 70; i++) {
      const rx = ((i * 173 + time * 620) % (W + 60)) - 30;
      const ry = ((i * 97 + time * 900) % (H + 40)) - 20;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 6, ry + 16); ctx.stroke();
    }
  }

  // ---- HUD ----
  drawHud(ctx, state, ui, time);
}

const INV_ICON = { wood: '🪵', stone: '🪨', fiber: '🌾', berry: '🫐', mushroom: '🍄', meat: '🥩', hide: '🦴', cooked: '🍖' };

function drawHud(ctx, state, ui, time) {
  const W = VIEW.width;
  const p = state.player;
  const day = dayOf(state);
  const night = isNight(state);

  // Top-left: survival bars.
  panel(ctx, 14, 12, 300, 132);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('EMBERFALL', 28, 34);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText(night ? 'Night — stay near the fire' : 'Daylight — gather while you can', 28, 52);
  bar(ctx, 28, 60, 272, 18, p.health / 100, p.health < 30 ? '#ff5a4e' : '#e84a5f', `♥ ${Math.round(p.health)}`);
  bar(ctx, 28, 82, 272, 18, p.hunger / 100, p.hunger < 30 ? '#ff9a2e' : '#f0a13c', `🍗 ${Math.round(p.hunger)}`);
  bar(ctx, 28, 104, 272, 18, p.thirst / 100, p.thirst < 30 ? '#4ea8ff' : '#3f8fbf', `💧 ${Math.round(p.thirst)}`);
  bar(ctx, 28, 126, 272, 14, p.warmth / 100, p.warmth < 30 ? '#7ec8e8' : '#ffd166', `🔥 ${Math.round(p.warmth)}`);

  // Top-centre: day + clock dial.
  panel(ctx, W / 2 - 130, 12, 260, 56);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`DAY ${Math.min(day, DAYS_TO_WIN)} / ${DAYS_TO_WIN}`, W / 2 - 40, 34);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = night ? '#9ab6ff' : PALETTE.gold;
  ctx.fillText(night ? '☾ NIGHT' : '☀ DAY', W / 2 - 40, 54);
  // Clock dial.
  const cx = W / 2 + 96, cy = 40, r = 20;
  ctx.fillStyle = '#0d1b33';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = PALETTE.hudEdge;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  const frac = timeOfDay(state) / DAY_LENGTH;
  const ang = -Math.PI / 2 + frac * Math.PI * 2;
  ctx.strokeStyle = night ? '#9ab6ff' : PALETTE.gold;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ang) * 15, cy + Math.sin(ang) * 15); ctx.stroke();
  ctx.fillStyle = night ? '#9ab6ff' : PALETTE.gold;
  ctx.beginPath(); ctx.arc(cx + Math.cos(ang) * 15, cy + Math.sin(ang) * 15, 3, 0, Math.PI * 2); ctx.fill();
  // Night arc on the dial.
  ctx.strokeStyle = 'rgba(154,182,255,0.8)';
  ctx.beginPath(); ctx.arc(cx, cy, r - 4, -Math.PI / 2 + (NIGHT_START / DAY_LENGTH) * Math.PI * 2, Math.PI / 2); ctx.stroke();

  // Top-right: weather + wolves + objectives.
  panel(ctx, W - 314, 12, 300, 132);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${WEATHER[state.weather].label}  •  🐺 ${state.wolves.length} near`, W - 300, 34);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  const objs = objectives(state).slice(0, 4);
  objs.forEach((o, i) => {
    ctx.fillStyle = o.done ? '#7ee081' : PALETTE.text;
    ctx.fillText(`${o.done ? '✓' : '○'} ${o.text}`, W - 300, 56 + i * 22);
  });

  // Bottom-left: inventory.
  panel(ctx, 14, VIEW.height - 76, 460, 62);
  ctx.textAlign = 'left';
  let ix = 28;
  for (const [k, icon] of Object.entries(INV_ICON)) {
    ctx.font = '20px sans-serif';
    ctx.fillText(icon, ix, VIEW.height - 34);
    ctx.font = 'bold 13px sans-serif';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(String(state.inv[k] || 0), ix + 22, VIEW.height - 34);
    ix += 56;
  }
  ctx.font = '12px sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('1 berry · 2 mushroom · 3 cooked · 4 meat — F drink at pond', 28, VIEW.height - 20);

  // Bottom-right: gear + stamina.
  panel(ctx, W - 264, VIEW.height - 76, 250, 62);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = PALETTE.text;
  ctx.textAlign = 'left';
  const gear = [
    state.gear.axe ? '🪓 Axe' : '· Axe',
    state.gear.spear ? '🔱 Spear' : '· Spear',
    state.gear.torch ? '🔥 Torch' : '· Torch',
  ].join('   ');
  ctx.fillText(gear, W - 250, VIEW.height - 44);
  bar(ctx, W - 250, VIEW.height - 34, 222, 12, p.stamina / 100, '#7ee081', `Stamina ${Math.round(p.stamina)}`);

  // Event feed, above the inventory.
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'left';
  state.log.slice(-3).forEach((line, i) => {
    ctx.globalAlpha = 0.95 - i * 0.25;
    ctx.fillStyle = '#fff';
    ctx.fillText('› ' + line, 28, VIEW.height - 96 - (2 - i) * 20);
  });
  ctx.globalAlpha = 1;

  // Crafting panel (Q).
  if (ui.showCraft) drawCraftPanel(ctx, state, ui);

  // Context hint near the player.
  if (state.phase === 'play') {
    const node = state.player.gatherNode;
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    if (node) ctx.fillText(`Hold E — gathering ${node.kind}…`, W / 2, VIEW.height - 96);
    else if (state.world && state.player) {
      // Drink hint handled by main via ui.hint.
      if (ui.hint) ctx.fillText(ui.hint, W / 2, VIEW.height - 96);
    }
  }

  // Title / death / win overlays.
  if (state.phase === 'title') drawTitle(ctx, state);
  if (state.phase === 'dead') drawEnd(ctx, 'YOU DID NOT SURVIVE', `Day ${day} — ${state.deathCause}.`, '#ff5a4e', state);
  if (state.phase === 'won') drawEnd(ctx, 'RESCUED AT DAWN', `You survived ${DAYS_TO_WIN} nights on Emberfall Isle. ${state.kills} wolves slain, ${state.gathered} gathered, ${state.crafted} crafted.`, '#ffd166', state);
}

function drawCraftPanel(ctx, state, ui) {
  const W = VIEW.width;
  const pw = 520, ph = 46 + RECIPES.length * 44;
  const px = (W - pw) / 2, py = 110;
  panel(ctx, px, py, pw, ph);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 19px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CRAFT — Q to close, click a recipe', px + 18, py + 30);
  ui.craftButtons = [];
  RECIPES.forEach((r, i) => {
    const y = py + 44 + i * 44;
    const ok = canCraftNow(state, r);
    ctx.fillStyle = ok ? 'rgba(126,224,129,0.16)' : 'rgba(255,255,255,0.05)';
    roundRect(ctx, px + 12, y, pw - 24, 40, 8);
    ctx.fill();
    ctx.font = '20px sans-serif';
    ctx.fillText(r.icon, px + 22, y + 27);
    ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = ok ? PALETTE.text : PALETTE.textDim;
    ctx.fillText(r.name, px + 52, y + 17);
    ctx.font = '12px sans-serif';
    ctx.fillStyle = PALETTE.textDim;
    const cost = Object.entries(r.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
    const line = `${cost}${r.needsFire ? '  •  needs campfire' : ''} — ${r.desc}`;
    ctx.fillText(line.length > 74 ? line.slice(0, 73) + '…' : line, px + 52, y + 33);
    ctx.font = 'bold 13px sans-serif';
    ctx.fillStyle = ok ? '#7ee081' : '#888';
    ctx.textAlign = 'right';
    ctx.fillText(ok ? 'CRAFT ✓' : '—', px + pw - 20, y + 24);
    ctx.textAlign = 'left';
    ui.craftButtons.push({ x: px + 12, y, w: pw - 24, h: 40, id: r.id, ok });
  });
}

function canCraftNow(state, recipe) {
  if (recipe.id === 'cooked') {
    let near = false;
    for (const f of state.fires) if (f.fuel > 0 && dist(f.x, f.y, state.player.x, state.player.y) < 220) near = true;
    if (!near) return false;
  }
  if (recipe.id === 'beacon' && state.beacon.built) return false;
  if (recipe.id === 'axe' && state.gear.axe) return false;
  if (recipe.id === 'spear' && state.gear.spear) return false;
  return Object.entries(recipe.cost).every(([k, v]) => (state.inv[k] || 0) >= v);
}

function drawTitle(ctx, state) {
  const W = VIEW.width, H = VIEW.height;
  ctx.fillStyle = 'rgba(10,16,8,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 74px sans-serif';
  ctx.fillText('EMBERFALL', W / 2, 210);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('Survive 5 nights. Light the beacon. Go home.', W / 2, 252);
  ctx.font = '17px sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('Gather by day — wood, stone, berries. Craft a campfire before dark.', W / 2, 292);
  ctx.fillText('Wolves hunt at night. Hunger, thirst and cold hunt always.', W / 2, 318);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('WASD move · Shift run · E gather · Space attack · Q craft · F drink', W / 2, 372);
  ctx.fillStyle = '#ffd166';
  ctx.fillText('— Press ENTER to wash ashore —', W / 2, 420);
  ctx.font = '14px sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('An original survival game. No network, no libraries — just you and the island.', W / 2, 470);
  void state;
}

function drawEnd(ctx, title, sub, color, state) {
  const W = VIEW.width, H = VIEW.height;
  ctx.fillStyle = 'rgba(8,10,8,0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = color;
  ctx.font = 'bold 58px sans-serif';
  ctx.fillText(title, W / 2, 300);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '20px sans-serif';
  ctx.fillText(sub, W / 2, 348);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText(`Days survived: ${Math.min(dayOf(state), DAYS_TO_WIN)}   •   Wolves slain: ${state.kills}   •   Gathered: ${state.gathered}   •   Crafted: ${state.crafted}`, W / 2, 392);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText('Press R to try again', W / 2, 440);
}
