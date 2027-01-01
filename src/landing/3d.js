// /3d: attribution, apply-email tags, hero line, and the scroll-driven house scene.
import {captureAttribution} from '../lib/attribution.js';
import {HERO_LINE, HERO_SUBLINE} from './3d-copy.js';
import {createHouseScene} from './house-scene.js';

captureAttribution();

const hero = document.getElementById('hero-title');
if (hero) hero.textContent = HERO_LINE;
const subline = document.getElementById('hero-subline');
if (subline) subline.textContent = HERO_SUBLINE;
document.title = `${HERO_LINE} | The Blue Dot Agency`;

const tags = [...new URLSearchParams(window.location.search)]
  .filter(([key]) => key.startsWith('utm_'))
  .map(([, value]) => value.slice(0, 60))
  .join(' / ');
if (tags) {
  for (const link of document.querySelectorAll('a[data-booking]')) link.href += encodeURIComponent(`\n\nRef: ${tags}`);
}

const canvas = document.getElementById('house');
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = window.matchMedia('(max-width: 820px), (pointer: coarse)').matches;

function scrollProgress() {
  const stops = [...document.querySelectorAll('.stop')];
  if (stops.length < 2) return 0;
  const marker = window.scrollY + window.innerHeight * 0.42;
  let index = 0;
  for (let i = 0; i < stops.length; i += 1) {
    if (stops[i].offsetTop <= marker) index = i;
  }
  const current = stops[index];
  const next = stops[Math.min(index + 1, stops.length - 1)];
  const span = Math.max(1, next.offsetTop - current.offsetTop);
  const local = Math.min(1, Math.max(0, (marker - current.offsetTop) / span));
  return (index + local) / (stops.length - 1);
}

if (canvas && !reduced) {
  try {
    const scene = createHouseScene(canvas, {mobile, reduced: false});
    const onScroll = () => scene.setProgress(scrollProgress());
    window.addEventListener('scroll', onScroll, {passive: true});
    onScroll();
    document.documentElement.classList.add('has-scene');
  } catch {
    document.documentElement.classList.add('no-scene');
  }
} else {
  document.documentElement.classList.add('no-scene');
  if (canvas && reduced) {
    try {
      const scene = createHouseScene(canvas, {mobile, reduced: true});
      scene.setProgress(0);
      document.documentElement.classList.add('has-scene');
    } catch {
      document.documentElement.classList.add('no-scene');
    }
  }
}
