// Rendering: canvas 2D. World (track, cars, particles), HUD (lap, speed,
// position, boost, minimap), countdown lights. Menus live in part 2 below.

import { VIEW, LAPS, THEMES } from './config.js';
import { fmtTime, fmtSpeed, clamp } from './rng.js';

// ---------- camera ----------
export function updateCamera(game, dt) {
  const p = game.race ? game.race.player : null;
  if (!p) return;
  const spd = Math.hypot(p.vx, p.vy);
  const targetScale = 1.02 - clamp(spd / 900, 0, 1) * 0.22;
  game.camera.scale += (targetScale - game.camera.scale) * Math.min(1, dt * 3);
  // Look slightly ahead of the car so fast corners stay readable.
  const tx = p.x + Math.cos(p.angle) * 90;
  const ty = p.y + Math.sin(p.angle) * 90;
  game.camera.x += (tx - game.camera.x) * Math.min(1, dt * 6);
  game.camera.y += (ty - game.camera.y) * Math.min(1, dt * 6);
}

export function applyCamera(ctx, game) {
  const c = game.camera;
  ctx.setTransform(c.scale, 0, 0, c.scale, VIEW.w / 2 - c.x * c.scale, VIEW.h / 2 - c.y * c.scale);
}

// ---------- world ----------
function pathOf(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

export function drawWorld(ctx, game) {
  const track = game.track;
  const theme = THEMES[track.def.theme];
  const cam = game.camera;
  applyCamera(ctx, game);

  // Ground: two-tone checker patches for texture.
  ctx.fillStyle = theme.ground;
  ctx.fillRect(cam.x - VIEW.w, cam.y - VIEW.h, VIEW.w * 2, VIEW.h * 2);
  ctx.fillStyle = theme.ground2;
  const patch = 260;
  const x0 = Math.floor((cam.x - VIEW.w / 2) / patch) * patch;
  const y0 = Math.floor((cam.y - VIEW.h / 2) / patch) * patch;
  for (let x = x0; x < cam.x + VIEW.w; x += patch) {
    for (let y = y0; y < cam.y + VIEW.h; y += patch) {
      if (((x / patch) + (y / patch)) % 2 === 0) ctx.fillRect(x, y, patch, patch);
    }
  }

  drawDecorations(ctx, game);
  drawTrack(ctx, game);
  drawSkids(ctx, game);
  drawBoostPads(ctx, game);
  drawStartLine(ctx, game);
  drawParticles(ctx, game);
  drawGhost(ctx, game);
  for (const car of game.race.cars) drawCar(ctx, car, game);
}

function drawDecorations(ctx, game) {
  const theme = THEMES[game.track.def.theme];
  const cam = game.camera;
  const vw = VIEW.w / 2 / cam.scale + 120, vh = VIEW.h / 2 / cam.scale + 120;
  for (const d of game.track.deco) {
    if (Math.abs(d.x - cam.x) > vw || Math.abs(d.y - cam.y) > vh) continue;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.scale(d.s, d.s);
    ctx.rotate(d.r);
    if (d.kind === 'pine') {
      ctx.fillStyle = '#1d4d24';
      ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(18, 12); ctx.lineTo(-18, 12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2f7a37';
      ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(13, 8); ctx.lineTo(-13, 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5d3a1a'; ctx.fillRect(-3, 10, 6, 10);
    } else if (d.kind === 'cactus') {
      ctx.strokeStyle = '#2f7a37'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 16); ctx.lineTo(0, -18); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(-12, -2); ctx.lineTo(-12, -12); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(12, -8); ctx.lineTo(12, -18); ctx.stroke();
    } else if (d.kind === 'rock') {
      ctx.fillStyle = '#8a7a66';
      ctx.beginPath(); ctx.moveTo(-14, 8); ctx.lineTo(-8, -10); ctx.lineTo(8, -12); ctx.lineTo(14, 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#a08e78';
      ctx.beginPath(); ctx.moveTo(-8, -10); ctx.lineTo(8, -12); ctx.lineTo(4, -2); ctx.lineTo(-6, 0); ctx.closePath(); ctx.fill();
    } else if (d.kind === 'bush') {
      ctx.fillStyle = '#2f7a37';
      ctx.beginPath(); ctx.arc(-6, 0, 10, 0, Math.PI * 2); ctx.arc(7, -2, 11, 0, Math.PI * 2); ctx.fill();
    } else if (d.kind === 'dune') {
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.beginPath(); ctx.ellipse(0, 0, 42, 14, 0.4, 0, Math.PI * 2); ctx.fill();
    } else if (d.kind === 'crate') {
      ctx.fillStyle = '#8a6d3b'; ctx.fillRect(-13, -13, 26, 26);
      ctx.strokeStyle = '#5d4720'; ctx.lineWidth = 2; ctx.strokeRect(-13, -13, 26, 26);
      ctx.beginPath(); ctx.moveTo(-13, -13); ctx.lineTo(13, 13); ctx.moveTo(13, -13); ctx.lineTo(-13, 13); ctx.stroke();
    } else if (d.kind === 'lamp') {
      ctx.fillStyle = '#3a4152'; ctx.fillRect(-2, -14, 4, 28);
      ctx.fillStyle = '#ffd60a';
      ctx.beginPath(); ctx.arc(0, -16, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,214,10,0.12)';
      ctx.beginPath(); ctx.arc(0, -16, 26, 0, Math.PI * 2); ctx.fill();
    } else if (d.kind === 'crane') {
      ctx.strokeStyle = '#c9402e'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-16, 20); ctx.lineTo(-16, -26); ctx.lineTo(26, -26); ctx.moveTo(-16, -26); ctx.lineTo(-30, -14); ctx.stroke();
      ctx.fillStyle = '#c9402e'; ctx.fillRect(-20, 16, 9, 9);
    }
    ctx.restore();
  }
}

function drawTrack(ctx, game) {
  const track = game.track;
  const theme = THEMES[track.def.theme];
  const pts = track.pts;
  const hw = track.halfWidth;

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Outer edge band (the white/yellow border you see from the air).
  ctx.strokeStyle = theme.roadEdge;
  ctx.lineWidth = hw * 2 + 12;
  pathOf(ctx, pts); ctx.stroke();

  // Asphalt.
  ctx.strokeStyle = theme.road;
  ctx.lineWidth = hw * 2;
  pathOf(ctx, pts); ctx.stroke();

  // Centre dashes.
  ctx.strokeStyle = theme.center;
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 34]);
  pathOf(ctx, pts); ctx.stroke();
  ctx.setLineDash([]);

  // Kerbs on sharp corners: alternating red/white ticks on both edges.
  for (let i = 0; i < track.count; i += 2) {
    if (track.curv[i] < 0.0022) continue;
    const p = pts[i];
    const a = track.angle[i];
    const nx = -Math.sin(a), ny = Math.cos(a);
    const on = (Math.floor(i / 2) % 2 === 0);
    ctx.fillStyle = on ? theme.kerbA : theme.kerbB;
    for (const side of [-1, 1]) {
      const cx = p[0] + nx * side * (hw + 2);
      const cy = p[1] + ny * side * (hw + 2);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.fillRect(-7, -5, 14, 10);
      ctx.restore();
    }
  }
}

function drawStartLine(ctx, game) {
  const track = game.track;
  const p = track.pts[0];
  const a = track.angle[0];
  const hw = track.halfWidth;
  ctx.save();
  ctx.translate(p[0], p[1]);
  ctx.rotate(a);
  // Checkered band across the road: 2 rows x 10 cols.
  const cols = 10, rows = 2, cw = (hw * 2) / cols, ch = 9;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f0e6';
      ctx.fillRect(-hw + c * cw, -ch + r * ch, cw + 0.5, ch + 0.5);
    }
  }
  ctx.restore();
}

function drawBoostPads(ctx, game) {
  const track = game.track;
  for (const pad of track.pads) {
    const p = track.pts[pad.index];
    const a = track.angle[pad.index];
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(a);
    ctx.fillStyle = 'rgba(10,132,255,0.85)';
    for (let k = -1; k <= 1; k++) {
      const y = k * 30;
      ctx.beginPath();
      ctx.moveTo(-14, y - 12); ctx.lineTo(2, y); ctx.lineTo(-14, y + 12); ctx.lineTo(-6, y);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

function drawSkids(ctx, game) {
  const skids = game.particles.skids;
  if (!skids.length) return;
  ctx.strokeStyle = 'rgba(15,15,20,0.55)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const s of skids) {
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
  }
  ctx.stroke();
}

function drawParticles(ctx, game) {
  for (const it of game.particles.pool) {
    if (!it.active) continue;
    const t = it.life / it.max;
    ctx.globalAlpha = clamp(t, 0, 1) * (it.kind === 0 ? 0.5 : 0.95);
    ctx.fillStyle = it.color;
    ctx.beginPath();
    ctx.arc(it.x, it.y, it.size * (it.kind === 0 ? (1.6 - t * 0.6) : 1), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawGhost(ctx, game) {
  const g = game.ghostPose;
  if (!g) return;
  ctx.save();
  ctx.globalAlpha = 0.4;
  ctx.translate(g.x, g.y);
  ctx.rotate(g.angle);
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, -23, -12, 46, 24, 7);
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
}

// ---------- cars ----------
export function drawCar(ctx, car, game) {
  const def = car.def;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle + (car.spin > 0 ? Math.sin(game.time * 40) * 0.08 : 0));

  // Boost flames behind the car.
  if (car.boosting) {
    ctx.fillStyle = '#ff9f0a';
    ctx.beginPath();
    ctx.moveTo(-def.len / 2, -8); ctx.lineTo(-def.len / 2 - 18 - Math.random() * 10, 0); ctx.lineTo(-def.len / 2, 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath();
    ctx.moveTo(-def.len / 2, -4); ctx.lineTo(-def.len / 2 - 10 - Math.random() * 6, 0); ctx.lineTo(-def.len / 2, 4);
    ctx.closePath(); ctx.fill();
  }

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  roundRect(ctx, -def.len / 2 + 3, -def.wid / 2 + 4, def.len, def.wid, 7);
  ctx.fill();

  // Body by silhouette.
  ctx.fillStyle = car.color;
  if (def.shape === 'gt') {
    roundRect(ctx, -def.len / 2, -def.wid / 2, def.len, def.wid, 6); ctx.fill();
    ctx.fillStyle = def.dark;
    ctx.fillRect(def.len / 2 - 12, -def.wid / 2 + 2, 10, 4);
    ctx.fillRect(def.len / 2 - 12, def.wid / 2 - 6, 10, 4);
  } else if (def.shape === 'buggy') {
    roundRect(ctx, -def.len / 2, -def.wid / 2, def.len, def.wid, 9); ctx.fill();
    ctx.fillStyle = def.dark;
    ctx.fillRect(-def.len / 2 + 4, -def.wid / 2 - 3, def.len - 8, 5); // roof rack
    ctx.fillRect(-def.len / 2 + 4, def.wid / 2 - 2, def.len - 8, 5);
  } else {
    // coupe: wedge nose
    ctx.beginPath();
    ctx.moveTo(-def.len / 2, -def.wid / 2 + 4);
    ctx.lineTo(def.len / 2 - 8, -def.wid / 2);
    ctx.lineTo(def.len / 2, 0);
    ctx.lineTo(def.len / 2 - 8, def.wid / 2);
    ctx.lineTo(-def.len / 2, def.wid / 2 - 4);
    ctx.closePath(); ctx.fill();
  }

  // Windshield + roof.
  ctx.fillStyle = 'rgba(20,30,45,0.85)';
  roundRect(ctx, def.len * 0.02, -def.wid / 2 + 4, def.len * 0.30, def.wid - 8, 4); ctx.fill();
  ctx.fillStyle = def.dark;
  roundRect(ctx, -def.len * 0.32, -def.wid / 2 + 5, def.len * 0.22, def.wid - 10, 3); ctx.fill();

  // Spoiler.
  ctx.fillStyle = def.dark;
  ctx.fillRect(-def.len / 2 - 2, -def.wid / 2 - 2, 5, def.wid + 4);
  // Headlights.
  ctx.fillStyle = '#fff8d0';
  ctx.fillRect(def.len / 2 - 3, -def.wid / 2 + 3, 3, 4);
  ctx.fillRect(def.len / 2 - 3, def.wid / 2 - 7, 3, 4);
  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(car.isPlayer ? '1' : String(car.place || '?'), 0, 0.5);

  ctx.restore();

  // Player marker: floating chevron so YOU is always findable.
  if (car.isPlayer) {
    const bob = Math.sin(game.time * 5) * 3;
    ctx.fillStyle = '#ffd60a';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(car.x, car.y - 34 + bob);
    ctx.lineTo(car.x - 8, car.y - 46 + bob);
    ctx.lineTo(car.x + 8, car.y - 46 + bob);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------- HUD ----------
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th'];

export function drawHUD(ctx, game) {
  const race = game.race;
  const p = race.player;
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // Top-left: LAP + position.
  panel(ctx, 16, 14, 210, 86, 'rgba(8,10,18,0.72)');
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(`LAP ${Math.min(p.lap + 1, LAPS)}/${LAPS}`, 30, 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px monospace';
  ctx.fillText(ORD[p.place - 1] || `${p.place}th`, 30, 84);
  ctx.fillStyle = '#9aa3b2';
  ctx.font = '13px monospace';
  ctx.fillText(`/ ${race.cars.length}`, 118, 84);

  // Top-centre: race time + best lap.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px monospace';
  ctx.fillText(fmtTime(race.time), VIEW.w / 2, 46);
  ctx.fillStyle = '#9aa3b2';
  ctx.font = '13px monospace';
  ctx.fillText(`BEST ${fmtTime(p.bestLap)}`, VIEW.w / 2, 70);
  if (p.finished && race.phase === 'racing') {
    ctx.fillStyle = '#34c759';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('FINISHED — waiting for rivals…', VIEW.w / 2, 96);
  }

  // Event feed under the lap panel.
  ctx.textAlign = 'left';
  ctx.font = '13px monospace';
  race.events.slice(-3).forEach((ev, i) => {
    ctx.fillStyle = `rgba(255,255,255,${0.9 - i * 0.25})`;
    ctx.fillText(ev.text, 30, 122 + i * 18);
  });

  // Minimap top-right.
  drawMinimap(ctx, game);

  // Bottom-right: big speed readout.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 56px monospace';
  ctx.fillText(String(fmtSpeed(Math.hypot(p.vx, p.vy))), VIEW.w - 24, VIEW.h - 34);
  ctx.fillStyle = '#9aa3b2';
  ctx.font = 'bold 15px monospace';
  ctx.fillText('km/h', VIEW.w - 24, VIEW.h - 12);
  if (p.offroad) {
    ctx.fillStyle = '#ff9f0a';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('OFF TRACK!', VIEW.w - 24, VIEW.h - 96);
  }

  // Bottom-left: boost meter.
  panel(ctx, 16, VIEW.h - 64, 230, 48, 'rgba(8,10,18,0.72)');
  ctx.fillStyle = '#9aa3b2';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('BOOST  [SPACE]', 28, VIEW.h - 44);
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(28, VIEW.h - 36, 206, 12);
  const bw = 206 * (p.boost / 100);
  ctx.fillStyle = p.boosting ? '#ffd60a' : '#0a84ff';
  ctx.fillRect(28, VIEW.h - 36, bw, 12);
  if (p.drifting) {
    ctx.fillStyle = '#ff9f0a';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('DRIFT +BOOST', 28, VIEW.h - 72);
  }

  // Countdown lights.
  if (race.phase === 'countdown') drawCountdown(ctx, race);
  else if (race.phase === 'racing' && race.time < 0.9) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 64px monospace';
    ctx.fillStyle = '#34c759';
    ctx.fillText('GO!', VIEW.w / 2, 210);
  }
}

function drawCountdown(ctx, race) {
  const step = race.countStep;
  ctx.textAlign = 'center';
  for (let i = 0; i < 3; i++) {
    const x = VIEW.w / 2 + (i - 1) * 92;
    const lit = step >= i;
    ctx.beginPath();
    ctx.arc(x, 180, 34, 0, Math.PI * 2);
    ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255,255,255,0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 3;
    ctx.stroke();
    if (lit) {
      ctx.fillStyle = 'rgba(255,59,48,0.25)';
      ctx.beginPath(); ctx.arc(x, 180, 44, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px monospace';
  ctx.fillText(step < 0 ? 'READY…' : step < 3 ? 'LIGHTS OUT SOON' : '', VIEW.w / 2, 250);
}

function drawMinimap(ctx, game) {
  const track = game.track;
  const b = track.bounds;
  const mw = 216, mh = 132, mx = VIEW.w - mw - 16, my = 14;
  panel(ctx, mx, my, mw, mh, 'rgba(8,10,18,0.72)');
  const sx = (mw - 24) / (b.maxX - b.minX);
  const sy = (mh - 24) / (b.maxY - b.minY);
  const s = Math.min(sx, sy);
  const ox = mx + 12 + ((mw - 24) - (b.maxX - b.minX) * s) / 2;
  const oy = my + 12 + ((mh - 24) - (b.maxY - b.minY) * s) / 2;
  const X = (x) => ox + (x - b.minX) * s;
  const Y = (y) => oy + (y - b.minY) * s;
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(X(track.pts[0][0]), Y(track.pts[0][1]));
  for (let i = 1; i < track.pts.length; i++) ctx.lineTo(X(track.pts[i][0]), Y(track.pts[i][1]));
  ctx.closePath(); ctx.stroke();
  // Start line tick.
  const p0 = track.pts[0];
  ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(X(p0[0]) - 5, Y(p0[1])); ctx.lineTo(X(p0[0]) + 5, Y(p0[1])); ctx.stroke();
  // Cars.
  for (const car of game.race.cars) {
    ctx.fillStyle = car.isPlayer ? '#ffd60a' : car.color;
    ctx.beginPath();
    ctx.arc(X(car.x), Y(car.y), car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(X(car.x), Y(car.y), 7.5, 0, Math.PI * 2); ctx.stroke();
    }
  }
}

export function panel(ctx, x, y, w, h, fill) {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

// ---------- menu ----------
export function drawTrackPreview(ctx, track, x, y, w, h) {
  const b = track.bounds;
  const s = Math.min((w - 16) / (b.maxX - b.minX), (h - 16) / (b.maxY - b.minY));
  const ox = x + 8 + ((w - 16) - (b.maxX - b.minX) * s) / 2;
  const oy = y + 8 + ((h - 16) - (b.maxY - b.minY) * s) / 2;
  const theme = THEMES[track.def.theme];
  ctx.strokeStyle = theme.road;
  ctx.lineWidth = Math.max(5, track.halfWidth * s * 2);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(ox + (track.pts[0][0] - b.minX) * s, oy + (track.pts[0][1] - b.minY) * s);
  for (let i = 1; i < track.pts.length; i++) {
    ctx.lineTo(ox + (track.pts[i][0] - b.minX) * s, oy + (track.pts[i][1] - b.minY) * s);
  }
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = theme.center;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(ox + (track.pts[0][0] - b.minX) * s, oy + (track.pts[0][1] - b.minY) * s);
  for (let i = 1; i < track.pts.length; i++) {
    ctx.lineTo(ox + (track.pts[i][0] - b.minX) * s, oy + (track.pts[i][1] - b.minY) * s);
  }
  ctx.closePath(); ctx.stroke();
  // Start tick.
  const p0 = track.pts[0];
  ctx.fillStyle = '#ffd60a';
  ctx.fillRect(ox + (p0[0] - b.minX) * s - 4, oy + (p0[1] - b.minY) * s - 4, 8, 8);
}

export function drawMenu(ctx, game) {
  const menu = game.menu;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // Dim the attract-mode race behind.
  ctx.fillStyle = 'rgba(6,8,16,0.78)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  // Title.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 64px monospace';
  ctx.fillText('EMBER CIRCUIT', VIEW.w / 2, 84);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px monospace';
  ctx.fillText('SUNSET GRAND PRIX  ·  3 TRACKS  ·  3 CARS  ·  6-RACER FIELD', VIEW.w / 2, 112);

  // Track cards.
  const cardW = 300, cardH = 196, gap = 24;
  const x0 = (VIEW.w - (cardW * 3 + gap * 2)) / 2;
  menu.trackRects = [];
  game.tracks.forEach((t, i) => {
    const x = x0 + i * (cardW + gap), y = 140;
    const sel = menu.trackIdx === i;
    menu.trackRects.push({ x, y, w: cardW, h: cardH });
    panel(ctx, x, y, cardW, cardH, sel ? 'rgba(255,214,10,0.16)' : 'rgba(255,255,255,0.06)');
    if (sel) {
      ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3;
      roundRect(ctx, x, y, cardW, cardH, 10); ctx.stroke();
    }
    drawTrackPreview(ctx, t, x + 14, y + 12, cardW - 28, 104);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px monospace';
    ctx.fillText(t.def.name, x + cardW / 2, y + 140);
    ctx.fillStyle = '#9aa3b2';
    ctx.font = '12px monospace';
    wrapText(ctx, t.def.desc, x + cardW / 2, y + 160, cardW - 24, 15);
    ctx.fillStyle = '#ffd60a';
    ctx.font = 'bold 13px monospace';
    const diff = '●'.repeat(t.def.difficulty) + '○'.repeat(3 - t.def.difficulty);
    const bestKey = t.def.id + ':' + game.cars[menu.carIdx].id;
    ctx.fillText(diff + '  ' + (menu.best[bestKey] ? 'BEST ' + fmtTime(menu.best[bestKey].time) : 'NO TIME YET'), x + cardW / 2, y + 186);
  });

  // Car cards.
  const ccW = 300, ccH = 132;
  menu.carRects = [];
  game.cars.forEach((c, i) => {
    const x = x0 + i * (ccW + gap), y = 356;
    const sel = menu.carIdx === i;
    menu.carRects.push({ x, y, w: ccW, h: ccH });
    panel(ctx, x, y, ccW, ccH, sel ? 'rgba(255,214,10,0.16)' : 'rgba(255,255,255,0.06)');
    if (sel) {
      ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3;
      roundRect(ctx, x, y, ccW, ccH, 10); ctx.stroke();
    }
    // Car silhouette, top-down, nose right.
    ctx.save();
    ctx.translate(x + 52, y + 44);
    ctx.fillStyle = c.color;
    roundRect(ctx, -26, -12, 52, 24, 7); ctx.fill();
    ctx.fillStyle = 'rgba(20,30,45,0.85)';
    roundRect(ctx, -6, -8, 18, 16, 4); ctx.fill();
    ctx.fillStyle = c.dark;
    ctx.fillRect(-28, -14, 5, 28);
    ctx.restore();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(c.name, x + 92, y + 34);
    ctx.fillStyle = '#9aa3b2';
    ctx.font = '12px monospace';
    ctx.fillText(c.desc, x + 92, y + 54);
    // Stat bars: SPD / ACC / GRIP.
    const stats = [
      ['SPD', c.topSpeed / 715], ['ACC', c.accel / 540], ['GRIP', c.grip / 10.5],
    ];
    stats.forEach((s, k) => {
      const by = y + 72 + k * 16;
      ctx.fillStyle = '#9aa3b2';
      ctx.font = '11px monospace';
      ctx.fillText(s[0], x + 20, by + 4);
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(x + 62, by - 4, 200, 8);
      ctx.fillStyle = c.color;
      ctx.fillRect(x + 62, by - 4, 200 * s[1], 8);
    });
  });

  // Mode toggle (click switches) + start button.
  const modes = [
    { id: 'race', label: 'GRAND PRIX — RACE 5 RIVALS · 3 LAPS' },
    { id: 'trial', label: 'TIME TRIAL — BEAT YOUR GHOST · 3 LAPS' },
  ];
  const mode = modes.find((m) => m.id === menu.mode);
  const modeW = cardW * 2 + gap, modeX = x0, modeY = 508;
  panel(ctx, modeX, modeY, modeW, 40, 'rgba(255,255,255,0.08)');
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('MODE: ' + mode.label + '  (click to switch)', modeX + modeW / 2, modeY + 26);
  menu.modeRect = { x: modeX, y: modeY, w: modeW, h: 40 };

  const startX = x0 + cardW * 2 + gap, startY = 508;
  panel(ctx, startX, startY, cardW, 40, '#ffd60a');
  ctx.fillStyle = '#111111';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('▶  START RACE', startX + cardW / 2, startY + 27);
  menu.startRect = { x: startX, y: startY, w: cardW, h: 40 };

  // Footer: controls.
  ctx.fillStyle = '#9aa3b2';
  ctx.font = '13px monospace';
  ctx.fillText('WASD / ARROWS drive · SHIFT drift · SPACE boost · P pause · M mute · R restart · ENTER start', VIEW.w / 2, 584);
  ctx.fillStyle = '#6b7280';
  ctx.font = '12px monospace';
  ctx.fillText('Drift to charge boost · blue chevrons are boost pads · stay on the asphalt, the dirt is slow', VIEW.w / 2, 606);
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('CLICK a track or a car, or use ← → ↑ ↓ + ENTER', VIEW.w / 2, 640);
}

function wrapText(ctx, text, cx, y, maxW, lh) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; }
    else line = t;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => ctx.fillText(l, cx, y + i * lh));
}

// ---------- results ----------
export function drawResults(ctx, game) {
  const race = game.race;
  const res = race.results;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(6,8,16,0.82)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  const won = res.playerPlace === 1;
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#ffd60a' : '#ffffff';
  ctx.font = 'bold 52px monospace';
  ctx.fillText(won ? '🏆  YOU WIN!' : `RACE COMPLETE — ${['1st', '2nd', '3rd', '4th', '5th', '6th'][res.playerPlace - 1]}`, VIEW.w / 2, 96);
  ctx.fillStyle = '#9aa3b2';
  ctx.font = '16px monospace';
  ctx.fillText(`${race.track.def.name}  ·  ${race.mode === 'trial' ? 'TIME TRIAL' : 'GRAND PRIX'}  ·  ${fmtTime(res.playerTotal)}`, VIEW.w / 2, 128);

  // Results table.
  const tw = 640, tx = (VIEW.w - tw) / 2, ty = 160, rowH = 44;
  panel(ctx, tx, ty, tw, rowH * 6 + 44, 'rgba(255,255,255,0.06)');
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9aa3b2';
  ctx.fillText('POS', tx + 20, ty + 28);
  ctx.fillText('DRIVER', tx + 90, ty + 28);
  ctx.fillText('BEST LAP', tx + 300, ty + 28);
  ctx.fillText('TOTAL', tx + 440, ty + 28);
  res.ranked.forEach((r, i) => {
    const y = ty + 44 + i * rowH;
    if (r.isPlayer) {
      ctx.fillStyle = 'rgba(255,214,10,0.14)';
      ctx.fillRect(tx + 6, y - 24, tw - 12, rowH - 6);
    }
    ctx.fillStyle = r.isPlayer ? '#ffd60a' : '#ffffff';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(`${r.place}`, tx + 20, y + 6);
    ctx.fillStyle = r.color;
    ctx.fillRect(tx + 58, y - 12, 16, 16);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px monospace';
    ctx.fillText(r.name + (r.isPlayer ? '  ★' : ''), tx + 90, y + 4);
    ctx.font = '15px monospace';
    ctx.fillStyle = '#c8cdd6';
    ctx.fillText(fmtTime(r.bestLap), tx + 300, y + 4);
    ctx.fillText(fmtTime(r.total), tx + 440, y + 4);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 16px monospace';
  ctx.fillText(`YOUR BEST LAP ${fmtTime(res.playerBest)}`, VIEW.w / 2, ty + rowH * 6 + 84);
  ctx.fillStyle = '#ffffff';
  ctx.font = '15px monospace';
  ctx.fillText('R — race again      ESC — change track / car      M — mute', VIEW.w / 2, ty + rowH * 6 + 114);
}

// ---------- pause ----------
export function drawPause(ctx) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(6,8,16,0.70)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 48px monospace';
  ctx.fillText('PAUSED', VIEW.w / 2, VIEW.h / 2 - 20);
  ctx.fillStyle = '#9aa3b2';
  ctx.font = '16px monospace';
  ctx.fillText('P — resume      R — restart      ESC — quit to menu', VIEW.w / 2, VIEW.h / 2 + 24);
}
