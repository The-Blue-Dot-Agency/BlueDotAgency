// Automation Buddy lead relay (Vercel function).
// The browser posts here; this writes the lead into GoHighLevel through the GHL
// API, so the GHL token never ships to visitors. Set GHL_PRIVATE_TOKEN in Vercel
// (Production only): a Private Integration token with the contacts scope.
//
// The GHL writes are rebuilt from an allowlist per event: unknown fields are
// dropped, and tags, consent text and source are set here, never taken from the
// request. That keeps callers from applying arbitrary GHL tags (which can trigger
// unrelated workflows) or inventing consent wording.
//
// Each lead is 3 calls: upsert the contact by email (the 4 quiz fields only),
// add a note with the answers, then add the tags. Tags go last because a tag starts
// the Lead capture workflow, which needs the fields already set. Two rules protect
// contacts that already exist, since anyone can type any email:
// - Never send `tags` on the upsert: GHL replaces every tag the contact has.
// - Never send names, company or website: a stranger could overwrite a client's.
import {FIX_TITLES} from '../src/lib/automationbuddy.js';
import {agentifyGhlCustomFields, ghlCustomFields} from '../src/lib/automationbuddy-ghl.js';
import {OFFER_TITLES} from '../src/lib/automationbuddy-realestate.js';

// Idea ids and titles the two quiz pages can send. Anything else is dropped, so a
// forged request can't choose the headline text that lands in the CRM.
const IDEA_TITLES = {...FIX_TITLES, ...OFFER_TITLES};

// Fixed here, never from env or the request, so the token can only go to GHL.
const GHL_API = 'https://services.leadconnectorhq.com';
const GHL_VERSION = '2021-07-28';
const GHL_LOCATION_ID = '7yMJ0hc4ep51Mo5uIocj'; // Blue Dot Live
const GHL_TIMEOUT_MS = 9000; // shared by all 3 calls of one request
const PRODUCTION_ORIGINS = ['https://thebluedotagency.com', 'https://www.thebluedotagency.com'];
const MAX_BYTES = 20000;
// Must match CONSENT_LABEL in src/lib/automationbuddy.js, the checkbox the visitor sees.
const CONSENT_TEXT = 'Send me Blue Dot updates too. I can unsubscribe any time.';
const ROUTES = ['call', 'starter'];
// Only the events and buttons the pages actually send. Anything else is
// rejected, so a forged request can't reach other branches of the GHL workflows.
const BUTTON_TAGS = {'book-call': 'clicked-booking'}; // starts the GHL Hand-raiser workflow

// Best-effort limiter. Serverless instances do not share memory, so this only
// slows bursts that hit one instance; pair it with a Vercel WAF rate-limit rule
// on /api/automationbuddy-lead for a real cap.
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMITS = {ip: 20, email: 6};
const hits = new Map();
// Map ids already written, so a double click or retry doesn't add a second note.
const done = new Map();

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ok: false});
  }
  if (!allowedOrigins().includes(req.headers.origin)) {
    return res.status(403).json({ok: false});
  }
  const mediaType = String(req.headers['content-type'] || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (mediaType !== 'application/json') {
    return res.status(415).json({ok: false});
  }

  const token = ghlToken();
  if (!token) return res.status(503).json({ok: false, reason: 'not-configured'});

  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ok: false});
  }
  if (JSON.stringify(body).length > MAX_BYTES) return res.status(413).json({ok: false});
  if (body.website) return res.status(200).json({ok: true}); // honeypot: quietly drop bots

  const payload = buildPayload(body);
  if (!payload) return res.status(400).json({ok: false});

  // Vercel sets x-vercel-forwarded-for itself; the plain header can carry client-supplied entries.
  const ip = String(
    req.headers['x-vercel-forwarded-for'] || req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '',
  )
    .split(',')[0]
    .trim();
  if (
    limited(`ip:${ip || 'unknown'}`, RATE_LIMITS.ip) ||
    (payload.email && limited(`email:${payload.email}`, RATE_LIMITS.email))
  ) {
    return res.status(429).json({ok: false});
  }

  const doneKey = `${payload.event}:${payload.map_id}`;
  if (wasDone(doneKey)) return res.status(200).json({ok: true});

  try {
    await writeLead(payload, token);
    markDone(doneKey);
    return res.status(200).json({ok: true});
  } catch (error) {
    // Step, status and GHL's short error message only: never the token, the request
    // or the rest of GHL's response, which can echo contact data.
    console.error(
      'Automation Buddy GHL write failed',
      error?.step || 'network',
      error?.status || '',
      error?.reason || '',
    );
    return res.status(502).json({ok: false});
  }
}

async function writeLead(payload, token) {
  const signal = AbortSignal.timeout(GHL_TIMEOUT_MS);
  const upsert = await ghl(
    'upsert',
    '/contacts/upsert',
    {
      locationId: GHL_LOCATION_ID,
      email: payload.email,
      ...(payload.customFields?.length ? {customFields: payload.customFields} : {}),
      source: 'Automation Buddy',
    },
    token,
    signal,
  );
  const contactId = upsert?.contact?.id;
  if (typeof contactId !== 'string' || !/^[A-Za-z0-9]{1,64}$/.test(contactId)) {
    throw Object.assign(new Error('bad contact id'), {step: 'upsert-response'});
  }
  if (payload.note) {
    try {
      await ghl('note', `/contacts/${contactId}/notes`, {body: payload.note}, token, signal);
    } catch (error) {
      // The note is for the team; the tags still start the workflow without it.
      console.error('Automation Buddy GHL note failed', error?.status || '');
    }
  }
  await ghl('tags', `/contacts/${contactId}/tags`, {tags: payload.tags}, token, signal);
}

async function ghl(step, path, body, token, signal) {
  let response;
  try {
    response = await fetch(`${GHL_API}${path}`, {
      method: 'POST',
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

// Production domains plus this deployment's own Vercel URLs (previews),
// never every *.vercel.app site.
function allowedOrigins() {
  const own = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL].filter(Boolean).map((host) => `https://${host}`);
  return [...PRODUCTION_ORIGINS, ...own];
}

function ghlToken() {
  const token = process.env.GHL_PRIVATE_TOKEN;
  return typeof token === 'string' && /^[\w-]{20,200}$/.test(token) ? token : null;
}

function buildPayload(body) {
  if (body.event === 'email') return contactPayload(body, 'email');
  if (body.event === 'click') return clickPayload(body);
  return null;
}

function contactPayload(body, event) {
  const email = cleanEmail(body.email);
  const mapId = cleanMapId(body.map_id);
  if (!email || !mapId) return null;
  const route = ROUTES.includes(body.route) ? body.route : '';
  const page = body.page === 'agentify' ? 'agentify' : 'automationbuddy';
  // Exact-match lookups and fixed outputs, so raw values are safe here.
  const customFields =
    page === 'agentify'
      ? agentifyGhlCustomFields({
          role: body.sub_type,
          team_size: body.team_size,
          leads_per_month: number(body.leads_per_month),
        })
      : ghlCustomFields({
          niche: body.business_type,
          team_size: body.team_size,
          jobs_per_week: body.jobs_per_week,
          lead_volume: body.lead_volume,
        });
  const ideas = list(body.top_3_ideas, 3)
    .filter((idea) => typeof idea?.id === 'string' && Object.hasOwn(IDEA_TITLES, idea.id))
    .map((idea) => ({
      title: IDEA_TITLES[idea.id].includes(idea.title) ? idea.title : IDEA_TITLES[idea.id][0],
      right_now: text(idea.right_now, 300),
      hours: number(idea.hours),
    }));
  return {
    event,
    email,
    map_id: mapId,
    customFields,
    note: buildNote({body, mapId, page, route, ideas}),
    tags: ['automation-buddy', ...(route ? [`route-${route}`] : [])],
  };
}

// Plain text for the contact's notes. Every value goes through text() or number(),
// and idea titles come from IDEA_TITLES, never from the request.
function buildNote({body, mapId, page, route, ideas}) {
  const line = (label, value) => (value === '' || value === null || value === undefined ? '' : `${label}: ${value}`);
  const estimates = ['estimate_1', 'estimate_2', 'estimate_3', 'estimate_total']
    .map((key) => [key, number(body[key])])
    .filter(([, value]) => value !== null)
    .map(([key, value]) => `${key} ${value}`)
    .join(', ');
  const painText = pains(body.top_pains)
    .concat(pains(body.busywork_picks))
    .map((pain) => (typeof pain === 'string' ? pain : pain.label))
    .filter(Boolean)
    .join(', ');
  return [
    `Automation Buddy (/${page}), map ${mapId}`,
    line('Summary', text(body.summary, 400)),
    ...ideas.map((idea, i) =>
      [`Fix ${i + 1}: ${idea.title}`, idea.right_now, idea.hours === null ? '' : `${idea.hours} h`]
        .filter(Boolean)
        .join(' | '),
    ),
    line('Business type', text(body.business_type, 80)),
    line('Sub type', text(body.sub_type, 80)),
    line('Team size', text(body.team_size, 60)),
    line('Lead volume', text(body.lead_volume, 60)),
    line('Jobs per week', text(body.jobs_per_week, 60)),
    line('Revenue', text(body.revenue_range, 60)),
    line('Tools', text(body.tools, 600)),
    line('Pains', painText),
    line(
      'Matched starters',
      list(body.matched_starters, 3)
        .map((name) => text(name, 120))
        .filter(Boolean)
        .join(', '),
    ),
    line('Estimates', estimates),
    line('Route', route),
    `Marketing consent: ${body.consent === true ? 'yes' : 'no'} ("${CONSENT_TEXT}") at ${new Date().toISOString()}`,
  ]
    .filter(Boolean)
    .join('\n')
    .slice(0, 4000);
}

function clickPayload(body) {
  const email = cleanEmail(body.email);
  const mapId = cleanMapId(body.map_id);
  const button = typeof body.button === 'string' ? body.button : '';
  const tag = Object.hasOwn(BUTTON_TAGS, button) ? BUTTON_TAGS[button] : null;
  if (!email || !mapId || !tag) return null;
  return {event: 'click', email, map_id: mapId, tags: [tag]};
}

function cleanEmail(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

function cleanMapId(value) {
  return typeof value === 'string' && /^[0-9a-f]{16}$/.test(value) ? value : null;
}

// Visitor text lands in GHL emails and contact exports. Drop angle brackets so it
// can't become HTML, defang links (no scheme, "example[.]com") so a forged request
// can't send clickable URLs from Blue Dot's domain, and neutralize a leading
// = + - @ tab or carriage return so a spreadsheet won't run it as a formula.
function text(value, max) {
  if (typeof value !== 'string') return '';
  const clean = value
    .replace(/[<>]/g, '')
    .replace(/\b[a-z][a-z0-9+.-]*:\/\//gi, '')
    .replace(/([a-z0-9-])\.(?=[a-z]{2,}\b)/gi, '$1[.]')
    .trim()
    .slice(0, max);
  return /^[=+\-@\t\r]/.test(clean) ? `'${clean}` : clean;
}

function number(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function list(value, max) {
  return Array.isArray(value) ? value.slice(0, max) : [];
}

function pains(value) {
  return list(value, 15).map((pain) =>
    typeof pain === 'string'
      ? text(pain, 120)
      : {key: text(pain?.key, 40), label: text(pain?.label, 120), hours: number(pain?.hours)},
  );
}

function limited(key, max) {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((time) => now - time < RATE_WINDOW_MS);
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
}

function wasDone(key) {
  const time = done.get(key);
  return time !== undefined && Date.now() - time < RATE_WINDOW_MS;
}

function markDone(key) {
  done.set(key, Date.now());
  if (done.size > 5000) done.delete(done.keys().next().value);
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
