import {useRef} from 'react';
import {
  about,
  automationBuddyUrl,
  bookingUrl,
  clientLogos,
  comparison,
  faqs,
  heroMedia,
  plans,
  steps,
  work,
} from './content.js';
import {Button, Mark, Notch} from './Layout.jsx';
import {AuditPanel, Icon, IntegrationsPanel, UpdatesPanel} from './Visuals.jsx';
import {WorkRing} from './WorkRing.jsx';
import './home.css';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function Tag({children, tone}) {
  return <p className={`bd-tag ${tone || ''}`}>{children}</p>;
}

function Hero() {
  return (
    <section className="bd-hero">
      <video
        className="bd-hero-video"
        src={heroMedia.video}
        poster={heroMedia.poster}
        autoPlay={!reducedMotion}
        muted
        loop
        playsInline
        preload="metadata"
        aria-hidden="true"
      />
      <div className="bd-hero-copy">
        <p className="bd-badge">
          <span>New</span>Custom AI Agents
        </p>
        <h1>AI Automations for Your Business, Made by Engineers, Not Vibecoders.</h1>
        <p className="bd-lead">We design AI systems that save time, cut costs, and make your business run smoother.</p>
        <div className="bd-actions">
          <Button href={bookingUrl}>Book a call</Button>
          <Button href={automationBuddyUrl} variant="dark">
            Try Automation Buddy
          </Button>
        </div>
      </div>
      <div className="bd-hero-logos">
        <Notch bottom />
        <div className="bd-logo-marquee">
          {[0, 1].map((copy) => (
            <div key={copy} className="bd-logo-track" aria-hidden={copy === 1 || undefined}>
              {clientLogos.map((logo) => (
                <img key={logo.alt} src={logo.src} alt={copy ? '' : logo.alt} width={logo.width} height={logo.height} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Statement() {
  return (
    <section className="bd-statement">
      <span aria-hidden="true">24/7</span>
      <p>Voice receptionists, chatbots, booking, CRM, and marketing automation, all connected, all live 24/7.</p>
    </section>
  );
}

function RealEstate() {
  return (
    <section className="bd-section bd-wrap bd-re" aria-labelledby="real-estate-title">
      <Tag>Real Estate</Tag>
      <h2 id="real-estate-title">Built for real estate</h2>
      <div className="bd-re-cards">
        <a className="bd-card bd-re-card" href="/3d">
          <h3>Listing agents: plug your next listing into a sales machine</h3>
        </a>
        <a className="bd-card bd-re-card" href="/agentify">
          <h3>Teams and brokers: take the free 3-minute check</h3>
        </a>
      </div>
    </section>
  );
}

const stepVisuals = [AuditPanel, IntegrationsPanel, UpdatesPanel];

function Steps() {
  return (
    <section className="bd-section bd-wrap" aria-labelledby="steps-title">
      <Tag>How it works</Tag>
      <h2 id="steps-title">Get Started in 3 Simple Steps</h2>
      <ol className="bd-steps">
        {steps.map((step, i) => {
          const Visual = stepVisuals[i];
          return (
            <li key={step.title} className="bd-card bd-step">
              <span className="bd-tab">Step {i + 1}.</span>
              <div aria-hidden="true">
                <Visual />
              </div>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function About() {
  return (
    <section id="about" className="bd-section bd-wrap bd-center bd-about" aria-labelledby="about-title">
      <Tag>About Blue Dot</Tag>
      <h2 id="about-title">
        Frontier AI, Without
        <br />
        the Headaches.
      </h2>
      {about.map((text) => (
        <p key={text}>{text}</p>
      ))}
    </section>
  );
}

function Stars() {
  return (
    <span className="bd-stars" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon key={n} name="star" size={19} />
      ))}
    </span>
  );
}

function Work() {
  const trackRef = useRef(null);
  const scroll = (direction) => {
    const el = trackRef.current;
    const card = el.querySelector('li');
    el.scrollBy({left: direction * (card.offsetWidth + 10), behavior: reducedMotion ? 'auto' : 'smooth'});
  };
  return (
    <section id="work" className="bd-section bd-wrap" aria-labelledby="work-title">
      <Tag>Clients Who&apos;ve Seen the Difference</Tag>
      <div className="bd-work-head">
        <h2 id="work-title">We Do Premium Web Design.</h2>
        <div className="bd-arrows">
          <button type="button" onClick={() => scroll(-1)} aria-label="Previous project">
            <Icon name="arrowLeft" size={18} />
          </button>
          <button type="button" onClick={() => scroll(1)} aria-label="Next project">
            <Icon name="arrowRight" size={18} />
          </button>
        </div>
      </div>
      <ul className="bd-work" ref={trackRef}>
        {work.map((item) => (
          <li key={item.name} className="bd-work-card">
            <img
              src={item.image.src}
              alt={item.image.alt}
              loading="lazy"
              width="378"
              height="450"
              style={{objectPosition: item.image.position, objectFit: item.image.fit}}
            />
            <div className="bd-work-top">
              <div>
                <h3>{item.name}</h3>
                <span>{item.site}</span>
              </div>
              <Stars />
            </div>
            <p>{item.body}</p>
            {item.href && (
              <a
                className="bd-work-link"
                href={item.href}
                target="_blank"
                rel="noreferrer"
                aria-label={`${item.name}: visit ${item.site} (opens in a new tab)`}
              />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Pricing() {
  return (
    <section className="bd-section bd-wrap" aria-labelledby="pricing-title">
      <Tag>Pricing</Tag>
      <h2 id="pricing-title">Menu of Services</h2>
      <div className="bd-plans">
        {plans.map((plan) => (
          <article key={plan.name} className={`bd-plan ${plan.popular ? 'popular' : ''}`}>
            {plan.popular && <span className="bd-tab bd-tab-right">Popular</span>}
            <div className="bd-plan-inner">
              <p className="bd-plan-name">
                <Icon name={plan.icon} size={16} />
                {plan.name}
              </p>
              <h3>{plan.price}</h3>
              <p className="bd-plan-body">{plan.body}</p>
              <Button href={bookingUrl} variant={plan.popular ? 'light' : 'dark'}>
                Book a call
              </Button>
              <p className="bd-plan-features">Features Included:</p>
              <ul className="bd-list">
                {plan.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function Comparison() {
  return (
    <section className="bd-section bd-wrap bd-center" aria-labelledby="compare-title">
      <Tag>Comparison</Tag>
      <h2 id="compare-title">Manual Work vs AI Automation</h2>
      <div className="bd-compare">
        <div className="bd-compare-bar">
          <span>
            <Icon name="hourglass" size={16} />
            Manual / Status Quo
          </span>
          <b aria-hidden="true">VS</b>
          <span>
            <Icon name="bolt" size={16} />
            AI Automation
          </span>
        </div>
        <div className="bd-compare-cols">
          <ul className="bd-list bd-compare-card" aria-label="Manual / Status Quo">
            {comparison.manual.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <ul className="bd-list bd-compare-card good" aria-label="AI Automation">
            {comparison.automated.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section className="bd-section bd-wrap bd-faq" aria-labelledby="faq-title">
      <div>
        <Tag>FAQs</Tag>
        <h2 id="faq-title">
          Frequently
          <br />
          Asked Questions
        </h2>
        <p className="bd-faq-contact">
          Got a specific question? <a href="/contact">Contact us</a>
        </p>
      </div>
      <div className="bd-faq-list">
        {faqs.map(([q, a]) => (
          <details key={q}>
            <summary>
              {q}
              <Icon name="chevron" size={18} />
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function ClosingCta() {
  return (
    <section className="bd-cta bd-wrap" aria-labelledby="cta-title">
      <Mark size={30} />
      <h2 id="cta-title">
        Ready to Automate Your Business
        <br />
        with Blue Dot?
      </h2>
      <div className="bd-actions">
        <Button href={automationBuddyUrl}>Try Automation Buddy</Button>
        <Button href={bookingUrl} variant="dark">
          Book a call
        </Button>
      </div>
      <p className="bd-faq-contact">
        Free guide: <a href="/store/shot-guide">30 phone video shot ideas</a>
      </p>
    </section>
  );
}

export function Home() {
  return (
    <>
      <Hero />
      <Statement />
      <RealEstate />
      <WorkRing />
      <Steps />
      <About />
      <Work />
      <Pricing />
      <Comparison />
      <Faq />
      <ClosingCta />
    </>
  );
}
