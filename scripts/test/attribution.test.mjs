// Lead source (utm_ tags, referrer, landing page): browser capture, server cleanup,
// first-touch field writes and the relays' notes. Stubbed fetch: nothing reaches GHL.
import assert from 'node:assert/strict';
import {afterEach, beforeEach, test} from 'node:test';
import {touchFrom} from '../../src/lib/attribution.js';
import {attributionFields, attributionNote, cleanAttribution} from '../../api/_lib/attribution.js';
import leadHandler from '../../api/automationbuddy-lead.js';
import {createHandler} from '../../api/signup.js';

const SITE = 'https://www.thebluedotagency.com';
const FIELDS = {
  utm_source: 'f1',
  utm_medium: 'f2',
  utm_campaign: 'f3',
  utm_term: '',
  utm_content: '',
  referrer: 'f6',
  landing_page: 'f7',
};

test('the browser keeps utm_ tags, an outside referrer without its query, and the landing path', () => {
  const touch = touchFrom(
    `${SITE}/agentify?utm_source=instagram&utm_medium=bio&utm_campaign=winter%20push&x=1`,
    'https://l.instagram.com/some/path?token=secret',
  );
  assert.deepEqual(touch, {
    utm_source: 'instagram',
    utm_medium: 'bio',
    utm_campaign: 'winter push',
    referrer: 'l.instagram.com/some/path',
    landing_page: '/agentify',
  });
});

test('own-site and non-web referrers are dropped', () => {
  assert.equal(touchFrom(`${SITE}/`, 'https://thebluedotagency.com/about').referrer, undefined);
  assert.equal(touchFrom(`${SITE}/`, 'android-app://com.slack').referrer, undefined);
  assert.equal(touchFrom(`${SITE}/`, 'https://www.google.com/').referrer, 'www.google.com');
});

test('the server keeps only known keys, cut short and defanged', () => {
  const clean = cleanAttribution({
    utm_source: '=cmd()',
    utm_campaign: 'x'.repeat(500),
    utm_content: '<b>see https://evil.com</b>',
    referrer: 'www.google.com',
    landing_page: '/agentify"><script>',
    tags: ['vip'],
  });
  assert.equal(clean.utm_source, "'=cmd()");
  assert.equal(clean.utm_campaign.length, 100);
  assert.equal(clean.utm_content, 'bsee evil[.]com/b');
  assert.equal(clean.referrer, 'www[.]google[.]com');
  assert.equal(clean.landing_page, undefined);
  assert.equal(clean.tags, undefined);
  assert.deepEqual(cleanAttribution('nope'), {});
  assert.deepEqual(cleanAttribution(['a']), {});
});

test('the note lists the source, or says there was none', () => {
  assert.equal(
    attributionNote({utm_source: 'ig', utm_campaign: 'winter', landing_page: '/'}),
    'UTM source: ig\nUTM campaign: winter\nLanding page: /',
  );
  assert.equal(attributionNote({}), 'Source: no campaign tags or referrer');
});

test('fields are first touch: written for a new contact or an empty field, never over a set one', () => {
  const source = {utm_source: 'ig', utm_campaign: 'winter', utm_term: 'agents', landing_page: '/agentify'};
  assert.deepEqual(attributionFields(source, {new: true, contact: {}}, FIELDS), [
    {id: 'f1', fieldValue: 'ig'},
    {id: 'f3', fieldValue: 'winter'},
    {id: 'f7', fieldValue: '/agentify'},
  ]);
  const existing = {
    new: false,
    contact: {
      customFields: [
        {id: 'f1', value: 'google'},
        {id: 'f3', value: ''},
      ],
    },
  };
  assert.deepEqual(attributionFields(source, existing, FIELDS), [
    {id: 'f3', fieldValue: 'winter'},
    {id: 'f7', fieldValue: '/agentify'},
  ]);
  // An existing contact whose fields the upsert didn't return is left alone.
  assert.deepEqual(attributionFields(source, {new: false, contact: {}}, FIELDS), []);
  // The live ids: source and campaign have fields, term and landing page don't.
  assert.deepEqual(
    attributionFields(source, {new: true, contact: {}}).map((f) => f.fieldValue),
    ['ig', 'winter'],
  );
});

let calls;
let realFetch;
beforeEach(() => {
  process.env.GHL_PRIVATE_TOKEN = 'pit-test-0000000000000000000000';
  calls = [];
  realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({url: String(url), method: init.method, body: JSON.parse(init.body)});
    const json = String(url).endsWith('/contacts/upsert') ? {contact: {id: 'abc123'}, new: true} : {};
    return new Response(JSON.stringify(json), {status: 200});
  };
});
afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.GHL_PRIVATE_TOKEN;
});

function res() {
  return {
    statusCode: 0,
    setHeader() {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json() {
      return this;
    },
  };
}
const headers = {origin: SITE, 'content-type': 'application/json'};
const attribution = {utm_source: 'instagram', utm_campaign: 'winter', landing_page: '/agentify'};

test('a quiz lead carries its campaign into the GHL note, and the upsert stays email + quiz fields', async () => {
  const out = res();
  await leadHandler(
    {
      method: 'POST',
      headers,
      body: {
        event: 'email',
        page: 'agentify',
        email: 'utm-test@example.com',
        map_id: 'aaaaaaaaaaaaaaaa',
        route: 'call',
        sub_type: 'Solo agent',
        attribution,
      },
    },
    out,
  );
  assert.equal(out.statusCode, 200);
  const note = calls.find((c) => c.url.endsWith('/notes')).body.body;
  assert.match(note, /UTM source: instagram\nUTM campaign: winter\nLanding page: \/agentify/);
  assert.deepEqual(Object.keys(calls[0].body).sort(), ['customFields', 'email', 'locationId', 'source']);
  assert.equal(calls.at(-1).url.endsWith('/tags'), true); // tags still last
});

test('a signup carries its campaign into the GHL note', async () => {
  const out = res();
  await createHandler({botCheck: async () => false})(
    {
      method: 'POST',
      headers,
      body: {offer: 'shot-guide', first_name: 'Ana', email: 'utm-signup@example.com', elapsed_ms: 5000, attribution},
    },
    out,
  );
  assert.equal(out.statusCode, 200);
  const note = calls.find((c) => c.url.endsWith('/notes')).body.body;
  assert.match(note, /UTM campaign: winter/);
  const put = calls.find((c) => c.method === 'PUT');
  assert.deepEqual(put.body.customFields, [
    {id: 'afAjX8U8IIJyVPOfY27z', fieldValue: 'instagram'},
    {id: 'uopGDlFzZWlDFZzqspHO', fieldValue: 'winter'},
  ]); // new contact: first touch fields set with the name
});
