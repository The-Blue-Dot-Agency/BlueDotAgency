// Auto-invoice core, used by /api/auto-invoice.
//
// The team starts it by hand: they enter the amount on the deal, then move the
// deal to the stage, which runs the GHL workflow (owner decisions 2027-01-01). It
// creates the invoice for exactly the amount entered and emails it to the client.
// No amount is worked out here and there is no default.
//
// Two modes, chosen by customData.mode in the GHL Webhook step:
//
// - "first" (default): the deal is at Send invoice. The invoice is
//   "<deal> - first payment" for the deal's "Payment amount" field.
// - "deposit": the deal is at Deposit trial. The invoice is
//   "<deal> - refundable deposit" for the deal's "Deposit amount" field.
//
// A blank amount field means no invoice (skip_no_payment_amount /
// skip_no_deposit_amount); a value that is not a plain amount from $1 to
// $100,000 means no invoice (skip_bad_payment_amount / skip_bad_deposit_amount).
//
// The webhook body is only a hint. The deal and contact are re-read from the
// GHL API with a separate token (GHL_INVOICE_TOKEN: invoices read/write,
// opportunities and contacts read-only), not the website's contacts token.
// Every check fails closed: an unexpected shape from GHL means no invoice.

import {timingSafeEqual} from 'node:crypto';
import {GHL_API, GHL_LOCATION_ID, GHL_VERSION} from './ghl.js';

// Fixed here, never from env or the request.
export const PIPELINE_ID = 'vKTBDEM7IiUOd9HgcMXf'; // Client acquisition
export const SEND_INVOICE_STAGE_ID = '6ee59f22-6815-4640-8ae0-598fd866c6d5';
export const DEPOSIT_TRIAL_STAGE_ID = '2dcc77de-c737-41f2-9b65-64fb8f6d69a2';
const DEPOSIT_TAG = 'trial-deposit'; // added by the Deposit trial workflow before the webhook step
// Amounts in dollars, entered by the team on the deal (MONETORY fields). No default.
export const DEPOSIT_FIELD_ID = 'pjVYsJLLL3M13HElFbhS'; // "Deposit amount"
export const PAYMENT_FIELD_ID = 'GC0WFJy24u8t17lD2IGn'; // "Payment amount" (created 2027-01-01)
const MODES = ['first', 'deposit'];
export const BILLING_TYPE_FIELD_ID = 'fm2kA75NCNiXZUWP19Tt';
const INVOICE_USER_ID = 'i99hEIz6jJ60CMFt4dec'; // Iris, sender of record
const MIN_AMOUNT = 1;
const MAX_AMOUNT = 100000;
export const MAX_BODY = 32 * 1024; // architecture §9 H-1
const TIMEOUT_MS = 9000; // same budget as the other relays
const DUE_DAYS = 7;
const DEPOSIT_DUE_DAYS = 1; // the deposit holds the spot for 24 hours (owner 2027-01-01)
const TIME_ZONE = 'America/Los_Angeles';
const PAGE_SIZE = 100;
const MAX_PAGES = 10;
const BUSINESS = {
  name: 'The Blue Dot Agency',
  phoneNo: '',
  logoUrl: 'https://www.thebluedotagency.com/assets/blue-dot/favicon-512.png',
};
const ID = /^[A-Za-z0-9]{10,40}$/;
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
  // Default: Stripe test mode, which only bills the addresses in GHL_INVOICE_TEST_EMAILS.
  const testEmails = (env.GHL_INVOICE_TEST_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  return {token, secrets, liveMode: env.GHL_INVOICE_LIVE_MODE === 'true', testEmails};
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
// customData.opportunityId and optional customData.mode) or a direct call
// {"opportunityId": "..."} with that key only (always mode "first").
// Only the opportunity id and the mode are used; an unknown mode is rejected.
export function readRequest(body) {
  const opportunityId = readOpportunityId(body);
  if (!opportunityId) return null;
  const mode = body.customData?.mode;
  if (mode === undefined || mode === '') return {opportunityId, mode: 'first'};
  return MODES.includes(mode) ? {opportunityId, mode} : null;
}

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

// A deal custom field's value, or undefined when the field is missing or empty. Any
// other shape (array, number, object) is returned as-is so the caller skips it.
function customField(opportunity, id) {
  const fields = Array.isArray(opportunity.customFields) ? opportunity.customFields : [];
  const field = fields.find((item) => item && item.id === id);
  if (!field) return undefined;
  const value =
    field.fieldValueString ?? field.fieldValueNumber ?? field.fieldValue ?? field.fieldValueArray ?? field.value;
  return value === null || value === undefined || value === '' ? undefined : value;
}

const billingType = (opportunity) => customField(opportunity, BILLING_TYPE_FIELD_ID);

// The amount the team entered for this mode: {amount} in dollars, or {skip} when the
// field is blank or not a plain amount from $1 to $100,000. Never a default.
export function enteredAmount(opportunity, mode = 'first') {
  const deposit = mode === 'deposit';
  const raw = customField(opportunity, deposit ? DEPOSIT_FIELD_ID : PAYMENT_FIELD_ID);
  const kind = deposit ? 'deposit' : 'payment';
  if (raw === undefined) return {skip: `skip_no_${kind}_amount`};
  const amount = dollars(raw);
  if (amount === null || amount < MIN_AMOUNT || amount > MAX_AMOUNT) return {skip: `skip_bad_${kind}_amount`};
  return {amount};
}

function dollars(raw) {
  if (typeof raw !== 'number' && typeof raw !== 'string') return null;
  const text = typeof raw === 'number' ? String(raw) : raw.trim().replace(/^\$/, '').replace(/,/g, '');
  if (!AMOUNT.test(text)) return null;
  return cents(Number(text));
}

const cents = (value) => Math.round(value * 100) / 100;

// Invoice and line names are capped at 120 characters. Only the deal name is
// shortened, so the " - refundable deposit" / " - first payment" ending that the
// duplicate check and the GHL workflows rely on is always kept.
const NAME_MAX = 120;
export function dealName(opportunity) {
  const name =
    typeof opportunity.name === 'string'
      ? opportunity.name
          .replace(/[\p{Cc}\p{Cf}]/gu, ' ') // control and bidi characters
          .replace(/\s+/g, ' ')
          .trim()
      : '';
  return name || 'Custom Build';
}

// Cuts by whole characters (code points), so an emoji is never split.
const fit = (deal, before, after, max = NAME_MAX) => {
  const room = Math.max(1, max - Array.from(before).length - Array.from(after).length);
  return `${before}${Array.from(deal).slice(0, room).join('').trimEnd()}${after}`;
};

// The name the code before 2027-01-01 gave the same invoice (deal name as-is, whole
// name cut at 120). Kept for the duplicate check, so a deal billed by the old code
// is not billed again.
function legacyName(opportunity, mode) {
  const suffix = mode === 'deposit' ? 'refundable deposit' : 'first payment';
  return `${opportunity.name || 'Custom Build'} - ${suffix}`.slice(0, 120);
}

export function invoiceNames(opportunity, mode = 'first') {
  return [...new Set([invoiceName(opportunity, mode), legacyName(opportunity, mode)])];
}

export function invoiceName(opportunity, mode = 'first') {
  const suffix = mode === 'deposit' ? ' - refundable deposit' : ' - first payment';
  return fit(dealName(opportunity), '', suffix);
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
function opportunitySkip(opportunity, opportunityId, mode = 'first') {
  if (!opportunity || typeof opportunity !== 'object') return 'skip_no_opportunity';
  if (opportunity.id !== undefined && opportunity.id !== opportunityId) return 'skip_no_opportunity';
  if (opportunity.locationId !== GHL_LOCATION_ID) return 'skip_wrong_location';
  const deposit = mode === 'deposit';
  const stage = deposit ? DEPOSIT_TRIAL_STAGE_ID : SEND_INVOICE_STAGE_ID;
  if (opportunity.pipelineId !== PIPELINE_ID || opportunity.pipelineStageId !== stage) {
    return deposit ? 'skip_not_deposit_trial_stage' : 'skip_not_send_invoice_stage';
  }
  if (opportunity.status !== 'open') return 'skip_not_open';
  // The deposit is one-time whatever the deal's billing type.
  if (deposit) return enteredAmount(opportunity, mode).skip || contactIdSkip(opportunity);
  return enteredAmount(opportunity, mode).skip || billingSkip(opportunity);
}

function contactIdSkip(opportunity) {
  return typeof opportunity.contactId === 'string' && ID.test(opportunity.contactId) ? null : 'skip_no_contact';
}

function billingSkip(opportunity) {
  const type = billingType(opportunity);
  if (type !== undefined && type !== 'One-time') return 'skip_retainer_needs_person';
  return contactIdSkip(opportunity);
}

function contactSkip(contact, contactId, mode = 'first') {
  if (!contact || typeof contact !== 'object' || contact.id !== contactId) return 'skip_no_contact';
  if (!Array.isArray(contact.tags) && contact.tags !== undefined) return 'skip_no_contact';
  const tags = contact.tags || [];
  if (tags.includes('do-not-contact')) return 'skip_do_not_contact';
  if (typeof contact.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email)) return 'skip_no_email';
  if (mode === 'deposit' && !tags.includes(DEPOSIT_TAG)) return 'skip_not_deposit_trial';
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

// GHL invoices have no deal field, so the deal id and mode go in the line item's
// description, which GHL saves and returns in the invoice list (checked 2027-01-01; it
// drops termsNotes). The client sees this line on the invoice.
export const dealRef = (opportunityId, mode = 'first') => `Deal ref: ${opportunityId}-${mode}`;
const DEAL_REF = /Deal ref: [A-Za-z0-9]{10,40}-(?:first|deposit)\b/;
function readRef(invoice) {
  const items = Array.isArray(invoice.invoiceItems) ? invoice.invoiceItems : [];
  return items.map((item) => DEAL_REF.exec(String(item?.description || ''))?.[0]).find(Boolean);
}

// An invoice with a deal ref belongs to that deal and mode only, whatever its name, so
// renaming a deal can't bill it twice and two deals with one name are both billed.
// Without a ref (made by hand or by the old code) the name decides.
function sameDeal(opportunity, opportunityId, mode) {
  const ref = dealRef(opportunityId, mode);
  const names = invoiceNames(opportunity, mode);
  return (invoice) => {
    if (!invoice || invoice.status === 'void') return false;
    const found = readRef(invoice);
    return found ? found === ref : names.includes(invoice.name);
  };
}
const oldestFirst = (a, b) =>
  String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a._id).localeCompare(String(b._id));

// Requests in flight on this instance, so a burst of retries runs once here.
const inFlight = new Map();

// Returns {outcome, ...}. Every outcome except "sent" is a deliberate skip.
export function createDraftInvoice(opportunityId, config, fetchImpl = fetch, now = new Date(), mode = 'first') {
  const key = `${mode}:${opportunityId}`;
  if (inFlight.has(key)) return inFlight.get(key).then(() => ({outcome: 'skip_in_progress'}));
  const run = draft(opportunityId, config, fetchImpl, now, mode).finally(() => inFlight.delete(key));
  inFlight.set(key, run);
  return run;
}

function itemName(opportunity, deposit) {
  return deposit ? fit(dealName(opportunity), 'Refundable deposit - ', '') : fit(dealName(opportunity), '', '');
}

function invoiceBody({opportunity, contact, name, ref, amount, deposit, liveMode, now}) {
  const contactName = [contact.firstName, contact.lastName].filter(Boolean).join(' ') || contact.email;
  return {
    altId: GHL_LOCATION_ID,
    altType: 'location',
    name,
    currency: 'USD',
    items: [
      {
        name: itemName(opportunity, deposit),
        description: ref,
        currency: 'USD',
        amount,
        qty: 1,
        type: 'one_time',
      },
    ],
    contactDetails: {id: contact.id, name: contactName, phoneNo: '', email: contact.email},
    issueDate: localDate(now),
    dueDate: localDate(now, deposit ? DEPOSIT_DUE_DAYS : DUE_DAYS),
    sentTo: {email: [contact.email]},
    liveMode,
    action: 'draft',
    userId: INVOICE_USER_ID,
    businessDetails: BUSINESS,
  };
}

// Two deliveries on different instances can both pass the duplicate check. Re-list
// and keep only the oldest copy; newer DRAFTS are deleted (never a sent invoice).
async function keepOldest(call, contactId, matches) {
  const after = (await listInvoices(call, contactId)).filter(matches).sort(oldestFirst);
  for (const extra of after.slice(1)) {
    if (extra.status !== 'draft' || !ID.test(String(extra._id))) continue;
    const query = new URLSearchParams({altId: GHL_LOCATION_ID, altType: 'location'});
    await call('DELETE', `/invoices/${extra._id}?${query}`).catch((error) => {
      if (error.status !== 404) throw error; // the other delivery already removed it
    });
  }
  return after[0];
}

async function draft(opportunityId, {token, liveMode, testEmails = []}, fetchImpl, now, mode) {
  const call = client(token, fetchImpl, AbortSignal.timeout(TIMEOUT_MS));
  const deposit = mode === 'deposit';

  const opportunity = (await call('GET', `/opportunities/${opportunityId}`))?.opportunity;
  const dealSkip = opportunitySkip(opportunity, opportunityId, mode);
  if (dealSkip) return {outcome: dealSkip};

  const contact = (await call('GET', `/contacts/${opportunity.contactId}`))?.contact;
  const personSkip = contactSkip(contact, opportunity.contactId, mode);
  if (personSkip) return {outcome: personSkip};
  // A test-mode invoice can't be paid, so a real client must never get one. Checked
  // before creating, because a leftover test draft would block the live invoice later.
  if (!liveMode && !testEmails.includes(contact.email.toLowerCase())) return {outcome: 'skip_test_mode'};

  // One non-void invoice per deal and mode, so a repeated run does nothing.
  // An existing invoice is NEVER emailed from here, even an unsent draft: it may be
  // for another amount, made by hand or by the old code, or another instance may be
  // about to send it. A draft left unsent by a failed send answers
  // skip_unsent_draft; the team checks it and sends it from GHL.
  // To bill a different amount, void the old invoice in GHL and run it again.
  const name = invoiceName(opportunity, mode);
  const {amount} = enteredAmount(opportunity, mode);
  const invoices = await listInvoices(call, contact.id);
  const ref = dealRef(opportunityId, mode);
  const matches = sameDeal(opportunity, opportunityId, mode);
  const [existing] = invoices.filter(matches).sort(oldestFirst);
  if (existing && existing.status === 'draft') return {outcome: 'skip_unsent_draft', invoiceId: existing._id};
  if (existing) return {outcome: 'skip_already_created', invoiceId: existing._id};

  // Created as a draft first so the duplicate check can run; only the one kept copy is sent.
  const created = await call(
    'POST',
    '/invoices/text2pay',
    invoiceBody({opportunity, contact, name, ref, amount, deposit, liveMode, now}),
  );
  const invoiceId = created?.invoice?._id;
  if (!ID.test(String(invoiceId)))
    throw Object.assign(new Error('no invoice id'), {step: 'POST /invoices/text2pay shape'});
  const keep = await keepOldest(call, contact.id, matches);
  if (keep && keep._id !== invoiceId) return {outcome: 'skip_duplicate_removed', invoiceId: keep._id};
  // If GHL did not keep the ref, a later rename could bill this deal twice: don't send.
  if (keep && readRef(keep) !== ref) return {outcome: 'skip_no_deal_ref', invoiceId};

  // Last check before the email: the amount on the deal must still be the one billed
  // (it may have been edited while this run was in flight). Otherwise leave the draft.
  const again = (await call('GET', `/opportunities/${opportunityId}`))?.opportunity;
  if (!again || enteredAmount(again, mode).amount !== amount) {
    return {outcome: 'skip_amount_changed', invoiceId};
  }
  await sendInvoice(call, invoiceId, liveMode);
  return {outcome: 'sent', invoiceId, amount, liveMode};
}

// Email the invoice to the contact. GHL sends it from the Invoices sender (billing@).
async function sendInvoice(call, invoiceId, liveMode) {
  if (!ID.test(String(invoiceId))) throw Object.assign(new Error('no invoice id'), {step: 'invoice id shape'});
  await call('POST', `/invoices/${invoiceId}/send`, {
    altId: GHL_LOCATION_ID,
    altType: 'location',
    userId: INVOICE_USER_ID,
    action: 'email',
    liveMode,
  });
}
