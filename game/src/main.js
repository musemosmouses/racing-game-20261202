// EMBER CIRCUIT — bootstrap + fixed-step loop + screens.
// Owns the `game` object; physics lives in car.js, AI in ai.js,
// the race state machine in race.js, drawing in render.js.

import { VIEW, DT, LAPS, TRACKS, CARS, BEST_KEY } from './config.js';
import { buildTrack } from './track.js';
import { createRace, startCountdown, stepCountdown, rankCars, updateFinish, noteLapEvent, PHASE } from './race.js';
import { stepCar, updateLap, collideCars, recoverIfStuck } from './car.js';
import { driveAI } from './ai.js';
import { createInput, driveInput, wasPressed, isDown, endFrame } from './input.js';
import { createParticles, stepParticles, emitSmoke, emitFlame, emitSparks, emitDust, emitConfetti, addSkid } from './particles.js';
import { createAudio, ensureAudio, resumeAudio, setMuted, updateEngine, playCountBeep, playBoost, playBump, playLap, playFinish, startMusic, stopMusic } from './audio.js';
import { drawWorld, drawHUD, drawMenu, drawResults, drawPause, updateCamera } from './render.js';
import { stageShot, simulate } from './shots.js';
import { createGhostRecorder, ghostStart, ghostRecord, ghostStop, ghostPose } from './ghost.js';
import { clamp, fmtTime } from './rng.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') || 777);

function loadBest() {
  try { return JSON.parse(localStorage.getItem(BEST_KEY) || '{}'); } catch (e) { return {}; }
}
function saveBest(best) {
  try { localStorage.setItem(BEST_KEY, JSON.stringify(best)); } catch (e) { /* private mode */ }
}

const game = {
  screen: 'menu', // menu | race
  time: 0,
  tick: 0,
  tracks: TRACKS.map((t) => buildTrack(t, SEED)),
  cars: CARS,
  track: null,
  race: null,
  particles: createParticles(SEED),
  camera: { x: 0, y: 0, scale: 1 },
  menu: { trackIdx: 0, carIdx: 0, mode: 'race', best: loadBest(), trackRects: [], carRects: [], startRect: null, modeRect: null },
  ghostPose: null,
  ghostFrames: null,
  ghostRec: createGhostRecorder(),
  audio: createAudio(),
  muted: false,
  paused: false,
  finishedFanfare: false,
  errors: [],
};

game.track = game.tracks[0];
game.camera.x = game.track.pts[0][0];
game.camera.y = game.track.pts[0][1];

const input = createInput(canvas);

window.addEventListener('error', (e) => game.errors.push(String(e.message || e.error)));
window.__ember = game; // playtest + screenshot handle

// ---------- race lifecycle ----------
function newRace() {
  const trackDef = TRACKS[game.menu.trackIdx];
  game.track = game.tracks[game.menu.trackIdx];
  // Rebuild the track fresh so boost pads reset (pads remember users).
  game.track = buildTrack(trackDef, SEED);
  game.tracks[game.menu.trackIdx] = game.track;
  const carDef = CARS[game.menu.carIdx];
  game.race = createRace(game.track, carDef, game.menu.mode, SEED + game.menu.trackIdx * 13 + game.menu.carIdx);
  game.ghostFrames = null;
  game.ghostPose = null;
  if (game.menu.mode === 'trial') {
    const best = game.menu.best[trackDef.id + ':' + carDef.id];
    if (best && best.ghost) game.ghostFrames = best.ghost;
  }
  startCountdown(game.race);
  game.screen = 'race';
  game.paused = false;
  game.finishedFanfare = false;
  stopMusic(game.audio);
  ensureAudio(game.audio);
  resumeAudio(game.audio);
  const p = game.race.player;
  game.camera.x = p.x; game.camera.y = p.y; game.camera.scale = 1.02;
  ghostStart(game.ghostRec, 0);
}

function toMenu() {
  game.screen = 'menu';
  game.race = null;
  game.paused = false;
  game.track = game.tracks[0];
  // Attract mode: AI cars racing behind the menu.
  const attract = createRace(game.track, CARS[0], 'race', SEED);
  attract.phase = PHASE.RACING;
  attract.time = 0;
  simulate(attract, 60 * 10, 'auto', game);
  game.attract = attract;
  startMusic(game.audio);
}

// ---------- per-frame race step ----------
function stepRace(dt) {
  const race = game.race;
  if (race.phase === 'countdown') {
    const step = stepCountdown(race, dt);
    if (step >= 0) playCountBeep(game.audio, step);
    return;
  }
  if (race.phase !== 'racing') return;
  race.time += dt;
  game.tick++;

  for (const car of race.cars) {
    // After the finish line the player car is autopiloted while the
    // rivals complete their laps (finish grace).
    const inp = car.isPlayer
      ? (race.finishGrace !== null && race.finishGrace !== undefined ? driveAI(car, race.track, race.player, dt, race.cars) : driveInput(input))
      : driveAI(car, race.track, race.player, dt, race.cars);
    const prevX = car.x, prevY = car.y;
    const wasBoosting = car.boosting;
    stepCar(car, inp, race.track, dt, race.time);
    recoverIfStuck(car, race.track, dt);
    if (car.isPlayer) {
      if (car.boosting && !wasBoosting) playBoost(game.audio);
      if (car.offroad && Math.hypot(car.vx, car.vy) > 200 && game.tick % 6 === 0) {
        emitDust(game.particles, car.x, car.y);
      }
    }
    if (car.drifting) {
      emitSmoke(game.particles, car.x - Math.cos(car.angle) * 18, car.y - Math.sin(car.angle) * 18, 0, 0);
      addSkid(game.particles, prevX, prevY, car.x, car.y);
    }
    if (car.boosting) emitFlame(game.particles, car.x, car.y, car.angle);
    const ev = updateLap(car, race.track, race.time, LAPS);
    if (ev) {
      noteLapEvent(race, car, ev);
      if (car.isPlayer) playLap(game.audio);
      if (ev === 'finish' && car.isPlayer && race.mode === 'trial') {
        // Save the ghost of the best lap for the next attempt.
        const frames = ghostStop(game.ghostRec);
        const best = game.menu.best;
        const key = race.track.def.id + ':' + car.def.id;
        if (!best[key] || car.bestLap < best[key].time) {
          best[key] = { time: car.bestLap, ghost: frames };
          saveBest(best);
          game.menu.best = best;
        }
      }
    }
    // Ghost recording: record the player's current lap.
    if (car.isPlayer && race.mode === 'trial' && !car.finished) {
      ghostRecord(game.ghostRec, car, game.tick);
    }
  }

  // Car-car bumps.
  for (let i = 0; i < race.cars.length; i++) {
    for (let j = i + 1; j < race.cars.length; j++) {
      if (collideCars(race.cars[i], race.cars[j])) {
        if (race.cars[i].isPlayer || race.cars[j].isPlayer) {
          playBump(game.audio);
          const px = (race.cars[i].x + race.cars[j].x) / 2;
          const py = (race.cars[i].y + race.cars[j].y) / 2;
          emitSparks(game.particles, px, py);
        }
      }
    }
  }

  rankCars(race);
  stepParticles(game.particles, dt);

  // Time-trial ghost pose.
  if (race.mode === 'trial' && game.ghostFrames) {
    game.ghostPose = ghostPose(game.ghostFrames, race.time);
  }

  // Engine sound follows the player.
  const p = race.player;
  updateEngine(game.audio, clamp(Math.hypot(p.vx, p.vy) / 700, 0, 1), p.drifting, true);

  if (race.player.finished && race.phase === 'racing') {
    if (updateFinish(race, dt) && race.phase !== PHASE.FINISHED) {
      // buildResults ran inside updateFinish; fanfare + best-time save.
      if (!game.finishedFanfare) {
        game.finishedFanfare = true;
        playFinish(game.audio, race.player.place === 1);
        emitConfetti(game.particles, VIEW.w / 2, 120);
        emitConfetti(game.particles, 320, 200);
        emitConfetti(game.particles, 960, 200);
      }
      // Save a Grand Prix best time too.
      const key = race.track.def.id + ':' + p.def.id;
      const best = game.menu.best;
      if (!best[key] || p.bestLap < best[key].time) {
        best[key] = { time: p.bestLap };
        saveBest(best);
        game.menu.best = best;
      }
    }
  }
}

// ---------- menu input ----------
function inRect(r, m) {
  return r && m.x >= r.x && m.x <= r.x + r.w && m.y >= r.y && m.y <= r.y + r.h;
}

function stepMenu() {
  const menu = game.menu;
  const m = input.mouse;
  if (m.clicked) {
    ensureAudio(game.audio); resumeAudio(game.audio);
    menu.trackRects.forEach((r, i) => { if (inRect(r, m)) menu.trackIdx = i; });
    menu.carRects.forEach((r, i) => { if (inRect(r, m)) menu.carIdx = i; });
    if (inRect(menu.modeRect, m)) menu.mode = menu.mode === 'race' ? 'trial' : 'race';
    if (inRect(menu.startRect, m)) { newRace(); return; }
  }
  if (wasPressed(input, 'left')) menu.trackIdx = (menu.trackIdx + 2) % 3;
  if (wasPressed(input, 'right')) menu.trackIdx = (menu.trackIdx + 1) % 3;
  if (wasPressed(input, 'up')) menu.carIdx = (menu.carIdx + 2) % 3;
  if (wasPressed(input, 'down')) menu.carIdx = (menu.carIdx + 1) % 3;
  if (wasPressed(input, 'confirm')) newRace();
  // Attract mode keeps racing behind the menu.
  if (game.attract) {
    simulate(game.attract, 1, 'auto', game);
    game.track = game.attract.track;
  }
}

// ---------- main loop ----------
let last = performance.now();
let acc = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;
  game.time += dt;

  if (wasPressed(input, 'mute')) {
    game.muted = !game.muted;
    setMuted(game.audio, game.muted);
  }

  if (game.screen === 'menu') {
    stepMenu();
  }
  if (game.screen === 'menu') {
    if (game.attract) {
      game.race = game.attract; // draw the attract race behind the menu
      updateCamera(game, dt);
    }
    drawWorld(ctx, game);
    drawMenu(ctx, game);
  } else if (game.screen === 'race' && game.race) {
    let race = game.race;
    if (wasPressed(input, 'pause') && (race.phase === 'racing' || race.phase === 'countdown')) {
      game.paused = !game.paused;
    }
    if (wasPressed(input, 'restart') && !game.paused) newRace();
    if (wasPressed(input, 'back')) {
      if (game.paused) { game.paused = false; toMenu(); }
      else if (race.phase === PHASE.FINISHED) toMenu();
      else game.paused = true;
    }
    // Input above may have quit to the menu (game.race is null now) or
    // restarted (game.race is a fresh race): re-read before drawing.
    if (game.screen === 'race' && game.race) {
      race = game.race;
      if (!game.paused) {
        acc += dt;
        let n = 0;
        while (acc >= DT && n < 5) { stepRace(DT); acc -= DT; n++; }
        if (n === 5) acc = 0;
        updateCamera(game, dt);
      }
      drawWorld(ctx, game);
      drawHUD(ctx, game);
      if (race.phase === PHASE.FINISHED) drawResults(ctx, game);
      if (game.paused) drawPause(ctx);
      if (race.phase === PHASE.FINISHED) stepParticles(game.particles, dt);
    }
  }

  endFrame(input);
}

// ---------- boot ----------
if (SHOT) {
  // Deterministic screenshot mode: stage, render once, stop.
  const ok = stageShot(game, SHOT, SEED);
  if (ok) {
    game.race && rankCars(game.race);
    if (game.race) {
      const p = game.race.player;
      game.camera.x = p.x + Math.cos(p.angle) * 60;
      game.camera.y = p.y + Math.sin(p.angle) * 60;
      game.camera.scale = 0.92;
    }
    drawWorld(ctx, game);
    if (game.screen === 'menu') drawMenu(ctx, game);
    else {
      drawHUD(ctx, game);
      if (game.race && game.race.phase === PHASE.FINISHED) drawResults(ctx, game);
    }
    document.title = 'SHOT ' + SHOT + ' READY';
    window.__shotReady = true;
  } else {
    document.title = 'SHOT ' + SHOT + ' FAILED';
    window.__shotReady = false;
  }
} else {
  toMenu();
  requestAnimationFrame(frame);
}
