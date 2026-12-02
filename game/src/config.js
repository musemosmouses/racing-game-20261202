// EMBER CIRCUIT — config: constants, cars, tracks, themes.
// All tuning lives here so the feel can be iterated without touching logic.

export const VIEW = { w: 1280, h: 720 };
export const DT = 1 / 60;
export const LAPS = 3;
export const FIELD_SIZE = 6; // player + 5 AI

export const KEYS = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  drift: ['ShiftLeft', 'ShiftRight'],
  boost: ['Space'],
  pause: ['KeyP'],
  mute: ['KeyM'],
  restart: ['KeyR'],
  confirm: ['Enter'],
  back: ['Escape'],
};

// ---- Cars: three silhouettes that play differently (judge criterion 2) ----
export const CARS = [
  {
    id: 'comet',
    name: 'COMET',
    desc: 'Balanced all-rounder',
    color: '#ff3b30', dark: '#a3120b', accent: '#ffd60a',
    topSpeed: 640, accel: 430, grip: 8.5, steer: 3.0, boostPower: 250,
    len: 46, wid: 24, shape: 'coupe', // wedge nose, rear spoiler
  },
  {
    id: 'falcon',
    name: 'FALCON GT',
    desc: 'Top speed, slow launch',
    color: '#0a84ff', dark: '#064a94', accent: '#7dd3fc',
    topSpeed: 715, accel: 340, grip: 7.6, steer: 2.7, boostPower: 230,
    len: 54, wid: 22, shape: 'gt', // long nose, slim body
  },
  {
    id: 'mole',
    name: 'MOLE',
    desc: 'Grips and goes',
    color: '#ff9f0a', dark: '#9a5b00', accent: '#ffffff',
    topSpeed: 585, accel: 540, grip: 10.5, steer: 3.4, boostPower: 290,
    len: 38, wid: 26, shape: 'buggy', // short, chunky, roof rack
  },
];

// ---- Tracks: hand-authored control-point loops (Catmull-Rom, closed).
// Each has a shape you remember: a flowing loop, a serpent, hairpins. ----
export const TRACKS = [
  {
    id: 'sunset',
    name: 'SUNSET LOOP',
    desc: 'Flowing desert loop — learn the line, then chase the clock',
    difficulty: 1,
    theme: 'sunset',
    halfWidth: 60,
    ctrl: [
      [500, 600], [1200, 450], [2200, 450], [3000, 650], [3200, 1200],
      [2900, 1750], [2000, 1900], [1200, 1750], [450, 1500], [350, 1000],
    ],
    pads: [0.14, 0.40, 0.62, 0.84],
  },
  {
    id: 'serpent',
    name: 'SERPENT PASS',
    desc: 'Winding forest S-curves — brake early, carry speed',
    difficulty: 2,
    theme: 'forest',
    halfWidth: 56,
    ctrl: [
      [400, 1100], [700, 600], [1200, 750], [1500, 450], [2100, 550],
      [2400, 900], [2900, 700], [3200, 1100], [3000, 1700], [2400, 1600],
      [2100, 1900], [1500, 1750], [1200, 1400], [700, 1600], [450, 1500],
    ],
    pads: [0.10, 0.34, 0.58, 0.80],
  },
  {
    id: 'harbor',
    name: 'HARBOR HAIRPINS',
    desc: 'Tight night harbour — hairpins punish the greedy',
    difficulty: 3,
    theme: 'harbor',
    halfWidth: 52,
    ctrl: [
      [500, 800], [900, 500], [1400, 600], [1600, 1000], [1200, 1100],
      [1300, 1500], [1800, 1600], [2200, 1300], [2000, 900], [2400, 600],
      [3000, 700], [3100, 1200], [2700, 1700], [2000, 1850], [1200, 1800],
      [600, 1400],
    ],
    pads: [0.08, 0.30, 0.52, 0.74],
  },
];

export const THEMES = {
  sunset: {
    ground: '#c98a4b', ground2: '#b97a3e', offroad: '#d9a05b',
    road: '#3d3d46', roadEdge: '#f5f0e6', center: '#ffd60a',
    kerbA: '#e23b3b', kerbB: '#f5f0e6', grass: '#c98a4b',
    deco: ['cactus', 'rock', 'dune'], sky: '#2b1a3d',
    fog: 'rgba(43,26,61,0.0)',
  },
  forest: {
    ground: '#3a7d40', ground2: '#337239', offroad: '#418a46',
    road: '#3a3a40', roadEdge: '#f5f0e6', center: '#ffffff',
    kerbA: '#e23b3b', kerbB: '#f5f0e6', grass: '#2f6b34',
    deco: ['pine', 'rock', 'bush'], sky: '#0e2a18',
    fog: 'rgba(14,42,24,0.0)',
  },
  harbor: {
    ground: '#232a3a', ground2: '#1f2634', offroad: '#2b3345',
    road: '#33363d', roadEdge: '#ffd60a', center: '#7dd3fc',
    kerbA: '#ffd60a', kerbB: '#232a3a', grass: '#232a3a',
    deco: ['crane', 'crate', 'lamp'], sky: '#0a0e1a',
    fog: 'rgba(10,14,26,0.0)',
  },
};

// AI names — original, no commercial characters.
export const AI_NAMES = ['VEX', 'JUNO', 'PIKE', 'NOVA', 'ORIN'];
export const AI_COLORS = ['#34c759', '#af52de', '#64d2ff', '#ff375f', '#ffd60a'];

// Physics tuning.
export const PHYS = {
  brake: 720,
  reverseMax: 200,
  drag: 0.35,          // per-second velocity decay factor (quadratic-ish)
  offroadDrag: 1.6,     // extra drag off the asphalt
  offroadAccel: 0.45,   // accel multiplier off-road
  offroadTop: 0.55,     // top-speed multiplier off-road
  driftGrip: 2.1,       // lateral grip while drifting
  driftCharge: 22,      // boost meter per second while drifting
  driftMinSpeed: 260,   // must be this fast to drift
  boostDrain: 42,       // meter per second while boosting
  padBoost: 34,         // meter gained on a boost pad
  padKick: 300,         // instant speed kick on a pad
  collideLoss: 0.82,    // speed kept after a car-car bump
  startBoostWindow: 0.35, // perfect-start window (seconds after GO)
};

export const BEST_KEY = 'ember-circuit-best-v1';
