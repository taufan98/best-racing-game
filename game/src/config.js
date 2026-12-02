// Sunset Ridge GP tuning: every number the game plays by lives here, so a
// balance change is one edit and the world, renderer and shot stager agree.
export const FIELD = { width: 1280, height: 720 };

// Fixed simulation step, in seconds: 60 updates a second whatever the display rate.
export const STEP = 1 / 60;

// A race is 3 laps around Sunset Ridge, four cars on the grid.
export const LAPS = 3;
export const CAR_COUNT = 4;

// The circuit's shape: control points of a closed loop, driven clockwise.
// Start/finish straight along the bottom, a hairpin top-right, a chicane
// top-left and a long sweeper down the left side.
export const TRACK_POINTS = [
  [330, 592], [880, 592], [1005, 540], [1085, 400], [1050, 210],
  [880, 128], [630, 118], [480, 158], [365, 232], [232, 330],
  [198, 470], [258, 562],
];

// Half the asphalt width, in pixels; cars wider than this off the centreline
// are on the grass and slow down.
export const TRACK_HALF_WIDTH = 46;

export const CAR = {
  length: 30,
  width: 16,
  radius: 15,
  accel: 380,
  brake: 620,
  reverseMax: 150,
  maxSpeed: 330,
  grassMaxSpeed: 150,
  boostMaxSpeed: 480,
  drag: 0.32,
  rolling: 26,
  steerRate: 2.7,
  driftSteer: 1.5,
  grip: 8.5,
  driftGrip: 2.1,
};

// The four drivers: the player plus three rivals, each with its own colour,
// silhouette stripe and pace, so the field reads at a glance.
export const DRIVERS = [
  { name: 'YOU', color: '#ff7a1a', dark: '#c85a08', stripe: '#ffffff', topSpeed: 330, skill: 1.0, offset: 0 },
  { name: 'MIRA', color: '#19c2b8', dark: '#0e8a84', stripe: '#ffe14d', topSpeed: 318, skill: 0.97, offset: -20 },
  { name: 'KOBO', color: '#9b5cff', dark: '#6f32d8', stripe: '#7dffce', topSpeed: 325, skill: 0.99, offset: 20 },
  { name: 'JUNO', color: '#a8d61a', dark: '#7ba30c', stripe: '#20242e', topSpeed: 310, skill: 0.95, offset: -8 },
];

// Boost pads and oil slicks, placed by progress along the lap (0..1) and by
// lateral offset from the centreline in pixels.
export const BOOST_PADS = [
  { at: 0.07, lateral: 0 },
  { at: 0.56, lateral: 0 },
];
export const OIL_SLICKS = [
  { at: 0.19, lateral: -18 },
  { at: 0.44, lateral: 16 },
  { at: 0.78, lateral: -14 },
];

export const PALETTE = {
  grass: '#4d8a3f',
  grassDark: '#43803a',
  grassLight: '#579647',
  asphalt: '#3b3f47',
  asphaltEdge: '#e8e8e8',
  centreLine: '#e8c33a',
  kerbRed: '#d93a2b',
  kerbWhite: '#f2f2f2',
  sand: '#c9a86a',
  tree: '#2c6b2a',
  treeDark: '#235a22',
  stand: '#7a4a21',
  standRoof: '#b8452e',
  panel: 'rgba(16, 20, 28, 0.82)',
  panelEdge: 'rgba(255, 255, 255, 0.16)',
  text: '#f4f6f8',
  muted: '#aab2bd',
  accent: '#ffb02e',
  boost: '#37e0ff',
  oil: '#14161c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-ridge-gp.best-lap';
