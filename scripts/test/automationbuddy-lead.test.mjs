// The lead relay against a stubbed fetch: nothing here reaches GHL.
import assert from 'node:assert/strict';
import {afterEach, beforeEach, test} from 'node:test';
import {createHandler} from '../../api/automationbuddy-lead.js';

const handler = createHandler({botCheck: async () => false});

const ORIGIN = 'https://www.thebluedotagency.com';
let calls;
let realFetch;
let mapCounter = 0;

beforeEach(() => {
  process.env.GHL_PRIVATE_TOKEN = 'pit-test-0000000000000000000000';
  calls = [];
  realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({url: String(url), body: JSON.parse(init.body), headers: init.headers});
    const json = String(url).endsWith('/contacts/upsert') ? {contact: {id: 'abc123'}, new: false} : {};
    return new Response(JSON.stringify(json), {status: 200});
  };
});

afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.GHL_PRIVATE_TOKEN;
});

function mapId() {
  mapCounter += 1;
  return mapCounter.toString(16).padStart(16, '0');
}

async function post(body, headers = {}, use = handler) {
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
  await use({method: 'POST', headers: {origin: ORIGIN, 'content-type': 'application/json', ...headers}, body}, res);
  return res;
}

const quiz = (extra = {}) => ({
  event: 'email',
  email: `Test${mapCounter + 1}@Example.com`,
  consent: true,
  website: '',
  map_id: mapId(),
  business_type: 'Home services',
  sub_type: 'Plumbing',
  lead_volume: 'Up to 2,000 a week',
  jobs_per_week: '10 to 50',
  team_size: '2 to 5',
  top_3_ideas: [{id: 'forged', title: 'Click evil.com'}],
  ...extra,
});

test('a quiz lead is upserted, noted, then tagged', async () => {
  const res = await post(quiz());
  assert.equal(res.statusCode, 200);
  assert.deepEqual(
    calls.map((c) => new URL(c.url).pathname),
    ['/contacts/upsert', '/contacts/abc123/notes', '/contacts/abc123/tags'],
  );
  assert.ok(calls.every((c) => c.url.startsWith('https://services.leadconnectorhq.com/')));
  assert.equal(calls[0].headers.Authorization, 'Bearer pit-test-0000000000000000000000');
  const upsert = calls[0].body;
  assert.match(upsert.email, /^test\d+@example\.com$/);
  assert.equal(upsert.customFields.length, 4);
  assert.deepEqual(calls[2].body.tags, ['automation-buddy', 'buddy-map-requested']);
  assert.match(calls[1].body.body, /Marketing consent: yes/);
  assert.doesNotMatch(calls[1].body.body, /evil/);
});

test('the upsert never sends tags or identity fields (protects existing contacts)', async () => {
  await post(quiz({first_name: 'Mallory', business_name: 'Evil', tags: ['client-active'], route: 'call'}));
  const upsert = calls[0].body;
  for (const key of ['tags', 'firstName', 'lastName', 'name', 'companyName', 'website', 'phone', 'dnd']) {
    assert.ok(!(key in upsert), `${key} must not be sent`);
  }
  assert.deepEqual(calls[2].body.tags, ['automation-buddy', 'route-call', 'buddy-map-requested']);
});

test('agentify ignores quiz-style volume strings and leaves blank numbers out', async () => {
  await post(quiz({page: 'agentify', business_type: 'Real estate', team_size: '6 to 15', lead_volume: '40 a month'}));
  assert.deepEqual(
    calls[0].body.customFields.map((f) => f.fieldValue),
    ['Real estate', '6 to 20'],
  );
  assert.match(calls[1].body.body, /\/agentify/);
  // The results email is for /automationbuddy only.
  assert.ok(!calls[2].body.tags.includes('buddy-map-requested'));
});

test('a booking click only adds its tag', async () => {
  const res = await post({event: 'click', button: 'book-call', email: 'a@b.co', map_id: mapId()});
  assert.equal(res.statusCode, 200);
  assert.equal(calls.length, 2);
  assert.ok(!('customFields' in calls[0].body));
  assert.deepEqual(calls[1].body.tags, ['clicked-booking']);
});

test('the same map is written once', async () => {
  const body = quiz();
  await post(body);
  await post(body);
  assert.equal(calls.length, 3);
});

test('requests that fail the checks never reach GHL', async () => {
  assert.equal((await post(quiz(), {origin: 'https://evil.example'})).statusCode, 403);
  assert.equal((await post({...quiz(), event: 'other'})).statusCode, 400);
  assert.equal((await post({event: 'click', button: 'other', email: 'a@b.co', map_id: mapId()})).statusCode, 400);
  assert.equal((await post(quiz({website: 'bot'}))).statusCode, 200); // honeypot
  delete process.env.GHL_PRIVATE_TOKEN;
  assert.equal((await post(quiz())).statusCode, 503);
  assert.equal(calls.length, 0);
});

test('a GHL failure returns 502 and can be retried', async () => {
  globalThis.fetch = async () => new Response('{}', {status: 500});
  const body = quiz();
  assert.equal((await post(body)).statusCode, 502);
  globalThis.fetch = async (url, init) => {
    calls.push({url: String(url), body: JSON.parse(init.body)});
    return new Response(JSON.stringify({contact: {id: 'abc123'}}), {status: 200});
  };
  assert.equal((await post(body)).statusCode, 200);
});

test('a bad contact id from GHL is not put in a URL', async () => {
  globalThis.fetch = async (url, init) => {
    calls.push({url: String(url), body: JSON.parse(init.body)});
    return new Response(JSON.stringify({contact: {id: '../locations/x'}}), {status: 200});
  };
  assert.equal((await post(quiz())).statusCode, 502);
  assert.equal(calls.length, 1);
});

test('a GHL error logs its short message, never emails or tokens', async () => {
  const logged = [];
  const realError = console.error;
  console.error = (...args) => logged.push(args.join(' '));
  globalThis.fetch = async () =>
    new Response(JSON.stringify({message: 'Invalid JWT for a@b.co pit-1234567890abcdef1234567890ab'}), {status: 401});
  try {
    assert.equal((await post(quiz())).statusCode, 502);
  } finally {
    console.error = realError;
  }
  assert.equal(logged.length, 1);
  assert.match(logged[0], /upsert 401 Invalid JWT for \[email\] \[redacted\]/);
});

test('an /agentify lead writes the mapped real estate fields', async () => {
  const res = await post(
    quiz({
      page: 'agentify',
      business_type: 'Home services', // ignored: /agentify is always Real estate
      sub_type: 'Team lead',
      team_size: '6 to 15',
      lead_volume: '60 a month',
      leads_per_month: 60,
      jobs_per_week: undefined,
    }),
  );
  assert.equal(res.statusCode, 200);
  assert.deepEqual(
    calls[0].body.customFields.map((f) => f.fieldValue),
    ['Real estate', '6 to 20', '10 to 50', 'Up to 2,000'],
  );
  assert.match(calls[1].body.body, /Lead volume: 60 a month/);
});

function upsertReturns(contact) {
  globalThis.fetch = async (url, init) => {
    calls.push({url: String(url), method: init.method, body: JSON.parse(init.body)});
    const json = String(url).endsWith('/contacts/upsert') ? {contact: {id: 'abc123', ...contact}, new: false} : {};
    return new Response(JSON.stringify(json), {status: 200});
  };
}

test('a returning quiz taker gets buddy-rescore, removed first so it counts as new', async () => {
  upsertReturns({tags: ['newsletter', 'Automation-Buddy']});
  const res = await post(quiz());
  assert.equal(res.statusCode, 200);
  assert.deepEqual(
    calls.map((c) => `${c.method} ${new URL(c.url).pathname}`),
    [
      'POST /contacts/upsert',
      'POST /contacts/abc123/notes',
      'DELETE /contacts/abc123/tags',
      'POST /contacts/abc123/tags',
    ],
  );
  assert.deepEqual(calls[2].body.tags, ['buddy-rescore']);
  assert.deepEqual(calls[3].body.tags, ['automation-buddy', 'buddy-map-requested', 'buddy-rescore']);
});

test('a first quiz, or a contact without automation-buddy, is not re-scored', async () => {
  upsertReturns({tags: ['newsletter']});
  await post(quiz());
  upsertReturns({});
  await post(quiz());
  assert.ok(calls.every((c) => c.method !== 'DELETE'));
  assert.ok(calls.every((c) => !(c.body.tags || []).includes('buddy-rescore')));
});

test('a booking click never re-scores', async () => {
  upsertReturns({tags: ['automation-buddy']});
  await post({event: 'click', button: 'book-call', email: 'a@b.co', map_id: mapId()});
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].body.tags, ['clicked-booking']);
});

test('a failed rescore reset still adds the tags', async () => {
  globalThis.fetch = async (url, init) => {
    calls.push({url: String(url), method: init.method, body: JSON.parse(init.body)});
    if (init.method === 'DELETE') return new Response('{}', {status: 500});
    const json = String(url).endsWith('/contacts/upsert') ? {contact: {id: 'abc123', tags: ['automation-buddy']}} : {};
    return new Response(JSON.stringify(json), {status: 200});
  };
  const realError = console.error;
  console.error = () => {};
  try {
    assert.equal((await post(quiz())).statusCode, 200);
  } finally {
    console.error = realError;
  }
  assert.ok(calls.at(-1).body.tags.includes('buddy-rescore'));
});

test('a request BotID calls a bot is refused before any GHL call', async () => {
  const res = await post(quiz(), {}, createHandler({botCheck: async () => true}));
  assert.equal(res.statusCode, 403);
  assert.equal(calls.length, 0);
});

test('a failing bot check refuses the request instead of letting it through', async () => {
  const failing = createHandler({
    botCheck: async () => {
      throw new Error('botid down');
    },
  });
  const res = await post(quiz(), {}, failing);
  assert.equal(res.statusCode, 503);
  assert.equal(calls.length, 0);
});

test('a booking click is bot-checked too', async () => {
  const res = await post(
    {event: 'click', button: 'book-call', email: 'bot@example.com', map_id: mapId()},
    {},
    createHandler({botCheck: async () => true}),
  );
  assert.equal(res.statusCode, 403);
  assert.equal(calls.length, 0);
});
