// /3d only: keep first-touch attribution, and add utm_ tags to the apply email.
import {captureAttribution} from '../lib/attribution.js';

captureAttribution();

const tags = [...new URLSearchParams(window.location.search)]
  .filter(([key]) => key.startsWith('utm_'))
  .map(([, value]) => value.slice(0, 60))
  .join(' / ');
if (tags) {
  for (const link of document.querySelectorAll('a[data-booking]')) link.href += encodeURIComponent(`\n\nRef: ${tags}`);
}
