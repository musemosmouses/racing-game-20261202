// Deterministic screenshot staging: ?shot=menu|race|action|finish&seed=N
// drives the real game into a fixed state so screenshots are reproducible
// byte-for-byte across runs. Uses the same autopilot as the live playtest.

import { TRACKS, CARS, DT } from './config.js';
import { buildTrack } from './track.js';
import { createRace, buildResults } from './race.js';
import { stepCar, updateLap, collideCars, recoverIfStuck, placeOnGrid } from './car.js';
import { driveAI } from './ai.js';
import { stepParticles, emitSmoke, emitFlame, emitConfetti, addSkid } from './particles.js';

// Run the race simulation for `frames` fixed steps with the given player
// driver ('auto' = AI drives the player car, 'idle' = no input).
export function simulate(race, frames, playerDriver, game) {
  for (let f = 0; f < frames; f++) {
    if (race.phase === 'countdown') {
      race.countdown += DT;
      const step = Math.floor(race.countdown / 0.75);
      if (step >= 3) { race.phase = 'racing'; race.time = 0; }
      continue;
    }
    if (race.phase !== 'racing') break;
    race.time += DT;
    for (const car of race.cars) {
      const input = car.isPlayer
        ? (playerDriver === 'auto' ? driveAI(car, race.track, race.player, DT, race.cars) : { throttle: 0, steer: 0, drift: false, boost: false })
        : driveAI(car, race.track, race.player, DT, race.cars);
      const prevX = car.x, prevY = car.y;
      stepCar(car, input, race.track, DT, race.time);
      recoverIfStuck(car, race.track, DT);
      if (car.drifting) {
        emitSmoke(game.particles, car.x - Math.cos(car.angle) * 18, car.y - Math.sin(car.angle) * 18, 0, 0);
        addSkid(game.particles, prevX, prevY, car.x, car.y);
      }
      if (car.boosting) emitFlame(game.particles, car.x, car.y, car.angle);
      updateLap(car, race.track, race.time, 3);
    }
    // Car-car bumps.
    for (let i = 0; i < race.cars.length; i++) {
      for (let j = i + 1; j < race.cars.length; j++) collideCars(race.cars[i], race.cars[j]);
    }
    stepParticles(game.particles, DT);
    // Finish grace: let the rivals complete their laps so the results
    // table shows every total, then stop.
    if (race.player.finished) {
      race._grace = race._grace === undefined ? 15 : race._grace - DT;
      if (race.cars.every((c) => c.finished) || race._grace <= 0) break;
    }
  }
}

// Build the exact game state for a shot name. Returns true on success.
export function stageShot(game, shot, seed) {
  if (shot === 'menu') {
    // Attract mode: AI cars racing on Sunset Loop behind the menu.
    game.track = buildTrack(TRACKS[0], seed);
    game.race = createRace(game.track, CARS[0], 'race', seed);
    game.race.phase = 'racing';
    game.race.time = 0;
    simulate(game.race, 60 * 14, 'auto', game); // 14s of racing behind the menu
    game.screen = 'menu';
    game.menu.trackIdx = 0;
    game.menu.carIdx = 0;
    game.menu.mode = 'race';
    return true;
  }
  if (shot === 'race') {
    // Lap 1, just past the start line: the whole field bunched, the
    // checkered line behind, lap counter + speed + positions live.
    game.track = buildTrack(TRACKS[0], seed);
    game.race = createRace(game.track, CARS[0], 'race', seed);
    simulate(game.race, 60 * 2 + 60 * 4, 'auto', game); // countdown + ~4s racing
    game.screen = 'race';
    return true;
  }
  if (shot === 'action') {
    // Mid-race drift through the S-curves on Serpent Pass: hunt for a real
    // on-road drift moment (fast, sliding, a rival alongside) and freeze
    // there, so the frame shows smoke, skid marks and speed — not dirt.
    game.track = buildTrack(TRACKS[1], seed);
    game.race = createRace(game.track, CARS[1], 'race', seed);
    let found = false;
    for (let f = 0; f < 60 * 75 && !found; f++) {
      simulate(game.race, 1, 'auto', game);
      const p = game.race.player;
      if (game.race.phase !== 'racing' || p.lap < 1) continue;
      const spd = Math.hypot(p.vx, p.vy);
      const rivalNear = game.race.cars.some((c) => !c.isPlayer && Math.hypot(c.x - p.x, c.y - p.y) < 420);
      if (p.drifting && !p.offroad && spd > 320 && rivalNear) found = true;
    }
    game.race.player.drifting = true;
    game.screen = 'race';
    return true;
  }
  if (shot === 'finish') {
    // Full race on Sunset Loop with a strong autopilot: results table.
    // FALCON GT (top speed) + a skill edge + pole position, so the
    // autopilot wins on rails and the table shows YOU on top.
    game.track = buildTrack(TRACKS[0], seed);
    game.race = createRace(game.track, CARS[1], 'race', seed);
    game.race.player.skill = 1.15;
    const others = game.race.cars.filter((c) => !c.isPlayer);
    placeOnGrid(game.race.player, game.track, 0, 6);
    others.forEach((c, i) => placeOnGrid(c, game.track, i + 1, 6));
    simulate(game.race, 60 * 240, 'auto', game); // up to ~4 min of racing
    if (!game.race.player.finished) return false;
    buildResults(game.race);
    // Confetti mid-air above the results panel.
    emitConfetti(game.particles, 640, 90);
    emitConfetti(game.particles, 320, 160);
    emitConfetti(game.particles, 960, 160);
    stepParticles(game.particles, 0.55);
    game.screen = 'race';
    return true;
  }
  return false;
}
