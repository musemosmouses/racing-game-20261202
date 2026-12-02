// Race state machine: countdown lights, lap timing, positions, results,
// time-trial ghost. Pure state — rendering lives in render.js.

import { LAPS, FIELD_SIZE } from './config.js';
import { createCar, placeOnGrid } from './car.js';
import { CARS, AI_NAMES, AI_COLORS } from './config.js';
import { createDriver } from './ai.js';
import { mulberry32, range } from './rng.js';

export const PHASE = {
  MENU: 'menu', COUNTDOWN: 'countdown', RACING: 'racing',
  PAUSED: 'paused', FINISHED: 'finished',
};

export function createRace(track, carDef, mode, seed) {
  const rng = mulberry32(seed);
  const cars = [];
  const player = createCar(carDef, 'YOU', carDef.color, true);
  cars.push(player);
  // AI field: shuffled skills so the pack mixes up every race. The spread
  // is tight (0.90–0.98) so the field stays close for a whole race.
  const skills = [0.98, 0.96, 0.94, 0.92, 0.90].sort(() => rng() - 0.5);
  for (let i = 0; i < FIELD_SIZE - 1; i++) {
    const aiDef = CARS[Math.floor(rng() * CARS.length)];
    const ai = createCar(aiDef, AI_NAMES[i], AI_COLORS[i], false);
    createDriver(ai, skills[i], range(rng, -26, 26));
    cars.push(ai);
  }
  // Grid order shuffled; player starts near the back for a fight.
  const order = cars.slice();
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  // Keep the player in the back half for a comeback race.
  // NOTE: draw the swap index ONCE — calling rng() twice inside a
  // destructuring swap duplicates one car and loses another from the grid.
  const pIdx = order.indexOf(player);
  if (pIdx < 3) {
    const swapIdx = 3 + Math.floor(rng() * 3);
    [order[pIdx], order[swapIdx]] = [order[swapIdx], order[pIdx]];
  }
  order.forEach((car, i) => placeOnGrid(car, track, i, FIELD_SIZE));

  const race = {
    track, mode, seed,
    cars, player,
    phase: PHASE.COUNTDOWN,
    time: 0,            // race clock (starts at GO)
    countdown: 0,       // seconds since countdown start
    countStep: -1,      // 0..2 lights, 3 = GO
    results: null,      // filled at finish
    events: [],         // {t, text} feed for the HUD
    bestLapEver: null,
    ghost: null,
    perfectStart: false,
  };
  rankCars(race); // grid positions, so the HUD never shows "0th"
  return race;
}

export function startCountdown(race) {
  race.phase = PHASE.COUNTDOWN;
  race.countdown = 0;
  race.countStep = -1;
  race.time = 0;
  for (const car of race.cars) {
    car.lapStart = 0;
    car._prevIdx = undefined;
    car.checkpoints = 0;
    car.lap = 0;
  }
}

// Advance the countdown; returns the light step that just changed (or -1).
export function stepCountdown(race, dt) {
  race.countdown += dt;
  const step = Math.floor(race.countdown / 0.75);
  if (step !== race.countStep) {
    race.countStep = step;
    if (step >= 3) {
      race.phase = PHASE.RACING;
      race.time = 0;
      for (const car of race.cars) car.lapStart = 0;
      return 3; // GO
    }
    return step;
  }
  return -1;
}

// Called when any car crosses the line / finishes.
export function noteLapEvent(race, car, kind) {
  if (kind === 'lap') {
    race.events.push({ t: race.time, text: `${car.name} — LAP ${car.lap + 1}/${LAPS}` });
  } else if (kind === 'finish') {
    race.events.push({ t: race.time, text: `${car.name} FINISHED ${fmt(race, car.finishTime)}` });
  }
  if (race.events.length > 6) race.events.shift();
}

function fmt(race, t) {
  const m = Math.floor(t / 60);
  return `${String(m).padStart(2, '0')}:${(t - m * 60).toFixed(2).padStart(5, '0')}`;
}

// Rank cars by total progress (laps + distance along the track).
export function rankCars(race) {
  const sorted = race.cars.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  sorted.forEach((car, i) => { car.place = i + 1; });
  return sorted;
}

// Check whether the race is over: player finished, or all cars finished.
export function raceOver(race) {
  if (!race.player.finished) return false;
  return true;
}

// Finish grace: after the player crosses the line, the rivals get up to
// `grace` seconds to finish too, so the results table shows every total.
// Returns true once the results are built and the race is FINISHED.
export function updateFinish(race, dt, grace = 15) {
  if (!race.player.finished) return false;
  if (race.finishGrace === null || race.finishGrace === undefined) race.finishGrace = grace;
  race.finishGrace -= dt;
  const allDone = race.cars.every((c) => c.finished);
  if (allDone || race.finishGrace <= 0) {
    buildResults(race);
    return true;
  }
  return false;
}

export function buildResults(race) {
  const ranked = rankCars(race);
  race.results = {
    ranked: ranked.map((c) => ({
      name: c.name, color: c.color, place: c.place,
      total: c.finishTime, bestLap: c.bestLap, laps: c.lapTimes.slice(),
      isPlayer: c.isPlayer,
    })),
    playerPlace: race.player.place,
    playerBest: race.player.bestLap,
    playerTotal: race.player.finishTime,
  };
  race.phase = PHASE.FINISHED;
  return race.results;
}
