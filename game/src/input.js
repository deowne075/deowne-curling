// Mouse and keyboard for the sheet. The aim is a drag: press on the releasing stone, pull
// toward where the stone should stop, and let go to throw — the pull's line sets the direction,
// its length the speed, and its drift off the line the spin, so a heavy curl and a straight
// drive are one and the same gesture. While a stone is in flight, a held button or space bar
// sweeps; the broom works that stone's path. One-shot presses are queued as flags and taken
// once by the loop, so a press between two frames is never lost and never counted twice.
import { PHYSICS, SHEET } from './config.js';
import { PHASE_AIM } from './world.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target, world, toField) {
  const aim = {
    active: false,
    sx: SHEET.cx, sy: SHEET.releaseY, // the drag's start, in field coordinates
    x: SHEET.cx, y: SHEET.releaseY,   // the pointer, in field coordinates
  };
  let spaceHeld = false;
  let actions = 0;

  function press(point) {
    if (world.phase !== PHASE_AIM || world.teamToThrow() !== 0) return;
    const f = toField(point);
    aim.active = true;
    aim.sx = f.x;
    aim.sy = f.y;
    aim.x = f.x;
    aim.y = f.y;
  }

  function drag(point) {
    if (!aim.active) return;
    const f = toField(point);
    aim.x = f.x;
    aim.y = f.y;
  }

  function release() {
    if (!aim.active) return;
    aim.active = false;
    const dx = aim.x - aim.sx;
    const dy = aim.y - aim.sy;
    const dist = Math.hypot(dx, dy);
    if (dist < 24) return; // a tap is not a throw
    const dir = Math.atan2(dx, -dy); // angle from the release point toward the pointer
    const maxAim = SHEET.releaseY - SHEET.top;
    const power = Math.min(dist / maxAim, 1);
    const speed = PHYSICS.minSpeed + (PHYSICS.maxSpeed - PHYSICS.minSpeed) * Math.pow(power, 1.6);
    // Drift off the straight line: how far the pull wanders from pure up-sheet, scaled to the
    // throw's own length, clamped to the curl the ice will take.
    const spin = Math.max(-PHYSICS.maxSpin, Math.min(PHYSICS.maxSpin, dx / (maxAim * 0.55)));
    world.throwStone(speed, dir, spin, 0);
  }

  window.addEventListener('keydown', (event) => {
    if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
      spaceHeld = true;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (CONFIRM.has(event.code)) spaceHeld = false;
  });
  window.addEventListener('blur', () => {
    spaceHeld = false;
  });

  let buttonDown = false;
  target.addEventListener('pointerdown', (event) => {
    buttonDown = true;
    target.setPointerCapture?.(event.pointerId);
    press({ x: event.clientX, y: event.clientY });
    actions |= ACTION_CONFIRM; // a press also starts the game from the title or the over panel
  });
  target.addEventListener('pointermove', (event) => {
    drag({ x: event.clientX, y: event.clientY });
  });
  target.addEventListener('pointerup', () => {
    buttonDown = false;
    release();
  });
  target.addEventListener('pointercancel', () => {
    buttonDown = false;
    release();
  });

  return {
    /** The drag's current pull, for the renderer's preview line and power arc. */
    aim,
    /** Whether the broom is working, this instant: a held button or a held space while a stone moves. */
    sweeping() {
      return buttonDown || spaceHeld;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
