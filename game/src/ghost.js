// Time-trial ghost: records the player's best lap (position + angle at
// 20 Hz) and replays it as a translucent car on the next attempt.

export function createGhostRecorder() {
  return { active: false, frames: [], lap: 0 };
}

export function ghostStart(rec, lap) {
  rec.active = true;
  rec.frames = [];
  rec.lap = lap;
}

export function ghostRecord(rec, car, tick) {
  if (!rec.active) return;
  if (tick % 3 !== 0) return; // 20 Hz at 60 fps
  rec.frames.push([car.x, car.y, car.angle]);
}

export function ghostStop(rec) {
  rec.active = false;
  return rec.frames;
}

// A playback ghost: given the recorded frames and the race clock, returns
// the interpolated pose, or null when the recording is exhausted.
export function ghostPose(frames, elapsed) {
  if (!frames || frames.length < 2) return null;
  const f = elapsed * 20; // 20 Hz recording
  const i = Math.floor(f);
  if (i >= frames.length - 1) return null;
  const t = f - i;
  const a = frames[i], b = frames[i + 1];
  let da = b[2] - a[2];
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, angle: a[2] + da * t };
}
