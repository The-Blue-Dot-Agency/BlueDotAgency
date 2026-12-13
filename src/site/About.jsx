import {useEffect, useRef, useState} from 'react';
import {aboutPage as a, bookingUrl} from './content.js';
import {Button} from './Layout.jsx';
import './about.css';

// Small hand-drawn arrows from each note toward the photo.
function RandyArrow() {
  return (
    <svg className="ab-arrow ab-arrow-randy" viewBox="0 0 60 48" aria-hidden="true">
      <path d="M6 8 C 26 4, 44 14, 50 38" />
      <path d="M42 30 L 50 40 L 56 28" />
    </svg>
  );
}

function IrisArrow() {
  return (
    <svg className="ab-arrow ab-arrow-iris" viewBox="0 0 60 48" aria-hidden="true">
      <path d="M54 40 C 34 44, 16 34, 10 10" />
      <path d="M4 20 L 10 8 L 18 18" />
    </svg>
  );
}

// True once the element has scrolled into view (and stays true).
function useInView(ref, rootMargin) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return undefined;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      {rootMargin},
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, rootMargin]);
  return inView;
}

// Fades its content in as it scrolls into view.
function Fade({as: Tag = 'div', className = '', children, ...rest}) {
  const ref = useRef(null);
  const inView = useInView(ref, '0px 0px -12% 0px');
  return (
    <Tag {...rest} ref={ref} className={`ab-fade ${className}${inView ? ' is-in' : ''}`.trim()}>
      {children}
    </Tag>
  );
}

// Draws the divider line once it scrolls into view.
function Rule() {
  const ref = useRef(null);
  const inView = useInView(ref, '0px 0px -15% 0px');
  return (
    <div ref={ref} className="ab-rule bd-wrap" aria-hidden="true">
      <span className={inView ? 'ab-rule-line is-in' : 'ab-rule-line'} />
    </div>
  );
}

// Pale Blue Dot video: a still with a play button, the YouTube player loads only on click.
function WhyVideo() {
  const [on, setOn] = useState(false);
  const v = a.whyVideo;
  return (
    <div className="ab-video">
      {on ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0`}
          title={v.title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      ) : (
        <button type="button" className="ab-video-cover" onClick={() => setOn(true)}>
          <img src="/assets/blue-dot/about/earth.webp" alt="" loading="lazy" width="1440" height="810" />
          <span className="ab-play" aria-hidden="true" />
          <span className="sr-only">Play {v.title}</span>
        </button>
      )}
    </div>
  );
}

export default function About() {
  return (
    <>
      <section className="ab-hero" aria-labelledby="ab-title">
        <h1 id="ab-title" className="sr-only">
          The Automation King and Brand Queen
        </h1>
        <div className="ab-side ab-left" aria-hidden="true">
          <p className="ab-big">
            {a.left[0]}
            <br />
            {a.left[1]}
          </p>
        </div>
        <figure className="ab-photo">
          <img
            src="/assets/blue-dot/about/founders.webp"
            alt={a.photoAlt}
            width="1000"
            height="1400"
            fetchPriority="high"
          />
          <p className="ab-note ab-note-randy">{a.randyNote}</p>
          <RandyArrow />
          <p className="ab-note ab-note-iris">{a.irisNote}</p>
          <IrisArrow />
          <span className="ab-hi" aria-hidden="true">
            Hi
          </span>
        </figure>
        <div className="ab-side ab-right">
          <p className="ab-big" aria-hidden="true">
            {a.right[0]}
            <br />
            {a.right[1]}
          </p>
          <p className="ab-tag">{a.tagline}</p>
          <p className="ab-intro">{a.intro}</p>
        </div>
      </section>
      <section className="ab-story bd-wrap" aria-label="Our story">
        {a.story.map((t) => (
          <Fade as="p" key={t}>
            {t}
          </Fade>
        ))}
        <Fade as="p" className="ab-moat">
          {a.moat}
        </Fade>
        <Fade as="p">{a.dream}</Fade>
        <Fade>
          <Button href={bookingUrl}>Book a Call</Button>
        </Fade>
      </section>
      <Rule />
      <section className="ab-why bd-wrap" aria-labelledby="ab-why-title">
        <Fade as="h2" id="ab-why-title">
          {a.whyTitle}
        </Fade>
        {a.why.map((t) => (
          <Fade as="p" key={t}>
            {t}
          </Fade>
        ))}
        <Fade>
          <WhyVideo />
        </Fade>
        {a.whyAfter.map((t) => (
          <Fade as="p" key={t}>
            {t}
          </Fade>
        ))}
        <Fade as="p" className="ab-why-close">
          {a.whyClose}
        </Fade>
      </section>
    </>
  );
}
