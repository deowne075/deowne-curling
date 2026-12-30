// The rules and physics of a cold game: stones sliding on pebbled ice, curling in, hitting
// each other, sweeping cutting the friction, and the scorebook: ends, hammer and stones per team.
// The world advances in fixed 1/60 s steps; sweeping is a per-step flag and the trail's visual
// age is advanced with real time, so a paused or stepped game never freezes mid-swipe.
import { MATCH, PHYSICS, RING, SHEET, STONE } from './config.js';
import { planAiShot } from './ai.js';

export const EVENT_END = 1;
export const EVENT_HIT = 2;
export const EVENT_REST = 4;
export const EVENT_OUT = 8;
export const EVENT_MATCH = 16;
export const EVENT_THROW = 32;

export const PHASE_AIM = 'aim';
export const PHASE_THROW = 'throw';
export const PHASE_SETTLED = 'settled';
export const PHASE_DONE = 'done';

const TRAIL_LIFE = 1.2;     // seconds a sweep stroke stays visible
const AI_THINK = 1.1;       // the AI's pause between settling and its next stone

/** Distance of a stone from the tee; the house's rings rank shots by this. */
export function stoneDistance(stone) {
  return Math.hypot(stone.x - SHEET.teeX, stone.y - SHEET.teeY);
}

/** The stones in the house, closest to the tee first (stones past the hog line do not count). */
export function houseStones(stones) {
  return stones
    .filter((s) => !s.out && s.y <= SHEET.hogY && stoneDistance(s) <= RING.outer)
    .sort((a, b) => stoneDistance(a) - stoneDistance(b));
}

export function createWorld(rng) {
  const world = {
    rng,
    stones: [],
    current: null,
    teamScores: [0, 0],
    endHistory: [],
    end: 1,
    thrown: [0, 0],
    hammer: 0,
    phase: PHASE_AIM,
    trail: { points: [], age: 0, accum: 0 },
    sweepFlash: 0,
    events: 0,
    aiTimer: AI_THINK,
    autoSweep: false,
    matchOver: false,
    winner: -1,
  };

  function firstThrower() {
    return 1 - world.hammer;
  }

  world.teamToThrow = function teamToThrow() {
    if (world.phase === PHASE_DONE) return -1;
    const thrown = world.thrown[0] + world.thrown[1];
    return (firstThrower() + (thrown % 2)) % 2;
  };
  const teamToThrowRef = world.teamToThrow;

  function reset() {
    world.stones = [];
    world.current = null;
    world.teamScores = [0, 0];
    world.endHistory = [];
    world.end = 1;
    world.thrown = [0, 0];
    world.hammer = Math.floor(world.rng() * 2);
    world.phase = PHASE_AIM;
    world.trail = { points: [], age: 0, accum: 0 };
    world.sweepFlash = 0;
    world.events = 0;
    world.aiTimer = AI_THINK;
    world.autoSweep = false;
    world.matchOver = false;
    world.winner = -1;
  }

  function throwStone(speed, dir, spin, team) {
    const wobble = world.rng() * 26 - 13;
    const stone = {
      team,
      x: SHEET.cx + wobble,
      y: SHEET.releaseY,
      vx: Math.sin(dir) * speed,
      vy: -Math.cos(dir) * speed,
      spin,
      r: STONE.radius,
      resting: false,
      out: false,
    };
    world.stones.push(stone);
    world.current = stone;
    world.thrown[team] += 1;
    world.phase = PHASE_THROW;
    world.autoSweep = team === 1 && (speed > 300 ? world.rng() < 0.7 : world.rng() < 0.3);
    world.events |= EVENT_THROW;
    world.aiTimer = 0;
    return stone;
  }

  /** The thrower's stone has stopped: stones that end up past the back line are out. */
  function throwSettled() {
    const moving = world.current;
    moving.vx = 0;
    moving.vy = 0;
    moving.resting = true;
    world.current = null;
    if (moving.y > SHEET.hogY) {
      // Stopped short of the hog line: out, whatever it did on the way.
      moving.out = true;
      world.events |= EVENT_OUT;
    }
    world.phase = PHASE_SETTLED;
  }

  /** All stones at rest: drop the outed ones and end the end when the stones are spent. */
  function allSettled(dt) {
    if (world.phase !== PHASE_SETTLED) return; // the end ended (or the match) while the loose stones ran
    let loose = false;
    for (const s of world.stones) {
      if (s.out) continue;
      if (Math.hypot(s.vx, s.vy) > PHYSICS.restSpeed) {
        integrate(s, dt, false);
        loose = true;
      } else {
        s.vx = 0;
        s.vy = 0;
        s.resting = true;
      }
      // A knocked stone that stops short of the hog line is out, like a throw that does.
      if (!s.out && s.y > SHEET.hogY) s.out = true;
    }
    if (loose) {
      world.trail.age += dt;
      return;
    }
    world.stones = world.stones.filter((s) => !s.out);
    world.phase = PHASE_AIM;
    world.events |= EVENT_REST;
    world.aiTimer = world.teamToThrow() === 1 ? AI_THINK : 0;
    finishEndIfDone();
  }

  function finishEndIfDone() {
    if (world.thrown[0] + world.thrown[1] < MATCH.stonesPerEnd * 2) return;
    const ranked = houseStones(world.stones);
    let points = 0;
    let team = -1;
    if (ranked.length > 0) {
      team = ranked[0].team;
      const otherFirst = ranked.findIndex((s) => s.team !== team);
      points = otherFirst === -1 ? Math.min(8, ranked.length) : Math.min(8, otherFirst);
    }
    if (points > 0) {
      world.teamScores[team] += points;
      world.hammer = 1 - team; // the non-scoring team throws last next end
    }
    // A blanked end keeps the hammer with whoever had it.
    world.endHistory.push({ team: points > 0 ? team : -1, points });
    world.end += 1;
    world.current = null;
    if (world.end > MATCH.ends) {
      world.phase = PHASE_DONE;
      world.matchOver = true;
      world.winner = world.teamScores[0] === world.teamScores[1] ? -1
        : world.teamScores[0] > world.teamScores[1] ? 0 : 1;
      // Keep the last end's stones on the sheet: the over screen shows them.
      world.events |= EVENT_END | EVENT_MATCH;
      return;
    }
    world.stones = [];
    world.thrown = [0, 0];
    // A scored end's next hammer was already handed to the non-scoring team; a blanked end
    // keeps it with whoever had it, so nothing more to do.
    world.phase = PHASE_AIM;
    world.events |= EVENT_END;
    world.aiTimer = AI_THINK;
  }

  function integrate(stone, dt, sweeping) {
    const p = PHYSICS;
    const s = Math.hypot(stone.vx, stone.vy);
    if (s <= 0) return;
    // Curl: sideways steering from the spin, stronger the slower the stone is. The push is
    // perpendicular to the motion, so spin never adds to or takes from the stone's speed —
    // a positive spin turns a stone moving up the sheet to the right, the same turn the
    // AI's planner and the aim's preview both use.
    const curlFactor = s <= 80 ? 1.35 : Math.max(0, 1 - s / p.curlRef);
    const curlA = p.curl * stone.spin * curlFactor;
    stone.vx += curlA * (-stone.vy / s) * dt;
    stone.vy += curlA * (stone.vx / s) * dt;
    const s2 = Math.hypot(stone.vx, stone.vy);
    const decel = p.friction * (sweeping ? p.sweepMul : 1);
    const ns = Math.max(s2 - decel * dt, 0);
    if (ns === 0) {
      stone.vx = 0;
      stone.vy = 0;
    } else {
      stone.vx *= ns / s2;
      stone.vy *= ns / s2;
    }
    stone.x += stone.vx * dt;
    stone.y += stone.vy * dt;
    // The sideboards: only a stone still inside the sheet can clip them.
    if (stone.y < SHEET.bottom && stone.y > SHEET.top) {
      const lo = SHEET.cx - SHEET.half;
      const hi = SHEET.cx + SHEET.half;
      if (stone.x - stone.r < lo && stone.vx < 0) {
        stone.x = lo + stone.r;
        stone.vx = -stone.vx * p.wallRestitution;
      } else if (stone.x + stone.r > hi && stone.vx > 0) {
        stone.x = hi - stone.r;
        stone.vx = -stone.vx * p.wallRestitution;
      }
    }
    stone.out = stone.out || stone.y < SHEET.backY - stone.r;
  }

  /** Collisions between two stones: equal-mass elastic, with a restitution a hair under 1. */
  function collide(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const min = a.r + b.r;
    if (dist === 0 || dist >= min) return false;
    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = min - dist;
    a.x -= nx * overlap / 2;
    a.y -= ny * overlap / 2;
    b.x += nx * overlap / 2;
    b.y += ny * overlap / 2;
    const avn = a.vx * nx + a.vy * ny;
    const bvn = b.vx * nx + b.vy * ny;
    if (avn - bvn <= 0) return false; // moving apart already
    const e = PHYSICS.restitution;
    const rel = (avn - bvn) * (1 + e) / 2;
    a.vx -= rel * nx;
    a.vy -= rel * ny;
    b.vx += rel * nx;
    b.vy += rel * ny;
    return true;
  }

  /**
   * One fixed step. `sweeping` is true when the broom is working the in-flight stone's path
   * (a held mouse button or space for the human's stone); the AI's broom sweeps on its own.
   * `dtReal` ages the trail and the AI's think timer even while the world is paused.
   */
  function step(dt, sweeping, dtReal) {
    world.events = 0;
    const trail = world.trail;
    trail.age += dtReal;
    while (trail.points.length > 0 && trail.points[0].t + TRAIL_LIFE < trail.age) trail.points.shift();

    if (world.phase === PHASE_DONE) return;
    if (world.phase === PHASE_AIM) {
      if (world.teamToThrow() === 1 && !world.matchOver) {
        world.aiTimer -= dtReal;
        if (world.aiTimer <= 0) {
          const plan = planAiShot(world, world.rng);
          throwStone(plan.speed, plan.dir, plan.spin, 1);
        }
      }
      return;
    }

    const moving = world.current;
    const isSweeping = moving !== null
      && (moving.team === 0 ? sweeping : world.autoSweep)
      && Math.hypot(moving.vx, moving.vy) > PHYSICS.restSpeed * 2;
    if (isSweeping) {
      world.sweepFlash = 0.3;
      trail.accum += dt;
      if (trail.accum > 0.045) {
        trail.accum = 0;
        trail.points.push({
          x: moving.x + Math.sign(moving.vx || 1) * moving.r * 0.9,
          y: moving.y + Math.sign(moving.vy || -1) * moving.r * 0.5,
          t: trail.age,
        });
        if (trail.points.length > 60) trail.points.shift();
      }
    } else {
      world.sweepFlash = Math.max(0, world.sweepFlash - dtReal);
    }

    if (world.phase === PHASE_THROW) {
      integrate(moving, dt, isSweeping);
      let hit = false;
      for (const other of world.stones) {
        if (other === moving || other.out) continue;
        if (collide(moving, other)) hit = true;
      }
      if (hit) world.events |= EVENT_HIT;
      if (Math.hypot(moving.vx, moving.vy) <= PHYSICS.restSpeed) throwSettled();
    } else if (world.phase === PHASE_SETTLED) {
      allSettled(dt);
    }
  }

  // Attach the verbs to the world object itself and hand it back: the state and the methods
  // are one object, so the game's reads of world.phase and friends see every step's effects.
  world.reset = reset;
  world.step = step;
  world.throwStone = (speed, dir, spin, team = 0) => throwStone(speed, dir, spin, team);
  return world;
}
