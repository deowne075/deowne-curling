// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 field
// is scaled to fit the window and centred, the margin filled with the backdrop colour. The ice
// is painted once per frame into its own pass: a pebbled sheet, the house's three rings, the
// stones (granite with a team cap), the broom's trail, and the HUD: score, end, hammer. Text
// that holds a number is rebuilt only when the number changes, so a frame allocates little.
import { FONT, GAME_NAME, GAME_TAG, MATCH, PALETTE, PHYSICS, RING, SHEET, STONE, TEAMS } from './config.js';
import { PHASE_AIM, PHASE_DONE, PHASE_THROW, stoneDistance } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function makeRng(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The pebbles and the crowd's seats, placed once at boot and redrawn every frame from the table. */
function iceTextures(seed) {
  const rng = makeRng(seed);
  const pebbles = [];
  for (let i = 0; i < 380; i += 1) {
    pebbles.push({
      x: SHEET.cx + (rng() - 0.5) * 2 * (SHEET.half + 16),
      y: 56 + rng() * (SHEET.bottom - 80),
      r: 0.8 + rng() * 1.6,
      a: 0.25 + rng() * 0.4,
    });
  }
  const stands = [];
  for (const side of [-1, 1]) {
    for (let row = 0; row < 3; row += 1) {
      for (let i = 0; i < 22; i += 1) {
        stands.push({
          x: SHEET.cx + side * (SHEET.half + 74 + row * 46),
          y: 90 + i * 27,
          r: 4 + rng() * 2.5,
          team: Math.floor(rng() * 2),
        });
      }
    }
  }
  return { pebbles, stands };
}

export function createRenderer(canvas, seed) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const texture = iceTextures(seed);

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / 1280, height / 720);
    view.x = (width - 1280 * view.scale) / 2;
    view.y = (height - 720 * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, base) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = base;
    context.fillText(value, x, y);
  }

  function drawBackdrop() {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    // The boards and the seats, flanking the sheet.
    context.fillStyle = PALETTE.deck;
    context.fillRect(0, 0, SHEET.cx - SHEET.half - 26, 720);
    context.fillRect(SHEET.cx + SHEET.half + 26, 0, 1280 - SHEET.cx - SHEET.half - 26, 720);
    for (const seat of texture.stands) {
      context.fillStyle = TEAMS[seat.team].color;
      context.globalAlpha = 0.5;
      context.beginPath();
      context.arc(seat.x, seat.y, seat.r, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = 1;
    }
  }

  function drawSheet() {
    const lo = SHEET.cx - SHEET.half;
    const hi = SHEET.cx + SHEET.half;
    context.fillStyle = PALETTE.ice;
    context.fillRect(lo, SHEET.top, hi - lo, SHEET.bottom - SHEET.top + 4);
    // The house, ring by ring, from outside in.
    const rings = [
      { r: RING.outer, color: PALETTE.ringOuter },
      { r: RING.middle, color: PALETTE.ringMiddle },
      { r: RING.button, color: PALETTE.ringButton },
    ];
    for (const ring of rings) {
      context.fillStyle = ring.color;
      context.beginPath();
      context.arc(SHEET.teeX, SHEET.teeY, ring.r, 0, Math.PI * 2);
      context.fill();
    }
    // The tee, the pebbles and the two lines that matter: back and hog.
    context.fillStyle = PALETTE.tee;
    context.beginPath();
    context.arc(SHEET.teeX, SHEET.teeY, 3, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.pebble;
    for (const p of texture.pebbles) {
      context.globalAlpha = p.a * 0.35;
      context.beginPath();
      context.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    context.strokeStyle = PALETTE.hog;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(lo, SHEET.hogY);
    context.lineTo(hi, SHEET.hogY);
    context.stroke();
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(lo, SHEET.backY);
    context.lineTo(hi, SHEET.backY);
    context.stroke();
    // The centreline, faint, from the hack up to the back line.
    context.strokeStyle = 'rgba(157,180,200,0.4)';
    context.setLineDash([10, 14]);
    context.beginPath();
    context.moveTo(SHEET.cx, SHEET.backY);
    context.lineTo(SHEET.cx, SHEET.releaseY);
    context.stroke();
    context.setLineDash([]);
    // The sideboards' inner edges and the hack's two pads.
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(lo - 6, SHEET.top, 6, SHEET.bottom - SHEET.top + 4);
    context.fillRect(hi, SHEET.top, 6, SHEET.bottom - SHEET.top + 4);
    context.fillStyle = PALETTE.deck;
    for (const pad of [-34, 34]) {
      context.fillRect(SHEET.cx + pad - 9, SHEET.releaseY + 14, 18, 20);
    }
    // The release area: the deck the thrower stands on.
    context.fillStyle = PALETTE.deck;
    context.globalAlpha = 0.9;
    context.fillRect(lo, SHEET.bottom, hi - lo, 720 - SHEET.bottom);
    context.globalAlpha = 1;
  }

  function drawStones(stones, current) {
    for (const s of stones) {
      if (s.out) continue;
      drawStone(s);
    }
    if (current && !current.out) drawStone(current, true);
  }

  function drawStone(s, isCurrent) {
    context.fillStyle = 'rgba(20,28,40,0.25)';
    context.beginPath();
    context.ellipse(s.x + 2, s.y + 3, s.r, s.r * 0.9, 0, 0, Math.PI * 2);
    context.fill();
    // Granite: a grey ball, shaded from the top left.
    const body = context.createRadialGradient(s.x - 5, s.y - 6, 2, s.x, s.y, s.r + 2);
    body.addColorStop(0, '#c9ccd4');
    body.addColorStop(0.6, '#6d727e');
    body.addColorStop(1, '#41454f');
    context.fillStyle = body;
    context.beginPath();
    context.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    context.fill();
    // The team's cap on top, with its handle.
    const cap = TEAMS[s.team];
    context.fillStyle = cap.color;
    context.beginPath();
    context.arc(s.x, s.y, s.r * 0.55, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = cap.dark;
    context.lineWidth = 2.5;
    context.beginPath();
    context.arc(s.x, s.y, s.r * 0.55, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = cap.dark;
    context.beginPath();
    context.arc(s.x, s.y, 2.5, 0, Math.PI * 2);
    context.fill();
    if (isCurrent) {
      const d = stoneDistance(s);
      context.strokeStyle = d <= RING.button ? '#2b2f3a' : 'rgba(255,255,255,0.8)';
      context.lineWidth = 2.5;
      context.beginPath();
      context.arc(s.x, s.y, s.r + 5, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawTrail(world) {
    const points = world.trail.points;
    if (points.length === 0) return;
    for (let i = 0; i < points.length; i += 1) {
      const p = points[i];
      const life = Math.max(0, 1 - (world.trail.age - p.t) / 1.2);
      if (life <= 0) continue;
      context.strokeStyle = `rgba(240, 200, 90, ${0.5 * life})`;
      context.lineWidth = 2 + 5 * life;
      const prev = points[i - 1];
      context.beginPath();
      if (prev && Math.abs(prev.t - p.t) < 0.4) {
        context.moveTo(prev.x, prev.y);
        context.lineTo(p.x, p.y);
      } else {
        context.moveTo(p.x, p.y);
        context.lineTo(p.x + 0.5, p.y + 0.5);
      }
      context.stroke();
    }
    if (world.sweepFlash > 0) {
      text('SWEEPING', SHEET.cx, SHEET.bottom - 34, 15, `rgba(255,214,110,${world.sweepFlash * 2.4})`, 'center', 'alphabetic');
    }
  }

  function drawAim(world, input) {
    if (world.phase !== PHASE_AIM || world.teamToThrow() !== 0 || !input) return;
    const a = input.aim;
    if (a.active) {
      const dx = a.x - a.sx;
      const dy = a.y - a.sy;
      const dist = Math.hypot(dx, dy);
      if (dist < 8) return;
      const dir = Math.atan2(dx, -dy);
      const maxAim = SHEET.releaseY - SHEET.top;
      const power = Math.min(dist / maxAim, 1);
      const speed = PHYSICS.minSpeed + (PHYSICS.maxSpeed - PHYSICS.minSpeed) * Math.pow(power, 1.6);
      const spin = Math.max(-PHYSICS.maxSpin, Math.min(PHYSICS.maxSpin, dx / (maxAim * 0.55)));
      const end = predictPath(speed, dir, spin, false);
      // The line: release point through the stone's predicted finish.
      context.strokeStyle = 'rgba(255,255,255,0.85)';
      context.lineWidth = 3;
      context.setLineDash([8, 10]);
      context.beginPath();
      context.moveTo(SHEET.cx, SHEET.releaseY);
      context.lineTo(end.x, end.y);
      context.stroke();
      context.setLineDash([]);
      // The power arc, around the hack: how hard this pull will throw.
      context.strokeStyle = power > 0.75 ? PALETTE.hog : PALETTE.accent;
      context.lineWidth = 6;
      context.beginPath();
      context.arc(SHEET.cx, SHEET.releaseY, 54, -Math.PI / 2 - power * Math.PI, -Math.PI / 2 + power * Math.PI);
      context.stroke();
      // The curl mark: how much spin is in the handle.
      if (Math.abs(spin) > 0.15) {
        const dirSign = spin > 0 ? 1 : -1;
        context.strokeStyle = 'rgba(127,216,208,0.9)';
        context.lineWidth = 3;
        context.beginPath();
        context.arc(SHEET.cx, SHEET.releaseY - 90, 22, dirSign === 1 ? -0.6 : Math.PI - 0.6, dirSign === 1 ? 0.6 : Math.PI + 0.6, spin < 0);
        context.stroke();
      }
      text(`${Math.round(speed)} px/s`, SHEET.cx + 66, SHEET.releaseY - 104, 16, PALETTE.text, 'left');
    } else {
      // Idle: show the release pad and where the stones come from.
      context.fillStyle = 'rgba(255,255,255,0.5)';
      context.beginPath();
      context.arc(SHEET.cx, SHEET.releaseY, STONE.radius, 0, Math.PI * 2);
      context.fill();
      text('drag from here to throw', SHEET.cx, SHEET.releaseY + 40, 14, PALETTE.muted, 'center');
    }
  }

  function predictPath(speed, dir, spin, swept) {
    const p = PHYSICS;
    let x = SHEET.cx;
    let y = SHEET.releaseY;
    let vx = Math.sin(dir) * speed;
    let vy = -Math.cos(dir) * speed;
    const a = p.friction * (swept ? p.sweepMul : 1);
    const dt = 1 / 30;
    for (let i = 0; i < 400; i += 1) {
      const s = Math.hypot(vx, vy);
      if (s <= p.restSpeed) break;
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
      if (y < SHEET.backY - 30) break;
    }
    return { x, y };
  }

  function drawHud(world) {
    const e0 = world.teamScores[0];
    const e1 = world.teamScores[1];
    context.fillStyle = PALETTE.panel;
    context.fillRect(12, 12, 330, 92);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(12, 12, 330, 92);
    text(TEAMS[0].name, 28, 34, 19, TEAMS[0].color, 'left', 'middle');
    text(TEAMS[1].name, 196, 34, 19, TEAMS[1].color, 'left', 'middle');
    text(String(e0), 116, 34, 24, PALETTE.text, 'center', 'middle');
    text(String(e1), 284, 34, 24, PALETTE.text, 'center', 'middle');
    const left0 = MATCH.stonesPerEnd - world.thrown[0];
    const left1 = MATCH.stonesPerEnd - world.thrown[1];
    for (let i = 0; i < left0; i += 1) {
      context.fillStyle = TEAMS[0].color;
      context.beginPath();
      context.arc(30 + i * 13, 58, 4, 0, Math.PI * 2);
      context.fill();
    }
    for (let i = 0; i < left1; i += 1) {
      context.fillStyle = TEAMS[1].color;
      context.beginPath();
      context.arc(198 + i * 13, 58, 4, 0, Math.PI * 2);
      context.fill();
    }
    const label = `END ${Math.min(world.end, MATCH.ends)} OF ${MATCH.ends}`;
    text(label, 28, 84, 15, PALETTE.muted, 'left', 'middle');
    text(`hammer ${TEAMS[world.hammer].name}`, 196, 84, 14, PALETTE.muted, 'left', 'middle');
  }

  function drawPanel(title, lines, prompt) {
    const width = 620;
    const height = 200 + lines.length * 34 + 46;
    const x = (1280 - width) / 2;
    const y = (720 - height) / 2 + 60; // sit a little low, so the house stays in view
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(x, y, width, height);
    text(title, 1280 / 2, y + 74, 46, PALETTE.text, 'center', 'alphabetic');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], 1280 / 2, y + 128 + i * 34, 20, PALETTE.muted, 'center', 'alphabetic');
    }
    text(prompt, 1280 / 2, y + height - 26, 22, PALETTE.accent, 'center', 'alphabetic');
  }

  /** Paint one frame: the sheet, then the HUD or a panel for the screen the game is on. */
  function draw(world, screen, input) {
    drawBackdrop();
    drawSheet();
    if (screen === SCREEN_TITLE) {
      drawStones(world.stones, world.current);
      drawAim(world, input);
      const lines = [
        'Drag up from the hack to aim, hold to set speed, release to throw.',
        'Hold the mouse or Space while your stone moves to sweep it far.',
        `Eight stones a side, ${MATCH.ends} ends: the closer to the button takes the end,`,
        'and the team that does not score keeps the hammer.',
      ];
      drawPanel(GAME_NAME, lines, 'click to play');
      text(GAME_TAG, 1280 / 2, 684, 16, PALETTE.muted, 'center', 'alphabetic');
      return;
    }
    drawStones(world.stones, world.current);
    drawTrail(world);
    drawAim(world, input);
    drawHud(world);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', ['The ice is holding its breath.'], 'press P to resume');
    else if (screen === SCREEN_OVER || (world.phase === PHASE_DONE)) {
      const w = world.winner;
      const lines = [
        `EMBER ${world.teamScores[0]}  ·  ${world.teamScores[1]} HONEY`,
        w === -1 ? 'A tie: the sheet says no more.'
          : `${TEAMS[w].name} takes the cold game.`,
      ];
      drawPanel(world.phase === PHASE_DONE ? 'Game over' : 'End over', lines, 'click to play again');
    }
  }

  function setViewport(width, height) {
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / 1280, height / 720);
    view.x = (width - 1280 * view.scale) / 2;
    view.y = (height - 720 * view.scale) / 2;
  }

  resize();
  window.addEventListener('resize', resize);
  function toField(point) {
    return {
      x: (point.x - view.x) / view.scale,
      y: (point.y - view.y) / view.scale,
    };
  }
  return { draw, predictPath, toField, setViewport };
}
