// The circuit: a closed Catmull-Rom spline through the control points,
// sampled densely once at load. Every sample knows its arc length, tangent,
// normal, signed turn and the speed a car can carry through that bend, which
// is what the AI brakes for and what the racing line is drawn from.

import { CONTROL_POINTS, ROAD_HALF } from './config.js';
import { clamp, wrapAngle } from './random.js';

const SAMPLES_PER_SPAN = 96;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t
      + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
      + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t
      + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
      + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildTrack() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let j = 0; j < SAMPLES_PER_SPAN; j++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / SAMPLES_PER_SPAN);
      samples.push({ x, y, s: 0, tx: 1, ty: 0, nx: 0, ny: 1, turn: 0, speed: 980 });
    }
  }
  const count = samples.length;
  let length = 0;
  for (let i = 0; i < count; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    a.s = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < count; i++) {
    const prev = samples[(i - 3 + count) % count];
    const next = samples[(i + 3) % count];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const m = Math.hypot(dx, dy) || 1;
    const a = samples[i];
    a.tx = dx / m;
    a.ty = dy / m;
    a.nx = -a.ty;
    a.ny = a.tx;
  }
  // Corner speed from curvature measured over a wide window (+/-18 samples),
  // so spline wiggle is not mistaken for hairpins: v = 1.35 * corner radius,
  // floored for the tightest bends and capped flat-out on the straights.
  const W = 18;
  for (let i = 0; i < count; i++) {
    const before = samples[(i - W + count) % count];
    const after = samples[(i + W) % count];
    const a = samples[i];
    const angBefore = Math.atan2(a.y - before.y, a.x - before.x);
    const angAfter = Math.atan2(after.y - a.y, after.x - a.x);
    const turn = wrapAngle(angAfter - angBefore);
    const arc = Math.hypot(a.x - before.x, a.y - before.y)
      + Math.hypot(after.x - a.x, after.y - a.y);
    a.turn = turn;
    const radius = Math.abs(turn) < 0.02 ? 9999 : arc / Math.abs(turn);
    a.speed = clamp(1.35 * radius, 285, 980);
  }
  // Smooth the speed profile so a single tight sample cannot demand a
  // impossible brake: each sample takes the minimum of its neighbourhood.
  const raw = samples.map((a) => a.speed);
  for (let i = 0; i < count; i++) {
    let best = raw[i];
    for (let k = -10; k <= 10; k++) {
      best = Math.min(best, raw[(i + k + count) % count]);
    }
    samples[i].speed = best;
  }
  return { samples, count, length };
}

export const track = buildTrack();

export function wrapS(s) {
  const L = track.length;
  return ((s % L) + L) % L;
}

// Signed shortest arc distance from one track position to another.
export function arcDelta(fromS, toS) {
  const L = track.length;
  let d = wrapS(toS) - wrapS(fromS);
  if (d > L / 2) d -= L;
  if (d < -L / 2) d += L;
  return d;
}

// Interpolated centreline point (with tangent and normal) at arc length s.
export function pointAt(s) {
  const { samples, count, length } = track;
  const target = wrapS(s);
  let i = Math.floor((target / length) * count) % count;
  while (samples[(i + 1) % count].s <= target && samples[(i + 1) % count].s > samples[i].s) {
    i = (i + 1) % count;
  }
  while (samples[i].s > target) i = (i - 1 + count) % count;
  const a = samples[i];
  const b = samples[(i + 1) % count];
  const segLen = arcDelta(a.s, b.s) || 1;
  const f = clamp(arcDelta(a.s, target) / segLen, 0, 1);
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    tx: a.tx, ty: a.ty, nx: a.nx, ny: a.ny,
    speed: a.speed, turn: a.turn, index: i,
  };
}

// Nearest centreline sample to a world point. With a hint index the search
// stays in a window around the car's last sample, which is both fast and
// immune to snapping across to a parallel straight.
export function nearest(x, y, hint) {
  const { samples, count } = track;
  let best = 0;
  let bestDist = Infinity;
  if (hint === null || hint === undefined) {
    for (let i = 0; i < count; i += 6) {
      const d = (samples[i].x - x) ** 2 + (samples[i].y - y) ** 2;
      if (d < bestDist) { bestDist = d; best = i; }
    }
    for (let k = -8; k <= 8; k++) {
      const i = (best + k + count) % count;
      const d = (samples[i].x - x) ** 2 + (samples[i].y - y) ** 2;
      if (d < bestDist) { bestDist = d; best = i; }
    }
  } else {
    for (let k = -90; k <= 90; k++) {
      const i = (hint + k + count) % count;
      const d = (samples[i].x - x) ** 2 + (samples[i].y - y) ** 2;
      if (d < bestDist) { bestDist = d; best = i; }
    }
  }
  const a = samples[best];
  const offset = (x - a.x) * a.nx + (y - a.y) * a.ny;
  return { index: best, s: a.s, offset, dist: Math.sqrt(bestDist), sample: a };
}

export function cornerSpeedAt(s) {
  return pointAt(s).speed;
}

// Racing-line offset at arc length s: drift toward the inside of the bend
// that is coming, so rivals apex properly instead of running wide.
export function racingOffset(s) {
  let turn = 0;
  for (const ahead of [60, 140, 240, 360]) {
    turn += pointAt(s + ahead).turn;
  }
  // Screen coordinates (y down): a positive turn is a right-hand bend, whose
  // inside is the negative-normal side.
  return clamp(-turn * 150, -(ROAD_HALF - 34), ROAD_HALF - 34);
}

// Checkpoint arc positions within a lap: seven gates plus the start line.
export const GATE_FRACTIONS = [1 / 8, 2 / 8, 3 / 8, 4 / 8, 5 / 8, 6 / 8, 7 / 8, 1];
