// AI drivers: follow a racing line (centreline + personal lateral offset),
// brake for corners by curvature ahead, use boost on straights, and
// rubber-band so the field stays close for a whole race (criterion 2).
// Off the road, the driver aims straight back at the centreline.

import { clamp, angDiff } from './rng.js';
import { curvatureAhead, cornerSpeed } from './track.js';

export function createDriver(car, skill, offset) {
  car.skill = skill;
  car.latOffset = offset;
  return car;
}

// Returns an input object {throttle, steer, drift, boost} for one AI car.
// `cars` (optional) is the whole field, used to steer around slower cars
// ahead instead of piling into them.
export function driveAI(car, track, player, dt, cars) {
  const def = car.def;
  const spd = Math.hypot(car.vx, car.vy);

  // Overtake: if a SLOWER car sits right ahead, swing around it.
  // (Same-speed traffic is just followed — no need to swerve.)
  let avoid = 0;
  if (cars) {
    const mySpd = Math.hypot(car.vx, car.vy);
    for (const o of cars) {
      if (o === car) continue;
      if (Math.hypot(o.vx, o.vy) > mySpd - 30) continue;
      const dx = o.x - car.x, dy = o.y - car.y;
      const ahead = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
      const side = -dx * Math.sin(car.angle) + dy * Math.cos(car.angle);
      if (ahead > 0 && ahead < 150 && Math.abs(side) < 34) {
        avoid = side >= 0 ? -28 : 28;
        break;
      }
    }
  }

  let tx, ty;
  if (car.offroad) {
    // Recovery: aim at the nearest centreline point, not the look-ahead.
    const p = track.pts[car.trackIndex];
    tx = p[0]; ty = p[1];
  } else {
    const look = 26; // samples ahead (~180px)
    const targetIdx = (car.trackIndex + look) % track.count;
    const tp = track.pts[targetIdx];
    const ta = track.angle[targetIdx];
    // Racing line: centreline shifted by this driver's lateral offset,
    // easing back to centre on sharp corners. The total offset is clamped
    // so the target point is always safely on the asphalt — an overtake
    // must never aim the car at the dirt.
    const curv = curvatureAhead(track, car.trackIndex, 45);
    const maxOff = track.halfWidth - 28;
    const off = clamp(car.latOffset * clamp(1 - curv * 900, 0.15, 1) + avoid, -maxOff, maxOff);
    tx = tp[0] - Math.sin(ta) * off;
    ty = tp[1] + Math.cos(ta) * off;
  }

  const want = Math.atan2(ty - car.y, tx - car.x);
  const diff = angDiff(car.angle, want);
  let steer = clamp(diff * 2.4, -1, 1);

  // Wrong-way recovery: if the car faces away from the track, reverse
  // while swinging the nose around instead of crawling forward in circles.
  if (Math.abs(diff) > 2.2 && spd < 120) {
    return { throttle: -0.8, steer: -clamp(diff * 2.4, -1, 1), drift: false, boost: false };
  }

  // Corner speed: brake early (criterion 2), then full throttle.
  // The look-ahead is short, so straights stay fast and only the corner
  // right in front of the car caps the speed.
  const curv = curvatureAhead(track, car.trackIndex, 45);
  let target = cornerSpeed(curv, def);
  // Rubber-band: catch up when behind the player, ease off when ahead.
  if (player && !player.finished) {
    const gap = player.totalProgress - car.totalProgress;
    if (gap > 400) target *= 1.08;       // player pulling away: push
    else if (gap < -600) target *= 0.92; // AI pulling away: ease off
  }
  target *= car.skill;

  let throttle = 1;
  if (spd > target) throttle = spd > target + 90 ? -0.7 : 0.15;
  if (spd < 40 && Math.abs(steer) > 0.7) throttle = 1; // unstuck nudge

  // Drift on flowing corners at speed: reads as a slide, charges boost.
  // Never while off-road — recovery needs grip.
  const drift = !car.offroad && curv > 0.0028 && spd > 300 && Math.abs(steer) > 0.45;
  // Boost on a straight when the meter is full and we are behind.
  const boost = car.boost > 92 && curv < 0.0012 && spd > 420
    && player && car.totalProgress < player.totalProgress + 200;

  return { throttle, steer, drift, boost };
}
