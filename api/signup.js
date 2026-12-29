// Website signup relay (Vercel function): the footer newsletter and the free guide
// pages. Same GHL connection and rules as /api/automationbuddy-lead (api/_lib/ghl.js).
//
// The browser sends {offer, first_name, email, consent, website, elapsed_ms}. The
// server picks the tags from OFFER_TAGS; a request can't name its own tags, which
// would let it start any GHL workflow.
//
// Each signup: upsert the contact by email only, fill the first name only if the
// contact has none (anyone can type any email, so never overwrite a contact's
// details), add a note with the consent wording, then add the tags. Tags go last
// because they start the GHL workflows.
//
// Bot protection, in order: honeypot field and minimum fill time (quietly dropped),
// Vercel BotID (403), then per-IP and per-email limits (429). The limits live in one
// instance's memory; the Vercel WAF rate-limit rule on /api/signup is the real cap.
import {checkBotId} from 'botid/server';
import {SIGNUP_OFFERS, consentText} from '../src/lib/signup.js';
import {
  GHL_LOCATION_ID,
  cleanEmail,
  clientIp,
  contactIdFrom,
  createLimiter,
  ghl,
  ghlPut,
  ghlToken,
  rejectRequest,
  text,
} from './_lib/ghl.js';
import {attributionFields, attributionNote, cleanAttribution} from './_lib/attribution.js';

// The signup-* tags start the GHL workflows (triggers set 2026-12-27/28); keep this
// list in step with them. src-lead-magnet keeps Auto-enroll off guide signups.
export const OFFER_TAGS = {
  newsletter: ['signup-newsletter'], // Newsletter source tag 91f5677e (adds src-organic)
  'shot-guide': ['src-lead-magnet', 'signup-shot-guide'], // Free Shot Guide Delivery 7bc35148
  'startup-skills': ['src-lead-magnet', 'signup-40-startup-skills'], // 40 Startup Skills | Website signup to Guide 0b8d7a65
  skills: ['src-lead-magnet', 'signup-master-these-skills'], // no workflow yet
  'starter-kit': ['src-lead-magnet', 'signup-starter-kit'], // no workflow yet
};

const GHL_TIMEOUT_MS = 9000; // shared by all calls of one request
const MAX_BYTES = 3000; // room for the lead source (about 700 characters at most)
const MIN_FILL_MS = 1500; // faster than a person can type a name and email
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMITS = {ip: 10, email: 3};

async function isBot(req) {
  // Plain Node handler, so BotID needs the request headers passed in.
  const verdict = await checkBotId({advancedOptions: {headers: req.headers}});
  return verdict.isBot && !verdict.isVerifiedBot;
}

// Tests pass their own bot check; the deployed function uses BotID.
export function createHandler({botCheck = isBot} = {}) {
  const limited = createLimiter(RATE_WINDOW_MS);
  const done = new Map(); // offer:email already written, so a retry doesn't repeat it

  return async function handler(req, res) {
    if (rejectRequest(req, res)) return res;

    const token = ghlToken();
    if (!token) return res.status(503).json({ok: false, reason: 'not-configured'});

    const {payload, status} = readBody(req.body);
    if (!payload) return res.status(status).json({ok: status === 200});

    try {
      if (await botCheck(req)) return res.status(403).json({ok: false});
    } catch (error) {
      console.error('Signup bot check failed', error?.message || '');
      return res.status(503).json({ok: false});
    }

    const ip = clientIp(req);
    if (limited(`ip:${ip || 'unknown'}`, RATE_LIMITS.ip) || limited(`email:${payload.email}`, RATE_LIMITS.email)) {
      return res.status(429).json({ok: false});
    }

    const doneKey = `${payload.offer}:${payload.email}`;
    const doneAt = done.get(doneKey);
    if (doneAt !== undefined && Date.now() - doneAt < RATE_WINDOW_MS) return res.status(200).json({ok: true});

    try {
      await writeSignup(payload, token);
      done.set(doneKey, Date.now());
      if (done.size > 5000) done.delete(done.keys().next().value);
      return res.status(200).json({ok: true});
    } catch (error) {
      // Step, status and GHL's short error message only: never the token or contact data.
      console.error('Signup GHL write failed', error?.step || 'network', error?.status || '', error?.reason || '');
      return res.status(502).json({ok: false});
    }
  };
}

export default createHandler();

function readBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return {status: 400};
  if (JSON.stringify(body).length > MAX_BYTES) return {status: 413};
  // Honeypot or an instant submit: answer as if it worked, so bots learn nothing.
  if (body.website || !(Number(body.elapsed_ms) >= MIN_FILL_MS)) return {status: 200};
  const payload = buildPayload(body);
  return payload ? {payload} : {status: 400};
}

function buildPayload(body) {
  const offer = typeof body.offer === 'string' && Object.hasOwn(OFFER_TAGS, body.offer) ? body.offer : null;
  const email = cleanEmail(body.email);
  if (!offer || !email) return null;
  const consent = body.consent === true;
  if (SIGNUP_OFFERS[offer].consentRequired && !consent) return null;
  // Letters, spaces, apostrophes and hyphens only: this lands in email greetings.
  const firstName = text(body.first_name, 40)
    .replace(/[^\p{L}\p{M}' -]/gu, '')
    .trim();
  const attribution = cleanAttribution(body.attribution);
  return {
    offer,
    email,
    firstName,
    attribution,
    tags: OFFER_TAGS[offer],
    note: [
      `Website signup: ${SIGNUP_OFFERS[offer].name} (${SIGNUP_OFFERS[offer].page})`,
      `Marketing consent: ${consent ? 'yes' : 'no'} ("${consentText(offer)}") at ${new Date().toISOString()}`,
      attributionNote(attribution),
    ].join('\n'),
  };
}

async function writeSignup(payload, token) {
  const signal = AbortSignal.timeout(GHL_TIMEOUT_MS);
  const upsert = await ghl(
    'upsert',
    '/contacts/upsert',
    {locationId: GHL_LOCATION_ID, email: payload.email},
    token,
    signal,
  );
  const contactId = contactIdFrom(upsert);

  const update = {};
  if (payload.firstName && !upsert.contact.firstName) update.firstName = payload.firstName;
  if (upsert.new === true) update.source = 'Website signup';
  const sourceFields = attributionFields(payload.attribution, upsert);
  if (sourceFields.length) update.customFields = sourceFields;
  if (Object.keys(update).length) {
    try {
      await ghlPut('name', `/contacts/${contactId}`, update, token, signal);
    } catch (error) {
      // The signup still counts without it; the tags start the workflow.
      console.error('Signup GHL name update failed', error?.status || '');
    }
  }

  try {
    await ghl('note', `/contacts/${contactId}/notes`, {body: payload.note}, token, signal);
  } catch (error) {
    console.error('Signup GHL note failed', error?.status || '');
  }

  await ghl('tags', `/contacts/${contactId}/tags`, {tags: payload.tags}, token, signal);
}
