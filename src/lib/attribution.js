// Where a website lead came from: the utm_ tags on the link, the referring site and
// the first page of the visit. Every page entry calls captureAttribution() on load;
// the lead and signup forms send readAttribution() with the lead, and the relays
// save it to the GHL contact (api/_lib/attribution.js).
//
// First touch per browser tab session: the first page of the visit is kept in
// sessionStorage, so a visitor who lands from a tagged link and fills a form two
// pages later still sends that link's tags. Nothing is sent anywhere until the
// visitor submits a form. The referrer keeps only the site and path, never its query.

export const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
const STORE_KEY = 'blue-dot-first-touch';
const MAX = 100;

export function touchFrom(href, referrer) {
  let url;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  const touch = {};
  for (const key of UTM_KEYS) {
    const value = url.searchParams.get(key);
    if (value && value.trim()) touch[key] = value.trim().slice(0, MAX);
  }
  const ref = externalReferrer(referrer, url.hostname);
  if (ref) touch.referrer = ref;
  touch.landing_page = url.pathname.slice(0, 120);
  return touch;
}

function externalReferrer(referrer, ownHost) {
  if (!referrer) return '';
  try {
    const ref = new URL(referrer);
    if (!/^https?:$/.test(ref.protocol)) return '';
    const bare = (host) => host.replace(/^www\./, '');
    if (bare(ref.hostname) === bare(ownHost)) return '';
    return `${ref.hostname}${ref.pathname === '/' ? '' : ref.pathname}`.slice(0, 200);
  } catch {
    return '';
  }
}

function read() {
  try {
    const value = JSON.parse(sessionStorage.getItem(STORE_KEY) || 'null');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

// Keeps the first touch of the session. A later tagged link in the same session
// replaces an untagged first touch, so a campaign click is never lost to a direct visit.
export function captureAttribution() {
  if (typeof window === 'undefined') return;
  const touch = touchFrom(window.location.href, document.referrer);
  if (!touch) return;
  const saved = read();
  const tagged = (t) => Boolean(t && (UTM_KEYS.some((key) => t[key]) || t.referrer));
  if (saved && (tagged(saved) || !tagged(touch))) return;
  try {
    sessionStorage.setItem(STORE_KEY, JSON.stringify(touch));
  } catch {
    // Storage off: readAttribution() falls back to the current page.
  }
}

export function readAttribution() {
  if (typeof window === 'undefined') return {};
  return read() || touchFrom(window.location.href, document.referrer) || {};
}
