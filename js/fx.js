/* ==========================================================
   OUTDOOR — Canvas effects (from the v2 prototype's outdoor-fx.js)
   led()      the stadium board: messages drift across a dot grid,
              orange only between them; dots near the pointer heat up
   squad()    scattered people gather into games as p goes 0 → 1
   Every loop sleeps off-screen and in background tabs.
   ========================================================== */

const ORANGE = '#FF4E00';
const isLight = () => document.documentElement.dataset.theme === 'light';
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
const narrow = window.matchMedia('(max-width: 859.98px)');

function fit(cv) {
  const r = cv.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.max(1, Math.round(r.width * d));
  cv.height = Math.max(1, Math.round(r.height * d));
  const ctx = cv.getContext('2d');
  ctx.setTransform(d, 0, 0, d, 0, 0);
  return { ctx, w: r.width, h: r.height };
}

/* A frame loop that only runs while visible; fn(dt, now). Phones get ~30fps. */
function loop(fn) {
  let raf = 0, dead = false, vis = true, last = 0;
  const tick = (now) => {
    raf = 0;
    if (dead || !vis || document.hidden) return;
    const gap = narrow.matches ? 31 : 0;
    if (!last) last = now;
    if (now - last >= gap) { fn(Math.min(64, now - last || 16), now); last = now; }
    raf = requestAnimationFrame(tick);
  };
  const kick = () => { if (!raf && !dead && vis && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } };
  document.addEventListener('visibilitychange', kick);
  kick();
  return {
    stop() { dead = true; cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', kick); },
    set visible(v) { vis = v; if (v) kick(); },
    kick,
  };
}
function watch(el, L) {
  if (!('IntersectionObserver' in window)) return null;
  const io = new IntersectionObserver((es) => { L.visible = es[es.length - 1].isIntersecting; });
  io.observe(el);
  return io;
}

/* ── LED stadium board ─────────────────────────────────────────────
   Toned down 2026-12-03 to the brand's dot-matrix rules (brand v2.1
   Part 10): warm off-white letters, Stadium Orange only on the
   separators, crisp dots with no glow, a slow drift. The letters are a
   5×7 board face, not a font: a font sampled at seven dots tall drops
   strokes unevenly (M read as W). The board's CSS height sets the dot
   size: it is always nine dots tall, a blank row above and below. */
const FACE = {
  A: '.###.|#...#|#...#|#####|#...#|#...#|#...#', B: '####.|#...#|#...#|####.|#...#|#...#|####.',
  C: '.###.|#...#|#....|#....|#....|#...#|.###.', D: '####.|#...#|#...#|#...#|#...#|#...#|####.',
  E: '#####|#....|#....|####.|#....|#....|#####', F: '#####|#....|#....|####.|#....|#....|#....',
  G: '.###.|#...#|#....|#.###|#...#|#...#|.####', H: '#...#|#...#|#...#|#####|#...#|#...#|#...#',
  I: '###|.#.|.#.|.#.|.#.|.#.|###', J: '..###|...#.|...#.|...#.|...#.|#..#.|.##..',
  K: '#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#', L: '#....|#....|#....|#....|#....|#....|#####',
  M: '#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#', N: '#...#|#...#|##..#|#.#.#|#..##|#...#|#...#',
  O: '.###.|#...#|#...#|#...#|#...#|#...#|.###.', P: '####.|#...#|#...#|####.|#....|#....|#....',
  Q: '.###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#', R: '####.|#...#|#...#|####.|#.#..|#..#.|#...#',
  S: '.####|#....|#....|.###.|....#|....#|####.', T: '#####|..#..|..#..|..#..|..#..|..#..|..#..',
  U: '#...#|#...#|#...#|#...#|#...#|#...#|.###.', V: '#...#|#...#|#...#|#...#|#...#|.#.#.|..#..',
  W: '#...#|#...#|#...#|#.#.#|#.#.#|#.#.#|.#.#.', X: '#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#',
  Y: '#...#|#...#|.#.#.|..#..|..#..|..#..|..#..', Z: '#####|....#|...#.|..#..|.#...|#....|#####',
  "'": '#|#|.|.|.|.|.', '·': '.|.|.|#|.|.|.', '.': '.|.|.|.|.|.|#', '!': '#|#|#|#|#|.|#',
  '-': '...|...|...|###|...|...|...', '•': '...|...|###|###|###|...|...', ' ': '..|..|..|..|..|..|..',
};

export function led(cv, opts = {}) {
  const messages = opts.messages || ["Let's get out humans"];
  const ROWS = 9;
  const SPEED = opts.speed || 0.008;       // columns per ms
  let g, cell, cols, off = 0, ptr = null, ptrA = 0;

  // The message strip, one column of dots at a time: 0 off, 1 letter, 2 separator.
  // Anything outside the face is a space.
  const strip = [];
  const put = (ch, v) => {
    const rows = (FACE[ch] || FACE[' ']).split('|');
    for (let x = 0; x < rows[0].length; x++) {
      const col = new Uint8Array(ROWS);
      for (let r = 0; r < 7; r++) if (rows[r][x] === '#') col[r + 1] = v;
      strip.push(col);
    }
    strip.push(new Uint8Array(ROWS));
  };
  for (const m of messages) {
    for (const ch of m.toUpperCase()) put(ch, 1);
    put(' ', 0); put('•', 2); put(' ', 0); put(' ', 0);
  }
  const stripLen = strip.length;

  function build() {
    g = fit(cv);
    cell = g.h / ROWS;
    cols = Math.ceil(g.w / cell) + 1;
    draw(16);
  }

  function draw(dt) {
    if (!g) return;
    const { ctx, w, h } = g;
    if (!reduce.matches) off += dt * SPEED;
    ptrA += ((ptr ? 1 : 0) - ptrA) * Math.min(1, dt / 120);
    ctx.clearRect(0, 0, w, h);
    const base = Math.floor(off), frac = off - base;
    const light = isLight();
    const rOn = cell * 0.34, rOff = cell * 0.12;
    const lit = new Path2D(), sep = new Path2D(), dim = new Path2D(), hot = [];
    for (let c = 0; c < cols; c++) {
      const sc = strip[(base + c) % stripLen];
      const x = (c - frac) * cell + cell / 2;
      for (let r = 0; r < ROWS; r++) {
        const y = r * cell + cell / 2;
        let boost = 0;
        if (ptr && ptrA > 0.01) {
          const d = Math.hypot(x - ptr.x, y - ptr.y);
          if (d < cell * 6) boost = (1 - d / (cell * 6)) * ptrA;
        }
        const v = sc[r];
        if (boost > 0.05) hot.push([x, y, boost, v]);
        else if (v === 1) { lit.moveTo(x + rOn, y); lit.arc(x, y, rOn, 0, 6.2832); }
        else if (v === 2) { sep.moveTo(x + rOn, y); sep.arc(x, y, rOn, 0, 6.2832); }
        else { dim.moveTo(x + rOff, y); dim.arc(x, y, rOff, 0, 6.2832); }
      }
    }
    ctx.fillStyle = light ? 'rgba(10,10,10,0.07)' : 'rgba(242,237,232,0.07)';
    ctx.fill(dim);
    ctx.fillStyle = light ? 'rgba(10,10,10,0.8)' : 'rgba(242,237,232,0.82)';
    ctx.fill(lit);
    ctx.fillStyle = ORANGE;
    ctx.fill(sep);
    // Dots near the pointer heat up: letters turn orange, the empty grid brightens.
    for (const [x, y, b, v] of hot) {
      ctx.beginPath();
      if (v) { ctx.globalAlpha = 0.55 + 0.45 * b; ctx.fillStyle = ORANGE; ctx.arc(x, y, rOn * (1 + 0.2 * b), 0, 6.2832); }
      else { ctx.fillStyle = light ? `rgba(10,10,10,${0.07 + 0.25 * b})` : `rgba(242,237,232,${0.07 + 0.3 * b})`; ctx.arc(x, y, rOff * (1 + b), 0, 6.2832); }
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  const L = loop((dt) => { if (!reduce.matches || ptr || ptrA > 0.01) draw(dt); });
  const io = watch(cv, L);
  const move = (e) => {
    if (e.pointerType === 'touch' && !e.isPrimary) return;
    const r = cv.getBoundingClientRect();
    ptr = { x: e.clientX - r.left, y: e.clientY - r.top };
    if (reduce.matches) draw(16);
  };
  const leave = () => { ptr = null; if (reduce.matches) draw(16); };
  cv.addEventListener('pointermove', move, { passive: true });
  cv.addEventListener('pointerdown', move, { passive: true });
  cv.addEventListener('pointerleave', leave);
  cv.addEventListener('pointercancel', leave);
  cv.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') leave(); });
  const ro = 'ResizeObserver' in window ? new ResizeObserver(() => build()) : null;
  ro?.observe(cv);
  document.addEventListener('outdoor:theme', () => draw(0));
  build();
  return { destroy() { L.stop(); ro?.disconnect(); io?.disconnect(); } };
}

/* ── Squad huddles ─────────────────────────────────────────────── */
export function squad(cv) {
  const HUDDLES = [
    { n: 5, c: '#06C27A', label: '5-A-SIDE' }, { n: 4, c: '#00BFA5', label: 'DOUBLES' },
    { n: 7, c: '#C026D3', label: 'KABADDI' }, { n: 11, c: '#F7B300', label: 'GULLY XI' },
    { n: 2, c: '#1EAEFF', label: 'SINGLES' }, { n: 6, c: '#E5197F', label: 'RUN CLUB' },
  ];
  const MISSING = 3; // the gully XI is one short
  let g, people = [], p = 0, shown = 0, built = false, lab1 = 26, lab2 = 42;

  function build() {
    g = fit(cv);
    const { w, h } = g, cols = w < 640 ? 2 : 3, rws = Math.ceil(HUDDLES.length / cols);
    // Short rows (phones) shrink the huddles and pull the labels in, so rows never collide.
    const rowH = h / rws, sc = Math.max(0.5, Math.min(1, (rowH - 56) / 98));
    lab1 = sc < 1 ? 18 : 26; lab2 = sc < 1 ? 32 : 42;
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    people = [];
    HUDDLES.forEach((hd, i) => {
      const slots = hd.n, R = (14 + slots * 3.2) * sc;
      const cx = ((i % cols) + 0.5) * (w / cols);
      const cy = Math.floor(i / cols) * rowH + (rowH - (2 * R + lab2 + 4)) / 2 + R;
      hd.cx = cx; hd.cy = cy;
      hd.R = R;
      for (let k = 0; k < slots; k++) {
        const a = (k / slots) * 6.283 - 1.57;
        if (i === MISSING && k === slots - 1) { hd.gap = { x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R }; continue; }
        people.push({ hx: rnd() * w, hy: rnd() * h, tx: cx + Math.cos(a) * R, ty: cy + Math.sin(a) * R, c: hd.c, ph: rnd() * 6.28, sp: 0.4 + rnd() * 0.6, st: rnd() * 0.35 });
      }
    });
    for (let k = 0; k < 26; k++) people.push({ hx: rnd() * w, hy: rnd() * h, tx: null, ph: rnd() * 6.28, sp: 0.4 + rnd() * 0.6, st: 0 });
    built = true;
  }
  const ease = (t) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);

  function draw(dt, now) {
    if (!built) return;
    const { ctx, w, h } = g, t = reduce.matches ? 0 : now / 1000, ink = isLight() ? '10,10,10' : '242,237,232';
    shown += (p - shown) * (reduce.matches ? 1 : Math.min(1, dt / 160));
    ctx.clearRect(0, 0, w, h);
    for (const q of people) {
      const wx = q.hx + Math.sin(t * q.sp + q.ph) * 18, wy = q.hy + Math.cos(t * q.sp * 0.8 + q.ph) * 14;
      let x = wx, y = wy, col = `rgba(${ink},0.28)`, r = 3.5;
      if (q.tx != null) {
        const k = ease((shown - q.st) / 0.6);
        x = wx + (q.tx + Math.sin(t * 2 + q.ph) * 1.5 - wx) * k;
        y = wy + (q.ty - wy) * k;
        if (k > 0.5) { col = q.c; r = 3.5 + 2 * k; }
      }
      ctx.beginPath(); ctx.fillStyle = col; ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
    }
    const lab = ease((shown - 0.75) / 0.25);
    if (lab > 0) {
      ctx.font = '600 11px "Space Grotesk", monospace';
      ctx.textAlign = 'center';
      HUDDLES.forEach((hd) => {
        ctx.fillStyle = `rgba(${ink},${0.75 * lab})`;
        ctx.fillText(hd.label, hd.cx, hd.cy + hd.R + lab1);
        if (hd.gap) {
          const pulse = 0.5 + 0.5 * Math.sin(t * 4);
          ctx.beginPath();
          ctx.strokeStyle = `rgba(255,78,0,${lab * (0.5 + 0.5 * pulse)})`;
          ctx.lineWidth = 2; ctx.setLineDash([3, 3]);
          ctx.arc(hd.gap.x, hd.gap.y, 7 + pulse * 3, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = `rgba(255,78,0,${lab})`;
          ctx.fillText('1 SPOT LEFT', hd.cx, hd.cy + hd.R + lab2);
        }
      });
    }
  }

  const L = loop(draw);
  const io = watch(cv, L);
  const ro = 'ResizeObserver' in window ? new ResizeObserver(build) : null;
  ro?.observe(cv);
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(build);
  return {
    set(v) { p = v; if (reduce.matches) L.kick(); },
    destroy() { L.stop(); ro?.disconnect(); io?.disconnect(); },
  };
}
