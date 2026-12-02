// Particles: drift smoke, boost flames, collision sparks, off-road dust,
// skid marks that linger on the asphalt, and finish confetti.
// All pooled — no allocation during a race.

import { mulberry32 } from './rng.js';

const MAX_PARTICLES = 420;
const MAX_SKIDS = 900;

export function createParticles(seed) {
  const rng = mulberry32(seed);
  const pool = [];
  for (let i = 0; i < MAX_PARTICLES; i++) {
    pool.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 4, kind: 0, color: '#fff' });
  }
  return { pool, rng, skids: [], skidIdx: 0 };
}

function spawn(p, x, y, vx, vy, life, size, kind, color) {
  for (let i = 0; i < p.pool.length; i++) {
    const it = p.pool[i];
    if (it.active) continue;
    it.active = true; it.x = x; it.y = y; it.vx = vx; it.vy = vy;
    it.life = life; it.max = life; it.size = size; it.kind = kind; it.color = color;
    return;
  }
}

export function emitSmoke(p, x, y, vx, vy) {
  spawn(p, x, y, vx * 0.3 + (p.rng() - 0.5) * 40, vy * 0.3 + (p.rng() - 0.5) * 40,
    0.5 + p.rng() * 0.4, 7 + p.rng() * 9, 0, '#cfd4dc');
}

export function emitFlame(p, x, y, angle) {
  const bx = Math.cos(angle), by = Math.sin(angle);
  spawn(p, x - bx * 24, y - by * 24, -bx * 160 + (p.rng() - 0.5) * 50, -by * 160 + (p.rng() - 0.5) * 50,
    0.18 + p.rng() * 0.12, 6 + p.rng() * 6, 1, p.rng() < 0.5 ? '#ff9f0a' : '#ffd60a');
}

export function emitSparks(p, x, y) {
  for (let i = 0; i < 8; i++) {
    const a = p.rng() * Math.PI * 2, s = 120 + p.rng() * 180;
    spawn(p, x, y, Math.cos(a) * s, Math.sin(a) * s, 0.25 + p.rng() * 0.2, 2 + p.rng() * 2, 2, '#ffd60a');
  }
}

export function emitDust(p, x, y) {
  spawn(p, x, y, (p.rng() - 0.5) * 60, (p.rng() - 0.5) * 60, 0.4 + p.rng() * 0.3, 6 + p.rng() * 8, 0, '#c9a06a');
}

export function emitConfetti(p, x, y) {
  const colors = ['#ff3b30', '#ffd60a', '#0a84ff', '#34c759', '#af52de'];
  for (let i = 0; i < 90; i++) {
    const a = -Math.PI / 2 + (p.rng() - 0.5) * 1.8, s = 220 + p.rng() * 320;
    spawn(p, x + (p.rng() - 0.5) * 300, y, Math.cos(a) * s, Math.sin(a) * s,
      1.4 + p.rng() * 1.2, 4 + p.rng() * 4, 3, colors[Math.floor(p.rng() * colors.length)]);
  }
}

// A skid mark segment between the two rear wheels' positions.
export function addSkid(p, x1, y1, x2, y2) {
  p.skids.push({ x1, y1, x2, y2, life: 5 });
  if (p.skids.length > MAX_SKIDS) p.skids.shift();
}

export function stepParticles(p, dt) {
  for (const it of p.pool) {
    if (!it.active) continue;
    it.life -= dt;
    if (it.life <= 0) { it.active = false; continue; }
    it.x += it.vx * dt; it.y += it.vy * dt;
    if (it.kind === 3) it.vy += 500 * dt; // confetti gravity
    else { it.vx *= (1 - 2.2 * dt); it.vy *= (1 - 2.2 * dt); }
  }
  for (let i = p.skids.length - 1; i >= 0; i--) {
    p.skids[i].life -= dt;
    if (p.skids[i].life <= 0) p.skids.splice(i, 1);
  }
}
