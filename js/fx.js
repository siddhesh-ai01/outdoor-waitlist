/* ==========================================================
   OUTDOOR — Canvas effects (from the v2 prototype's outdoor-fx.js)
   squad()    scattered people gather into games as p goes 0 → 1
   Every loop sleeps off-screen and in background tabs.
   ========================================================== */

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
