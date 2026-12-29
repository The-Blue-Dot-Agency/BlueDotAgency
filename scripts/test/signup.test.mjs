// The signup relay against a stubbed fetch and bot check: nothing here reaches GHL or BotID.
import assert from 'node:assert/strict';
import {afterEach, beforeEach, test} from 'node:test';
import {OFFER_TAGS, createHandler} from '../../api/signup.js';
import {SIGNUP_OFFERS} from '../../src/lib/signup.js';

const ORIGIN = 'https://www.thebluedotagency.com';
let calls;
let realFetch;
let existing; // what the stubbed upsert says about the contact
let counter = 0;

beforeEach(() => {
  process.env.GHL_PRIVATE_TOKEN = 'pit-test-0000000000000000000000';
  calls = [];
  existing = {firstName: '', isNew: true};
  realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({url: String(url), method: init.method, body: JSON.parse(init.body)});
    const json = String(url).endsWith('/contacts/upsert')
      ? {contact: {id: 'abc123', firstName: existing.firstName}, new: existing.isNew}
      : {};
    return new Response(JSON.stringify(json), {status: 200});
  };
});

afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.GHL_PRIVATE_TOKEN;
});

function signup(extra = {}) {
  counter += 1;
  return {
    offer: 'shot-guide',
    first_name: 'Ana',
    email: `Visitor${counter}@Example.com`,
    consent: false,
    website: '',
    elapsed_ms: 5000,
    ...extra,
  };
}

async function post(body, {handler = createHandler({botCheck: async () => false}), headers = {}} = {}) {
  const res = {
    statusCode: 0,
    body: null,
    setHeader() {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(value) {
      this.body = value;
      return this;
    },
  };
  await handler({method: 'POST', headers: {origin: ORIGIN, 'content-type': 'application/json', ...headers}, body}, res);
  return res;
}

const paths = () => calls.map((c) => `${c.method} ${new URL(c.url).pathname}`);

test('every offer the form can send has server tags, and no others exist', () => {
  assert.deepEqual(Object.keys(OFFER_TAGS).sort(), Object.keys(SIGNUP_OFFERS).sort());
});

test('each offer upserts by email only, then tags with its own tags last', async () => {
  for (const offer of Object.keys(OFFER_TAGS)) {
    calls = [];
    const res = await post(signup({offer, consent: true}));
    assert.equal(res.statusCode, 200, offer);
    assert.deepEqual(calls[0].body, {locationId: '7yMJ0hc4ep51Mo5uIocj', email: `visitor${counter}@example.com`});
    assert.ok(calls.every((c) => c.url.startsWith('https://services.leadconnectorhq.com/')));
    const last = calls.at(-1);
    assert.equal(new URL(last.url).pathname, '/contacts/abc123/tags');
    assert.deepEqual(last.body.tags, OFFER_TAGS[offer]);
  }
  assert.deepEqual(OFFER_TAGS.newsletter, ['signup-newsletter']);
  assert.deepEqual(OFFER_TAGS['shot-guide'], ['src-lead-magnet', 'signup-shot-guide']);
  assert.deepEqual(OFFER_TAGS['startup-skills'], ['src-lead-magnet', 'signup-40-startup-skills']);
});

test('a new contact gets the first name and source; the note records consent', async () => {
  const res = await post(signup({first_name: 'Ana-María <b>', consent: true}));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(paths(), [
    'POST /contacts/upsert',
    'PUT /contacts/abc123',
    'POST /contacts/abc123/notes',
    'POST /contacts/abc123/tags',
  ]);
  assert.deepEqual(calls[1].body, {firstName: 'Ana-María b', source: 'Website signup'});
  assert.match(calls[2].body.body, /Website signup: 30 Phone Video Shot Ideas \(\/store\/shot-guide\)/);
  assert.match(calls[2].body.body, /Marketing consent: yes \("Also send me Blue Dot updates/);
});

test("an existing contact's name and source are never overwritten", async () => {
  existing = {firstName: 'Client', isNew: false};
  const res = await post(signup({first_name: 'Stranger'}));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(paths(), ['POST /contacts/upsert', 'POST /contacts/abc123/notes', 'POST /contacts/abc123/tags']);
  assert.ok(calls.every((c) => !('tags' in c.body) || c.url.endsWith('/tags')));
});

test('a request cannot choose its own tags or an unknown offer', async () => {
  const forged = await post(signup({tags: ['client-active'], offer: 'shot-guide'}));
  assert.equal(forged.statusCode, 200);
  assert.deepEqual(calls.at(-1).body.tags, OFFER_TAGS['shot-guide']);
  calls = [];
  for (const offer of ['booked', '__proto__', 'toString', '', null]) {
    assert.equal((await post(signup({offer}))).statusCode, 400);
  }
  assert.equal(calls.length, 0);
});

test('the newsletter needs consent; guides do not', async () => {
  assert.equal((await post(signup({offer: 'newsletter', consent: false}))).statusCode, 400);
  assert.equal((await post(signup({offer: 'newsletter', consent: 'yes'}))).statusCode, 400);
  assert.equal(calls.length, 0);
  assert.equal((await post(signup({offer: 'startup-skills', consent: false}))).statusCode, 200);
});

test('honeypot and instant submits are dropped quietly', async () => {
  assert.equal((await post(signup({website: 'spam.example'}))).statusCode, 200);
  assert.equal((await post(signup({elapsed_ms: 200}))).statusCode, 200);
  assert.equal((await post(signup({elapsed_ms: undefined}))).statusCode, 200);
  assert.equal(calls.length, 0);
});

test('BotID bots are refused, and a failed check fails closed', async () => {
  const bot = await post(signup(), {handler: createHandler({botCheck: async () => true})});
  assert.equal(bot.statusCode, 403);
  const broken = await post(signup(), {
    handler: createHandler({
      botCheck: async () => {
        throw new Error('no oidc');
      },
    }),
  });
  assert.equal(broken.statusCode, 503);
  assert.equal(calls.length, 0);
});

test('rate limits per email and per IP', async () => {
  const handler = createHandler({botCheck: async () => false});
  const email = 'same@example.com';
  const codes = [];
  for (const offer of ['shot-guide', 'starter-kit', 'startup-skills', 'shot-guide']) {
    codes.push((await post(signup({offer, email}), {handler})).statusCode);
  }
  assert.deepEqual(codes, [200, 200, 200, 429]);

  const ipHandler = createHandler({botCheck: async () => false});
  const ipCodes = [];
  for (let i = 0; i < 11; i += 1) {
    ipCodes.push(
      (await post(signup(), {handler: ipHandler, headers: {'x-vercel-forwarded-for': '203.0.113.9'}})).statusCode,
    );
  }
  assert.equal(ipCodes.filter((c) => c === 429).length, 1);
  assert.equal(ipCodes.at(-1), 429);
});

test('a repeat of the same signup is not written twice', async () => {
  const handler = createHandler({botCheck: async () => false});
  const body = signup();
  await post(body, {handler});
  const first = calls.length;
  assert.equal((await post(body, {handler})).statusCode, 200);
  assert.equal(calls.length, first);
});

test('wrong origin, method or media type is refused before any GHL call', async () => {
  assert.equal((await post(signup(), {headers: {origin: 'https://evil.example'}})).statusCode, 403);
  assert.equal((await post(signup(), {headers: {'content-type': 'text/plain'}})).statusCode, 415);
  assert.equal(calls.length, 0);
});

test('a GHL failure returns 502 without echoing details', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({message: 'Invalid JWT'}), {status: 401});
  const res = await post(signup());
  assert.equal(res.statusCode, 502);
  assert.deepEqual(res.body, {ok: false});
});
