// SALTWIND tuning, palette and the few fixed facts the whole game agrees on.
// World units are roughly pixels at camera zoom 1; speeds are world units per second.

export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const KMH = 0.68; // world speed -> the number on the speedometer
export const LAPS = 3;

export const TRACK = {
  halfWidth: 76,
  curb: 9,
  barrierGap: 18,
  samplesPerSegment: 24,
  checkpoints: 8,
};

export const CAR = {
  length: 46,
  width: 23,
  radius: 17,
  maxSpeed: 430,
  reverseSpeed: 105,
  accel: 318,
  brake: 540,
  reverseAccel: 170,
  rolling: 20,
  drag: 0.72,
  steerRate: 2.7,
  steerGrip: 0.82,
  driftSteer: 1.65,
  grip: 8.5,
  driftGrip: 1.55,
  nitroAccel: 470,
  nitroMax: 100,
  nitroDrain: 31,
  nitroRegen: 2.4,
  driftBoost: 150,
  wallBounce: 0.34,
};

export const CAR_PROFILES = [
  { name: 'SALTWIND', color: '#6fe7dd', accent: '#d8fff8', grid: 4 },
  { name: 'MIRAGE', color: '#ff6f7d', accent: '#ffd3d8', grid: 1 },
  { name: 'DUNE', color: '#ffc857', accent: '#fff0bf', grid: 2 },
  { name: 'TIDE', color: '#b28dff', accent: '#e4d8ff', grid: 3 },
];

export const PALETTE = {
  ink: '#0b0b18',
  panel: 'rgba(13, 12, 28, 0.78)',
  panelEdge: 'rgba(255, 225, 180, 0.18)',
  text: '#fff4df',
  muted: '#b9aecb',
  dim: '#7d7395',
  skyTop: '#080a1c',
  skyMid: '#352343',
  skyLow: '#9b4b63',
  skyGlow: '#ff9d6b',
  sun: '#ffd49a',
  sea: '#102d3c',
  seaDeep: '#091c2e',
  seaShine: '#6ec6c7',
  sand: '#7b513f',
  dune: '#4b3040',
  duneLit: '#875a4d',
  salt: '#b9a49a',
  asphalt: '#282633',
  asphaltDark: '#1d1c28',
  centre: '#f7dba0',
  curbCream: '#f5d9a8',
  curbRed: '#c8484e',
  barrier: '#191722',
  barrierLight: '#4e4860',
  neon: '#ffbd6a',
  cyan: '#6fe7dd',
  coral: '#ff6f7d',
  amber: '#ffc857',
  violet: '#b28dff',
  green: '#a6f28a',
  gold: '#ffd166',
  silver: '#cfd6e6',
  bronze: '#d58a56',
  white: '#fffaf0',
};

export const FONT = '"Trebuchet MS", "Avenir Next", system-ui, sans-serif';
export const VIEWPORT = VIEW;
export const KMH_PER_PX = KMH;
export const TOTAL_LAPS = LAPS;
export const FONT_FAMILY = FONT;
export const MONO = '"SFMono-Regular", "Cascadia Mono", "Roboto Mono", monospace';

/** The circuit is a closed hand-built ribbon: a coastal start straight, a dune hairpin and a sea-side chicane. */
export const CONTROL_POINTS = [
  [-560, 220],
  [-120, 235],
  [280, 210],
  [620, 150],
  [815, -40],
  [850, -300],
  [670, -520],
  [390, -560],
  [150, -470],
  [-30, -300],
  [-190, -330],
  [-340, -500],
  [-600, -520],
  [-790, -390],
  [-830, -120],
];

export const LIGHTHOUSE = { x: 1000, y: -700, beamLength: 1750, beamWidth: 0.52 };
