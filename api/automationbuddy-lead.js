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
// add a note with the answers and lead source, then add the tags. A 4th call sets
// the lead source fields once their GHL ids exist (api/_lib/attribution.js). Tags go last because a tag starts
// the Lead capture workflow, which needs the fields already set. Two rules protect
// contacts that already exist, since anyone can type any email:
// - Never send `tags` on the upsert: GHL replaces every tag the contact has.
// - Never send names, company or website: a stranger could overwrite a client's.
// A returning quiz taker (the upsert shows they already have `automation-buddy`)
// also gets `buddy-rescore`, removed first so GHL sees a new tag. That starts the
// GHL "Buddy re-score" workflow, which runs Fit score on the new answers, because
// Lead capture only starts when `automation-buddy` itself is new.
import {FIX_TITLES} from '../src/lib/automationbuddy.js';
import {agentifyGhlCustomFields, ghlCustomFields} from '../src/lib/automationbuddy-ghl.js';
import {OFFER_TITLES} from '../src/lib/automationbuddy-realestate.js';
import {
  GHL_LOCATION_ID,
  cleanEmail,
  clientIp,
  contactIdFrom,
  createLimiter,
  ghl,
  ghlDelete,
  ghlPut,
  ghlToken,
  rejectRequest,
  text,
} from './_lib/ghl.js';
import {attributionFields, attributionNote, cleanAttribution} from './_lib/attribution.js';
import {isBot} from './_lib/bot.js';

// Idea ids and titles the two quiz pages can send. Anything else is dropped, so a
// forged request can't choose the headline text that lands in the CRM.
const IDEA_TITLES = {...FIX_TITLES, ...OFFER_TITLES};

const GHL_TIMEOUT_MS = 9000; // shared by all 3 calls of one request
const MAX_BYTES = 20000;
// Must match CONSENT_LABEL in src/lib/automationbuddy.js, the checkbox the visitor sees.
const CONSENT_TEXT = 'Send me Blue Dot updates too. I can unsubscribe any time.';
const ROUTES = ['call', 'starter'];
// Only the events and buttons the pages actually send. Anything else is
// rejected, so a forged request can't reach other branches of the GHL workflows.
const BUTTON_TAGS = {'book-call': 'clicked-booking'}; // starts the GHL Hand-raiser workflow
// Starts the GHL "Automation Buddy | Results map email" workflow, which emails the
// visitor their 3 fixes. /automationbuddy only: /agentify shows a different plan and
// GHL can't tell the two quizzes apart by their fields.
const MAP_EMAIL_TAG = 'buddy-map-requested';
// Lead capture starts on this tag, but only the first time a contact gets it.
const LEAD_TAG = 'automation-buddy';
// Starts the GHL "BD Funnel | Buddy re-score" workflow for a returning quiz taker.
const RESCORE_TAG = 'buddy-rescore';

// Bot protection, in order: honeypot (quietly dropped), Vercel BotID (403), then
// per-IP and per-email limits (429). The Vercel WAF rule (5 POSTs/60 s per IP,
// shared with /api/signup) is the real cap.
// Best-effort limiter. Serverless instances do not share memory, so this only
// slows bursts that hit one instance; pair it with a Vercel WAF rate-limit rule
// on /api/automationbuddy-lead for a real cap.
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMITS = {ip: 20, email: 6};
const limited = createLimiter(RATE_WINDOW_MS);
// Map ids already written, so a double click or retry doesn't add a second note.
const done = new Map();

// Tests pass their own bot check; the deployed function uses BotID.
export function createHandler({botCheck = isBot} = {}) {
  return (req, res) => handle(req, res, botCheck);
}

export default createHandler();

async function handle(req, res, botCheck) {
  if (rejectRequest(req, res)) return res;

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

  try {
    if (await botCheck(req)) return res.status(403).json({ok: false});
  } catch (error) {
    console.error('Automation Buddy bot check failed', error?.message || '');
    return res.status(503).json({ok: false});
  }

  const ip = clientIp(req);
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
  const contactId = contactIdFrom(upsert);
  const sourceFields = payload.attribution ? attributionFields(payload.attribution, upsert) : [];
  if (sourceFields.length) {
    try {
      await ghlPut('source', `/contacts/${contactId}`, {customFields: sourceFields}, token, signal);
    } catch (error) {
      // The note still records the source; the lead must not fail over it.
      console.error('Automation Buddy GHL source fields failed', error?.status || '');
    }
  }
  if (payload.note) {
    try {
      await ghl('note', `/contacts/${contactId}/notes`, {body: payload.note}, token, signal);
    } catch (error) {
      // The note is for the team; the tags still start the workflow without it.
      console.error('Automation Buddy GHL note failed', error?.status || '');
    }
  }
  const tags = await withRescore(payload, upsert, contactId, token, signal);
  await ghl('tags', `/contacts/${contactId}/tags`, {tags}, token, signal);
}

// A returning quiz taker: remove buddy-rescore so adding it again counts as new.
async function withRescore(payload, upsert, contactId, token, signal) {
  if (payload.event !== 'email' || !hasTag(upsert, LEAD_TAG)) return payload.tags;
  try {
    await ghlDelete('rescore-reset', `/contacts/${contactId}/tags`, {tags: [RESCORE_TAG]}, token, signal);
  } catch (error) {
    // Adding it below still works when the contact didn't have it yet.
    console.error('Automation Buddy GHL rescore reset failed', error?.status || '');
  }
  return [...payload.tags, RESCORE_TAG];
}

// The upsert returns the contact's tags as they were before this request.
function hasTag(upsert, tag) {
  const tags = upsert?.contact?.tags;
  return Array.isArray(tags) && tags.some((t) => typeof t === 'string' && t.trim().toLowerCase() === tag);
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
  const attribution = cleanAttribution(body.attribution);
  return {
    event,
    email,
    map_id: mapId,
    customFields,
    attribution,
    note: buildNote({body, mapId, page, route, ideas, attribution}),
    tags: [LEAD_TAG, ...(route ? [`route-${route}`] : []), ...(page === 'automationbuddy' ? [MAP_EMAIL_TAG] : [])],
  };
}

// Plain text for the contact's notes. Every value goes through text() or number(),
// and idea titles come from IDEA_TITLES, never from the request.
function buildNote({body, mapId, page, route, ideas, attribution}) {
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
    attributionNote(attribution),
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

function cleanMapId(value) {
  return typeof value === 'string' && /^[0-9a-f]{16}$/.test(value) ? value : null;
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

function wasDone(key) {
  const time = done.get(key);
  return time !== undefined && Date.now() - time < RATE_WINDOW_MS;
}

function markDone(key) {
  done.set(key, Date.now());
  if (done.size > 5000) done.delete(done.keys().next().value);
}
