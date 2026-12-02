// Track building: a closed Catmull-Rom spline through the control points,
// sampled into a polyline with arc-length lookup, curvature, boost pads,
// kerb zones and seeded trackside decoration.

import { mulberry32, range, clamp } from './rng.js';

const SAMPLE_STEP = 7; // px between samples along the spline

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the closed spline densely, then resample to even arc-length steps.
export function buildTrack(def, seed) {
  const ctrl = def.ctrl;
  const n = ctrl.length;
  const dense = [];
  for (let i = 0; i < n; i++) {
    const p0 = ctrl[(i - 1 + n) % n], p1 = ctrl[i], p2 = ctrl[(i + 1) % n], p3 = ctrl[(i + 2) % n];
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(4, Math.round(segLen / 24));
    for (let s = 0; s < steps; s++) dense.push(catmullRom(p0, p1, p2, p3, s / steps));
  }
  // Even resampling by arc length.
  const pts = [];
  let acc = 0, next = 0;
  let prev = dense[0];
  pts.push([prev[0], prev[1]]);
  for (let i = 1; i <= dense.length; i++) {
    const p = dense[i % dense.length];
    acc += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    while (acc >= next + SAMPLE_STEP) {
      const t = (next + SAMPLE_STEP - (acc - Math.hypot(p[0] - prev[0], p[1] - prev[1]))) / Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      pts.push([prev[0] + (p[0] - prev[0]) * clamp(t, 0, 1), prev[1] + (p[1] - prev[1]) * clamp(t, 0, 1)]);
      next += SAMPLE_STEP;
    }
    prev = p;
  }
  const count = pts.length;
  const length = count * SAMPLE_STEP;

  // Per-sample tangent angle and curvature (for AI corner speed + kerbs).
  // NOTE: angles first, curvature second — curvature reads angle[i+1]
  // and angle[i-1], which must already exist.
  const angle = new Float32Array(count);
  const curv = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = pts[(i - 1 + count) % count], b = pts[(i + 1) % count];
    angle[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
  }
  for (let i = 0; i < count; i++) {
    let d = angle[(i + 1) % count] - angle[(i - 1 + count) % count];
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    curv[i] = Math.abs(d) / (2 * SAMPLE_STEP);
  }

  // World bounds (for camera clamp + decoration scatter).
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]);
    minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]);
  }

  // Boost pads: at the def fractions, snapped to low-curvature samples.
  const pads = def.pads.map((f) => {
    let idx = Math.floor(f * count);
    let best = idx, bestC = Infinity;
    for (let k = -30; k <= 30; k++) {
      const j = (idx + k + count) % count;
      if (curv[j] < bestC) { bestC = curv[j]; best = j; }
    }
    return { index: best, s: best * SAMPLE_STEP, used: new Set() };
  });

  // Checkpoints at quarter marks (anti-shortcut lap validation).
  const checkpoints = [0.25, 0.5, 0.75].map((f) => Math.floor(f * count));

  // Seeded trackside decoration, kept off the asphalt.
  const rng = mulberry32(seed);
  const deco = [];
  const kinds = def.theme === 'sunset' ? ['cactus', 'rock', 'dune']
    : def.theme === 'forest' ? ['pine', 'rock', 'bush'] : ['crane', 'crate', 'lamp'];
  for (let i = 0; i < 260; i++) {
    const x = range(rng, minX - 260, maxX + 260);
    const y = range(rng, minY - 260, maxY + 260);
    const near = nearestIndex(pts, x, y, 0);
    const d = distToPoint(pts, near, x, y);
    if (d < def.halfWidth + 46) continue; // keep the road clear
    deco.push({ x, y, kind: kinds[Math.floor(rng() * kinds.length)], s: range(rng, 0.6, 1.6), r: rng() * Math.PI * 2 });
  }

  return {
    def, pts, count, length, angle, curv, pads, checkpoints,
    halfWidth: def.halfWidth,
    bounds: { minX: minX - 300, minY: minY - 300, maxX: maxX + 300, maxY: maxY + 300 },
    deco,
  };
}

function distToPoint(pts, idx, x, y) {
  const p = pts[idx];
  return Math.hypot(x - p[0], y - p[1]);
}

// Brute-force nearest sample from a hint index (cars move slowly between
// frames, so a local search around the last index is exact in practice).
export function nearestIndex(pts, x, y, hint) {
  const count = pts.length;
  let best = hint, bestD = Infinity;
  for (let k = -40; k <= 40; k++) {
    const j = (hint + k + count * 4) % count;
    const p = pts[j];
    const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (d < bestD) { bestD = d; best = j; }
  }
  // If the local window looks bad (teleport / first frame), scan all.
  if (bestD > 120 * 120) {
    for (let j = 0; j < count; j++) {
      const p = pts[j];
      const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (d < bestD) { bestD = d; best = j; }
    }
  }
  return best;
}

// Distance from the centreline and signed lateral offset at sample idx.
export function lateral(track, idx, x, y) {
  const p = track.pts[idx];
  const a = track.angle[idx];
  const dx = x - p[0], dy = y - p[1];
  const nx = -Math.sin(a), ny = Math.cos(a);
  return { dist: Math.hypot(dx, dy), off: dx * nx + dy * ny, along: dx * Math.cos(a) + dy * Math.sin(a) };
}

// Curvature averaged ahead of a sample — what the AI brakes for.
// The window is SHORT (a few car-lengths ahead): a hairpin half a lap
// away must not cap the speed on the straight before it.
export function curvatureAhead(track, idx, look) {
  let c = 0;
  const from = 6, to = Math.max(from + 4, look);
  for (let k = from; k <= to; k++) {
    const v = track.curv[(idx + k) % track.count];
    if (v > c) c = v;
  }
  return c;
}

// Corner speed from curvature, derived from a reference turn-rate limit:
// a car turns at steer/(1+v/1600) rad/s, so holding a corner of radius R
// needs v*(1+v/1600) = steer*R. The reference steer is the same for every
// car — the racing line's speed, not a per-car advantage — so the field
// stays close and cars differ in top speed, accel and grip instead. A 0.85
// safety factor leaves room for the slide (the velocity vector lags the
// heading while turning). This is what makes corners reward braking early.
export function cornerSpeed(curv, def) {
  if (curv < 0.0004) return def.topSpeed;
  const R = 1 / curv;
  const steerRef = 2.9;
  const v = (-1600 + Math.sqrt(1600 * 1600 + 6400 * steerRef * R)) / 2;
  return clamp(v * 0.85, 200, def.topSpeed);
}
