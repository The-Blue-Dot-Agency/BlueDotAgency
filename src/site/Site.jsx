import {lazy, Suspense} from 'react';
import {bookingUrl, email} from './content.js';
import {Shell} from './Layout.jsx';
import {Home} from './Home.jsx';

// Only /about loads the About page's code, styles and fonts.
const About = lazy(() => import('./About.jsx'));

function Contact() {
  return (
    <section className="bd-page bd-wrap" aria-labelledby="contact-title">
      <p className="bd-tag blue">Contact</p>
      <h1 id="contact-title">
        Have a Project in
        <br />
        Mind? Let’s Talk
      </h1>
      <div className="bd-contact-rows">
        <a href={`mailto:${email}`}>
          <strong>Email</strong>
          <span>{email}</span>
        </a>
        <a href={bookingUrl}>
          <strong>Prefer to talk?</strong>
          <span>Book a Call</span>
        </a>
      </div>
    </section>
  );
}

function Page({path}) {
  if (path === '/contact') return <Contact />;
  if (path === '/about') {
    return (
      <Suspense fallback={null}>
        <About />
      </Suspense>
    );
  }
  return <Home />;
}

// Unknown URLs never get here in production: Vercel serves public/404.html.
export function Site({path}) {
  return (
    <Shell>
      <Page path={path} />
    </Shell>
  );
}
