// /3d only: the cursor sun over the villa, card shapes, leaning rooms and the What We Build picker.
// Also adds the utm_ tags to the email, so outreach tests can be told apart.
import {captureAttribution} from '../lib/attribution.js';

captureAttribution();
const el = document.getElementById('villa');
const $ = (s) => [...el.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
// One family of house outlines. Same 5 corners, so any shape can melt into any other.
const S = {
  gable: [
    [0, 0.24],
    [0.5, 0],
    [1, 0.24],
    [1, 1],
    [0, 1],
  ],
  shed: [
    [0, 0.26],
    [0.5, 0.13],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
  shedl: [
    [0, 0],
    [0.5, 0.13],
    [1, 0.26],
    [1, 1],
    [0, 1],
  ],
  mansard: [
    [0, 0.22],
    [0.2, 0],
    [0.8, 0],
    [1, 0.22],
    [1, 1],
    [0, 1],
  ],
};
const draw = (n, pts) => {
  const w = n.clientWidth,
    h = n.clientHeight;
  if (!w) return;
  const P = pts.map(([x, y]) => [x * w, y * h]),
    r = Math.min(w, h) * 0.07;
  let d = '';
  P.forEach((c, i) => {
    const a = P[(i + P.length - 1) % P.length],
      b = P[(i + 1) % P.length];
    const to = (q) => {
      const l = Math.hypot(q[0] - c[0], q[1] - c[1]) || 1,
        k = Math.min(r, l / 2) / l;
      return (c[0] + (q[0] - c[0]) * k).toFixed(1) + ' ' + (c[1] + (q[1] - c[1]) * k).toFixed(1);
    };
    d += (i ? 'L' : 'M') + to(a) + 'Q' + c[0].toFixed(1) + ' ' + c[1].toFixed(1) + ' ' + to(b);
  });
  n.style.clipPath = "path('" + d + "Z')";
  n.style.borderRadius = 0;
};
const shapes = $('.shape');
const shapeAll = () =>
  shapes.forEach((n) => {
    const a = S[n.dataset.shape],
      b = S[n.dataset.to];
    let t = 0;
    if (b && !calm) {
      const q = n.getBoundingClientRect();
      t = Math.max(0, Math.min(1, (innerHeight * 0.42 - q.top) / (q.height * 0.9)));
      if (innerHeight > 2000) t = 0;
      t = t * t * (3 - 2 * t);
    }
    draw(n, b ? a.map((p, i) => [p[0] + (b[i][0] - p[0]) * t, p[1] + (b[i][1] - p[1]) * t]) : a);
  });
const ro = new ResizeObserver(shapeAll);
shapes.forEach((n) => ro.observe(n));
shapeAll();
addEventListener('scroll', shapeAll, {passive: true, capture: true});

const day = $('[data-day]')[0],
  hero = $('.hero')[0],
  dot = $('.dot')[0];
const at = [0.42, 0.4];
let aim = null,
  cur = null,
  pos = null;
const move = (e) => {
  const r = el.getBoundingClientRect();
  cur = [e.clientX - r.left, e.clientY - r.top];
  if (!pos) pos = cur.slice();
  if (e.pointerType !== 'touch' && !calm) dot.style.opacity = 1;
  dot.classList.toggle('wide', !!(e.target.closest && e.target.closest('a,button')));
  const h = hero.getBoundingClientRect(),
    x = (e.clientX - h.left) / h.width,
    y = (e.clientY - h.top) / h.height;
  aim = y >= 0 && y <= 1 ? [x, Math.min(y, 0.12)] : null;
  if (!calm)
    $('[data-world]').forEach((w) => {
      const q = w.getBoundingClientRect(),
        dx = (e.clientX - q.left) / q.width - 0.5,
        dy = (e.clientY - q.top) / q.height - 0.5;
      if (Math.abs(dy) < 0.6) w.want = [-dx * 1.6, -dy * 1.6];
    });
  if (!calm)
    $('[data-scene]').forEach((s) => {
      const q = s.getBoundingClientRect(),
        dx = (e.clientX - q.left) / q.width - 0.5,
        dy = (e.clientY - q.top) / q.height - 0.5,
        on = Math.abs(dx) < 0.7 && Math.abs(dy) < 0.7;
      s.querySelectorAll('.tilt').forEach((n) => {
        const k = Number(n.dataset.depth);
        n.style.transform = on
          ? 'translate3d(' +
            (-dx * k * 2).toFixed(1) +
            'px,' +
            (-dy * k * 2).toFixed(1) +
            'px,0) rotateY(' +
            (dx * k * 0.7).toFixed(2) +
            'deg) rotateX(' +
            (-dy * k * 0.5).toFixed(2) +
            'deg)'
          : '';
      });
    });
};
const leave = () => {
  aim = null;
  dot.style.opacity = 0;
};
el.addEventListener('pointermove', move);
el.addEventListener('pointerleave', leave);
const worlds = $('[data-world]');
const tick = (ms) => {
  const g = aim || [0.46 + Math.sin(ms / 4200) * 0.3, 0.1 + Math.cos(ms / 5300) * 0.05];
  at[0] += (g[0] - at[0]) * 0.07;
  at[1] += (g[1] - at[1]) * 0.07;
  const R = Math.max(210, hero.clientWidth * 0.25),
    m =
      'radial-gradient(circle ' +
      R +
      'px at ' +
      (at[0] * 100).toFixed(2) +
      '% ' +
      (at[1] * 100).toFixed(2) +
      '%, #000 30%, transparent 100%)';
  day.style.webkitMaskImage = m;
  day.style.maskImage = m;
  if (cur) {
    pos[0] += (cur[0] - pos[0]) * 0.16;
    pos[1] += (cur[1] - pos[1]) * 0.16;
    dot.style.transform = 'translate(' + pos[0].toFixed(1) + 'px,' + pos[1].toFixed(1) + 'px)';
  }
  worlds.forEach((w) => {
    const lean = w.want || [0, 0],
      c = w.is || (w.is = [0, 0]);
    c[0] += (lean[0] - c[0]) * 0.05;
    c[1] += (lean[1] - c[1]) * 0.05;
    w.querySelector('.drift').style.transform =
      'scale(1.035) translate(' + c[0].toFixed(3) + '%,' + c[1].toFixed(3) + '%)';
  });
  requestAnimationFrame(tick);
};
if (!calm) requestAnimationFrame(tick);

const picks = $('.pick'),
  panes = $('.pane'),
  says = $('.say');
const show = (k) => {
  picks.forEach((b, i) => {
    b.setAttribute('aria-selected', i === k);
    b.tabIndex = i === k ? 0 : -1;
  });
  panes.forEach((n, i) => n.classList.toggle('on', i === k));
  says.forEach((n, i) => n.classList.toggle('on', i === k));
};
picks.forEach((b, i) => {
  b.onclick = () => show(i);
  b.onpointerenter = (e) => {
    if (e.pointerType !== 'touch') show(i);
  };
  b.onkeydown = (e) => {
    const s = {ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1}[e.key];
    if (s) {
      e.preventDefault();
      const n = (i + s + picks.length) % picks.length;
      show(n);
      picks[n].focus();
    }
  };
});
show(0);

const tags = [...new URLSearchParams(window.location.search)]
  .filter(([key]) => key.startsWith('utm_'))
  .map(([, value]) => value.slice(0, 60))
  .join(' / ');
if (tags) {
  for (const link of document.querySelectorAll('a[data-booking]')) link.href += encodeURIComponent(`\n\nRef: ${tags}`);
}
