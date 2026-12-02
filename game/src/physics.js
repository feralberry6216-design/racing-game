// Car physics: a bicycle-flavoured arcade model. Velocity is split into
// forward and lateral parts; grip bleeds the lateral part away, drifting
// keeps it alive, and grass caps speed and drags hard. Collisions are soft
// circle pushes so a nudge costs momentum without ending a race.

import { CARS, ROAD_HALF } from './config.js';
import { clamp, wrapAngle } from './random.js';
import { nearest, pointAt } from './track.js';

export function createCar({ name, carIndex, isPlayer = false, skill = 1 }) {
  return {
    name, carIndex, isPlayer, skill,
    type: CARS[carIndex],
    x: 0, y: 0, vx: 0, vy: 0, heading: 0,
    speed: 0, forwardSpeed: 0, steerVis: 0,
    sample: 0, trackS: 0, offset: 0, progress: 0,
    lap: 1, nextGate: 0, position: 4,
    finished: false, finishTime: null,
    lapStart: 0, lastLap: null, bestLap: null,
    offroad: false, drifting: false, wrongWay: false,
  };
}

// Grid slots behind the start line, two abreast; the player starts last.
export function placeOnGrid(car, slot) {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -42 : 42;
  const s = -36 - row * 68;
  const p = pointAt(s);
  car.x = p.x + p.nx * side;
  car.y = p.y + p.ny * side;
  car.heading = Math.atan2(p.ty, p.tx);
  car.vx = 0;
  car.vy = 0;
  car.progress = s;
  const near = nearest(car.x, car.y, null);
  car.sample = near.index;
  car.trackS = near.s;
  car.offset = near.offset;
}

// input: { throttle: -1..1, steer: -1..1, drift: boolean }
export function stepCar(car, input, dt) {
  const type = car.type;
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  let forward = car.vx * fx + car.vy * fy;
  let lateral = -car.vx * fy + car.vy * fx;

  // Steering authority grows with speed, then eases off at the top end so
  // the car stays catchable on the straight.
  const speedFactor = clamp(Math.abs(forward) / 320, 0, 1)
    * (1 - 0.35 * clamp(Math.abs(forward) / type.top, 0, 1));
  const direction = forward < -5 ? -1 : 1;
  car.drifting = input.drift && Math.abs(forward) > 240;
  car.heading = wrapAngle(car.heading
    + input.steer * type.steer * (0.25 + 0.75 * speedFactor)
    * direction * (car.drifting ? 1.4 : 1) * dt);
  car.steerVis = input.steer;

  const nfx = Math.cos(car.heading);
  const nfy = Math.sin(car.heading);
  forward = car.vx * nfx + car.vy * nfy;
  lateral = -car.vx * nfy + car.vy * nfx;

  // Grip kills sideways velocity; drifting keeps a controlled slide.
  const gripRate = type.grip * (car.drifting ? 0.30 : 1);
  lateral *= Math.exp(-gripRate * dt);

  car.offroad = Math.abs(car.offset) > ROAD_HALF;
  if (input.throttle > 0) {
    const headroom = clamp(1 - forward / type.top, 0, 1);
    forward += type.accel * input.throttle * (0.08 + 0.92 * headroom) * dt;
  } else if (input.throttle < 0) {
    if (forward > 12) {
      forward += type.brake * input.throttle * dt; // braking
    } else {
      forward += 260 * input.throttle * dt; // reverse
      forward = Math.max(forward, -150);
    }
  }
  // Drag: gentle on asphalt, brutal on grass, plus a grass speed cap.
  const drag = car.offroad ? 1.15 : 0.06;
  forward -= forward * drag * dt;
  forward -= Math.sign(forward) * forward * forward * 0.000002 * dt;
  if (car.offroad && forward > 300) {
    forward = Math.max(300, forward - 620 * dt);
  }

  car.vx = nfx * forward - nfy * lateral;
  car.vy = nfy * forward + nfx * lateral;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.forwardSpeed = forward;
  car.speed = Math.hypot(car.vx, car.vy);
}

// Soft collisions between every pair; returns the hardest impact involving
// the player so the camera can shake in proportion.
export function resolveCollisions(cars) {
  let playerImpact = 0;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = 46;
      if (dist === 0 || dist >= minDist) continue;
      const push = (minDist - dist) / 2;
      const ux = dx / dist;
      const uy = dy / dist;
      a.x -= ux * push;
      a.y -= uy * push;
      b.x += ux * push;
      b.y += uy * push;
      const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
      if (rel < 0) {
        const impulse = -rel * 0.26;
        a.vx -= ux * impulse;
        a.vy -= uy * impulse;
        b.vx += ux * impulse;
        b.vy += uy * impulse;
        if (a.isPlayer || b.isPlayer) {
          playerImpact = Math.max(playerImpact, -rel);
        }
      }
    }
  }
  return playerImpact;
}
