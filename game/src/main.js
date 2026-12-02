// Entry point: fixed-step simulation loop, menu/pause/restart transitions,
// and wiring between input, game state, rendering and synthesized audio.

import { createAudio } from './audio.js';
import { createGame, startRace, updateGame } from './game.js';
import { createInput } from './input.js';
import { cardRect, draw, startRect } from './render.js';
import { applyShotFromQuery } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const game = createGame();
const input = createInput(canvas);
const audio = createAudio();
const shotMode = applyShotFromQuery(game);

// Exposed for playtesting and screenshot tooling; harmless in normal play.
window.__emberRidge = game;

function inside(rect, point) {
  return point.x >= rect.x && point.x <= rect.x + rect.w
    && point.y >= rect.y && point.y <= rect.y + rect.h;
}

function beginRace() {
  audio.unlock();
  game.autopilotPlayer = false;
  startRace(game, game.selected);
}

function handleDiscrete() {
  for (const code of input.takePressed()) {
    audio.unlock();
    if (code === 'KeyM') audio.toggleMute();
    if (game.mode === 'menu') {
      if (code === 'Digit1') game.selected = 0;
      if (code === 'Digit2') game.selected = 1;
      if (code === 'Digit3') game.selected = 2;
      if (code === 'Enter' || code === 'NumpadEnter') beginRace();
    } else if (game.mode === 'finished') {
      if (code === 'Enter' || code === 'NumpadEnter') beginRace();
      if (code === 'Escape') game.mode = 'menu';
    } else {
      if (code === 'KeyP') game.paused = !game.paused;
      if (code === 'KeyR') beginRace();
      if (code === 'Escape') {
        game.mode = 'menu';
        game.paused = false;
      }
    }
  }
  for (const click of input.takeClicks()) {
    audio.unlock();
    if (game.mode !== 'menu') continue;
    for (let i = 0; i < 3; i++) {
      if (inside(cardRect(i), click)) game.selected = i;
    }
    if (inside(startRect(), click)) beginRace();
  }
}

function drainEvents() {
  for (const event of game.events.splice(0, game.events.length)) {
    if (event === 'beep') audio.countdownBeep(false);
    else if (event === 'go') audio.countdownBeep(true);
    else if (event === 'lap') audio.lapChime();
    else if (event === 'bump') audio.bump();
    else if (event === 'fanfare') audio.fanfare();
  }
}

const STEP = 1 / 60;
let last = performance.now();
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  if (shotMode) {
    draw(ctx, game);
    return;
  }
  handleDiscrete();
  accumulator += Math.min(0.25, (now - last) / 1000);
  last = now;
  while (accumulator >= STEP) {
    updateGame(game, input.drive(), STEP);
    accumulator -= STEP;
  }
  drainEvents();
  const player = game.player;
  audio.update(
    player ? Math.abs(player.forwardSpeed) / player.type.top : 0,
    Boolean(player && player.drifting),
    game.mode === 'racing' && !game.paused,
  );
  draw(ctx, game);
}

draw(ctx, game);
requestAnimationFrame(frame);
