// Deterministic screenshot scenes: ?shot=race|start|finish|menu stages the
// real game (the race and finish scenes are simulated with the autopilot
// driving every car), so screenshots are honest renders of shipped code.

import { startRace, updateGame } from './game.js';

const NEUTRAL = { throttle: 0, steer: 0, drift: false };
const STEP = 1 / 60;

function simulate(game, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) updateGame(game, NEUTRAL, STEP);
}

export function setupShot(game, name) {
  if (name === 'menu') {
    game.mode = 'menu';
    game.selected = 0;
    return true;
  }
  if (name === 'start') {
    startRace(game, 0);
    game.countdown = 2.45; // first red light lit on the grid
    return true;
  }
  if (name === 'race') {
    startRace(game, 0);
    game.autopilotPlayer = true;
    game.mode = 'racing';
    game.countdown = 0;
    simulate(game, 22.5); // lap 2, flat out, rivals ahead and behind
    game.message = '';
    game.messageT = 0;
    return true;
  }
  if (name === 'finish') {
    startRace(game, 0);
    game.autopilotPlayer = true;
    game.mode = 'racing';
    game.countdown = 0;
    let guard = 0;
    while (!game.cars.every((car) => car.finished) && guard++ < 60 * 120) {
      updateGame(game, NEUTRAL, STEP);
    }
    game.mode = 'finished';
    game.message = '';
    game.messageT = 0;
    return true;
  }
  return false;
}

// Returns true when a shot scene was requested (the loop then only draws).
export function applyShotFromQuery(game) {
  const params = new URLSearchParams(window.location.search);
  const name = params.get('shot');
  if (!name) return false;
  return setupShot(game, name);
}
