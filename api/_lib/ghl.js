// Shared by the website's GHL relays (/api/automationbuddy-lead, /api/signup).
// Vercel does not deploy files under an underscore folder as functions.
//
// One GHL connection: a Private Integration token in GHL_PRIVATE_TOKEN (contacts
// scope), the Blue Dot Live location and a fixed API host, so the token can only
// go to GHL. Every caller rebuilds its GHL writes from an allowlist; nothing here
// passes request data through unchecked.

// Fixed here, never from env or the request.
export const GHL_API = 'https://services.leadconnectorhq.com';
export const GHL_VERSION = '2021-07-28';
export const GHL_LOCATION_ID = '7yMJ0hc4ep51Mo5uIocj'; // Blue Dot Live
const PRODUCTION_ORIGINS = ['https://thebluedotagency.com', 'https://www.thebluedotagency.com'];

export function ghl(step, path, body, token, signal) {
  return request({method: 'POST', step, path, body, token, signal});
}

export function ghlPut(step, path, body, token, signal) {
  return request({method: 'PUT', step, path, body, token, signal});
}

export function ghlDelete(step, path, body, token, signal) {
  return request({method: 'DELETE', step, path, body, token, signal});
}

async function request({method, step, path, body, token, signal}) {
  let response;
  try {
    response = await fetch(`${GHL_API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Version: GHL_VERSION,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
      signal,
      redirect: 'error',
    });
  } catch {
    throw Object.assign(new Error('GHL unavailable'), {step});
  }
  if (!response.ok) {
    throw Object.assign(new Error('GHL error'), {step, status: response.status, reason: await ghlReason(response)});
  }
  return response.json().catch(() => null);
}

export function contactIdFrom(upsert) {
  const contactId = upsert?.contact?.id;
  if (typeof contactId !== 'string' || !/^[A-Za-z0-9]{1,64}$/.test(contactId)) {
    throw Object.assign(new Error('bad contact id'), {step: 'upsert-response'});
  }
  return contactId;
}

export function ghlToken() {
  const token = process.env.GHL_PRIVATE_TOKEN;
  return typeof token === 'string' && /^[\w-]{20,200}$/.test(token) ? token : null;
}

// Production domains plus this deployment's own Vercel URLs (previews),
// never every *.vercel.app site.
export function allowedOrigins() {
  const own = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL].filter(Boolean).map((host) => `https://${host}`);
  return [...PRODUCTION_ORIGINS, ...own];
}

// Origin, method and JSON checks every relay runs first. Returns true when it
// already answered the request.
export function rejectRequest(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ok: false});
    return true;
  }
  if (!allowedOrigins().includes(req.headers.origin)) {
    res.status(403).json({ok: false});
    return true;
  }
  const mediaType = String(req.headers['content-type'] || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (mediaType !== 'application/json') {
    res.status(415).json({ok: false});
    return true;
  }
  return false;
}

// Vercel sets x-vercel-forwarded-for itself; the plain header can carry client-supplied entries.
export function clientIp(req) {
  return String(
    req.headers['x-vercel-forwarded-for'] || req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '',
  )
    .split(',')[0]
    .trim();
}

// Best-effort limiter. Serverless instances do not share memory, so this only
// slows bursts that hit one instance; pair it with a Vercel WAF rate-limit rule
// for a real cap.
export function createLimiter(windowMs) {
  const hits = new Map();
  return function limited(key, max) {
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((time) => now - time < windowMs);
    recent.push(now);
    // Re-insert so Map order runs least to most recently used, then evict from the
    // old end. Clearing everything at once would let a flood reset every counter.
    hits.delete(key);
    hits.set(key, recent);
    for (const oldest of hits.keys()) {
      if (hits.size <= 5000) break;
      hits.delete(oldest);
    }
    return recent.length > max;
  };
}

export function cleanEmail(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

// Visitor text lands in GHL emails and contact exports. Drop angle brackets so it
// can't become HTML, defang links (no scheme, "example[.]com") so a forged request
// can't send clickable URLs from Blue Dot's domain, and neutralize a leading
// = + - @ tab or carriage return so a spreadsheet won't run it as a formula.
export function text(value, max) {
  if (typeof value !== 'string') return '';
  const clean = value
    .replace(/[<>]/g, '')
    .replace(/\b[a-z][a-z0-9+.-]*:\/\//gi, '')
    .replace(/([a-z0-9-])\.(?=[a-z]{2,}\b)/gi, '$1[.]')
    .trim()
    .slice(0, max);
  return /^[=+\-@\t\r]/.test(clean) ? `'${clean}` : clean;
}

// GHL's error `message` (for example "Invalid JWT"), cut short and stripped of
// anything that looks like an email or a token, so a log line can't leak either.
async function ghlReason(response) {
  try {
    const {message} = await response.json();
    const reason = Array.isArray(message) ? message.join('; ') : String(message ?? '');
    return reason
      .replace(/[^\s@]+@[^\s@]+/g, '[email]')
      .replace(/\b(?:pit-|Bearer\s+)?[\w-]{24,}\b/g, '[redacted]')
      .slice(0, 160);
  } catch {
    return '';
  }
}
