// Auto-invoice core, used by /api/auto-invoice.
//
// When a deal reaches the Send invoice stage, GHL's "BD Funnel | Send invoice"
// workflow calls /api/auto-invoice. This creates a DRAFT invoice for the deal
// value. It never sends it: a person reviews the draft (or changes it to the
// deposit) and sends it from GHL, so no invoice goes out without a person.
//
// The webhook body is only a hint. The deal and contact are re-read from the
// GHL API with a separate token (GHL_INVOICE_TOKEN: invoices read/write,
// opportunities and contacts read-only), not the website's contacts token.
// Every check fails closed: an unexpected shape from GHL means no draft.

import {timingSafeEqual} from 'node:crypto';
import {GHL_API, GHL_LOCATION_ID, GHL_VERSION} from './ghl.js';

// Fixed here, never from env or the request.
export const PIPELINE_ID = 'vKTBDEM7IiUOd9HgcMXf'; // Client acquisition
export const SEND_INVOICE_STAGE_ID = '6ee59f22-6815-4640-8ae0-598fd866c6d5';
export const BILLING_TYPE_FIELD_ID = 'fm2kA75NCNiXZUWP19Tt';
export const INVOICE_USER_ID = 'i99hEIz6jJ60CMFt4dec'; // Iris, sender of record
export const MIN_AMOUNT = 1;
export const MAX_AMOUNT = 100000;
export const MAX_BODY = 32 * 1024; // architecture §9 H-1
export const TIMEOUT_MS = 9000; // same budget as the other relays
export const DUE_DAYS = 7;
export const TIME_ZONE = 'America/Los_Angeles';
const PAGE_SIZE = 100;
const MAX_PAGES = 10;
const BUSINESS = {
  name: 'The Blue Dot Agency',
  phoneNo: '',
  logoUrl: 'https://www.thebluedotagency.com/assets/blue-dot/favicon-512.png',
};
export const ID = /^[A-Za-z0-9]{10,40}$/;
const AMOUNT = /^\d{1,6}(\.\d{1,2})?$/;

// Returns null when the function is not configured. AUTO_INVOICE_SECRET_NEXT is
// accepted alongside the current secret so the secret can be rotated without
// downtime: set NEXT in Vercel, switch the GHL step, then promote NEXT.
export function settings(env = process.env) {
  const token = (env.GHL_INVOICE_TOKEN || '').trim();
  const secrets = [env.AUTO_INVOICE_SECRET, env.AUTO_INVOICE_SECRET_NEXT]
    .map((value) => (value || '').trim())
    .filter((value) => value.length >= 32);
  if (!/^[\w-]{20,200}$/.test(token) || !secrets.length) return null;
  return {token, secrets, liveMode: env.GHL_INVOICE_LIVE_MODE === 'true'}; // default: Stripe test mode
}

export function checkSecret(header, secrets) {
  const match = /^Bearer (.+)$/.exec(header || '');
  if (!match) return false;
  const given = Buffer.from(match[1]);
  // Compare against every configured secret so timing doesn't reveal which one matched.
  return secrets.reduce((ok, secret) => {
    const expected = Buffer.from(secret);
    return (given.length === expected.length && timingSafeEqual(given, expected)) || ok;
  }, false);
}

// Accepts the GHL "Webhook" action payload (contact and workflow context plus our
// customData.opportunityId) or a direct call {"opportunityId": "..."} with that key only.
// Only the opportunity id is used.
export function readOpportunityId(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  let id;
  const custom = body.customData;
  if (custom && typeof custom === 'object' && !Array.isArray(custom)) {
    id = custom.opportunityId;
  } else {
    const keys = Object.keys(body);
    if (keys.length !== 1 || keys[0] !== 'opportunityId') return null;
    id = body.opportunityId;
  }
  return typeof id === 'string' && ID.test(id) ? id : null;
}

function client(token, fetchImpl, signal) {
  return async (method, path, body) => {
    const route = path
      .split('?')[0]
      .split('/')
      .map((part, index) => (index > 1 && ID.test(part) ? ':id' : part))
      .join('/');
    const step = `${method} ${route}`;
    let response;
    try {
      response = await fetchImpl(`${GHL_API}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          Version: GHL_VERSION,
          Accept: 'application/json',
          ...(body ? {'Content-Type': 'application/json'} : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        redirect: 'error',
        signal,
      });
    } catch {
      throw Object.assign(new Error('GHL unavailable'), {step});
    }
    if (!response.ok) throw Object.assign(new Error('GHL error'), {step, status: response.status});
    return response.json().catch(() => null);
  };
}

// The Billing type value, or undefined when the field is missing or empty. Any
// other shape (array, number, object) is returned as-is so the caller skips it.
function billingType(opportunity) {
  const fields = Array.isArray(opportunity.customFields) ? opportunity.customFields : [];
  const field = fields.find((item) => item && item.id === BILLING_TYPE_FIELD_ID);
  if (!field) return undefined;
  const value = field.fieldValueString ?? field.fieldValue ?? field.fieldValueArray ?? field.value;
  return value === null || value === undefined || value === '' ? undefined : value;
}

// Dollars from GHL's monetaryValue, rounded to cents, or null when it is not a plain amount.
export function dealAmount(opportunity) {
  const raw = opportunity.monetaryValue;
  if (typeof raw !== 'number' && typeof raw !== 'string') return null;
  const text = typeof raw === 'number' ? String(raw) : raw.trim();
  if (!AMOUNT.test(text)) return null;
  return Math.round(Number(text) * 100) / 100;
}

export function invoiceName(opportunity) {
  return `${opportunity.name || 'Custom Build'} - first payment`.slice(0, 120);
}

// YYYY-MM-DD in Blue Dot's time zone, plus optional days.
export function localDate(now = new Date(), addDays = 0) {
  const shifted = new Date(now.getTime() + addDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(shifted);
}

// The deal checks, in order. Returns a skip outcome, or null when a draft may be made.
export function opportunitySkip(opportunity, opportunityId) {
  if (!opportunity || typeof opportunity !== 'object') return 'skip_no_opportunity';
  if (opportunity.id !== undefined && opportunity.id !== opportunityId) return 'skip_no_opportunity';
  if (opportunity.locationId !== GHL_LOCATION_ID) return 'skip_wrong_location';
  if (opportunity.pipelineId !== PIPELINE_ID || opportunity.pipelineStageId !== SEND_INVOICE_STAGE_ID) {
    return 'skip_not_send_invoice_stage';
  }
  if (opportunity.status !== 'open') return 'skip_not_open';
  return amountSkip(opportunity) || billingSkip(opportunity);
}

function amountSkip(opportunity) {
  const amount = dealAmount(opportunity);
  if (amount === null || amount < MIN_AMOUNT) return 'skip_no_amount';
  if (amount > MAX_AMOUNT) return 'skip_amount_too_high';
  return null;
}

function billingSkip(opportunity) {
  const type = billingType(opportunity);
  if (type !== undefined && type !== 'One-time') return 'skip_retainer_needs_person';
  if (typeof opportunity.contactId !== 'string' || !ID.test(opportunity.contactId)) return 'skip_no_contact';
  return null;
}

export function contactSkip(contact, contactId) {
  if (!contact || typeof contact !== 'object' || contact.id !== contactId) return 'skip_no_contact';
  if (!Array.isArray(contact.tags) && contact.tags !== undefined) return 'skip_no_contact';
  if ((contact.tags || []).includes('do-not-contact')) return 'skip_do_not_contact';
  if (typeof contact.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email)) return 'skip_no_email';
  return null;
}

// Every invoice for the contact. Throws (502) on an unexpected shape instead of
// assuming there are none, so the duplicate check can't fail open.
async function listInvoices(call, contactId) {
  const all = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const query = new URLSearchParams({
      altId: GHL_LOCATION_ID,
      altType: 'location',
      contactId,
      limit: String(PAGE_SIZE),
      offset: String(page * PAGE_SIZE),
    });
    const data = await call('GET', `/invoices/?${query}`);
    if (!data || !Array.isArray(data.invoices)) {
      throw Object.assign(new Error('unexpected invoice list'), {step: 'GET /invoices/ shape'});
    }
    all.push(...data.invoices);
    const total = Number(data.total);
    if (data.invoices.length < PAGE_SIZE || (Number.isFinite(total) && all.length >= total)) return all;
  }
  throw Object.assign(new Error('too many invoices'), {step: 'GET /invoices/ pages'});
}

const sameDeal = (name) => (invoice) => invoice && invoice.name === name && invoice.status !== 'void';
const oldestFirst = (a, b) =>
  String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a._id).localeCompare(String(b._id));

// Requests in flight on this instance, so a burst of retries runs once here.
const inFlight = new Map();

// Returns {outcome, ...}. Every outcome except "created" is a deliberate skip.
export function createDraftInvoice(opportunityId, config, fetchImpl = fetch, now = new Date()) {
  if (inFlight.has(opportunityId)) return inFlight.get(opportunityId).then(() => ({outcome: 'skip_in_progress'}));
  const run = draft(opportunityId, config, fetchImpl, now).finally(() => inFlight.delete(opportunityId));
  inFlight.set(opportunityId, run);
  return run;
}

async function draft(opportunityId, {token, liveMode}, fetchImpl, now) {
  const call = client(token, fetchImpl, AbortSignal.timeout(TIMEOUT_MS));

  const opportunity = (await call('GET', `/opportunities/${opportunityId}`))?.opportunity;
  const dealSkip = opportunitySkip(opportunity, opportunityId);
  if (dealSkip) return {outcome: dealSkip};
  const amount = dealAmount(opportunity);

  const contact = (await call('GET', `/contacts/${opportunity.contactId}`))?.contact;
  const personSkip = contactSkip(contact, opportunity.contactId);
  if (personSkip) return {outcome: personSkip};

  // One non-void invoice per deal name per contact, so a repeated webhook does nothing.
  const name = invoiceName(opportunity);
  const before = (await listInvoices(call, contact.id)).filter(sameDeal(name));
  if (before.length) return {outcome: 'skip_already_created', invoiceId: before.sort(oldestFirst)[0]._id};

  const contactName = [contact.firstName, contact.lastName].filter(Boolean).join(' ') || contact.email;
  const created = await call('POST', '/invoices/text2pay', {
    altId: GHL_LOCATION_ID,
    altType: 'location',
    name,
    currency: 'USD',
    items: [{name: opportunity.name || 'Custom Build', currency: 'USD', amount, qty: 1, type: 'one_time'}],
    contactDetails: {id: contact.id, name: contactName, phoneNo: '', email: contact.email},
    issueDate: localDate(now),
    dueDate: localDate(now, DUE_DAYS),
    sentTo: {email: [contact.email]},
    liveMode,
    action: 'draft',
    userId: INVOICE_USER_ID,
    businessDetails: BUSINESS,
  });
  const invoiceId = created?.invoice?._id;

  // Two deliveries on different instances can both pass the check above. Re-list
  // and keep only the oldest copy; newer DRAFTS are deleted (never a sent invoice).
  const after = (await listInvoices(call, contact.id)).filter(sameDeal(name)).sort(oldestFirst);
  const keep = after[0];
  for (const extra of after.slice(1)) {
    if (extra.status !== 'draft' || !ID.test(String(extra._id))) continue;
    const query = new URLSearchParams({altId: GHL_LOCATION_ID, altType: 'location'});
    await call('DELETE', `/invoices/${extra._id}?${query}`).catch((error) => {
      if (error.status !== 404) throw error; // the other delivery already removed it
    });
  }
  if (keep && keep._id !== invoiceId) return {outcome: 'skip_duplicate_removed', invoiceId: keep._id};
  return {outcome: 'created', invoiceId, amount, liveMode};
}
