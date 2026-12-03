/* ==========================================================
   OUTDOOR — The athlete (the Home hero)
   One athlete, drawn in the field's own dots, plays a run of sports: a
   sprint start, a cricket drive, a tennis serve, a football strike and a
   badminton smash, each flowing into the next. Every strike sends a ripple
   through the field. A tap on the athlete moves on to the next sport.

   Brand v2.1 Part 10.6, the dot-matrix silhouette: Stadium Orange dots on
   the field's own 16px grid, shaped by dot size alone (2, 4, 6 or 8px), so
   no dot ever leaves the grid, with the faint glow behind. The body is a 2D
   skeleton of capsules (legs and the bat's second hand by IK), moved by
   hand-set keyframes; each grid dot takes its size from its distance to the
   body. It draws on a canvas in the fixed field, so its dots replace the
   field's. The camera frames each sport's reach. The swings reach further
   than the room beside the words on a phone, so any dot that swings into
   the copy fades out: the words always stay in front. One still frame
   under reduced motion, and nothing runs while the hero is off screen.

   Editing a pose: draw the keys as plain capsules first (the exported
   _debug.figure over a range of frameAt times) — at dot resolution a wrong
   elbow is hard to see and easy to ship.
   ========================================================== */

import { reduceMotion, finePointer, whenRevealed, onFrame } from './motion.js';

const GRID = 16;
const D2R = Math.PI / 180;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);
const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180;
const near = (a, ref) => a + 360 * Math.round((ref - a) / 360);

/* ── The body, in head-heights (one is about 23 cm) ─────────────── */
const SK = { thigh: 1.95, shin: 1.9, spine: 2.5, shoulder: 2.2, neck: 0.66, uarm: 1.42, farm: 1.28, grip: 0.16 };

/* What a hand can hold: capsules [from, to, r0, r1] along the prop. */
const PROPS = {
  bat: [[-0.18, 1.1, 0.1, 0.1], [1.1, 3.95, 0.2, 0.23]],
  racket: [[-0.15, 1.12, 0.085, 0.085], [1.12, 1.4, 0.1, 0.18], [1.62, 2.12, 0.5, 0.5]],
  badminton: [[-0.12, 0.62, 0.09, 0.09], [0.62, 2.0, 0.045, 0.045], [2.08, 2.38, 0.35, 0.35]],
};

/* A pose is 15 numbers: pelvis x, y · spine lean · head tilt · arm 1
   shoulder, elbow · arm 2 shoulder, elbow · foot 1 x, y, toe · foot 2 x, y,
   toe · prop angle. Angles in degrees; a shoulder counts from straight down
   (90 = forward, 180 = up), an elbow + to fold forward. */
const N = 15;
const SHORT = [2, 3, 4, 6, 14];   // the angles a transition turns the short way

/* Two-bone IK. side +1 bends to the clockwise side of root→target. Returns
   the middle joint and the (reachable) end. */
function ik(rx, ry, tx, ty, a, b, side) {
  const dx = tx - rx, dy = ty - ry, d = Math.hypot(dx, dy) || 1e-6;
  const dc = clamp(d, Math.abs(a - b) + 1e-4, a + b - 1e-4);
  const ux = dx / d, uy = dy / d;
  const along = (a * a - b * b + dc * dc) / (2 * dc);
  const h = Math.sqrt(Math.max(0, a * a - along * along));
  return [rx + ux * along + side * uy * h, ry + uy * along - side * ux * h, rx + ux * dc, ry + uy * dc];
}
function shoulderOf(px, py, sp) { const a = (90 - sp) * D2R; return [px + Math.cos(a) * SK.shoulder, py + Math.sin(a) * SK.shoulder]; }
function armAngles(S, tx, ty, side) {
  const [ex, ey, wx, wy] = ik(S[0], S[1], tx, ty, SK.uarm, SK.farm + SK.grip, side);
  const up = Math.atan2(ey - S[1], ex - S[0]) / D2R;
  return [up + 90, wrap180(Math.atan2(wy - ey, wx - ex) / D2R - up)];
}
function armFK(p, i, S) {
  const up = (p[i] - 90) * D2R, fo = up + p[i + 1] * D2R;
  const ex = S[0] + Math.cos(up) * SK.uarm, ey = S[1] + Math.sin(up) * SK.uarm;
  const wx = ex + Math.cos(fo) * SK.farm, wy = ey + Math.sin(fo) * SK.farm;
  return { ex, ey, wx, wy, fo, gx: wx + Math.cos(fo) * SK.grip, gy: wy + Math.sin(fo) * SK.grip };
}

/* ── Primitives: tapered capsules [ax, ay, bx, by, ra, rb, weight] ── */
function cap(out, ax, ay, bx, by, ra, rb, w = 1) { out.push(ax, ay, bx, by, ra, rb, w); }

function leg(out, hx, hy, ax, ay, toe) {
  const [kx, ky, ex, ey] = ik(hx, hy, ax, ay, SK.thigh, SK.shin, -1);
  // Limbs run about a quarter thicker than life: at one dot per 16px a true-to-life shin is a dotted line.
  cap(out, hx, hy, kx, ky, 0.42, 0.3);
  cap(out, kx, ky, ex, ey, 0.28, 0.17);
  const t = toe * D2R, c = Math.cos(t), s = Math.sin(t);
  cap(out, ex - 0.1 * c + 0.13 * s, ey - 0.1 * s - 0.13 * c, ex + 0.64 * c + 0.15 * s, ey + 0.64 * s - 0.15 * c, 0.16, 0.12);
  return ey;
}
function arm(out, S, a) {
  cap(out, S[0], S[1], a.ex, a.ey, 0.25, 0.2);
  cap(out, a.ex, a.ey, a.wx, a.wy, 0.19, 0.15);
  cap(out, a.wx, a.wy, a.gx + Math.cos(a.fo) * 0.12, a.gy + Math.sin(a.fo) * 0.12, 0.155, 0.13);
}

/* The figure for pose p holding props [{ kind, arm, two, ang, k }]. */
function figure(p, props, out) {
  const px = p[0], py = p[1];
  const sa = (90 - p[2]) * D2R, ux = Math.cos(sa), uy = Math.sin(sa);
  const S = [px + ux * SK.shoulder, py + uy * SK.shoulder];
  const nx = px + ux * SK.spine, ny = py + uy * SK.spine;
  const ha = sa - p[3] * D2R;
  const foot1 = leg(out, px, py, p[8], p[9], p[10]);
  const foot2 = leg(out, px, py, p[11], p[12], p[13]);
  cap(out, px, py, px + ux * 1.2, py + uy * 1.2, 0.52, 0.58);
  cap(out, px + ux * 1.2, py + uy * 1.2, px + ux * 2.12, py + uy * 2.12, 0.58, 0.54);
  cap(out, px + ux * 2.12, py + uy * 2.12, nx, ny, 0.5, 0.34);
  const hx = nx + Math.cos(ha) * SK.neck, hy = ny + Math.sin(ha) * SK.neck;
  cap(out, nx, ny, hx, hy, 0.2, 0.2);
  cap(out, hx, hy, hx, hy, 0.47, 0.47);
  const arms = [armFK(p, 4, S), armFK(p, 6, S)];
  for (const pr of props) {
    if (pr.k <= 0.002) continue;
    const g = arms[pr.arm];
    if (pr.two) {
      // The second hand rides the handle, just below the first.
      const tx = g.gx + Math.cos(pr.ang * D2R) * 0.34, ty = g.gy + Math.sin(pr.ang * D2R) * 0.34;
      const [s2, e2] = armAngles(S, tx, ty, 1);
      const q = Float64Array.from(p);
      q[6] = p[6] + wrap180(s2 - p[6]) * pr.k;
      q[7] = p[7] + (e2 - p[7]) * pr.k;
      arms[1] = armFK(q, 6, S);
    }
    const c = Math.cos(pr.ang * D2R), s = Math.sin(pr.ang * D2R), sc = 0.55 + 0.45 * pr.k;
    for (const [a, b, r0, r1] of PROPS[pr.kind]) cap(out, g.gx + c * a, g.gy + s * a, g.gx + c * b, g.gy + s * b, r0 * sc, r1 * sc, pr.k);
  }
  arm(out, S, arms[0]);
  arm(out, S, arms[1]);
  return { arms, lift: Math.min(foot1, foot2) - 0.25 };
}

/* ── Interpolation: monotone cubic through the keys ────────────── */
function slope(ts, vs, i) {
  if (i === 0 || i === ts.length - 1) return 0;
  const d0 = (vs[i] - vs[i - 1]) / (ts[i] - ts[i - 1]), d1 = (vs[i + 1] - vs[i]) / (ts[i + 1] - ts[i]);
  return d0 * d1 <= 0 ? 0 : (2 * d0 * d1) / (d0 + d1);
}
function hermite(ts, vs, t) {
  const n = ts.length;
  if (t <= ts[0]) return vs[0];
  if (t >= ts[n - 1]) return vs[n - 1];
  let i = 0;
  while (t > ts[i + 1]) i++;
  const h = ts[i + 1] - ts[i], u = (t - ts[i]) / h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * vs[i] + (u3 - 2 * u2 + u) * h * slope(ts, vs, i)
    + (-2 * u3 + 3 * u2) * vs[i + 1] + (u3 - u2) * h * slope(ts, vs, i + 1);
}
function mix(a, b, k, short) {
  const out = new Float64Array(N);
  for (let c = 0; c < N; c++) out[c] = a[c] + (short && SHORT.includes(c) ? wrap180(b[c] - a[c]) : b[c] - a[c]) * k;
  return out;
}

/* ── The acts ──────────────────────────────────────────────────────
   Authored facing right (+x is where the ball goes) and drawn mirrored, so
   the athlete faces the headline. The ground is y = 0; an ankle on it sits
   at 0.25. Arms are [shoulder, elbow] or { h: [x, y], s } to put the hand
   there; A2: 'two' puts the second hand on the bat. F: [ankle x, y, toe]. */

/* The steady run after the sprint start: each foot loops this path. */
const RUN = [ // phase, x from the pelvis, height, toe: down at 0, off the ground at 0.25
  [0, 0.55, 0.25, 8], [0.12, -0.05, 0.25, 0], [0.25, -1.35, 0.4, -35], [0.38, -1.6, 1.3, -60],
  [0.52, -0.75, 2.55, -75], [0.68, 0.55, 2.25, -40], [0.82, 1.25, 1.15, -5], [0.93, 0.95, 0.45, 5],
];
const RUN_FROM = 1.08, RUN_PERIOD = 0.8;
function runFoot(ph) {
  ph -= Math.floor(ph);
  const n = RUN.length;
  let i = n - 1;
  for (let k = 0; k < n; k++) if (RUN[k][0] <= ph) i = k;
  const a = RUN[i], b = RUN[(i + 1) % n], p0 = RUN[(i + n - 1) % n], p3 = RUN[(i + 2) % n];
  const u = (ph - a[0]) / ((i === n - 1 ? 1 : b[0]) - a[0]);
  const cr = (v0, v1, v2, v3) => 0.5 * (2 * v1 + (v2 - v0) * u + (2 * v0 - 5 * v1 + 4 * v2 - v3) * u * u + (3 * v1 - v0 - 3 * v2 + v3) * u * u * u);
  return [cr(p0[1], a[1], b[1], p3[1]), Math.max(0.25, cr(p0[2], a[2], b[2], p3[2])), cr(p0[3], a[3], b[3], p3[3])];
}
function run(t) {
  // Foot 2 touches down at RUN_FROM, so foot 1 is half a cycle on.
  const ph = (t - RUN_FROM) / RUN_PERIOD + 0.5;
  const c = Math.cos((ph - 0.08) * TAU), low = Math.cos((ph - 0.12) * 2 * TAU);
  const p = new Float64Array(N);
  p[0] = 1.0; p[1] = 3.86 - 0.1 * low; p[2] = 18 + 2 * low; p[3] = 4;
  // Each arm swings against its leg: back as the foot lands, forward to the chin as it lifts.
  p[4] = 5 - 55 * c; p[5] = 77 - 18 * c;
  p[6] = 5 + 55 * c; p[7] = 77 + 18 * c;
  const f1 = runFoot(ph), f2 = runFoot(ph + 0.5);
  p[8] = p[0] + f1[0]; p[9] = f1[1]; p[10] = f1[2];
  p[11] = p[0] + f2[0]; p[12] = f2[1]; p[13] = f2[2];
  return p;
}

const SET = { P: [-0.1, 3.35], sp: 97, hd: 25, A1: [0, 0], A2: [-4, 0], F1: [0.55, 0.32, -35], F2: [-1.25, 0.3, -40] };
const SPRINT = {
  name: 'sprint', label: 'Athletics', dur: 2.95,
  keys: [
    { t: 0, ...SET },
    { t: 0.45, ...SET },
    { t: 0.78, P: [0.55, 3.5], sp: 50, hd: 10, A1: [55, 85], A2: [-75, 60], F1: [-1.15, 0.5, -45], F2: [1.5, 1.05, -25] },
    { t: 1.08, P: [1.0, 3.85], sp: 24, hd: 6, A1: [55, 90], A2: [-50, 60], F1: [0.1, 2.4, -72], F2: [1.55, 0.25, 8] },
  ],
  proc: run, procFrom: 1.0, procBlend: 0.3,
  hit: { t: 0.45, at: [0.55, 0.3] },
};

const CRICKET = {
  name: 'cricket', label: 'Cricket', dur: 2.6,
  prop: { kind: 'bat', arm: 0, two: true },
  keys: [
    { t: 0, P: [-0.1, 3.72], sp: 16, hd: 24, A1: { h: [0.15, 3.85] }, A2: 'two', F1: [0.8, 0.25, 6], F2: [-0.8, 0.25, -4], pr: 247 },
    { t: 0.3, P: [-0.1, 3.72], sp: 16, hd: 24, A1: { h: [0.15, 3.85] }, A2: 'two', F1: [0.8, 0.25, 6], F2: [-0.8, 0.25, -4], pr: 247 },
    { t: 0.72, P: [-0.2, 3.74], sp: 12, hd: 26, A1: { h: [-0.8, 4.6] }, A2: 'two', F1: [0.8, 0.25, 6], F2: [-0.88, 0.25, -4], pr: 112 },
    { t: 1.1, P: [0.4, 3.5], sp: 22, hd: 30, A1: { h: [-0.55, 4.75] }, A2: 'two', F1: [2.05, 0.25, 10], F2: [-0.9, 0.25, -14], pr: 118 },
    { t: 1.3, P: [0.52, 3.46], sp: 24, hd: 33, A1: { h: [0.75, 4.45] }, A2: 'two', F1: [2.05, 0.25, 10], F2: [-0.9, 0.25, -25], pr: 196 },
    { t: 1.42, P: [0.55, 3.45], sp: 24, hd: 34, A1: { h: [1.9, 4.05] }, A2: 'two', F1: [2.05, 0.25, 10], F2: [-0.9, 0.25, -30], pr: 268 },
    { t: 1.62, P: [0.6, 3.5], sp: 22, hd: 30, A1: { h: [2.4, 4.9] }, A2: 'two', F1: [2.05, 0.25, 10], F2: [-0.9, 0.25, -34], pr: 345 },
    { t: 1.95, P: [0.6, 3.55], sp: 16, hd: 26, A1: { h: [1.1, 6.2] }, A2: 'two', F1: [2.05, 0.25, 10], F2: [-0.85, 0.3, -42], pr: 500 },
    { t: 2.6, P: [0.6, 3.55], sp: 16, hd: 26, A1: { h: [1.1, 6.2] }, A2: 'two', F1: [2.05, 0.25, 10], F2: [-0.85, 0.3, -42], pr: 500 },
  ],
  hit: { t: 1.42, along: 2.75, off: [0.32, 0] },
  ball: { r: 0.27, segs: (H) => [
    [0.78, 1.28, 11.5, 6.8, 7.55, 4.4, 3.6, 0.27],
    [1.28, 1.42, 3.6, 0.27, 2.9, 1.0, H[0], H[1]],
    [1.42, 1.9, H[0], H[1], 6, 6.2, 12.5, 8.5],
  ] },
};

const FOOTBALL = {
  name: 'football', label: 'Football', dur: 2.0,
  keys: [
    { t: 0, P: [-1.9, 3.9], sp: 12, hd: 8, A1: [-45, 60], A2: [55, 85], F1: [-3.05, 1.0, -45], F2: [-1.4, 0.25, 6] },
    { t: 0.3, P: [-1.05, 3.95], sp: 10, hd: 12, A1: [40, 70], A2: [-40, 70], F1: [-0.6, 1.4, -30], F2: [-1.4, 0.25, -30] },
    { t: 0.55, P: [-0.35, 3.72], sp: 2, hd: 18, A1: [75, 15], A2: [-55, 30], F1: [0.35, 0.25, 0], F2: [-1.85, 2.45, -70] },
    { t: 0.72, P: [-0.05, 3.72], sp: -4, hd: 22, A1: [100, 10], A2: [-75, 20], F1: [0.35, 0.25, 0], F2: [0.55, 0.62, -28] },
    { t: 0.98, P: [0.3, 3.85], sp: -14, hd: 15, A1: [110, 5], A2: [-85, 10], F1: [0.42, 0.28, -30], F2: [3.56, 2.33, 15] },
    { t: 1.35, P: [1.35, 3.8], sp: 10, hd: 10, A1: [20, 40], A2: [-20, 40], F1: [0.4, 0.6, -40], F2: [2.0, 0.25, 0] },
    { t: 2.0, P: [1.2, 3.95], sp: 6, hd: 8, A1: [8, 20], A2: [-6, 20], F1: [0.6, 0.25, 0], F2: [1.85, 0.25, 0] },
  ],
  hit: { t: 0.72, at: [1.15, 0.5] },
  ball: { r: 0.48, fade: [0, 0.3], segs: () => [
    [0, 0.72, 1.15, 0.5, 1.15, 0.5, 1.15, 0.5],
    [0.72, 1.12, 1.15, 0.5, 6, 4.8, 12.5, 6.0],
  ] },
};

const TENNIS = {
  name: 'tennis', label: 'Tennis', dur: 2.5,
  prop: { kind: 'racket', arm: 1 },
  keys: [
    { t: 0, P: [-0.35, 3.95], sp: 4, hd: 10, A1: { h: [0.75, 4.25] }, A2: { h: [0.55, 4.0] }, F1: [0.35, 0.25, 20], F2: [-1.0, 0.25, -8], pr: 25 },
    { t: 0.3, P: [-0.35, 3.95], sp: 4, hd: 10, A1: { h: [0.75, 4.25] }, A2: { h: [0.55, 4.0] }, F1: [0.35, 0.25, 20], F2: [-1.0, 0.25, -8], pr: 25 },
    { t: 0.6, P: [-0.42, 3.9], sp: -2, hd: 6, A1: { h: [0.6, 3.5] }, A2: [-25, 5], F1: [0.35, 0.25, 20], F2: [-1.0, 0.25, -8], pr: -100 },
    { t: 0.85, P: [-0.5, 3.72], sp: -8, hd: -4, A1: [110, 0], A2: [-60, -20], F1: [0.35, 0.25, 18], F2: [-0.75, 0.25, -10], pr: -150 },
    { t: 1.1, P: [-0.58, 3.48], sp: -14, hd: -12, A1: [168, 0], A2: [-95, -85], F1: [0.35, 0.25, 12], F2: [-0.55, 0.25, -18], pr: -250 },
    { t: 1.3, P: [-0.6, 3.38], sp: -16, hd: -12, A1: [165, 8], A2: [-100, -95], F1: [0.35, 0.25, 10], F2: [-0.5, 0.25, -20], pr: -255 },
    { t: 1.45, P: [-0.3, 3.85], sp: -20, hd: -14, A1: [120, 40], A2: [-190, -178], F1: [0.35, 0.25, -20], F2: [-0.4, 0.3, -35], pr: -95 },
    { t: 1.6, P: [0.05, 4.65], sp: 0, hd: -20, A1: [35, 115], A2: [-184, 3], F1: [0.45, 0.85, -50], F2: [-0.25, 1.15, -60], pr: -282 },
    { t: 1.95, P: [0.85, 3.82], sp: 26, hd: 16, A1: [-25, 60], A2: [-335, 25], F1: [1.45, 0.25, 0], F2: [-0.6, 1.45, -50], pr: -480 },
    { t: 2.5, P: [1.1, 3.9], sp: 10, hd: 8, A1: [30, 80], A2: [-320, 70], F1: [1.45, 0.25, 0], F2: [0.4, 0.25, 0], pr: -300 },
  ],
  hit: { t: 1.6, along: 1.87, off: [0.32, -0.05] },
  ball: { r: 0.25, hand: { arm: 0, until: 1.0 }, segs: (H, R) => [
    [1.0, 1.48, R[0], R[1], H[0] + 0.05, H[1] + 0.6, H[0] + 0.05, H[1] + 0.6],
    [1.48, 1.6, H[0] + 0.05, H[1] + 0.6, H[0] + 0.05, H[1] + 0.6, H[0], H[1]],
    [1.6, 1.95, H[0], H[1], H[0] + 5, H[1] - 2, 12.5, 2.2],
  ] },
};

const BADMINTON = {
  name: 'badminton', label: 'Badminton', dur: 2.0,
  prop: { kind: 'badminton', arm: 1 },
  keys: [
    { t: 0, P: [-0.2, 3.7], sp: 18, hd: 0, A1: [55, 70], A2: [70, 62], F1: [0.75, 0.25, 10], F2: [-1.0, 0.25, 0], pr: 55 },
    { t: 0.4, P: [-0.45, 3.35], sp: -5, hd: -20, A1: [160, 10], A2: [260, -85], F1: [0.45, 0.25, 0], F2: [-1.25, 0.25, 0], pr: 120 },
    { t: 0.62, P: [-0.25, 4.1], sp: -12, hd: -18, A1: [140, 30], A2: [175, -175], F1: [0.25, 0.3, -40], F2: [-0.75, 0.6, -50], pr: 270 },
    { t: 0.84, P: [0.1, 5.3], sp: 8, hd: -10, A1: [40, 110], A2: [155, 0], F1: [-1.0, 2.7, -60], F2: [1.0, 2.2, -20], pr: 50 },
    { t: 1.08, P: [0.75, 3.55], sp: 30, hd: 15, A1: [-30, 40], A2: [35, 20], F1: [0.0, 0.5, -45], F2: [1.45, 0.25, 0], pr: -60 },
    { t: 1.6, P: [0.6, 3.75], sp: 14, hd: 6, A1: [50, 70], A2: [70, 62], F1: [-0.3, 0.25, 0], F2: [1.4, 0.25, 0], pr: 55 },
    { t: 2.0, P: [0.6, 3.75], sp: 14, hd: 6, A1: [50, 70], A2: [70, 62], F1: [-0.3, 0.25, 0], F2: [1.4, 0.25, 0], pr: 55 },
  ],
  hit: { t: 0.84, along: 2.23, off: [0.28, -0.05] },
  ball: { r: 0.22, fade: [0.15, 0.3], segs: (H) => [
    [0.15, 0.84, 12.5, 12.2, 7, 13.4, H[0], H[1]],
    [0.84, 1.04, H[0], H[1], 6, 6, 11.5, 0.4],
  ] },
};

/* Tennis and badminton never play back to back: their overhead swings look
   alike, so football comes between them (founder, 2026-12-04). Cricket stays
   second: still() picks its follow-through by time. */
const SEQ = [SPRINT, CRICKET, TENNIS, FOOTBALL, BADMINTON];
const TRANS = 1.05;

/* Turn each act's keys into columns of numbers, and work out where its
   ball meets the bat, racket or boot. */
function keyPose(act, k, prev) {
  const p = new Float64Array(N);
  p[0] = k.P[0]; p[1] = k.P[1]; p[2] = k.sp; p[3] = k.hd || 0;
  p[14] = k.pr ?? (prev ? prev[14] : 0);
  const S = shoulderOf(k.P[0], k.P[1], k.sp);
  const setArm = (spec, i) => {
    let v;
    if (spec === 'two') {
      const g = armFK(p, 4, S), a = p[14] * D2R;
      v = armAngles(S, g.gx + Math.cos(a) * 0.34, g.gy + Math.sin(a) * 0.34, 1);
    } else v = Array.isArray(spec) ? spec : armAngles(S, spec.h[0], spec.h[1], spec.s || 1);
    p[i] = prev && !Array.isArray(spec) ? near(v[0], prev[i]) : v[0];
    p[i + 1] = v[1];
  };
  setArm(k.A1, 4);
  setArm(k.A2, 6);
  p[8] = k.F1[0]; p[9] = k.F1[1]; p[10] = k.F1[2] || 0;
  p[11] = k.F2[0]; p[12] = k.F2[1]; p[13] = k.F2[2] || 0;
  return p;
}
function propsOf(act, k, ang) { return act.prop ? [{ ...act.prop, ang, k }] : []; }
function actPose(act, t) {
  let p = new Float64Array(N);
  for (let c = 0; c < N; c++) p[c] = hermite(act.ts, act.cols[c], t);
  if (act.proc && t > act.procFrom) p = mix(p, act.proc(t), smooth(act.procFrom, act.procFrom + act.procBlend, t), false);
  return p;
}
for (const act of SEQ) {
  let prev = null;
  const poses = act.keys.map((k) => (prev = keyPose(act, k, prev)));
  act.ts = act.keys.map((k) => k.t);
  act.cols = Array.from({ length: N }, (_, c) => poses.map((p) => p[c]));
  act.first = actPose(act, 0);
  act.last = actPose(act, act.dur);
  if (act.hit?.along != null) {
    const p = actPose(act, act.hit.t);
    const { arms } = figure(p, propsOf(act, 1, p[14]), []);
    const g = arms[act.prop.arm], a = p[14] * D2R;
    act.hit.at = [g.gx + Math.cos(a) * act.hit.along + act.hit.off[0], g.gy + Math.sin(a) * act.hit.along + act.hit.off[1]];
  }
  if (act.ball) {
    let R = null;
    if (act.ball.hand) {
      const p = actPose(act, act.ball.hand.until);
      const g = figure(p, propsOf(act, 1, p[14]), []).arms[act.ball.hand.arm];
      R = [g.gx, g.gy];
    }
    act.ball.path = act.ball.segs(act.hit.at, R);
  }
  // How high the act reaches (body and kit, not the ball), and where the body
  // alone sits across on average (a sprinter leans far forward, a server
  // stands back): the camera frames to both.
  let top = 0, mid = 0, n = 0;
  for (let t = 0; t <= act.dur; t += 0.04) {
    const p = actPose(act, t), out = [], bare = [];
    figure(p, propsOf(act, 1, p[14]), out);
    for (let o = 0; o < out.length; o += 7) top = Math.max(top, out[o + 1] + out[o + 4], out[o + 3] + out[o + 5]);
    figure(p, [], bare);
    let lo = Infinity, hi = -Infinity;
    for (let o = 0; o < bare.length; o += 7) {
      lo = Math.min(lo, bare[o] - bare[o + 4], bare[o + 2] - bare[o + 5]);
      hi = Math.max(hi, bare[o] + bare[o + 4], bare[o + 2] + bare[o + 5]);
    }
    mid += (lo + hi) / 2; n++;
  }
  act.reach = top;
  act.mid = mid / n;
}
const LOOP = SEQ.reduce((s, a) => s + a.dur + TRANS, 0);

function ballAt(act, t, arms) {
  const b = act.ball;
  if (!b) return null;
  if (b.hand && t <= b.hand.until) { const g = arms[b.hand.arm]; return [g.gx, g.gy, 1]; }
  for (const [t0, t1, x0, y0, cx, cy, x1, y1] of b.path) {
    if (t < t0 || t > t1) continue;
    const u = (t - t0) / (t1 - t0), v = 1 - u;
    const w = b.fade ? smooth(b.fade[0], b.fade[1], t) : 1;
    return [v * v * x0 + 2 * u * v * cx + u * u * x1, v * v * y0 + 2 * u * v * cy + u * u * y1, w];
  }
  return null;
}

/* Everything at time T (seconds into the loop): the shapes in body units
   (the body's first, nBody of them, then the ball's), the pose, the act and
   its clock, and what the camera frames (reach up, mid across). `from`
   overrides the pose a transition starts from (a tap mid-act). */
export function frameAt(T, from = null) {
  let t = ((T % LOOP) + LOOP) % LOOP;
  const prims = [];
  for (let i = 0; i < SEQ.length; i++) {
    const act = SEQ[i];
    if (t < act.dur) {
      const pose = actPose(act, Math.max(0, t));
      const fig = figure(pose, propsOf(act, 1, pose[14]), prims);
      const nBody = prims.length / 7;
      const ball = ballAt(act, t, fig.arms);
      if (ball) {
        const r = act.ball.r;
        cap(prims, ball[0], ball[1], ball[0], ball[1], r, r, ball[2]);
        // A short comet behind a moving ball.
        for (let k = 1; k <= 5; k++) {
          const q = ballAt(act, t - k * 0.03, fig.arms);
          if (!q || Math.hypot(q[0] - ball[0], q[1] - ball[1]) < 0.25 * k) break;
          const f = 1 - k / 6;
          cap(prims, q[0], q[1], q[0], q[1], r * (0.55 + 0.4 * f), r * (0.55 + 0.4 * f), ball[2] * f * 0.85);
        }
      }
      return { prims, nBody, pose, act: i, t, lift: fig.lift, ball, reach: act.reach, mid: act.mid };
    }
    t -= act.dur;
    if (t < TRANS) {
      const next = SEQ[(i + 1) % SEQ.length];
      const u = t / TRANS, start = from && from.act === i ? from : null;
      const a = start ? start.pose : act.last;
      const pose = mix(a, next.first, easeInOut(u), true);
      const props = [...propsOf(act, 1 - smooth(0, 0.55, u), a[14]), ...propsOf(next, smooth(0.45, 1, u), next.first[14])];
      const fig = figure(pose, props, prims);
      const e = easeInOut(u);
      const reach = act.reach + (next.reach - act.reach) * e, mid = act.mid + (next.mid - act.mid) * e;
      return { prims, nBody: prims.length / 7, pose, act: i, t: act.dur + t, trans: true, lift: fig.lift, ball: null, reach, mid };
    }
    t -= TRANS;
  }
  return frameAt(0);
}
export const _debug = { SEQ, LOOP, TRANS, actPose, figure, propsOf };

/* ── Drawing ─────────────────────────────────────────────────────── */
/* Distance to the body's edge (px, negative inside) → dot size: 4 in the
   core (8px dots), 2 on the edge (4px), 1 at the fringe (2px), 0 outside.
   Fractions are snapped toward whole tiers so the dots sit at the brand's
   four sizes and only morph as an edge passes. */
function level(d) {
  if (d >= 12) return 0;
  if (d >= 6) return (12 - d) / 6;
  if (d >= 0) return 1 + (6 - d) / 6;
  if (d >= -12) return 2 - d / 6;
  return 4;
}

/* The camera never frames less than this many units above the floor, so a
   sport played on the ground is at most ~1.3× the size of an overhead one
   (~1.45× on phones, where every dot of height counts). */
const SPAN_MIN = 9.9, SPAN_MIN_PHONE = 8.8;
/* Around the copy: clear for PAD px, then dots shrink in over FEATHER px. */
const PAD = 6, FEATHER = 28;

export function athlete(stage, opts = {}) {
  const host = opts.host || document.querySelector('.field');
  const hero = stage.closest('section') || stage.parentElement;
  // What the dots keep clear of: each block of the copy, and a title line by line.
  const copy = [...(hero.querySelector('[data-athlete-clear]')?.children || [])]
    .flatMap((el) => { const lines = el.querySelectorAll('.ln'); return lines.length ? [...lines] : [el]; });
  if (!host) return null;
  const doc = document.documentElement;
  const cv = document.createElement('canvas');
  cv.className = 'athlete-canvas';
  cv.setAttribute('aria-hidden', 'true');
  host.append(cv);
  const ctx = cv.getContext('2d');

  let W = 0, H = 0, DPR = 1, dark = true, bg = '#0A0A0A';
  let T = -0.5, clock = 0, last = 0, raf = 0;
  let started = false, onScreen = true, from = null, scan = 0;
  const ripples = [];   // { x, y (px from the stage's corner), t0 (clock) }
  let px = null, py = null;
  let map = null, glow = null, ax = 0.62, pan = 0;

  function size() {
    const r = host.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    DPR = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * DPR);
    cv.height = Math.round(H * DPR);
    ax = parseFloat(getComputedStyle(stage).getPropertyValue('--ax')) || 0.62;
    theme();
  }
  function theme() {
    dark = doc.dataset.theme !== 'light';
    bg = getComputedStyle(doc).getPropertyValue('--background').trim() || (dark ? '#0A0A0A' : '#F5F3E8');
  }

  /* Body units → screen px, mirrored so the athlete faces the headline. The
     camera frames the act's reach, pulling back for the overhead shots, and
     stands the body's middle on the stage's floor --ax of the way across
     (home.css, where .stage-tag reads it too), give or take the pan. */
  function mapping(f) {
    const r = stage.getBoundingClientRect();
    const tight = r.width < 600;
    const s = r.height / Math.max(tight ? SPAN_MIN_PHONE : SPAN_MIN, f.reach + 0.55);
    return { s, ox: r.left + r.width * ax + f.mid * s + pan, gy: r.bottom - s * 0.45, left: r.left, top: r.top, tight };
  }
  /* The pan: on a phone the body itself can step off the right edge (the
     run-up to the football starts 1.9 units back). Then the view slides
     with it and eases back; a swinging limb or the kit may still leave. */
  function follow(f, dt) {
    const m = mapping(f), p = f.pose;
    const back = Math.min(p[0], p[8], p[11], shoulderOf(p[0], p[1], p[2])[0]) - 0.6;
    const want = Math.min(0, W - 10 - (m.ox - pan - back * m.s));
    pan += (want - pan) * (dt ? 1 - Math.exp(-dt * 5) : 1);
  }
  const X = (x) => map.ox - x * map.s;
  const Y = (y) => map.gy - y * map.s;

  function draw(f, dt = 0) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!f) { glow = null; return; }
    map = mapping(f);
    const hr = hero.getBoundingClientRect();
    if (hr.bottom < 0 || hr.top > H) return;
    const base = new Map(), body = new Map(), taken = new Set(), under = [];
    const put = (m, x, y, r, a) => {
      const key = Math.round(r * 4) * 1000 + Math.round(a * 50);
      let b = m.get(key);
      if (!b) m.set(key, (b = { r: Math.round(r * 4) / 4, a: Math.round(a * 50) / 50, pts: [] }));
      b.pts.push(x, y);
    };

    // Shapes to screen px, with the box around everything and around the body alone.
    const P = f.prims, n = P.length / 7, sp = new Float64Array(P.length);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    let bx0 = 0, by0 = 0, bx1 = 0, by1 = 0;
    const fadeL = map.tight ? -10 : map.left - 30, fadeR = map.tight ? 50 : map.left + 110;
    for (let i = 0; i < n; i++) {
      const o = i * 7;
      sp[o] = X(P[o]); sp[o + 1] = Y(P[o + 1]); sp[o + 2] = X(P[o + 2]); sp[o + 3] = Y(P[o + 3]);
      sp[o + 4] = P[o + 4] * map.s; sp[o + 5] = P[o + 5] * map.s; sp[o + 6] = P[o + 6];
      if (i >= f.nBody) sp[o + 6] *= smooth(fadeL, fadeR, sp[o]);   // the ball fades before the headline
      const pad = Math.max(sp[o + 4], sp[o + 5]) + 14;
      x0 = Math.min(x0, sp[o] - pad, sp[o + 2] - pad); x1 = Math.max(x1, sp[o] + pad, sp[o + 2] + pad);
      y0 = Math.min(y0, sp[o + 1] - pad, sp[o + 3] - pad); y1 = Math.max(y1, sp[o + 1] + pad, sp[o + 3] + pad);
      if (i === f.nBody - 1) { bx0 = x0; by0 = y0; bx1 = x1; by1 = y1; }
    }

    // The copy's boxes, which the athlete's dots fade out in front of.
    const keep = [];
    for (const el of copy) {
      const b = el.getBoundingClientRect();
      if (b.width && b.height) keep.push(b.left - PAD, b.top - PAD, b.right + PAD, b.bottom + PAD);
    }
    const cover = (cx, cy) => {
      let m = 0;
      for (let k = 0; k < keep.length; k += 4) {
        const dx = Math.max(keep[k] - cx, 0, cx - keep[k + 2]), dy = Math.max(keep[k + 1] - cy, 0, cy - keep[k + 3]);
        if (dx < FEATHER && dy < FEATHER) m = Math.max(m, 1 - Math.hypot(dx, dy) / FEATHER);
      }
      return m;
    };

    // The athlete: which grid dots it takes, and how big each one is.
    const scanY = scan < 1 ? y1 - scan * (y1 - y0 + 80) : -Infinity;
    const ca = Math.max(0, Math.floor(x0 / GRID)), cb = Math.min(Math.ceil(W / GRID), Math.ceil(x1 / GRID));
    const ra = Math.max(0, Math.floor(y0 / GRID)), rb = Math.min(Math.ceil(H / GRID), Math.ceil(y1 / GRID));
    for (let r = ra; r < rb; r++) {
      const cy = r * GRID + GRID / 2;
      if (cy < scanY) continue;
      for (let c = ca; c < cb; c++) {
        const cx = c * GRID + GRID / 2;
        let lam = 0;
        for (let i = 0; i < n; i++) {
          const o = i * 7, ax = sp[o], ay = sp[o + 1], bx = sp[o + 2], by = sp[o + 3];
          const ra0 = sp[o + 4], rb0 = sp[o + 5], pad = Math.max(ra0, rb0) + 13;
          if (cx < Math.min(ax, bx) - pad || cx > Math.max(ax, bx) + pad || cy < Math.min(ay, by) - pad || cy > Math.max(ay, by) + pad) continue;
          const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
          let h = l2 > 1e-6 ? ((cx - ax) * dx + (cy - ay) * dy) / l2 : 0;
          h = h < 0 ? 0 : h > 1 ? 1 : h;
          const d = Math.hypot(cx - ax - dx * h, cy - ay - dy * h) - (ra0 + (rb0 - ra0) * h);
          const l = level(d) - (1 - sp[o + 6]) * 4;
          if (l > lam) lam = l;
        }
        if (scan < 1 && cy - scanY < 28) lam += 0.9 * (1 - (cy - scanY) / 28);
        if (lam < 0.72) continue;
        if (keep.length) { lam -= 4 * cover(cx, cy); if (lam < 0.72) continue; }
        const fl = Math.floor(lam), lv = Math.min(4, fl + smooth(0.72, 1, lam - fl));
        put(body, cx, cy, lv, 0.42 + 0.108 * lv);
        taken.add(r * 4096 + c);
        under.push(cx, cy);
      }
    }

    // The field around it: ripples, the pointer and a pool of light at the feet.
    const live = ripples.filter((q) => clock - q.t0 < 1.6);
    ripples.length = 0; ripples.push(...live);
    const rp = live.map((q) => ({ x: map.left + q.x, y: map.top + q.y, R: (clock - q.t0) * 760, A: (1 - (clock - q.t0) / 1.6) ** 1.6 }));
    const lens = px != null && finePointer.matches;
    const shX = X(f.pose[0]), shY = Y(0.05), shRx = 2.3 * map.s, shRy = 0.5 * map.s + 10;
    const shA = 0.32 * clamp(1 - f.lift / 2.4, 0.3, 1) * scan;
    const top = Math.max(0, hr.top), bot = Math.min(H, hr.bottom);
    const r0 = Math.floor(top / GRID), r1 = Math.ceil(bot / GRID), c1 = Math.ceil(W / GRID);
    for (let r = r0; r < r1; r++) {
      const cy = r * GRID + GRID / 2;
      for (let c = 0; c < c1; c++) {
        if (taken.has(r * 4096 + c)) continue;
        const cx = c * GRID + GRID / 2;
        let b = 0;
        for (const q of rp) {
          const d = Math.hypot(cx - q.x, cy - q.y) - q.R;
          if (d > -60 && d < 60) b = Math.max(b, Math.exp(-(d * d) / 700) * q.A);
        }
        if (lens) {
          const d = Math.hypot(cx - px, cy - py);
          if (d < 130) b = Math.max(b, 0.55 * (1 - d / 130) ** 2);
        }
        const e = ((cx - shX) / shRx) ** 2 + ((cy - shY) / shRy) ** 2;
        if (e < 1) b = Math.max(b, shA * (1 - e) ** 0.8);
        if (b > 0.03) put(base, cx, cy, 1.5 + 2.2 * b, dark ? 0.16 + 0.5 * b : 0.11 + 0.38 * b);
      }
    }

    // Paint: clear the field's own dots under the athlete, the heat behind it, then the dots.
    ctx.fillStyle = bg;
    ctx.beginPath();
    for (let i = 0; i < under.length; i += 2) { ctx.moveTo(under[i] + 4, under[i + 1]); ctx.arc(under[i], under[i + 1], 4, 0, TAU); }
    ctx.fill();
    heat(bx0, by0, bx1, by1, dt);
    const paint = (m, rgb) => {
      for (const b of m.values()) {
        if (b.r <= 0.1) continue;
        ctx.fillStyle = `rgba(${rgb},${b.a})`;
        ctx.beginPath();
        const pts = b.pts;
        for (let i = 0; i < pts.length; i += 2) { ctx.moveTo(pts[i] + b.r, pts[i + 1]); ctx.arc(pts[i], pts[i + 1], b.r, 0, TAU); }
        ctx.fill();
      }
    };
    paint(base, dark ? '242,237,232' : '10,10,10');
    paint(body, '255,78,0');
  }

  /* Brand Part 10.6's glow: Stadium Orange at 8% (6% on cream), fading out
     over the body's box + 40px. Kept relative to the stage and eased, so it
     follows a scroll at once but doesn't breathe with every swing of a limb. */
  function heat(x0, y0, x1, y1, dt) {
    const t = { x: (x0 + x1) / 2 - map.left, y: (y0 + y1) / 2 - map.top, rx: (x1 - x0) / 2 + 40, ry: (y1 - y0) / 2 + 40 };
    if (!glow || !dt) glow = t;
    else {
      const k = 1 - Math.exp(-dt * 3);
      for (const key of ['x', 'y', 'rx', 'ry']) glow[key] += (t[key] - glow[key]) * k;
    }
    const a = (dark ? 0.08 : 0.06) * scan;
    ctx.save();
    ctx.translate(map.left + glow.x, map.top + glow.y);
    ctx.scale(glow.rx, glow.ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(255,78,0,${a})`);
    g.addColorStop(0.45, `rgba(255,78,0,${(a * 0.7).toFixed(4)})`);
    g.addColorStop(0.75, `rgba(255,78,0,${(a * 0.25).toFixed(4)})`);
    g.addColorStop(1, 'rgba(255,78,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  /* The clock: hits along the way become ripples. */
  function step(now) {
    raf = 0;
    if (!running()) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    clock += dt;
    scan = Math.min(1, scan + dt / 0.9);
    const prevT = T;
    if (scan > 0.55) T += dt;
    const f = frameAt(T, from);
    if (from && !(f.trans && f.act === from.act)) from = null;
    follow(f, dt);
    if (prevT < T) {
      const a = frameAt(prevT, from);
      const act = SEQ[f.act];
      if (a.act === f.act && act.hit && a.t < act.hit.t && f.t >= act.hit.t && !f.trans) {
        const m = mapping(f);
        ripples.push({ x: m.ox - act.hit.at[0] * m.s - m.left, y: m.gy - act.hit.at[1] * m.s - m.top, t0: clock });
      }
    }
    draw(f, dt);
    caption(T < 0 ? null : f);   // before T 0 it is still settling into the blocks
    raf = requestAnimationFrame(step);
  }
  /* The sport's name under the athlete's feet, switching halfway through a change. */
  const tag = stage.querySelector('[data-athlete-tag]');
  let shown = -1;
  function caption(f) {
    if (!tag) return;
    const i = !f ? 0 : f.trans && f.t - SEQ[f.act].dur > TRANS / 2 ? (f.act + 1) % SEQ.length : f.act;
    if (i === shown) return;
    shown = i;
    tag.textContent = SEQ[i].label;
    if (!reduceMotion.matches) tag.animate?.([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' });
  }
  const running = () => started && onScreen && !document.hidden && !reduceMotion.matches;
  function kick() {
    if (reduceMotion.matches) { still(); return; }
    if (!raf && running()) { last = 0; raf = requestAnimationFrame(step); }
  }
  function still() {
    if (!started) return;
    scan = 1;
    pan = 0;
    const f = frameAt(SPRINT.dur + TRANS + 2.0);   // the cricket drive, finished
    draw(onScreen ? f : null);
    caption(f);
  }

  /* A tap: the next sport, and a ripple where it landed. */
  stage.addEventListener('click', (e) => {
    if (!started || reduceMotion.matches) return;
    const r = stage.getBoundingClientRect();
    ripples.push({ x: e.clientX - r.left, y: e.clientY - r.top, t0: clock });
    const f = frameAt(T, from);
    if (f.trans) return;
    let start = 0;
    const loopStart = T - (((T % LOOP) + LOOP) % LOOP);
    for (let i = 0; i < f.act; i++) start += SEQ[i].dur + TRANS;
    from = { act: f.act, pose: f.pose };
    T = loopStart + start + SEQ[f.act].dur;
    kick();
  });
  hero.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { px = e.clientX; py = e.clientY; } }, { passive: true });
  hero.addEventListener('pointerleave', () => { px = null; });

  size();
  if ('ResizeObserver' in window) new ResizeObserver(() => { size(); if (reduceMotion.matches) still(); }).observe(host);
  else window.addEventListener('resize', size);
  document.addEventListener('outdoor:theme', () => { theme(); if (reduceMotion.matches) still(); });
  document.addEventListener('visibilitychange', kick);
  reduceMotion.addEventListener?.('change', () => { if (reduceMotion.matches) still(); else kick(); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((es) => {
      onScreen = es[es.length - 1].isIntersecting;
      if (onScreen) kick(); else draw(null);
    }).observe(hero);
  }
  // Under reduced motion the still frame still has to follow the page as it scrolls.
  onFrame(() => { if (reduceMotion.matches && started) still(); });
  whenRevealed(stage, () => { started = true; kick(); });
  return { next: () => stage.click() };
}
