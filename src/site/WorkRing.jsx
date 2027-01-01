import {useEffect, useMemo, useRef, useState} from 'react';
import {arrangeCards} from '../lib/ring-order.js';
import {cardSrc, categories, genres, pageSrc, portfolio, posterSrc, sceneSrc, videoSrc} from './portfolio.js';
import './work-ring.css';

// Read when needed, not at import, so it follows the setting if it changes.
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const SLOT = -76; // each card turns this many degrees in its slot, like a Rolodex
const TILT = -16;
const ease = 'cubic-bezier(.16,1,.3,1)';
const box = (x, y, w, h) => ({left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px`});
const nextFrame = () =>
  new Promise((r) => {
    requestAnimationFrame(() => r());
  });

// Put the hover preview beside the ring's right edge, or under the ring when the
// screen is too narrow. `b` is the ring's box inside the stage.
function placePeek(el, b, sw, sh) {
  if (!el) return;
  const gap = 20;
  const caption = 44;
  let w = Math.min(260, sw - b.right - gap - 16);
  let left = b.right + gap;
  let top = b.bottom - (w * 9) / 16 - caption;
  if (w < 160) {
    // Under the ring: as wide as the space left below it allows.
    top = b.bottom + 12;
    w = Math.min(220, sw - 32, ((sh - top - caption - 8) * 16) / 9);
    left = (sw - w) / 2;
  }
  const fits = w >= 140;
  Object.assign(el.style, {left: `${left}px`, top: `${Math.max(8, top)}px`, width: `${w}px`});
  el.hidden = !fits;
}

const projects = portfolio.filter((p) => !p.hidden);
const shownCategories = categories.filter((c) => projects.some((p) => p.tags?.includes(c)));
const shownGenres = genres.filter((g) => projects.some((p) => p.genre === g));
// The menu above the ring and the genre row below it share one filter.
const inFilter = (project, filter) =>
  filter === 'All' || project.genre === filter || Boolean(project.tags?.includes(filter));

function CaseStudy({project, onClose, heroRef}) {
  const i = projects.indexOf(project);
  const next = projects[(i + 1) % projects.length];
  return (
    <div className="wr-case">
      <button type="button" className="wr-close" onClick={() => onClose()} aria-label="Close project">
        Close
      </button>
      <img
        ref={heroRef}
        className="wr-hero"
        data-project={project.id}
        src={posterSrc(project)}
        alt={project.name}
        width="1280"
        height="720"
      />
      <div className="wr-rest">
        <div className="wr-head">
          <div>
            <h2 id="wr-title">{project.name}</h2>
            {project.text.map((t) => (
              <p key={t}>{t}</p>
            ))}
            {project.credit && <p className="wr-credit">{project.credit}</p>}
            {project.link && (
              <p>
                <a className="wr-go" href={project.link.href} target="_blank" rel="noopener noreferrer">
                  {project.link.label} ↗
                </a>
              </p>
            )}
          </div>
          <dl>
            <dt>Year</dt>
            <dd>{project.year}</dd>
            <dt>Category</dt>
            <dd>{project.category}</dd>
            <dt>Made</dt>
            <dd>{project.made}</dd>
          </dl>
        </div>
        <div className={project.scenes ? 'wr-pages wr-scenes' : 'wr-pages'}>
          {Array.from({length: project.scenes || 0}, (_, n) => (
            <img
              key={`s${n}`}
              src={sceneSrc(project, n + 1)}
              alt={`${project.name}, scene ${n + 1}`}
              loading="lazy"
              width="338"
              height="600"
            />
          ))}
          {project.video && (
            <video
              className={project.verticalVideo ? 'wr-vv' : undefined}
              src={videoSrc(project)}
              poster={project.verticalVideo ? undefined : posterSrc(project)}
              controls
              playsInline
              preload="metadata"
              width="1280"
              height="720"
            >
              <track kind="captions" />
            </video>
          )}
          {Array.from({length: project.pages - 1}, (_, n) => (
            <img
              key={n}
              src={pageSrc(project, n + 2)}
              alt={`${project.name}, page ${n + 2}`}
              loading="lazy"
              width="1280"
              height="720"
            />
          ))}
        </div>
        {projects.length > 1 && (
          <button type="button" className="wr-next" onClick={() => onClose(next)}>
            <small>Next project</small>
            {next.name}
          </button>
        )}
      </div>
    </div>
  );
}

export function WorkRing() {
  const cards = useMemo(
    () => arrangeCards(projects.flatMap((project) => project.cards.map((kind, n) => ({project, kind, n: n + 1})))),
    [],
  );
  const stageRef = useRef(null);
  const ringRef = useRef(null);
  const dialogRef = useRef(null);
  const heroRef = useRef(null);
  const openerRef = useRef(null);
  const motionRef = useRef({
    angle: 0,
    vel: 0,
    R: 0,
    dragging: false,
    lastX: 0,
    moved: 0,
    hover: false,
    busy: false,
    onCard: null,
  });
  const [open, setOpen] = useState(null);
  const [category, setCategory] = useState('All');
  const [catsOpen, setCatsOpen] = useState(false);
  const catsRef = useRef(null);
  const peekRef = useRef(null);
  const [peek, setPeek] = useState(null);

  // Close the Portfolio menu on Escape or a click outside it.
  useEffect(() => {
    if (!catsOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setCatsOpen(false);
    };
    const onClick = (e) => {
      if (!catsRef.current?.contains(e.target)) setCatsOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onClick);
    };
  }, [catsOpen]);

  // Lay the cards out in the ring and keep it spinning.
  useEffect(() => {
    const stage = stageRef.current;
    const ring = ringRef.current;
    const m = motionRef.current;
    let measure;
    const layout = () => {
      const w = stage.clientWidth;
      m.R = w < 600 ? w * 0.4 : w < 1000 ? Math.min(w * 0.36, 520) : Math.min(w * 0.3, 440);
      const cw = Math.round(Math.min(Math.max(m.R * 0.4, 110), 230));
      const ch = Math.round(cw / 1.5);
      ring.querySelectorAll('.wr-card').forEach((el, i) => {
        Object.assign(el.style, {width: `${cw}px`, height: `${ch}px`, left: `${-cw / 2}px`, top: `${-ch / 2}px`});
        el.style.transform = `rotateY(${(i * 360) / cards.length}deg) translateZ(${m.R}px) rotateY(${SLOT}deg)`;
      });
      // Keep the Portfolio button just above the ring and the preview right beside it.
      cancelAnimationFrame(measure);
      measure = requestAnimationFrame(() => {
        const s = stage.getBoundingClientRect();
        const b = {top: Infinity, bottom: -Infinity, left: Infinity, right: -Infinity};
        ring.querySelectorAll('.wr-face').forEach((f) => {
          const r = f.getBoundingClientRect();
          if (!r.height) return;
          b.top = Math.min(b.top, r.top - s.top);
          b.bottom = Math.max(b.bottom, r.bottom - s.top);
          b.left = Math.min(b.left, r.left - s.left);
          b.right = Math.max(b.right, r.right - s.left);
        });
        if (b.top === Infinity) return;
        if (catsRef.current) catsRef.current.style.top = `${Math.max(8, Math.round(b.top - 104))}px`;
        placePeek(peekRef.current, b, s.width, s.height);
      });
    };
    const ro = new ResizeObserver(layout);
    ro.observe(stage);
    let raf;
    const tick = () => {
      if (!m.dragging && !m.busy) {
        m.vel *= 0.92;
        m.angle += m.vel + (reducedMotion() || m.onCard ? 0 : m.hover ? 0.025 : 0.06);
      }
      ring.style.transform = `translateZ(${-m.R}px) rotateX(${TILT}deg) rotateY(${m.angle}deg)`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const move = (e) => {
      if (!m.dragging) return;
      const dx = e.clientX - m.lastX;
      m.lastX = e.clientX;
      m.moved += Math.abs(dx);
      m.angle += dx * 0.18;
      m.vel = dx * 0.18;
    };
    const up = () => {
      m.dragging = false;
      stage.classList.remove('is-drag');
    };
    window.addEventListener('pointermove', move);
    // A touch scroll ends with pointercancel, not pointerup.
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
      cancelAnimationFrame(measure);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [cards]);

  const showDialog = async (project, flyer) => {
    setOpen(project);
    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    // Wait for React to render the case study before measuring it.
    for (let tries = 0; tries < 30 && heroRef.current?.dataset.project !== project.id; tries++) {
      await nextFrame();
    }
    if (!flyer || !heroRef.current) return;
    // The open dialog sits above the page, so the flying card moves inside it to stay visible.
    dialog.append(flyer);
    const hero = heroRef.current;
    hero.style.opacity = 0;
    try {
      await nextFrame();
      const hr = hero.getBoundingClientRect();
      const from = flyer.getBoundingClientRect();
      await flyer.animate(
        [box(from.left, from.top, from.width, from.height), box(hr.left, hr.top, hr.width, hr.height)],
        {duration: 420, easing: ease, fill: 'forwards'},
      ).finished;
    } finally {
      hero.style.opacity = '';
    }
    dialog.querySelector('.wr-rest')?.animate(
      [
        {opacity: 0, transform: 'translateY(24px)'},
        {opacity: 1, transform: 'none'},
      ],
      {duration: 500, easing: ease},
    );
    await flyer.animate([{opacity: 1}, {opacity: 0}], {duration: 250, fill: 'forwards'}).finished;
  };

  // Pull the card out, bring it to the middle, flip it open, land on the project.
  const openCard = async (button, card) => {
    const m = motionRef.current;
    // Cards are hidden from assistive tech, so focus returns to the project's name, or its genre when names are closed.
    const section = stageRef.current.parentElement;
    openerRef.current =
      section.querySelector(`.wr-names [data-id="${card.project.id}"]`) ||
      section.querySelector(`.wr-genres [data-genre="${card.project.genre}"]`);
    if (reducedMotion()) {
      showDialog(card.project);
      return;
    }
    m.busy = true;
    setPeek(null);
    const lift = button.querySelector('.wr-lift');
    lift.style.transition = 'none';
    const veil = document.createElement('div');
    const fly = document.createElement('div');
    // Whatever happens mid-animation, put the ring back and let it spin again.
    try {
      await lift.animate([{transform: 'translateY(-36px)'}, {transform: 'translateY(-120px) rotateY(40deg)'}], {
        duration: 340,
        easing: 'cubic-bezier(.3,.7,.4,1)',
        fill: 'forwards',
      }).finished;
      const r = lift.getBoundingClientRect();
      const start = box(r.left, r.top, Math.max(r.width, r.height * 1.5), r.height);
      veil.className = 'wr-veil';
      fly.className = 'wr-fly';
      fly.innerHTML = `<div class="wr-fi"><img class="wr-fr" alt="" src="${cardSrc(card.project, card.n)}"><img class="wr-bk" alt="" src="${posterSrc(card.project)}"></div>`;
      Object.assign(fly.style, start);
      document.body.append(veil, fly);
      lift.style.visibility = 'hidden';
      const inner = fly.firstChild;
      const W = Math.min(window.innerWidth * 0.5, 640);
      const H = W / 1.5;
      const mid = box((window.innerWidth - W) / 2, (window.innerHeight - H) / 2, W, H);
      veil.animate([{opacity: 0}, {opacity: 1}], {duration: 520, fill: 'forwards'});
      inner.animate(
        [
          {transform: 'rotateY(-55deg) rotateZ(-6deg) rotateX(18deg)'},
          {transform: 'rotateY(6deg) rotateZ(1.5deg)'},
          {transform: 'none'},
        ],
        {duration: 760, easing: ease, fill: 'forwards'},
      );
      await fly.animate([start, mid], {duration: 760, easing: ease, fill: 'forwards'}).finished;
      const W2 = Math.min(window.innerWidth * 0.92, 1180);
      const H2 = (W2 * 9) / 16;
      const wide = box((window.innerWidth - W2) / 2, Math.max((window.innerHeight - H2) / 2, 20), W2, H2);
      const flip = 'cubic-bezier(.65,0,.25,1)';
      inner.animate([{transform: 'none'}, {transform: 'rotateY(180deg)'}], {
        duration: 820,
        easing: flip,
        fill: 'forwards',
      });
      await fly.animate([mid, wide], {duration: 820, easing: flip, fill: 'forwards'}).finished;
      await showDialog(card.project, fly);
    } finally {
      fly.remove();
      veil.remove();
      lift.getAnimations().forEach((a) => a.cancel());
      lift.style.visibility = '';
      lift.style.transition = '';
      m.busy = false;
    }
  };

  const close = (next) => {
    if (next) {
      setOpen(next);
      dialogRef.current.scrollTop = 0;
      return;
    }
    dialogRef.current.close();
  };

  return (
    <section className="bd-section wr" aria-label="Portfolio">
      <div
        ref={stageRef}
        className="wr-stage"
        onPointerEnter={() => (motionRef.current.hover = true)}
        onPointerLeave={() => (motionRef.current.hover = false)}
        onPointerDown={(e) => {
          const m = motionRef.current;
          m.dragging = true;
          m.moved = 0;
          m.lastX = e.clientX;
          e.currentTarget.classList.add('is-drag');
        }}
      >
        <div
          ref={catsRef}
          className={catsOpen ? 'wr-cats is-open' : 'wr-cats'}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="wr-cta"
            aria-expanded={catsOpen}
            aria-controls="wr-cat-list"
            onClick={() => setCatsOpen((o) => !o)}
          >
            Portfolio
            <span className="wr-chev" aria-hidden="true" />
          </button>
          <div id="wr-cat-list" className="wr-cat-list" role="group" aria-label="Show a category">
            {['All', ...shownCategories].map((c, i) => (
              <button
                key={c}
                type="button"
                style={{'--i': i}}
                tabIndex={catsOpen ? 0 : -1}
                aria-pressed={category === c}
                onClick={() => setCategory(c)}
              >
                {c}
                <sup>{c === 'All' ? projects.length : projects.filter((p) => p.tags?.includes(c)).length}</sup>
              </button>
            ))}
          </div>
        </div>
        <div
          ref={ringRef}
          className="wr-ring"
          onPointerOver={(e) => {
            const m = motionRef.current;
            const el = e.target.closest('.wr-card');
            if (!el || el === m.onCard || m.dragging || m.busy) return;
            m.onCard?.classList.remove('is-on');
            m.onCard = el;
            el.classList.add('is-on');
            setPeek(cards[Number(el.dataset.i)].project);
          }}
          onPointerOut={(e) => {
            const m = motionRef.current;
            const el = e.target.closest('.wr-card');
            if (!el || el.contains(e.relatedTarget)) return;
            el.classList.remove('is-on');
            if (m.onCard === el) m.onCard = null;
            setPeek(null);
          }}
        >
          {cards.map((card, i) => (
            <button
              key={`${card.project.id}-${card.n}`}
              type="button"
              data-i={i}
              className={`wr-card${category === 'All' ? '' : inFilter(card.project, category) ? ' is-in' : ' is-out'}`}
              // Pointer only: keyboard and screen reader users get the genres and names below.
              tabIndex={-1}
              aria-hidden="true"
              onClick={(e) => {
                // A drag that ends on a card is not a click. Keyboard clicks have detail 0.
                if ((e.detail > 0 && motionRef.current.moved > 6) || motionRef.current.busy) return;
                openCard(e.currentTarget, card);
              }}
            >
              <span className="wr-hit" />
              <span className="wr-lift">
                <span className="wr-face">
                  <img src={cardSrc(card.project, card.n)} alt="" loading="lazy" width="600" height="400" />
                </span>
                <span className="wr-face wr-back">
                  <img src={cardSrc(card.project, card.n)} alt="" loading="lazy" width="600" height="400" />
                </span>
              </span>
            </button>
          ))}
        </div>
        <div ref={peekRef} className={`wr-peek${peek ? ' is-shown' : ''}`} aria-hidden="true">
          {peek && (
            <>
              <img src={posterSrc(peek)} alt="" width="1280" height="720" />
              <p>
                {peek.name}
                <small>{peek.category}</small>
              </p>
            </>
          )}
        </div>
      </div>
      <div className="wr-genres" role="group" aria-label="Show a genre">
        {shownGenres.map((g) => (
          <button
            key={g}
            type="button"
            data-genre={g}
            aria-pressed={category === g}
            onClick={() => setCategory(category === g ? 'All' : g)}
          >
            {g}
          </button>
        ))}
      </div>
      <p className="bd-faq-contact wr-real-estate">
        Real estate 3D homes: <a href="/3d">See the 3D work</a>
      </p>
      <ul className="wr-names" aria-label={category === 'All' ? 'Projects' : `Projects in ${category}`}>
        {category !== 'All' &&
          projects
            .filter((p) => inFilter(p, category))
            .map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  data-id={p.id}
                  onClick={(e) => {
                    openerRef.current = e.currentTarget;
                    showDialog(p);
                  }}
                >
                  {p.name}
                </button>
              </li>
            ))}
      </ul>
      <dialog
        ref={dialogRef}
        className="wr-dialog"
        aria-labelledby="wr-title"
        onClose={() => {
          setOpen(null);
          openerRef.current?.focus();
        }}
      >
        {open && <CaseStudy project={open} onClose={close} heroRef={heroRef} />}
      </dialog>
    </section>
  );
}
