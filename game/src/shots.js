// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh world, stone by stone: the human's throws follow a short script (a draw, a
// takeout, a heavy curl, a straight drive) and the computer's come from its own planner, so
// every frame is what a short match really looks like and the same seed always gives the
// same frame. The play scene stops a swept human stone mid-flight in the house, the trail
// still on the ice; the end scene runs the match to its result.
import { PHYSICS } from './config.js';
import { PHASE_AIM, PHASE_DONE } from './world.js';
import { planAiShot } from './ai.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

// The human's scripted throws: speed, line (off true up-sheet) and spin, in field units.
const HUMAN_SCRIPT = [
  { speed: 214, dir: 0.015, spin: 0.9 },
  { speed: 248, dir: -0.03, spin: 0 },
  { speed: 206, dir: -0.02, spin: -0.9 },
  { speed: 250, dir: 0.02, spin: 0 },
];

function humanPlan(world, index) {
  const rng = world.rng;
  const scripted = HUMAN_SCRIPT[index % HUMAN_SCRIPT.length];
  return {
    speed: Math.min(PHYSICS.maxSpeed, Math.max(PHYSICS.minSpeed, scripted.speed + rng() * 30 - 15)),
    dir: scripted.dir + rng() * 0.01 - 0.005,
    spin: scripted.spin + rng() * 0.14 - 0.07,
  };
}

/** Throw `plan` for `team` and run the whole stone (and every loose one) to rest. */
function playOneStone(world, plan, team) {
  const world_ = world;
  world_.throwStone(plan.speed, plan.dir, plan.spin, team);
  // The human's slow stones get swept, so the trail shows; the AI sweeps when it feels like it.
  const sweeps = team === 0 && plan.speed < 330;
  for (let i = 0; i < 1800; i += 1) {
    const sweepNow = sweeps && world_.current !== null && Math.hypot(world_.current.vx, world_.current.vy) > 110;
    world_.step(1 / 60, sweepNow, 1 / 60);
    if (world_.phase === PHASE_AIM || world_.phase === PHASE_DONE) return;
  }
}

function playEnds(world, count) {
  let humanIndex = 0;
  for (let e = 0; e < count && world.phase !== PHASE_DONE; e += 1) {
    for (let s = 0; s < 16 && world.phase !== PHASE_DONE; s += 1) {
      const t = world.teamToThrow();
      if (t === -1) break;
      const plan = t === 0 ? humanPlan(world, humanIndex++) : planAiShot(world, world.rng);
      playOneStone(world, plan, t);
    }
  }
  return humanIndex;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it. The shot scenes have no live drag: the renderer's idle aim shows.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    // The title scene: two stones already on the sheet, a little match behind it. The trail is
    // cleared so the title reads as a fresh rink, the stones as settled granite.
    playOneStone(world, humanPlan(world, 0), 0);
    playOneStone(world, planAiShot(world, world.rng), 1);
    world.trail.points.length = 0;
    world.sweepFlash = 0;
    return { screen: SCREEN_TITLE };
  }

  if (name === 'end') {
    playEnds(world, 4);
    return { screen: world.phase === PHASE_DONE ? SCREEN_OVER : SCREEN_PLAY };
  }

  // The play scene: three ends in the books, the fourth under way with the AI's and the
  // human's first two stones down, and a third human stone mid-flight, swept, in the house.
  let humanIndex = playEnds(world, 3);
  const t1 = world.teamToThrow();
  playOneStone(world, t1 === 0 ? humanPlan(world, humanIndex++) : planAiShot(world, world.rng), t1);
  const t2 = world.teamToThrow();
  playOneStone(world, t2 === 0 ? humanPlan(world, humanIndex++) : planAiShot(world, world.rng), t2);

  // The in-flight stone: a slow swept draw that will stop in the house.
  const plan = { speed: 168, dir: -0.01, spin: -0.7 };
  world.throwStone(plan.speed, plan.dir, plan.spin, 0);
  let i = 0;
  while (i < 900 && world.current !== null) {
    const s = Math.hypot(world.current.vx, world.current.vy);
    const sweepNow = s > 60 && world.current.y > 330;
    world.step(1 / 60, sweepNow, 1 / 60);
    i += 1;
    if (world.current !== null && world.current.y < 330 && s < 110) break; // stop it mid-house, still sliding
  }
  return { screen: SCREEN_PLAY };
}
