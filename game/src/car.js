// Car physics: arcade top-down model with drift, boost, off-road drag
// and car-car collisions. Pure math — no drawing, no browser.

import { PHYS } from './config.js';
import { clamp, angDiff } from './rng.js';
import { nearestIndex, lateral } from './track.js';

export function createCar(def, name, color, isPlayer) {
  return {
    def, name, color, isPlayer: !!isPlayer,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0,
    speed: 0, // signed forward speed (px/s)
    steer: 0, drifting: false, boosting: false,
    boost: 100, // meter 0..100
    offroad: false, onPad: false,
    trackIndex: 0, lap: 0, progress: 0, totalProgress: 0,
    checkpoints: 0, lapStart: 0, lapTimes: [], bestLap: null,
    finished: false, finishTime: null, place: 0,
    spin: 0, // bump shake timer
    latOffset: 0, // AI racing-line offset
    skill: 1,
    padCooldown: 0,
  };
}

export function placeOnGrid(car, track, slot, totalSlots) {
  // Grid slots: two columns behind the start line, staggered.
  const row = Math.floor(slot / 2);
  const col = slot % 2; // 0 = left, 1 = right
  const back = 80 + row * 95;
  const idx = (track.count - Math.round(back / 7) + track.count) % track.count;
  const p = track.pts[idx];
  const a = track.angle[idx];
  const lat = (col === 0 ? -1 : 1) * track.halfWidth * 0.42;
  car.x = p[0] - Math.sin(a) * lat;
  car.y = p[1] + Math.cos(a) * lat;
  car.angle = a;
  car.vx = 0; car.vy = 0; car.speed = 0;
  car.trackIndex = idx;
  car.lap = 0; car.progress = 0; car.totalProgress = -back;
  car.checkpoints = 0; car.lapTimes = []; car.bestLap = null;
  car.finished = false; car.finishTime = null; car.boost = 100;
}

// input: {throttle: -1..1, steer: -1..1, drift: bool, boost: bool}
export function stepCar(car, input, track, dt, now) {
  const def = car.def;
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);

  // --- steering: turn rate scales with speed, fades at very high speed ---
  const spd = Math.hypot(car.vx, car.vy);
  const spdFac = clamp(spd / 220, 0, 1) * (1 / (1 + spd / 1600));
  car.steer += (input.steer - car.steer) * Math.min(1, dt * 10);
  const turn = car.steer * def.steer * spdFac * (car.speed < 0 ? -1 : 1);
  car.angle += turn * dt;

  // --- longitudinal: throttle / brake / reverse ---
  const onRoad = !car.offroad;
  let top = def.topSpeed * (onRoad ? 1 : PHYS.offroadTop);
  if (car.boosting) top += def.boostPower;
  const accelMul = onRoad ? 1 : PHYS.offroadAccel;
  if (input.throttle > 0) {
    car.speed += def.accel * accelMul * input.throttle * dt * (car.boosting ? 1.35 : 1);
  } else if (input.throttle < 0) {
    if (car.speed > 30) car.speed -= PHYS.brake * dt; // brake
    else car.speed -= def.accel * 0.5 * dt; // reverse
    if (car.speed < -PHYS.reverseMax) car.speed = -PHYS.reverseMax;
  }
  // drag + top-speed clamp
  car.speed -= car.speed * PHYS.drag * dt * (onRoad ? 1 : PHYS.offroadDrag);
  if (car.speed > top) car.speed = Math.max(top, car.speed - 900 * dt);
  if (car.speed < -PHYS.reverseMax) car.speed = -PHYS.reverseMax;

  // --- drift: handbrake kills lateral grip, charges boost, throws smoke ---
  const wantDrift = input.drift && spd > PHYS.driftMinSpeed && Math.abs(car.steer) > 0.25;
  car.drifting = wantDrift;
  if (wantDrift) car.boost = clamp(car.boost + PHYS.driftCharge * dt, 0, 100);

  // --- boost: Space, drains the meter ---
  const wantBoost = input.boost && car.boost > 1 && car.speed > 60;
  car.boosting = wantBoost;
  if (wantBoost) car.boost = clamp(car.boost - PHYS.boostDrain * dt, 0, 100);

  // --- velocity: forward speed along heading + lateral slide ---
  const fvx = fx * car.speed, fvy = fy * car.speed;
  // keep a lateral component so drifts slide sideways
  const latVx = car.vx - (car.vx * fx + car.vy * fy) * fx;
  const latVy = car.vy - (car.vx * fx + car.vy * fy) * fy;
  const grip = wantDrift ? PHYS.driftGrip : def.grip;
  const latDecay = Math.exp(-grip * dt);
  car.vx = fvx + latVx * latDecay;
  car.vy = fvy + latVy * latDecay;

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // --- track position: nearest centreline sample, off-road test ---
  car.trackIndex = nearestIndex(track.pts, car.x, car.y, car.trackIndex);
  const lat = lateral(track, car.trackIndex, car.x, car.y);
  car.offroad = lat.dist > track.halfWidth - 6;
  car.progress = car.trackIndex * 7 + lat.along;

  // --- boost pads ---
  car.onPad = false;
  if (car.padCooldown > 0) car.padCooldown -= dt;
  for (const pad of track.pads) {
    if (car.padCooldown <= 0 && !pad.used.has(car) && Math.abs(car.trackIndex - pad.index) < 4 && Math.abs(lat.off) < 26) {
      pad.used.add(car);
      car.onPad = true;
      car.padCooldown = 1.2;
      car.boost = clamp(car.boost + PHYS.padBoost, 0, 100);
      car.speed = Math.min(car.speed + PHYS.padKick, def.topSpeed + def.boostPower);
      break;
    }
  }
  if (car.spin > 0) car.spin -= dt;
  if (car._bumpCd > 0) car._bumpCd -= dt;
  return car;
}

// Resolve a car-car bump: push apart, bleed speed, add a little spin.
// Only hard impacts (closing fast) bleed speed, and only once per pair
// per half second — a bunched pack must not pinball a car to a standstill.
export function collideCars(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 30;
  if (d >= min || d === 0) return false;
  const nx = dx / d, ny = dy / d;
  const push = (min - d) / 2;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < -80 && (a._bumpCd || 0) <= 0 && (b._bumpCd || 0) <= 0) {
    const imp = -rel * 0.55;
    a.vx -= nx * imp; a.vy -= ny * imp;
    b.vx += nx * imp; b.vy += ny * imp;
    a.speed *= PHYS.collideLoss; b.speed *= PHYS.collideLoss;
    a.spin = 0.25; b.spin = 0.25;
    a._bumpCd = 0.5; b._bumpCd = 0.5;
    return true;
  }
  return false;
}

// If a car is stuck off-road and barely moving, put it back on the
// centreline at its current progress. Costs time, never strands a driver.
// Also catches a stall on the road (spun around, crawling): a slow car
// that cannot get going is reset the same way.
export function recoverIfStuck(car, track, dt) {
  const spd = Math.hypot(car.vx, car.vy);
  if ((car.offroad && spd < 80) || spd < 50) {
    car._stuck = (car._stuck || 0) + dt;
  } else {
    car._stuck = 0;
  }
  if (car._stuck > 2.5) {
    const p = track.pts[car.trackIndex];
    const a = track.angle[car.trackIndex];
    car.x = p[0]; car.y = p[1];
    car.angle = a;
    car.vx = Math.cos(a) * 120; car.vy = Math.sin(a) * 120;
    car.speed = 120;
    car._stuck = 0;
    return true;
  }
  return false;
}

// Lap bookkeeping: call once per frame per car after stepCar.
// Returns 'lap' when a lap completes, 'finish' on the final lap, else null.
export function updateLap(car, track, now, laps) {
  if (car.finished) return null; // a finished car keeps circulating in the
  // background sim, but its result must not be overwritten by later laps.
  const idx = car.trackIndex;
  // Checkpoint gates: must pass 1/4, 1/2, 3/4 before the line counts.
  const cp = track.checkpoints[car.checkpoints];
  if (cp !== undefined) {
    const d = (idx - cp + track.count) % track.count;
    if (d < 60) car.checkpoints++;
  }
  // Start-line crossing: index wraps from near the end to near the start.
  if (car._prevIdx !== undefined) {
    const crossed = car._prevIdx > track.count - 40 && idx < 40;
    if (crossed && car.checkpoints >= 3) {
      car.checkpoints = 0;
      const lapTime = now - car.lapStart;
      car.lapTimes.push(lapTime);
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lap++;
      car.lapStart = now;
      if (car.lap >= laps) {
        car.finished = true;
        car.finishTime = now;
        return 'finish';
      }
      return 'lap';
    }
  }
  car._prevIdx = idx;
  car.totalProgress = car.lap * track.length + car.progress;
  return null;
}
