// Keyboard and mouse input. Held keys are polled each step; discrete presses
// (menu picks, pause, restart) are queued so a tap between frames is never
// lost. Clicks are reported in canvas coordinates whatever the CSS size.

import { VIEW } from './config.js';

const PREVENT = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
]);

export function createInput(canvas) {
  const held = new Set();
  const pressed = [];
  const clicks = [];

  window.addEventListener('keydown', (event) => {
    if (PREVENT.has(event.code)) event.preventDefault();
    if (!event.repeat) {
      held.add(event.code);
      pressed.push(event.code);
    }
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    clicks.push({
      x: ((event.clientX - rect.left) / rect.width) * VIEW.w,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.h,
    });
  });

  return {
    // Driving input for the player car this step.
    drive() {
      const up = held.has('ArrowUp') || held.has('KeyW');
      const down = held.has('ArrowDown') || held.has('KeyS');
      const left = held.has('ArrowLeft') || held.has('KeyA');
      const right = held.has('ArrowRight') || held.has('KeyD');
      return {
        throttle: up ? 1 : down ? -1 : 0,
        steer: (right ? 1 : 0) - (left ? 1 : 0),
        drift: held.has('Space'),
      };
    },
    takePressed() {
      return pressed.splice(0, pressed.length);
    },
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
  };
}
