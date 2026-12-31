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

import {timingSafeEqual} from 'node:crypto';
import {GHL_API, GHL_LOCATION_ID, GHL_VERSION} from './ghl.js';

// Fixed here, never from env or the request.
export const PIPELINE_ID = 'vKTBDEM7IiUOd9HgcMXf'; // Client acquisition
export const SEND_INVOICE_STAGE_ID = '6ee59f22-6815-4640-8ae0-598fd866c6d5';
export const BILLING_TYPE_FIELD_ID = 'fm2kA75NCNiXZUWP19Tt';
export const INVOICE_USER_ID = 'i99hEIz6jJ60CMFt4dec'; // Iris, sender of record
export const MAX_AMOUNT = 100000;
export const MAX_BODY = 64 * 1024; // GHL webhook payloads carry the whole contact
const BUSINESS = {
  name: 'The Blue Dot Agency',
  phoneNo: '',
  logoUrl: 'https://www.thebluedotagency.com/assets/blue-dot/favicon-512.png',
};
const ID = /^[A-Za-z0-9]{10,40}$/;

export function settings(env = process.env) {
  const token = (env.GHL_INVOICE_TOKEN || '').trim();
  const secret = (env.AUTO_INVOICE_SECRET || '').trim();
  if (!/^[\w-]{20,200}$/.test(token) || secret.length < 32) return null;
  return {token, secret, liveMode: env.GHL_INVOICE_LIVE_MODE === 'true'}; // default: Stripe test mode
}

export function checkSecret(header, secret) {
  const match = /^Bearer (.+)$/.exec(header || '');
  if (!match) return false;
  const given = Buffer.from(match[1]);
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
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

function client(token, fetchImpl) {
  return async (method, path, body) => {
    const response = await fetchImpl(`${GHL_API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Version: GHL_VERSION,
        Accept: 'application/json',
        ...(body ? {'Content-Type': 'application/json'} : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'error',
    });
    if (!response.ok) {
      throw Object.assign(new Error('GHL error'), {step: `${method} ${path.split('?')[0]}`, status: response.status});
    }
    return response.json().catch(() => null);
  };
}

function billingType(opportunity) {
  const field = (opportunity.customFields || []).find((item) => item.id === BILLING_TYPE_FIELD_ID);
  const value = field && (field.fieldValueString ?? field.fieldValue ?? field.value);
  return typeof value === 'string' ? value : null;
}

export function invoiceName(opportunity) {
  return `${opportunity.name || 'Custom Build'} - first payment`.slice(0, 120);
}

const today = () => new Date().toISOString().slice(0, 10);

// The deal checks, in order. Returns a skip outcome, or null when a draft may be made.
export function opportunitySkip(opportunity) {
  if (!opportunity) return 'skip_no_opportunity';
  if (opportunity.locationId && opportunity.locationId !== GHL_LOCATION_ID) return 'skip_wrong_location';
  if (opportunity.pipelineId !== PIPELINE_ID || opportunity.pipelineStageId !== SEND_INVOICE_STAGE_ID) {
    return 'skip_not_send_invoice_stage';
  }
  if (opportunity.status !== 'open') return 'skip_not_open';
  const amount = Number(opportunity.monetaryValue);
  if (!Number.isFinite(amount) || amount <= 0) return 'skip_no_amount';
  if (amount > MAX_AMOUNT) return 'skip_amount_too_high';
  const type = billingType(opportunity);
  if (type && type !== 'One-time') return 'skip_retainer_needs_person';
  return null;
}

export function contactSkip(contact) {
  if (!contact) return 'skip_no_contact';
  if ((contact.tags || []).includes('do-not-contact')) return 'skip_do_not_contact';
  if (!contact.email) return 'skip_no_email';
  return null;
}

// Returns {outcome, ...}. Every outcome except "created" is a deliberate skip.
export async function createDraftInvoice(opportunityId, {token, liveMode}, fetchImpl = fetch) {
  const call = client(token, fetchImpl);

  const opportunity = (await call('GET', `/opportunities/${opportunityId}`))?.opportunity;
  const dealSkip = opportunitySkip(opportunity);
  if (dealSkip) return {outcome: dealSkip};
  const amount = Number(opportunity.monetaryValue);

  const contact = (await call('GET', `/contacts/${opportunity.contactId}`))?.contact;
  const personSkip = contactSkip(contact);
  if (personSkip) return {outcome: personSkip};

  // One non-void invoice per deal name per contact, so a repeated webhook does nothing.
  const name = invoiceName(opportunity);
  const query = new URLSearchParams({
    altId: GHL_LOCATION_ID,
    altType: 'location',
    contactId: contact.id,
    limit: '100',
    offset: '0',
  });
  const existing = (await call('GET', `/invoices/?${query}`))?.invoices || [];
  const duplicate = existing.find((invoice) => invoice.name === name && invoice.status !== 'void');
  if (duplicate) return {outcome: 'skip_already_created', invoiceId: duplicate._id};

  const contactName = [contact.firstName, contact.lastName].filter(Boolean).join(' ') || contact.email;
  const created = await call('POST', '/invoices/text2pay', {
    altId: GHL_LOCATION_ID,
    altType: 'location',
    name,
    currency: 'USD',
    items: [{name: opportunity.name || 'Custom Build', currency: 'USD', amount, qty: 1, type: 'one_time'}],
    contactDetails: {id: contact.id, name: contactName, phoneNo: '', email: contact.email},
    issueDate: today(),
    dueDate: today(),
    sentTo: {email: [contact.email]},
    liveMode,
    action: 'draft',
    userId: INVOICE_USER_ID,
    businessDetails: BUSINESS,
  });
  return {outcome: 'created', invoiceId: created?.invoice?._id, amount, liveMode};
}
