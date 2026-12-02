// Sunset Circuit — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in one race. */
export const LAPS = 3;

/** Half the road width, in pixels. */
export const TRACK_HALF_WIDTH = 56;

/** The circuit's centreline, as control points for a closed Catmull-Rom spline.
// The top straight is the start/finish straight; the inner wiggle is the S-bend. */
export const TRACK_POINTS = [
  { x: 200, y: 168 },
  { x: 640, y: 138 },
  { x: 1060, y: 168 },
  { x: 1152, y: 360 },
  { x: 1052, y: 566 },
  { x: 748, y: 586 },
  { x: 692, y: 436 },
  { x: 556, y: 424 },
  { x: 500, y: 586 },
  { x: 176, y: 566 },
  { x: 116, y: 360 },
];

/** How many spline samples the centreline is cut into. */
export const TRACK_SAMPLES = 660;

/** The player's car and the rivals. Length is along the heading, width across it. */
export const CAR = {
  length: 36,
  width: 19,
  radius: 15,
  accel: 430,
  brake: 760,
  reverseAccel: 300,
  maxSpeed: 545,
  maxReverse: 175,
  turnRate: 3.0,
  offTrackMax: 195,
  grip: 0.9,
};

/** The three AI rivals: colour, name and how fast each one is. */
export const RIVALS = [
  { color: '#e5484d', name: 'ROSA', skill: 0.99 },
  { color: '#2f7de1', name: 'KAI', skill: 0.95 },
  { color: '#f2a93b', name: 'MILO', skill: 0.91 },
];

/** The player. */
export const PLAYER = { color: '#37d67a', name: 'YOU' };

/** Boost pads: where they sit on the track (fraction of a lap) and how strong they are. */
export const BOOST_PADS = [
  { at: 0.13, boost: 210 },
  { at: 0.47, boost: 210 },
  { at: 0.82, boost: 210 },
];

export const PALETTE = {
  backdrop: '#20261c',
  grassLight: '#4d8a3f',
  grassDark: '#458139',
  grassEdge: '#3a7031',
  asphalt: '#3c3a3d',
  asphaltDark: '#2f2d30',
  edgeLine: '#e9e6da',
  curbRed: '#d8402f',
  curbWhite: '#f2efe4',
  centreLine: '#d8d2a8',
  boost: '#39d98a',
  player: '#37d67a',
  panel: 'rgba(16, 20, 16, 0.82)',
  panelEdge: 'rgba(255, 255, 255, 0.16)',
  text: '#f4f1e6',
  muted: '#b9bfae',
  gold: '#f2c94c',
  sky: '#ff9d5c',
  sun: '#ffd76a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total race time is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-circuit.best';

/** How many particles can exist at once; the pool is allocated once, at boot. */
export const POOL_PARTICLES = 240;
