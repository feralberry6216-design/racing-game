// Ember Ridge Grand Prix — shared tuning: view size, the three cars, the
// rival drivers and the circuit's control points. Everything the other
// modules need to agree on lives here so balancing is a one-file edit.

export const VIEW = { w: 1280, h: 720 };
export const LAPS = 3;
export const ROAD_HALF = 88; // half the asphalt width, in world pixels
export const KMH_PER_PX = 0.322; // speed readout conversion
export const TRACK_NAME = 'Ember Ridge Circuit';

// Three cars that genuinely play differently: the Falcon wins straights and
// slides in corners, the Badger brakes late and grips, the Comet sits between.
export const CARS = [
  {
    id: 'comet', name: 'Comet S', tag: 'Balanced all-rounder',
    top: 824, accel: 430, brake: 760, grip: 7.5, steer: 2.55,
    color: '#e8b13a', dark: '#8a5a12', accent: '#fff3d6',
    stats: [0.72, 0.70, 0.78],
  },
  {
    id: 'falcon', name: 'Falcon GT', tag: 'Fastest, loosest in corners',
    top: 900, accel: 470, brake: 720, grip: 5.6, steer: 2.35,
    color: '#d64541', dark: '#7c211d', accent: '#ffe3e0',
    stats: [0.95, 0.82, 0.52],
  },
  {
    id: 'badger', name: 'Badger R', tag: 'Grippiest, brakes latest',
    top: 776, accel: 405, brake: 810, grip: 9.5, steer: 2.8,
    color: '#3f9e6e', dark: '#1e5c3c', accent: '#dcffe9',
    stats: [0.58, 0.66, 0.96],
  },
];

// Rival drivers: name, which car they drive, and a pace multiplier. Mara in
// the loose Falcon is quick on the straight and untidy in the chicane.
export const RIVALS = [
  { name: 'Ilya', car: 0, skill: 0.975 },
  { name: 'June', car: 2, skill: 1.02 },
  { name: 'Mara', car: 1, skill: 0.97 },
];

// Circuit control points, clockwise from the start line on the bottom
// straight: a sweeping Turn 1, a right-side chicane, a fast top carousel,
// a dip over the crest, an S down the left side and a tight last corner.
export const CONTROL_POINTS = [
  [1050, 1400], [1550, 1380], [1980, 1280], [2240, 1020],
  [2070, 800], [2260, 580], [2050, 330], [1600, 230],
  [1180, 380], [760, 250], [430, 420], [560, 700],
  [360, 960], [430, 1240], [520, 1380],
];
