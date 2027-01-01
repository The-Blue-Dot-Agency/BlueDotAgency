// Auto-invoice core, used by /api/auto-invoice.
//
// Two modes, chosen by customData.mode in the GHL Webhook step:
//
// - "first" (default): when a deal reaches the Send invoice stage, GHL's
//   "BD Funnel | Send invoice" workflow calls /api/auto-invoice. This creates a
//   DRAFT invoice for the deal value. It never sends it: a person reviews the
//   draft and sends it from GHL.
// - "deposit": when a deal reaches the Deposit trial stage, "BD Funnel | Deposit
//   trial" calls it with mode "deposit". This creates the refundable deposit
//   invoice (the deal's "Deposit amount" field or, when it is empty, the GHL
//   custom value "Default deposit amount", else DEFAULT_DEPOSIT) and emails it to the contact (owner
//   decisions 2026-12-31 and 2027-01-01: agents may send invoices; the deposit
//   trial invoice goes out automatically). It is created as a draft first, the
//   duplicate check runs, and only the one kept copy is sent.
//
// In "first" mode, every PAID "... - refundable deposit" invoice of the contact
// is taken off the deal value, so a converted trial is billed the balance only
// ("<deal> - balance"). When nothing is left, no invoice is made and a task is
// created for the team (skip_nothing_due).
//
// The webhook body is only a hint. The deal and contact are re-read from the
// GHL API with a separate token (GHL_INVOICE_TOKEN: invoices read/write,
// opportunities read, contacts read/write for the nothing-due task, custom values
// read), not the website's contacts token.
// Every check fails closed: an unexpected shape from GHL means no draft.

import {timingSafeEqual} from 'node:crypto';
import {GHL_API, GHL_LOCATION_ID, GHL_VERSION} from './ghl.js';

// Fixed here, never from env or the request.
export const PIPELINE_ID = 'vKTBDEM7IiUOd9HgcMXf'; // Client acquisition
export const SEND_INVOICE_STAGE_ID = '6ee59f22-6815-4640-8ae0-598fd866c6d5';
export const DEPOSIT_TRIAL_STAGE_ID = '2dcc77de-c737-41f2-9b65-64fb8f6d69a2';
export const DEPOSIT_TAG = 'trial-deposit'; // added by the Deposit trial workflow before the webhook step
// Refundable deposit, in dollars. Set per deal in the "Deposit amount" field
// (owner 2027-01-01: the deposit is dynamic). When the field is empty, the GHL
// custom value "Default deposit amount" (the owner sets it); when that custom
// value does not exist, $1,000 (the amount the owner confirmed 2027-01-01).
export const DEFAULT_DEPOSIT = 1000;
export const DEFAULT_DEPOSIT_VALUE_NAME = 'Default deposit amount';
export const DEFAULT_DEPOSIT_VALUE_KEY = '{{ custom_values.default_deposit_amount }}';
export const DEPOSIT_SUFFIX = ' - refundable deposit';
export const DEPOSIT_FIELD_ID = 'pjVYsJLLL3M13HElFbhS';
export const MODES = ['first', 'deposit'];
export const BILLING_TYPE_FIELD_ID = 'fm2kA75NCNiXZUWP19Tt';
export const INVOICE_USER_ID = 'i99hEIz6jJ60CMFt4dec'; // Iris, sender of record
export const MIN_AMOUNT = 1;
export const MAX_AMOUNT = 100000;
export const MAX_BODY = 32 * 1024; // architecture §9 H-1
export const TIMEOUT_MS = 9000; // same budget as the other relays
export const DUE_DAYS = 7;
export const DEPOSIT_DUE_DAYS = 1; // the deposit holds the spot for 24 hours (owner 2027-01-01)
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

// Dollars from GHL's monetaryValue, rounded to cents, or null when it is not a plain amount.
export function dealAmount(opportunity) {
  return dollars(opportunity.monetaryValue);
}

// The deposit in dollars: the deal's Deposit amount field, `fallback` (the default
// deposit) when it is empty, or null when it is set but not a plain amount in range
// (then no invoice).
export function depositAmount(opportunity, fallback = DEFAULT_DEPOSIT) {
  const raw = customField(opportunity, DEPOSIT_FIELD_ID);
  if (raw === undefined) return fallback;
  return inRange(dollars(raw));
}

const inRange = (amount) => (amount === null || amount < MIN_AMOUNT || amount > MAX_AMOUNT ? null : amount);

// The default deposit from the custom values list: the value named "Default deposit
// amount" (or keyed default_deposit_amount). DEFAULT_DEPOSIT when there is none;
// null when it exists but is not a plain amount in range (then no invoice).
// Only that one value is used; the list also holds the webhook secret, which is
// never read or logged here.
export function defaultDepositFrom(customValues) {
  const found = customValues.find(
    (item) =>
      item &&
      (String(item.name || '')
        .trim()
        .toLowerCase() === DEFAULT_DEPOSIT_VALUE_NAME.toLowerCase() ||
        item.fieldKey === DEFAULT_DEPOSIT_VALUE_KEY),
  );
  if (!found) return DEFAULT_DEPOSIT;
  return inRange(dollars(found.value));
}

async function defaultDeposit(call) {
  const data = await call('GET', `/locations/${GHL_LOCATION_ID}/customValues`);
  if (!data || !Array.isArray(data.customValues)) {
    throw Object.assign(new Error('unexpected custom values'), {step: 'GET /locations/:id/customValues shape'});
  }
  return defaultDepositFrom(data.customValues);
}

function dollars(raw) {
  if (typeof raw !== 'number' && typeof raw !== 'string') return null;
  const text = typeof raw === 'number' ? String(raw) : raw.trim().replace(/^\$/, '').replace(/,/g, '');
  if (!AMOUNT.test(text)) return null;
  return cents(Number(text));
}

const cents = (value) => Math.round(value * 100) / 100;

// mode: "deposit", "first" (no paid deposit) or "balance" (a converted deposit trial).
export function invoiceName(opportunity, mode = 'first') {
  const suffix = {deposit: 'refundable deposit', balance: 'balance'}[mode] || 'first payment';
  return `${opportunity.name || 'Custom Build'} - ${suffix}`.slice(0, 120);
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
export function opportunitySkip(opportunity, opportunityId, mode = 'first') {
  if (!opportunity || typeof opportunity !== 'object') return 'skip_no_opportunity';
  if (opportunity.id !== undefined && opportunity.id !== opportunityId) return 'skip_no_opportunity';
  if (opportunity.locationId !== GHL_LOCATION_ID) return 'skip_wrong_location';
  const deposit = mode === 'deposit';
  const stage = deposit ? DEPOSIT_TRIAL_STAGE_ID : SEND_INVOICE_STAGE_ID;
  if (opportunity.pipelineId !== PIPELINE_ID || opportunity.pipelineStageId !== stage) {
    return deposit ? 'skip_not_deposit_trial_stage' : 'skip_not_send_invoice_stage';
  }
  if (opportunity.status !== 'open') return 'skip_not_open';
  // The deposit is one-time whatever the deal's billing type. An empty field is
  // checked later, against the default custom value.
  if (deposit) return depositAmount(opportunity, 0) === null ? 'skip_bad_deposit_amount' : contactIdSkip(opportunity);
  return amountSkip(opportunity) || billingSkip(opportunity);
}

function contactIdSkip(opportunity) {
  return typeof opportunity.contactId === 'string' && ID.test(opportunity.contactId) ? null : 'skip_no_contact';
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
  return contactIdSkip(opportunity);
}

export function contactSkip(contact, contactId, mode = 'first') {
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

const sameDeal = (name) => (invoice) => invoice && invoice.name === name && invoice.status !== 'void';
const oldestFirst = (a, b) =>
  String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a._id).localeCompare(String(b._id));

// Requests in flight on this instance, so a burst of retries runs once here.
const inFlight = new Map();

// Returns {outcome, ...}. Every outcome except "created" and "sent" is a deliberate skip.
export function createDraftInvoice(opportunityId, config, fetchImpl = fetch, now = new Date(), mode = 'first') {
  const key = `${mode}:${opportunityId}`;
  if (inFlight.has(key)) return inFlight.get(key).then(() => ({outcome: 'skip_in_progress'}));
  const run = draft(opportunityId, config, fetchImpl, now, mode).finally(() => inFlight.delete(key));
  inFlight.set(key, run);
  return run;
}

// The sum actually paid on the contact's PAID "... - refundable deposit" invoices
// (any deal name, so renaming the deal doesn't lose the credit). Unpaid, sent,
// draft, void and partly paid deposits count for nothing. amountPaid is the payment;
// total is used only when GHL leaves amountPaid out of a paid invoice.
export function depositPaid(invoices) {
  const paid = invoices.filter(
    (invoice) =>
      invoice && typeof invoice.name === 'string' && invoice.name.endsWith(DEPOSIT_SUFFIX) && invoice.status === 'paid',
  );
  return cents(paid.reduce((sum, invoice) => sum + (dollars(invoice.amountPaid ?? invoice.total) ?? 0), 0));
}

const money = (value) =>
  `$${value.toLocaleString('en-US', {minimumFractionDigits: value % 1 ? 2 : 0, maximumFractionDigits: 2})}`;

function itemName(deal, deposit, credit) {
  if (deposit) return `Refundable deposit - ${deal}`.slice(0, 120);
  return credit ? `${deal} (balance after ${money(credit)} deposit paid)`.slice(0, 120) : deal;
}

function invoiceBody({opportunity, contact, name, amount, deposit, credit, liveMode, now}) {
  const deal = opportunity.name || 'Custom Build';
  const contactName = [contact.firstName, contact.lastName].filter(Boolean).join(' ') || contact.email;
  return {
    altId: GHL_LOCATION_ID,
    altType: 'location',
    name,
    currency: 'USD',
    items: [
      {
        name: itemName(deal, deposit, credit),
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
async function keepOldest(call, contactId, name) {
  const after = (await listInvoices(call, contactId)).filter(sameDeal(name)).sort(oldestFirst);
  for (const extra of after.slice(1)) {
    if (extra.status !== 'draft' || !ID.test(String(extra._id))) continue;
    const query = new URLSearchParams({altId: GHL_LOCATION_ID, altType: 'location'});
    await call('DELETE', `/invoices/${extra._id}?${query}`).catch((error) => {
      if (error.status !== 404) throw error; // the other delivery already removed it
    });
  }
  return after[0];
}

// Deposit only: email the invoice. GHL sends it from the Invoices sender (billing@).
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

export const NOTHING_DUE_TITLE = (deal) => `Nothing due on conversion: ${deal}`.slice(0, 120);

// Nothing left to bill after the deposits: one open task for the team (not repeated
// on a retry). Assigned to the invoice sender of record.
async function nothingDueTask(call, contactId, {deal, value, credit}, now) {
  const title = NOTHING_DUE_TITLE(deal);
  const data = await call('GET', `/contacts/${contactId}/tasks`);
  if (!data || !Array.isArray(data.tasks)) {
    throw Object.assign(new Error('unexpected task list'), {step: 'GET /contacts/:id/tasks shape'});
  }
  if (data.tasks.some((task) => task && task.title === title && !task.completed)) return 'exists';
  await call('POST', `/contacts/${contactId}/tasks`, {
    title,
    body:
      `Deal value ${money(value)}; paid refundable deposits ${money(credit)}. ` +
      'No balance invoice was made because nothing is due. Check the deal value, or refund the extra deposit ' +
      'in Payments > Transactions.',
    dueDate: now.toISOString(),
    completed: false,
    assignedTo: INVOICE_USER_ID,
  });
  return 'created';
}

// Deposit mode: the deal field, else the default custom value.
async function depositCharge(call, opportunity) {
  const fallback = customField(opportunity, DEPOSIT_FIELD_ID) === undefined ? await defaultDeposit(call) : 0;
  const amount = depositAmount(opportunity, fallback);
  if (amount === null) return {outcome: 'skip_bad_deposit_amount'};
  return {amount, credit: 0, name: invoiceName(opportunity, 'deposit')};
}

// First-payment mode: the deal value minus the deposits actually paid.
async function conversionCharge(call, opportunity, contact, invoices, now) {
  const credit = depositPaid(invoices);
  const value = dealAmount(opportunity);
  const amount = cents(value - credit);
  if (amount < MIN_AMOUNT) {
    const deal = opportunity.name || 'Custom Build';
    const task = await nothingDueTask(call, contact.id, {deal, value, credit}, now);
    return {outcome: 'skip_nothing_due', credit, task};
  }
  return {amount, credit, name: invoiceName(opportunity, credit ? 'balance' : 'first')};
}

async function draft(opportunityId, {token, liveMode}, fetchImpl, now, mode) {
  const call = client(token, fetchImpl, AbortSignal.timeout(TIMEOUT_MS));
  const deposit = mode === 'deposit';

  const opportunity = (await call('GET', `/opportunities/${opportunityId}`))?.opportunity;
  const dealSkip = opportunitySkip(opportunity, opportunityId, mode);
  if (dealSkip) return {outcome: dealSkip};

  const contact = (await call('GET', `/contacts/${opportunity.contactId}`))?.contact;
  const personSkip = contactSkip(contact, opportunity.contactId, mode);
  if (personSkip) return {outcome: personSkip};

  // One non-void invoice per deal per contact, so a repeated webhook does nothing. For
  // a conversion, a "- first payment" and a "- balance" invoice block each other.
  // A deposit draft left unsent by a failed send (the step answered 502) is sent on retry.
  const invoices = await listInvoices(call, contact.id);
  const names = deposit
    ? [invoiceName(opportunity, 'deposit')]
    : ['first', 'balance'].map((m) => invoiceName(opportunity, m));
  const [existing] = invoices.filter((invoice) => names.some((n) => sameDeal(n)(invoice))).sort(oldestFirst);
  if (existing && deposit && existing.status === 'draft') {
    await sendInvoice(call, existing._id, liveMode);
    return {outcome: 'sent', invoiceId: existing._id, amount: dollars(existing.total) ?? undefined, liveMode};
  }
  if (existing) return {outcome: 'skip_already_created', invoiceId: existing._id};

  const charge = await (deposit
    ? depositCharge(call, opportunity)
    : conversionCharge(call, opportunity, contact, invoices, now));
  if (charge.outcome) return charge;
  const {amount, credit, name} = charge;

  const created = await call(
    'POST',
    '/invoices/text2pay',
    invoiceBody({opportunity, contact, name, amount, deposit, credit, liveMode, now}),
  );
  const invoiceId = created?.invoice?._id;
  const keep = await keepOldest(call, contact.id, name);
  if (keep && keep._id !== invoiceId) return {outcome: 'skip_duplicate_removed', invoiceId: keep._id};
  if (!deposit) return {outcome: 'created', invoiceId, amount, credit, liveMode};

  await sendInvoice(call, invoiceId, liveMode);
  return {outcome: 'sent', invoiceId, amount, liveMode};
}
