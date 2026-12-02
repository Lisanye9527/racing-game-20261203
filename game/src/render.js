// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. The grass is a pre-rendered offscreen pattern, the
// track is stroked from its centreline samples, and the HUD is canvas text.
// Text that holds a number is rebuilt only when the number changes, so a frame
// allocates nothing.
import { CAR, FIELD, FONT, LAPS, PALETTE, TRACK_HALF_WIDTH } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** The panel's width; its height grows with its lines: room for the title, the lines and the prompt. */
const PANEL = { width: 640, top: 128, line: 32, bottom: 76 };
const PLACES = ['1st', '2nd', '3rd', '4th'];

function cachedText(make) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = make(next);
    }
    return text;
  };
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const lapLabel = cachedText((v) => `LAP ${v}/${LAPS}`);
  const timeLabel = cachedText((v) => formatTime(v));
  const bestLabel = cachedText((v) => `BEST ${formatTime(v)}`);
  const speedLabel = cachedText((v) => String(v));
  const placeLabel = cachedText((v) => PLACES[v - 1] || `${v}th`);
  const finalTimeLabel = cachedText((v) => `TOTAL  ${formatTime(v)}`);
  const finalBestLabel = cachedText((v) => `BEST LAP  ${formatTime(v)}`);

  // The grass: mowing stripes and speckles, painted once to an offscreen canvas.
  const grass = document.createElement('canvas');
  grass.width = FIELD.width;
  grass.height = FIELD.height;
  const gctx = grass.getContext('2d');
  for (let row = 0; row < 9; row += 1) {
    gctx.fillStyle = row % 2 === 0 ? PALETTE.grassLight : PALETTE.grassDark;
    gctx.fillRect(0, row * 80, FIELD.width, 80);
  }
  let seed = 1234567;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  for (let i = 0; i < 2600; i += 1) {
    gctx.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.04)';
    gctx.fillRect(rnd() * FIELD.width, rnd() * FIELD.height, 2 + rnd() * 3, 2 + rnd() * 3);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || 400}:${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || 400} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function pathThrough(samples, offset) {
    context.beginPath();
    for (let i = 0; i < samples.length; i += 1) {
      const s = samples[i];
      const nx = Math.cos(s.angle + Math.PI / 2) * offset;
      const ny = Math.sin(s.angle + Math.PI / 2) * offset;
      if (i === 0) context.moveTo(s.x + nx, s.y + ny);
      else context.lineTo(s.x + nx, s.y + ny);
    }
    context.closePath();
  }

  function drawTrack(world) {
    const track = world.track;
    const samples = track.samples;
    context.drawImage(grass, 0, 0);
    // A soft sunset glow in the infield, low on the horizon of the frame.
    const glow = context.createRadialGradient(640, 120, 20, 640, 120, 560);
    glow.addColorStop(0, 'rgba(255, 157, 92, 0.30)');
    glow.addColorStop(1, 'rgba(255, 157, 92, 0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // The sun itself, low over the top straight, clear of the minimap.
    context.fillStyle = PALETTE.sun;
    context.beginPath();
    context.arc(880, 78, 34, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255, 215, 106, 0.35)';
    context.beginPath();
    context.arc(880, 78, 48, 0, Math.PI * 2);
    context.fill();

    // Asphalt: a dark shoulder, then the road, then a lighter centre wear band.
    context.lineJoin = 'round';
    context.lineCap = 'round';
    pathThrough(samples, 0);
    context.strokeStyle = PALETTE.asphaltDark;
    context.lineWidth = TRACK_HALF_WIDTH * 2 + 12;
    context.stroke();
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = TRACK_HALF_WIDTH * 2;
    context.stroke();
    context.strokeStyle = 'rgba(255,255,255,0.045)';
    context.lineWidth = TRACK_HALF_WIDTH;
    context.stroke();
    // Edge lines.
    pathThrough(samples, TRACK_HALF_WIDTH - 5);
    context.strokeStyle = PALETTE.edgeLine;
    context.lineWidth = 4;
    context.stroke();
    pathThrough(samples, -(TRACK_HALF_WIDTH - 5));
    context.stroke();
    // Centre dashes.
    pathThrough(samples, 0);
    context.strokeStyle = PALETTE.centreLine;
    context.lineWidth = 3;
    context.setLineDash([26, 30]);
    context.stroke();
    context.setLineDash([]);

    // Red/white curbs on the sharp bends: alternate squares along the outer edge
    // where the road bends hardest.
    for (let i = 0; i < samples.length; i += 4) {
      const s = samples[i];
      if (Math.abs(s.curve) < 0.055) continue;
      // The outside of the bend: turning right (bend > 0) puts it on the left edge.
      const side = s.curve > 0 ? -1 : 1;
      const nx = Math.cos(s.angle + Math.PI / 2) * side;
      const ny = Math.sin(s.angle + Math.PI / 2) * side;
      context.fillStyle = Math.floor(i / 4) % 2 === 0 ? PALETTE.curbRed : PALETTE.curbWhite;
      context.fillRect(s.x + nx * (TRACK_HALF_WIDTH + 1) - 5, s.y + ny * (TRACK_HALF_WIDTH + 1) - 5, 10, 10);
    }

    // Boost pads: green chevrons on the road.
    for (const pad of world.state.pads) {
      context.save();
      context.translate(pad.x, pad.y);
      context.rotate(pad.angle);
      context.fillStyle = 'rgba(57, 217, 138, 0.30)';
      context.fillRect(-26, -TRACK_HALF_WIDTH + 8, 52, TRACK_HALF_WIDTH * 2 - 16);
      context.fillStyle = PALETTE.boost;
      for (let k = -1; k <= 1; k += 1) {
        context.beginPath();
        context.moveTo(-12 + k * 14, -18);
        context.lineTo(2 + k * 14, 0);
        context.lineTo(-12 + k * 14, 18);
        context.lineTo(-2 + k * 14, 0);
        context.closePath();
        context.fill();
      }
      context.restore();
    }

    // The start/finish line: a checkered strip across the road.
    const start = track.sampleAt(track.startIndex);
    context.save();
    context.translate(start.x, start.y);
    context.rotate(start.angle + Math.PI / 2);
    const half = TRACK_HALF_WIDTH;
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < 12; c += 1) {
        context.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f2e8';
        context.fillRect(-half + (c * half * 2) / 12, -7 + r * 7, half / 6, 7);
      }
    }
    context.restore();
  }

  function drawCar(car) {
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.angle);
    const L = CAR.length;
    const W = CAR.width;
    // Wheels.
    context.fillStyle = '#141414';
    context.fillRect(-L / 2 + 2, -W / 2 - 3, 9, 5);
    context.fillRect(-L / 2 + 2, W / 2 - 2, 9, 5);
    context.fillRect(L / 2 - 11, -W / 2 - 3, 9, 5);
    context.fillRect(L / 2 - 11, W / 2 - 2, 9, 5);
    // Body.
    context.fillStyle = car.color;
    context.beginPath();
    context.roundRect(-L / 2, -W / 2, L, W, 6);
    context.fill();
    // Nose stripe and cabin.
    context.fillStyle = 'rgba(255,255,255,0.35)';
    context.fillRect(L / 2 - 8, -W / 2 + 3, 4, W - 6);
    context.fillStyle = '#1d2733';
    context.beginPath();
    context.roundRect(-4, -W / 2 + 4, 12, W - 8, 3);
    context.fill();
    context.fillStyle = 'rgba(255,255,255,0.25)';
    context.fillRect(-2, -W / 2 + 5, 3, W - 10);
    // Headlights.
    context.fillStyle = '#fff6c8';
    context.fillRect(L / 2 - 2, -W / 2 + 3, 2, 4);
    context.fillRect(L / 2 - 2, W / 2 - 7, 2, 4);
    // The player's car wears a gold outline so it is easy to find at a glance.
    if (car.isPlayer) {
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 2.5;
      context.beginPath();
      context.roundRect(-L / 2 - 1.5, -W / 2 - 1.5, L + 3, W + 3, 7);
      context.stroke();
    }
    context.restore();
    // Name tag above the car.
    context.font = `700 13px ${FONT}`;
    context.fillStyle = 'rgba(10, 12, 10, 0.65)';
    const tw = context.measureText(car.name).width;
    context.fillRect(car.x - tw / 2 - 4, car.y - 34, tw + 8, 17);
    context.fillStyle = '#f4f1e6';
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    context.fillText(car.name, car.x, car.y - 21);
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      if (!p.active) continue;
      context.globalAlpha = Math.max(0, p.life / p.max) * 0.8;
      context.fillStyle = p.color;
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawMinimap(world, x, y, w, h) {
    const track = world.track;
    const minX = 100;
    const maxX = 1180;
    const minY = 120;
    const maxY = 600;
    const sx = w / (maxX - minX);
    const sy = h / (maxY - minY);
    const px = (v) => x + (v - minX) * sx;
    const py = (v) => y + (v - minY) * sy;
    context.fillStyle = 'rgba(10, 14, 10, 0.55)';
    context.fillRect(x - 8, y - 8, w + 16, h + 16);
    context.strokeStyle = 'rgba(244, 241, 230, 0.5)';
    context.lineWidth = 2;
    context.beginPath();
    for (let i = 0; i < track.samples.length; i += 6) {
      const s = track.samples[i];
      if (i === 0) context.moveTo(px(s.x), py(s.y));
      else context.lineTo(px(s.x), py(s.y));
    }
    context.closePath();
    context.stroke();
    for (const car of world.state.cars) {
      context.fillStyle = car.color;
      context.beginPath();
      context.arc(px(car.x), py(car.y), car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      context.fill();
      if (car.isPlayer) {
        context.strokeStyle = PALETTE.gold;
        context.lineWidth = 1.5;
        context.stroke();
      }
    }
  }

  function drawHud(world, position) {
    const state = world.state;
    const player = world.player();
    // Top-left: lap, race time, best lap.
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.beginPath();
    context.roundRect(16, 14, 268, 92, 10);
    context.fill();
    context.stroke();
    text(lapLabel(state.lap), 32, 48, 30, PALETTE.text, 'left', 800);
    text(timeLabel(state.raceTime), 32, 80, 24, PALETTE.gold, 'left', 700);
    text(bestLabel(state.bestLap), 32, 100, 15, PALETTE.muted, 'left', 600);
    // Top-centre: position.
    text(placeLabel(position), FIELD.width / 2, 62, 44, PALETTE.gold, 'center', 800);
    text('POSITION', FIELD.width / 2, 84, 13, PALETTE.muted, 'center', 700);
    // Top-right: minimap.
    drawMinimap(world, FIELD.width - 196, 24, 164, 66);
    // Bottom-right: speedometer. Gauge on the left, the number on the right,
    // the state (BOOST / OFF TRACK) in small caps across the top of the panel.
    const kmh = Math.round(Math.abs(player.speed) * 0.42);
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.beginPath();
    context.roundRect(FIELD.width - 216, FIELD.height - 108, 200, 92, 10);
    context.fill();
    context.stroke();
    text(player.offTrack ? 'OFF TRACK' : player.boostTimer > 0 ? 'BOOST!' : 'SUNSET CIRCUIT', FIELD.width - 24, FIELD.height - 88, 12, player.offTrack ? '#e5534b' : PALETTE.muted, 'right', 700);
    // A simple gauge arc: the needle sweeps with speed.
    const cx = FIELD.width - 168;
    const cy = FIELD.height - 58;
    context.strokeStyle = 'rgba(244, 241, 230, 0.25)';
    context.lineWidth = 7;
    context.beginPath();
    context.arc(cx, cy, 28, Math.PI * 0.85, Math.PI * 2.15);
    context.stroke();
    const ratio = Math.min(Math.abs(player.speed) / CAR.maxSpeed, 1);
    context.strokeStyle = player.offTrack ? '#e5534b' : PALETTE.boost;
    context.beginPath();
    context.arc(cx, cy, 28, Math.PI * 0.85, Math.PI * 0.85 + ratio * Math.PI * 1.3);
    context.stroke();
    text(speedLabel(kmh), FIELD.width - 108, cy + 10, 30, PALETTE.text, 'left', 800);
    text('km/h', FIELD.width - 108, cy + 30, 12, PALETTE.muted, 'left', 600);
    // Bottom-left: controls.
    text('↑/W gas · ↓/S brake · ←→ steer · P pause · R restart · M mute', 20, FIELD.height - 18, 13, 'rgba(244,241,230,0.75)', 'left', 600);
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.beginPath();
    context.roundRect(x, y, PANEL.width, height, 14);
    context.fill();
    context.stroke();
    text(title, FIELD.width / 2, y + 78, 46, accent || PALETTE.text, 'center', 800);
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center', 600);
    }
    if (prompt) text(prompt, FIELD.width / 2, y + height - 36, 23, PALETTE.gold, 'center', 700);
  }

  function drawTitle(world, best) {
    drawPanel(
      'SUNSET CIRCUIT',
      [
        'A 3-lap top-down arcade race at golden hour.',
        'Beat Rosa, Kai and Milo to the chequered flag.',
        'Green chevrons are boost pads. Grass is slow. Walls bite.',
        `Best race time: ${formatTime(best)}`,
        '',
      ],
      'PRESS SPACE OR CLICK TO START',
      PALETTE.gold,
    );
  }

  function drawCountdown(number) {
    text(number > 0 ? String(number) : 'GO!', FIELD.width / 2, FIELD.height / 2 - 40, 120, number > 0 ? PALETTE.text : PALETTE.boost, 'center', 800);
  }

  function drawOver(world, position, best) {
    const state = world.state;
    const lines = [
      finalTimeLabel(state.raceTime),
      finalBestLabel(state.bestLap),
      '',
      ...state.lapTimes.map((t, i) => `Lap ${i + 1}   ${formatTime(t)}`),
      '',
      `You finished ${PLACES[position - 1] || position + 'th'} of ${world.state.cars.length}.`,
    ];
    drawPanel(
      position === 1 ? 'YOU WIN!' : 'RACE OVER',
      lines,
      'PRESS R OR SPACE TO RACE AGAIN',
      position === 1 ? PALETTE.gold : PALETTE.text,
    );
  }

  /** Paint one frame: the track, the cars, then the HUD or a panel for the screen. */
  function draw(world, screen, best, position, countdownNumber) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawTrack(world);
    for (const car of world.state.cars) drawCar(car);
    drawParticles(world.state);
    if (screen === SCREEN_TITLE) {
      drawTitle(world, best);
      return;
    }
    drawHud(world, position);
    if (screen === SCREEN_COUNTDOWN) drawCountdown(countdownNumber);
    else if (screen === SCREEN_PAUSED) drawPanel('Paused', ['The sun will wait for you.'], 'PRESS P TO RESUME', PALETTE.text);
    else if (screen === SCREEN_OVER) drawOver(world, position, best);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
