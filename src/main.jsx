import {createRoot} from 'react-dom/client';
import {captureAttribution} from './lib/attribution.js';
import '@fontsource-variable/inter/opsz.css';
import './styles.css';
import {Site} from './site/Site.jsx';
import {LegalPage} from './legal.jsx';

captureAttribution();

// Keep these strings in sync with the static <head> of each route's index.html.
const pages = {
  '/': {
    title: 'The Blue Dot Agency | AI Automation and Premium Web Design',
    description:
      'AI automations made by engineers: voice receptionists, chatbots, booking, CRM and marketing automation, plus premium web design.',
  },
  '/contact': {
    title: 'Contact | The Blue Dot Agency',
    description: 'Have a project in mind? Email the Blue Dot team or book a call.',
  },
  '/about': {
    title: 'About | The Blue Dot Agency',
    description: 'Meet Randy and Iris, the Automation King and Brand Queen behind The Blue Dot Agency.',
  },
  '/privacy-policy': {
    title: 'Privacy Policy | The Blue Dot Agency',
    description: 'Privacy Policy for The Blue Dot Agency.',
  },
  '/terms-and-conditions': {
    title: 'Terms of Service | The Blue Dot Agency',
    description: 'Terms of Service for The Blue Dot Agency.',
  },
};

const query = new URLSearchParams(window.location.search).get('legal');
const path =
  query === 'privacy'
    ? '/privacy-policy'
    : query === 'terms'
      ? '/terms-and-conditions'
      : window.location.pathname.replace(/\/$/, '') || '/';
const page = pages[path] || {title: 'Page not found | The Blue Dot Agency', description: pages['/'].description};
const url = `https://www.thebluedotagency.com${path}`;

document.title = page.title;
document.querySelector('link[rel="canonical"]')?.setAttribute('href', url);
document.querySelector('meta[property="og:url"]')?.setAttribute('content', url);
for (const selector of [
  'meta[name="description"]',
  'meta[property="og:description"]',
  'meta[name="twitter:description"]',
])
  document.querySelector(selector)?.setAttribute('content', page.description);
for (const selector of ['meta[property="og:title"]', 'meta[name="twitter:title"]'])
  document.querySelector(selector)?.setAttribute('content', page.title);
if (!pages[path]) {
  const robots = document.createElement('meta');
  robots.name = 'robots';
  robots.content = 'noindex';
  document.head.appendChild(robots);
}

const legal = path === '/privacy-policy' ? 'privacy' : path === '/terms-and-conditions' ? 'terms' : null;
createRoot(document.getElementById('root')).render(legal ? <LegalPage type={legal} /> : <Site path={path} />);
