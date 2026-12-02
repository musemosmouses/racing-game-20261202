// Keyboard + mouse input. Tracks held keys, edge presses, and the mouse
// position in canvas coordinates for menu buttons.

import { KEYS } from './config.js';

export function createInput(canvas) {
  const input = {
    held: new Set(),
    pressed: new Set(), // edge-triggered, cleared each frame by consume()
    mouse: { x: 0, y: 0, clicked: false, down: false },
    anyKey: false,
  };

  const codeToAction = {};
  for (const [action, codes] of Object.entries(KEYS)) {
    for (const c of codes) codeToAction[c] = action;
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat) { e.preventDefault(); return; }
    const action = codeToAction[e.code];
    if (action) {
      e.preventDefault();
      input.held.add(action);
      input.pressed.add(action);
      input.anyKey = true;
    }
  });
  window.addEventListener('keyup', (e) => {
    const action = codeToAction[e.code];
    if (action) input.held.delete(action);
  });
  window.addEventListener('blur', () => input.held.clear());

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    input.mouse.down = true;
    input.mouse.clicked = true;
    const r = canvas.getBoundingClientRect();
    input.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  window.addEventListener('mouseup', () => { input.mouse.down = false; });

  return input;
}

export function isDown(input, action) { return input.held.has(action); }
export function wasPressed(input, action) { return input.pressed.has(action); }

// Driving input for the player car, from held keys.
export function driveInput(input) {
  return {
    throttle: isDown(input, 'up') ? 1 : isDown(input, 'down') ? -1 : 0,
    steer: isDown(input, 'left') ? -1 : isDown(input, 'right') ? 1 : 0,
    drift: isDown(input, 'drift'),
    boost: isDown(input, 'boost'),
  };
}

export function endFrame(input) {
  input.pressed.clear();
  input.mouse.clicked = false;
  input.anyKey = false;
}
