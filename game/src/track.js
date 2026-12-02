// The circuit: a closed Catmull-Rom spline through the control points, cut into
// TRACK_SAMPLES evenly spaced samples, each with a position, a heading and a
// curvature. The world asks it where the road is; the renderer asks it how to draw it.
import { TRACK_HALF_WIDTH, TRACK_POINTS, TRACK_SAMPLES } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

export function createTrack() {
  const count = TRACK_POINTS.length;
  const per = Math.floor(TRACK_SAMPLES / count);
  const raw = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = TRACK_POINTS[(i - 1 + count) % count];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[(i + 1) % count];
    const p3 = TRACK_POINTS[(i + 2) % count];
    for (let k = 0; k < per; k += 1) raw.push(catmullRom(p0, p1, p2, p3, k / per));
  }
  // Resample to even spacing so "one sample" always means the same road length.
  const n = raw.length;
  const cum = [0];
  for (let i = 1; i <= n; i += 1) {
    const a = raw[i - 1];
    const b = raw[i % n];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = cum[n];
  const step = total / TRACK_SAMPLES;
  const points = [];
  let seg = 0;
  for (let s = 0; s < TRACK_SAMPLES; s += 1) {
    const target = s * step;
    while (seg < n - 1 && cum[seg + 1] < target) seg += 1;
    const a = raw[seg];
    const b = raw[(seg + 1) % n];
    const span = cum[seg + 1] - cum[seg] || 1;
    const f = (target - cum[seg]) / span;
    points.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
  }
  // Heading and curvature per sample, from its neighbours.
  const samples = points.map((p, i) => {
    const prev = points[(i - 1 + TRACK_SAMPLES) % TRACK_SAMPLES];
    const next = points[(i + 1) % TRACK_SAMPLES];
    const angle = Math.atan2(next.y - prev.y, next.x - prev.x);
    const a2 = Math.atan2(points[(i + 8) % TRACK_SAMPLES].y - p.y, points[(i + 8) % TRACK_SAMPLES].x - p.x);
    const a1 = Math.atan2(p.y - points[(i - 8 + TRACK_SAMPLES) % TRACK_SAMPLES].y, p.x - points[(i - 8 + TRACK_SAMPLES) % TRACK_SAMPLES].x);
    let bend = a2 - a1;
    while (bend > Math.PI) bend -= Math.PI * 2;
    while (bend < -Math.PI) bend += Math.PI * 2;
    return { x: p.x, y: p.y, angle, curve: bend };
  });

  // The start/finish line sits on the top straight, at the sample nearest (640, 150).
  let startIndex = 0;
  let best = Infinity;
  for (let i = 0; i < TRACK_SAMPLES; i += 1) {
    const d = Math.hypot(samples[i].x - 640, samples[i].y - 150);
    if (d < best) {
      best = d;
      startIndex = i;
    }
  }

  /** Distance, in samples, forward from `from` to `to` along the loop. */
  function forward(from, to) {
    return (to - from + TRACK_SAMPLES) % TRACK_SAMPLES;
  }

  /**
   * The sample nearest (x, y), searching a window around `hint` first and the whole
   * loop only when the car is far from where it was (a reset, or the first frame).
   */
  function nearest(x, y, hint) {
    let bestIndex = hint;
    let bestDist = Infinity;
    const scan = (i) => {
      const s = samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestDist) {
        bestDist = d;
        bestIndex = i;
      }
    };
    for (let k = -48; k <= 48; k += 1) scan((hint + k + TRACK_SAMPLES) % TRACK_SAMPLES);
    if (bestDist > TRACK_HALF_WIDTH * TRACK_HALF_WIDTH * 9) {
      for (let i = 0; i < TRACK_SAMPLES; i += 1) scan(i);
    }
    return { index: bestIndex, dist: Math.sqrt(bestDist) };
  }

  /** Progress around the lap as a fraction, 0 at the start line, from a sample index. */
  function progressOf(index) {
    return forward(startIndex, index) / TRACK_SAMPLES;
  }

  /** The point `ahead` samples past `index`, shifted sideways by `lateral` pixels. */
  function pointAhead(index, ahead, lateral) {
    const s = samples[(index + ahead + TRACK_SAMPLES) % TRACK_SAMPLES];
    const nx = Math.cos(s.angle + Math.PI / 2);
    const ny = Math.sin(s.angle + Math.PI / 2);
    return { x: s.x + nx * lateral, y: s.y + ny * lateral, angle: s.angle };
  }

  return {
    samples,
    total,
    startIndex,
    forward,
    nearest,
    progressOf,
    pointAhead,
    sampleAt(i) {
      return samples[(i + TRACK_SAMPLES) % TRACK_SAMPLES];
    },
  };
}
