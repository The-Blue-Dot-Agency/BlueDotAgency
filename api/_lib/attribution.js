// Lead source for the website relays: the utm_ tags, referring site and landing page
// the browser sends (src/lib/attribution.js). Rebuilt from an allowlist; every value
// goes through text(), so it is plain, defanged text in GHL.
//
// Two places in GHL:
// - Always: lines in the lead's note, so the team sees the campaign with no GHL setup.
// - Contact fields, once their GHL ids are filled in below. First touch only: a field
//   is written when the contact is new or that field is still empty, so a stranger
//   typing a client's email can't rewrite where that client came from.
import {text} from './ghl.js';

export const ATTRIBUTION_KEYS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'referrer',
  'landing_page',
];

// GHL contact field ids (TEXT fields in the funnel folder, created 2026-12-28). Term,
// content and landing page have no field by choice: an empty id is skipped, and the
// note still gets every value.
export const ATTRIBUTION_FIELDS = {
  utm_source: 'afAjX8U8IIJyVPOfY27z', // contact.utm_source
  utm_medium: 'x0VGQRhokJ4m0yWNGyRG', // contact.utm_medium
  utm_campaign: 'uopGDlFzZWlDFZzqspHO', // contact.utm_campaign
  utm_term: '',
  utm_content: '',
  referrer: 'TBPj2Tvg9ThPX0ikHxXA', // contact.referrer
  landing_page: '',
};

const MAX_LENGTH = {referrer: 200, landing_page: 120};

const LABELS = {
  utm_source: 'UTM source',
  utm_medium: 'UTM medium',
  utm_campaign: 'UTM campaign',
  utm_term: 'UTM term',
  utm_content: 'UTM content',
  referrer: 'Referrer',
  landing_page: 'Landing page',
};

export function cleanAttribution(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const clean = {};
  for (const key of ATTRIBUTION_KEYS) {
    let item = text(value[key], MAX_LENGTH[key] || 100);
    if (key === 'landing_page' && !/^\/[\w\-./]*$/.test(item)) item = '';
    if (item) clean[key] = item;
  }
  return clean;
}

export function attributionNote(attribution) {
  const lines = ATTRIBUTION_KEYS.filter((key) => attribution[key]).map((key) => `${LABELS[key]}: ${attribution[key]}`);
  return lines.length ? lines.join('\n') : 'Source: no campaign tags or referrer';
}

// The custom fields to write after the upsert: configured, non-empty, and (unless the
// contact is new) not already set on the contact the upsert returned.
export function attributionFields(attribution, upsert, fields = ATTRIBUTION_FIELDS) {
  const isNew = upsert?.new === true;
  const current = Array.isArray(upsert?.contact?.customFields) ? upsert.contact.customFields : null;
  if (!isNew && !current) return []; // can't tell what's set: leave the contact alone
  const has = (id) =>
    current?.some(
      (field) => field?.id === id && field.value !== undefined && field.value !== null && field.value !== '',
    );
  return ATTRIBUTION_KEYS.filter((key) => fields[key] && attribution[key] && (isNew || !has(fields[key]))).map(
    (key) => ({id: fields[key], fieldValue: attribution[key]}),
  );
}
