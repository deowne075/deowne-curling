// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/**
 * The sheet, top down: the house sits near the top, stones are released at the bottom.
 * All distances are field pixels; the sheet's centreline is a vertical line at `cx`.
 */
export const SHEET = {
  cx: 780,
  half: 170,            // sideboards at cx ± 170 (x 610..950)
  top: 40,
  bottom: 700,
  releaseY: 666,        // the hack: stones start here
  backY: 120,           // back line; a stone fully past it is out
  hogY: 560,            // stones that stop short of the hog line are out
  teeX: 780,
  teeY: 250,
};

export const STONE = { radius: 15 };

/** The house's four rings, outer to button. */
export const RING = { outer: 110, middle: 74, button: 38 };

export const PHYSICS = {
  friction: 60,         // px/s^2 of deceleration, unswept
  sweepMul: 0.52,       // sweeping cuts the ice's friction to this fraction
  restSpeed: 5,         // below this a stone is at rest
  restitution: 0.93,    // granite on granite is nearly elastic
  wallRestitution: 0.35,
  curl: 13,             // px/s^2 of sideways steering, spin 1, stone near stop
  curlRef: 520,         // speed at which curl starts; curl grows as the stone slows
  maxSpin: 2.6,
  minSpeed: 140,
  maxSpeed: 250,
  houseR: 110,          // a stone counts for the end if it is inside this radius of the tee
  subStep: 1 / 120,     // the fine step that settles loose stones after a throw
};

/** Team 0 is the human (red), team 1 the computer (yellow). */
export const TEAMS = [
  { name: 'EMBER', color: '#e05545', dark: '#8c2f24' },
  { name: 'HONEY', color: '#f2c14e', dark: '#8a6d1d' },
];

export const MATCH = { ends: 4, stonesPerEnd: 8 };

export const PALETTE = {
  backdrop: '#10141d',
  ice: '#dfe9f2',
  iceShade: '#c9d9e8',
  pebble: '#ffffff',
  ringOuter: '#ffffff',
  ringMiddle: '#3f6fd8',
  ringButton: '#d84f3f',
  tee: '#f2c14e',
  hog: '#d84f3f',
  line: '#9db4c8',
  deck: '#3a4152',
  panel: '#1c2230',
  panelEdge: '#39435a',
  text: '#eef1f5',
  muted: '#8b93a3',
  accent: '#7fd8d0',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** The game's name, shown on the title screen and over the panel headings. */
export const GAME_NAME = 'COLD DRAW';
export const GAME_TAG = 'a curling game';
