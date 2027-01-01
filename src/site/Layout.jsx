import {useEffect, useRef, useState} from 'react';
import {PrivacyChoices} from '../components/PrivacyChoices.jsx';
import {SignupForm} from '../components/SignupForm.jsx';
import {bookingUrl, socials} from './content.js';

const navLinks = [
  ['Home', '/'],
  ['Work', '/#work'],
  ['Real Estate', '/3d'],
  ['About', '/about'],
  ['Book a Call', bookingUrl],
  ['Contact', '/contact'],
];

export function Mark({size = 26}) {
  return <img src="/assets/blue-dot/blue-dot-mark.svg" alt="" width={size} height={size} />;
}

export function Button({href, children, variant = 'light'}) {
  return (
    <a className={`bd-button ${variant}`} href={href}>
      {children}
    </a>
  );
}

// Black cut-out with curved shoulders; the middle stretches, the corners keep their curve.
export function Notch({bottom = false}) {
  const d = bottom ? 'M0 51C30 51 36 44 44 32 54 14 60 0 80 0V51Z' : 'M0 0V23C28 23 36 28 44 38 52 50 58 57 80 57V0Z';
  const corner = (side) => (
    <svg className={side} viewBox={bottom ? '0 0 80 51' : '0 0 80 57'} aria-hidden="true">
      <path d={d} />
    </svg>
  );
  return (
    <span className={`bd-notch-shape ${bottom ? 'bottom' : ''}`} aria-hidden="true">
      {corner('left')}
      <i />
      {corner('right')}
    </span>
  );
}

// Desktop: a notch at the top of the page that opens on hover or focus.
// Touch and small screens: logo plus a menu button.
function Nav() {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);
  const [left, right] = [navLinks.slice(0, 3), navLinks.slice(3)];
  const link = ([label, href]) => (
    <a key={label} href={href} onClick={() => setOpen(false)}>
      {label}
    </a>
  );
  return (
    <header className={`bd-nav ${open ? 'is-open' : ''}`}>
      <nav className="bd-notch" aria-label="Main navigation">
        <Notch />
        <div className="bd-notch-links">{left.map(link)}</div>
        <a className="bd-notch-mark" href="/" aria-label="Blue Dot home">
          <Mark />
        </a>
        <div className="bd-notch-links">{right.map(link)}</div>
      </nav>
      <div className="bd-mobile-bar">
        <a href="/" aria-label="Blue Dot home">
          <Mark size={28} />
        </a>
        <button
          ref={toggleRef}
          className="bd-burger"
          aria-expanded={open}
          aria-controls="bd-mobile-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen(!open)}
        >
          <span />
          <span />
          <span />
        </button>
      </div>
      <nav id="bd-mobile-menu" className="bd-mobile-menu" aria-label="Mobile navigation" hidden={!open}>
        {navLinks.map(link)}
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="bd-footer">
      <a className="bd-footer-brand" href="/" aria-label="Blue Dot home">
        <Mark size={26} />
        <span>blue dot</span>
      </a>
      <div className="bd-footer-main">
        <div>
          <p className="bd-footer-tagline">
            Making Automation
            <br />
            Simple and Reliable
          </p>
          <p className="bd-footer-news">Join our newsletter</p>
          <SignupForm offer="newsletter" submitLabel="Subscribe" variant="inline" />
        </div>
        <div className="bd-footer-cols">
          <div>
            <strong>Pages</strong>
            <a href="/">Home</a>
            <a href="/#work">Work</a>
            <a href="/3d">Listing Sales Machine</a>
            <a href="/agentify">Agentify</a>
            <a href="/about">About</a>
            <a href="/contact">Contact</a>
          </div>
          <div>
            <strong>Socials</strong>
            {socials.map(([label, href]) => (
              <a key={label} href={href} target="_blank" rel="noreferrer">
                {label}
              </a>
            ))}
          </div>
        </div>
      </div>
      <div className="bd-footer-bottom">
        <span>© {new Date().getFullYear()} The Blue Dot Agency</span>
        <span className="bd-footer-legal">
          <a href="/privacy-policy">Privacy Policy</a>
          <a href="/terms-and-conditions">Terms and Conditions</a>
        </span>
      </div>
      <PrivacyChoices />
    </footer>
  );
}

export function Shell({children}) {
  return (
    <div className="bd">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Nav />
      <main id="main">{children}</main>
      <Footer />
    </div>
  );
}
