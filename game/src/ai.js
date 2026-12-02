// Rival drivers (and the autopilot used for screenshots): follow the racing
// line, brake for corners by physics braking distance so they are flat out
// on straights and at corner speed at the apex, and rubber-band gently so
// the field stays close for the whole race without ever feeling scripted.

import { ROAD_HALF } from './config.js';
import { clamp, wrapAngle } from './random.js';
import { cornerSpeedAt, pointAt, racingOffset } from './track.js';

const BRAKE_DECEL = 720; // px/s^2 the AI plans its braking around

export function autopilotInput(car, playerProgress) {
  // Aim at a point on the racing line ahead, further ahead the faster we go.
  const lookahead = 95 + car.speed * 0.55;
  let desiredOffset = racingOffset(car.progress + lookahead * 0.6);

  // Keep clear of a car directly ahead by shifting the aim point sideways.
  // (The caller stashes the field on the car for this one check.)
  let aheadGap = Infinity;
  for (const other of car.field || []) {
    if (other === car) continue;
    const gap = other.progress - car.progress;
    if (gap > 0 && gap < 150 && Math.abs(other.offset - car.offset) < 46) {
      desiredOffset += car.offset <= other.offset ? -56 : 56;
      aheadGap = Math.min(aheadGap, gap);
    }
  }
  desiredOffset = clamp(desiredOffset, -(ROAD_HALF - 26), ROAD_HALF - 26);

  const target = pointAt(car.progress + lookahead);
  const tx = target.x + target.nx * desiredOffset;
  const ty = target.y + target.ny * desiredOffset;

  // Steer the velocity vector, not the nose: in a slide the nose points
  // somewhere the car is not going, and chasing it spins the car.
  const motionHeading = car.speed > 60
    ? Math.atan2(car.vy, car.vx)
    : car.heading;
  const desiredHeading = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(desiredHeading - motionHeading);
  const steer = clamp(diff * 2.0, -1, 1);

  // Target speed: the fastest speed from which every bend ahead is still
  // reachable under braking, capped by the car and the driver's pace.
  let targetSpeed = car.type.top;
  // A loose car must take the same bend slower than a grippy one.
  const gripFactor = clamp(car.type.grip / 7.5, 0.82, 1.12);
  for (let d = 0; d <= 720; d += 60) {
    const corner = cornerSpeedAt(car.progress + d) * gripFactor;
    const reachable = Math.sqrt(corner * corner + 2 * BRAKE_DECEL * d);
    targetSpeed = Math.min(targetSpeed, reachable);
  }
  let pace = car.skill;
  if (!car.isPlayer && playerProgress !== null && playerProgress !== undefined) {
    const gap = playerProgress - car.progress;
    pace *= clamp(1 + gap / 6000, 0.92, 1.08); // gentle rubber-banding
  }
  targetSpeed *= pace;

  let throttle;
  if (car.forwardSpeed < targetSpeed - 10) throttle = 1;
  else if (car.forwardSpeed > targetSpeed + 28) throttle = -0.9;
  else throttle = 0.25;
  if (aheadGap < 72) throttle = Math.min(throttle, 0); // lift, don't rear-end

  return {
    throttle,
    steer,
    drift: Math.abs(diff) > 0.62 && car.speed > 460,
  };
}
