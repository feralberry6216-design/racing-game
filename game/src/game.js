// Race state: menu, countdown, racing, finished. Owns the cars, lap and
// gate bookkeeping, timing, ranking, camera, skid marks and particles.
// Rendering reads this state; input and audio react to its event queue.

import { LAPS, RIVALS, ROAD_HALF } from './config.js';
import { autopilotInput } from './ai.js';
import { createCar, placeOnGrid, resolveCollisions, stepCar } from './physics.js';
import { clamp } from './random.js';
import { GATE_FRACTIONS, arcDelta, nearest, track } from './track.js';

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

export function createGame() {
  return {
    mode: 'menu', // menu | countdown | racing | finished
    selected: 0,
    cars: [],
    player: null,
    time: 0,
    countdown: 0,
    lastLight: 4,
    paused: false,
    autopilotPlayer: false,
    camera: { x: 1300, y: 820, shake: 0 },
    particles: [],
    skids: [],
    message: '',
    messageT: 0,
    events: [],
    finalLapShown: false,
  };
}

export function startRace(game, selected) {
  game.selected = selected;
  game.cars = RIVALS.map((r) => createCar({
    name: r.name, carIndex: r.car, skill: r.skill,
  }));
  game.player = createCar({
    name: 'You', carIndex: selected, isPlayer: true, skill: 1.0,
  });
  game.cars.push(game.player);
  game.cars.forEach((car, slot) => {
    car.field = game.cars;
    placeOnGrid(car, slot); // player takes the last slot, slot 3
  });
  game.mode = 'countdown';
  game.countdown = 3.6;
  game.lastLight = 4;
  game.time = 0;
  game.paused = false;
  game.particles = [];
  game.skids = [];
  game.message = '';
  game.messageT = 0;
  game.finalLapShown = false;
  snapCamera(game);
  updateRanking(game);
}

function snapCamera(game) {
  if (!game.player) return;
  game.camera.x = game.player.x;
  game.camera.y = game.player.y;
  game.camera.shake = 0;
}

function updateRanking(game) {
  const order = [...game.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((car, i) => { car.position = i + 1; });
  return order;
}

export function standings(game) {
  return updateRanking(game);
}

// Advance one car's progress, gates and lap after it moves.
function trackCar(game, car) {
  const near = nearest(car.x, car.y, car.sample);
  const delta = arcDelta(car.trackS, near.s);
  if (Math.abs(delta) < 80) car.progress += delta;
  car.sample = near.index;
  car.trackS = near.s;
  car.offset = near.offset;

  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  car.wrongWay = car.speed > 90
    && fx * near.sample.tx + fy * near.sample.ty < -0.35;

  if (car.finished) return;
  const lapBase = (car.lap - 1) * track.length;
  const gateAt = lapBase + GATE_FRACTIONS[car.nextGate] * track.length;
  // A gate only counts on or near the road, so cutting the infield cannot
  // complete a lap.
  if (car.progress >= gateAt && Math.abs(car.offset) < ROAD_HALF + 52) {
    car.nextGate += 1;
    if (car.nextGate >= GATE_FRACTIONS.length) {
      car.nextGate = 0;
      const lapTime = game.time - car.lapStart;
      car.lastLap = lapTime;
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lapStart = game.time;
      if (car.lap >= LAPS) {
        car.finished = true;
        car.finishTime = game.time;
        if (car.isPlayer) {
          game.events.push('fanfare');
          game.message = 'FINISH!';
          game.messageT = 2.4;
        }
      } else {
        car.lap += 1;
        if (car.isPlayer) {
          game.events.push('lap');
          if (car.lap === LAPS && !game.finalLapShown) {
            game.finalLapShown = true;
            game.message = 'FINAL LAP';
            game.messageT = 2.0;
          } else {
            game.message = `LAP ${car.lap} / ${LAPS}`;
            game.messageT = 1.6;
          }
        }
      }
    }
  }
}

function spawnEffects(game, car, dt) {
  const sliding = car.drifting || Math.abs(car.speed - Math.abs(car.forwardSpeed)) > 130;
  if (sliding && car.speed > 200) {
    const backX = car.x - Math.cos(car.heading) * 20;
    const backY = car.y - Math.sin(car.heading) * 20;
    game.skids.push({ x: backX, y: backY, life: 14 });
    if (game.particles.length < 260) {
      game.particles.push({
        x: backX, y: backY,
        vx: -car.vx * 0.12, vy: -car.vy * 0.12,
        life: 0.7, maxLife: 0.7, size: 9, kind: 'smoke',
      });
    }
  }
  if (car.offroad && car.speed > 160 && game.particles.length < 260) {
    game.particles.push({
      x: car.x, y: car.y,
      vx: -car.vx * 0.2, vy: -car.vy * 0.2,
      life: 0.55, maxLife: 0.55, size: 8, kind: 'dust',
    });
  }
  void dt;
}

export function updateGame(game, playerInput, dt) {
  if (game.paused) return;
  if (game.messageT > 0) game.messageT -= dt;

  // Particles and skid marks age in every mode.
  for (const p of game.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  for (const s of game.skids) s.life -= dt;
  game.skids = game.skids.filter((s) => s.life > 0).slice(-900);

  if (game.mode === 'countdown') {
    game.countdown -= dt;
    const light = Math.ceil(game.countdown);
    if (light !== game.lastLight && light >= 1 && light <= 3) {
      game.lastLight = light;
      game.events.push('beep');
    }
    if (game.countdown <= 0) {
      game.mode = 'racing';
      game.time = 0;
      for (const car of game.cars) car.lapStart = 0;
      game.message = 'GO!';
      game.messageT = 1.1;
      game.events.push('go');
    }
    updateCamera(game, dt);
    return;
  }
  if (game.mode !== 'racing' && game.mode !== 'finished') return;

  game.time += dt;
  const playerProgress = game.player ? game.player.progress : null;
  for (const car of game.cars) {
    let input;
    if (car.finished) {
      input = autopilotInput(car, playerProgress); // cruise after finishing
    } else if (car.isPlayer && !game.autopilotPlayer) {
      input = playerInput;
    } else {
      input = autopilotInput(car, playerProgress);
    }
    stepCar(car, input, dt);
    trackCar(game, car);
    spawnEffects(game, car, dt);
  }
  const impact = resolveCollisions(game.cars);
  if (impact > 90) {
    game.camera.shake = Math.min(14, impact / 22);
    game.events.push('bump');
  }
  updateRanking(game);
  updateCamera(game, dt);

  if (game.mode === 'racing' && game.player && game.player.finished
    && game.messageT <= 0) {
    game.mode = 'finished';
  }
}

function updateCamera(game, dt) {
  if (!game.player) return;
  const p = game.player;
  const targetX = p.x + p.vx * 0.34;
  const targetY = p.y + p.vy * 0.34;
  const k = 1 - Math.exp(-4.2 * dt);
  game.camera.x += (targetX - game.camera.x) * k;
  game.camera.y += (targetY - game.camera.y) * k;
  game.camera.shake = Math.max(0, game.camera.shake - 42 * dt);
  void clamp;
}
