// The computer's shot selection. It reads the world (whose stone is closest to the tee, who
// has the hammer, how many stones are left) and picks one of draw, guard, hold or takeout, then
// tries a handful of throws against the same friction and curl laws the world uses, so what it
// aims at is what the stone will actually do. Everything is seeded: the same seed, the same game.
import { PHYSICS, RING, SHEET } from './config.js';

const BUTTON = { x: SHEET.teeX, y: SHEET.teeY };
const MIDDLE = { x: SHEET.teeX, y: SHEET.teeY + RING.middle };
const GUARD = { x: SHEET.teeX, y: SHEET.teeY + 150 };

/** The closest stone a team has in the house, or null. */
function bestStone(stones, team) {
  let best = null;
  let bestD = Infinity;
  for (const s of stones) {
    if (s.team !== team || s.out || s.y > SHEET.hogY) continue;
    const d = Math.hypot(s.x - SHEET.teeX, s.y - SHEET.teeY);
    if (d <= RING.outer && d < bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}

function distTo(s, p) {
  return Math.hypot(s.x - p.x, s.y - p.y);
}

/**
 * A short, collision-free simulation of one throw under the same friction and curl laws the
 * world uses: enough for the AI to compare candidate shots without playing the whole stone out.
 * `swept` applies the sweeping friction; `obstacle` records how close the stone came to it.
 */
function simulate(speed, dir, spin, swept, obstacle) {
  const p = PHYSICS;
  let x = SHEET.cx;
  let y = SHEET.releaseY;
  let vx = Math.sin(dir) * speed;
  let vy = -Math.cos(dir) * speed;
  const a = p.friction * (swept ? p.sweepMul : 1);
  const dt = 1 / 30;
  let minObs = Infinity;
  for (let i = 0; i < 360; i += 1) {
    const s = Math.hypot(vx, vy);
    if (s <= 0) break;
    if (obstacle) minObs = Math.min(minObs, Math.hypot(x - obstacle.x, y - obstacle.y) - 30);
    const factor = s <= 80 ? 1.35 : Math.max(0, 1 - s / p.curlRef);
    const c = p.curl * spin * factor;
    vx += c * (-vy / s) * dt;
    vy += c * (vx / s) * dt;
    const s2 = Math.hypot(vx, vy);
    const ns = Math.max(s2 - a * dt, 0);
    if (ns === 0) break;
    vx *= ns / s2;
    vy *= ns / s2;
    x += vx * dt;
    y += vy * dt;
    if (y < SHEET.backY - 20) break;
  }
  return { x, y, minObs };
}

function requiredSpeed(distance, swept) {
  const a = PHYSICS.friction * (swept ? PHYSICS.sweepMul : 1);
  return Math.sqrt(2 * a * Math.max(distance, 60));
}

/**
 * The AI's next throw, from the world's state: a plan with a speed, a line and a spin.
 * `rng` is the seeded generator, so a fixed seed plays the same match back to back.
 */
export function planAiShot(world, rng) {
  const stones = world.stones;
  const best0 = bestStone(stones, 0);
  const best1 = bestStone(stones, 1);
  const aiLeft = 8 - world.thrown[1];

  // The house belongs to the AI? Hold it.
  const aiHasButton = best1 !== null && (best0 === null || distTo(best1, BUTTON) < distTo(best0, BUTTON));
  let mode;
  let target;
  if (aiHasButton) {
    if (aiLeft <= 2) {
      mode = 'draw';
      target = BUTTON; // close it out: take the button
    } else {
      mode = 'guard';
      target = GUARD; // leave a stone in front of the house
    }
  } else if (best0 === null) {
    // Empty house: take the button.
    mode = 'draw';
    target = BUTTON;
  } else if (world.hammer === 1 && aiLeft === 1 && best1 === null) {
    // The last stone and no AI stone in the house: take the button out, blank the end.
    mode = 'takeout';
    target = best0;
  } else if (best1 === null && aiLeft <= 5) {
    // No AI stone in the house: open it up, then draw.
    mode = 'takeout';
    target = best0;
  } else if (best1 !== null && distTo(best1, BUTTON) > distTo(best0, BUTTON) + 40 && aiLeft <= 2) {
    mode = 'takeout';
    target = best0;
  } else {
    // A stone of the AI's is close enough: draw over it.
    mode = 'draw';
    target = BUTTON;
  }

  // A takeout aims to finish *just behind* the stone it hits: the own stone stops about 45 px
  // on the thrower's side of the target, where the house is wide, and the target is cleared.
  const aimPoint = mode === 'takeout'
    ? { x: target.x, y: target.y + 45 }
    : target;
  const distance = distTo({ x: SHEET.cx, y: SHEET.releaseY }, aimPoint);
  // A draw or guard is thrown swept (the broom carries it farther); a takeout runs unswept.
  const swept = mode !== 'takeout';
  let speed = requiredSpeed(distance, swept);
  if (swept && speed > 330) {
    swept = false;
    speed = requiredSpeed(distance, false);
  }
  speed = Math.min(Math.max(speed, PHYSICS.minSpeed), PHYSICS.maxSpeed);

  // The spin options: a draw may curl in from either side; a takeout runs straight.
  const spins = mode === 'takeout' ? [0] : [0, -0.8, 0.8];
  let best = null;
  let bestScore = Infinity;
  for (const spin of spins) {
    const shot = {
      speed: speed * (1 + (rng() - 0.5) * 0.05),
      dir: Math.atan2(target.x - SHEET.cx, SHEET.releaseY - target.y) + (rng() - 0.5) * 0.012,
      spin: spin + (rng() - 0.5) * 0.1,
    };
    const result = simulate(shot.speed, shot.dir, shot.spin, swept, mode === 'takeout' ? target : null);
    let score;
    if (mode === 'takeout') {
      // A clean takeout: pass through the stone, and finish somewhere in the house.
      score = result.minObs * 6 + Math.hypot(result.x - SHEET.teeX, result.y - SHEET.teeY) * 0.6;
      if (result.minObs > 26) score += 800; // the line misses the stone entirely
    } else {
      score = distTo(result, target);
    }
    if (score < bestScore) {
      bestScore = score;
      best = shot;
    }
  }
  best.speed = Math.min(Math.max(best.speed, PHYSICS.minSpeed), PHYSICS.maxSpeed);
  return best;
}
