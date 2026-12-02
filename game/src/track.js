// Sunset Ridge itself: the closed spline the cars race on, sampled into a
// centreline the physics, the AI and the renderer all share. Everything here
// is pure geometry — no drawing, no browser — so the shot stager can run a
// whole race headlessly and the game draws exactly what it simulated.
import { FIELD, TRACK_HALF_WIDTH, TRACK_POINTS } from './config.js';
import { mulberry32, range } from './random.js';

/** Centreline samples: 720 points is one every ~5 px, fine enough that the
 *  nearest-point lookup below never jumps a corner. */
export const SAMPLES = 720;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centreline once: points, headings, cumulative lengths. */
function buildCentreline() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const points = [];
  const per = SAMPLES / n;
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < per; k += 1) points.push(catmullRom(p0, p1, p2, p3, k / per));
  }
  const headings = [];
  const cum = [0];
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    headings.push(Math.atan2(b[1] - a[1], b[0] - a[0]));
    cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  cum.pop();
  return { points, headings, cum, total: cum[cum.length - 1] + Math.hypot(points[0][0] - points[points.length - 1][0], points[0][1] - points[points.length - 1][1]) };
}

export const CENTRELINE = buildCentreline();

/** Progress fractions of the three lap gates, in lap order. */
export const GATES = [0.25, 0.5, 0.75];

/**
 * Nearest centreline sample to (x, y), searching a window around `hint`
 * (the last known index) so a car crossing the infield cannot teleport its
 * progress to the far side of the track. Returns { index, dist, progress }.
 */
export function nearestOnTrack(x, y, hint) {
  const pts = CENTRELINE.points;
  const total = CENTRELINE.total;
  const window = 64;
  let best = hint;
  let bestDist = Infinity;
  for (let d = -window; d <= window; d += 1) {
    const i = (hint + d + pts.length) % pts.length;
    const dx = pts[i][0] - x;
    const dy = pts[i][1] - y;
    const dist = dx * dx + dy * dy;
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestDist), progress: (CENTRELINE.cum[best] / total) % 1 };
}

/** Centreline point + heading `ahead` pixels past `progress` (0..1 of a lap). */
export function pointAhead(progress, ahead) {
  const total = CENTRELINE.total;
  let dist = (progress * total + ahead) % total;
  if (dist < 0) dist += total;
  const cum = CENTRELINE.cum;
  let lo = 0;
  let hi = cum.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= dist) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.max(0, lo - 1);
  const segLen = (cum[(i + 1) % cum.length] ?? total) - cum[i] || 1;
  const t = Math.min(1, Math.max(0, (dist - cum[i]) / segLen));
  const a = CENTRELINE.points[i];
  const b = CENTRELINE.points[(i + 1) % CENTRELINE.points.length];
  return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, heading: CENTRELINE.headings[i] };
}

/**
 * How sharply the track turns `ahead` pixels past `progress`: the heading
 * change over the next stretch, in radians. The AI brakes on this, and the
 * kerbs are drawn where it is large.
 */
export function curvatureAhead(progress, ahead, span) {
  const a = pointAhead(progress, ahead).heading;
  const b = pointAhead(progress, ahead + span).heading;
  let diff = b - a;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  return diff;
}

/** Start pose: on the line, facing along the track, cars staggered by grid slot. */
export function gridPose(slot) {
  const start = pointAhead(0, 0);
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const back = 34 + row * 42;
  const side = col === 0 ? -20 : 20;
  const nx = -Math.sin(start.heading);
  const ny = Math.cos(start.heading);
  return {
    x: start.x - Math.cos(start.heading) * back + nx * side,
    y: start.y - Math.sin(start.heading) * back + ny * side,
    heading: start.heading,
  };
}

/** True when (x, y) is off the asphalt: beyond the half-width plus a car half. */
export function isOffTrack(x, y, hint) {
  const near = nearestOnTrack(x, y, hint);
  return { off: near.dist > TRACK_HALF_WIDTH + 8, near };
}

/**
 * Fixed scenery, placed once from a fixed seed so every run draws the same
 * ridge: trees kept clear of the asphalt, a grandstand above the start
 * straight, tyre stacks guarding the hairpin.
 */
export function buildScenery() {
  const random = mulberry32(20261202);
  const trees = [];
  let guard = 0;
  while (trees.length < 46 && guard < 900) {
    guard += 1;
    const x = range(random, 24, FIELD.width - 24);
    const y = range(random, 24, FIELD.height - 24);
    const near = nearestOnTrack(x, y, 0);
    if (near.dist < TRACK_HALF_WIDTH + 34) continue;
    if (y > 600 && x > 240 && x < 1020) continue; // keep the start straight clear
    trees.push({ x, y, r: range(random, 9, 16) });
  }
  return {
    trees,
    stand: { x: 430, y: 640, w: 420, h: 52 },
    tyres: [
      { x: 1092, y: 300 }, { x: 1104, y: 340 }, { x: 1096, y: 380 },
      { x: 1010, y: 176 }, { x: 980, y: 150 },
    ],
  };
}

export const SCENERY = buildScenery();
