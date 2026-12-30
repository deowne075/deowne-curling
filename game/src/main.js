// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the match. ?shot=start|play|end (with &seed=N) stages that scene instead of
// running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { STEP } from './config.js';
import { createWorld, EVENT_END, EVENT_HIT, EVENT_MATCH, EVENT_THROW, PHASE_DONE } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const world = createWorld(makeRng(seed));

function makeRng(seedValue) {
  let a = seedValue | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const renderer = createRenderer(canvas, seed);

function runShot(name) {
  const scene = stageShot(name, world);
  // Screenshot the logical field at its native size: the browser's own canvas pixels are
  // device-scaled, which stretches the paint, so set the viewport before the synchronous paints.
  renderer.setViewport(1280, 720);
  // Paint synchronously (twice, so any deferred font/layout settles) and flag the frame ready:
  // a headless virtual-time capture never sees a requestAnimationFrame, so it cannot wait on one.
  renderer.draw(world, scene.screen, null);
  renderer.draw(world, scene.screen, null);
  window.__shotReady = true;
  status.textContent = `shot:${name} ${canvas.width}x${canvas.height} dl=${(canvas.toDataURL?.() || "none").length}`;
}

function runGame() {
  const input = createInput(canvas, world, renderer.toField);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.resume();
    announce('Playing. EMBER throws.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    const sweeping = input.sweeping();
    if (world.phase === PHASE_DONE && screen === SCREEN_PLAY) {
      screen = SCREEN_OVER;
      announce(`Game over. EMBER ${world.teamScores[0]} to ${world.teamScores[1]} HONEY.`);
      audio.play('over');
      return;
    }
    const events = world.step(STEP, sweeping, STEP);
    if (events & EVENT_HIT) audio.play('hit');
    if (events & EVENT_END) {
      audio.play('end');
      announce(`End ${Math.min(world.end, 4)} over. Hammer to ${world.hammer === 0 ? 'EMBER' : 'HONEY'}.`);
    }
    if (events & EVENT_MATCH) {
      screen = SCREEN_OVER;
      announce('Match over.');
    }
    if (events & EVENT_THROW) audio.play('throw');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, input);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Cold Draw. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
