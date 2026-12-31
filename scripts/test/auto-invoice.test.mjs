// The auto-invoice relay against a stubbed GHL: nothing here reaches GHL or Stripe.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHandler} from '../../api/auto-invoice.js';
import {
  BILLING_TYPE_FIELD_ID,
  PIPELINE_ID,
  SEND_INVOICE_STAGE_ID,
  checkSecret,
  createDraftInvoice,
  invoiceName,
  readOpportunityId,
  settings,
} from '../../api/_lib/auto-invoice.js';
import {GHL_LOCATION_ID} from '../../api/_lib/ghl.js';

const SECRET = 's'.repeat(64);
const ENV = {GHL_INVOICE_TOKEN: 'pit-test-0000000000000000000000', AUTO_INVOICE_SECRET: SECRET};
const CONFIG = settings(ENV);

const OPP = {
  id: 'oppAAAAAAAAAA',
  name: 'Acme Build',
  locationId: GHL_LOCATION_ID,
  pipelineId: PIPELINE_ID,
  pipelineStageId: SEND_INVOICE_STAGE_ID,
  status: 'open',
  monetaryValue: 2500,
  contactId: 'conAAAAAAAAAA',
  customFields: [{id: BILLING_TYPE_FIELD_ID, fieldValueString: 'One-time'}],
};
const CONTACT = {id: 'conAAAAAAAAAA', firstName: 'Test', lastName: 'Client', email: 't@example.com', tags: ['test']};

function stubGhl({opp = OPP, contact = CONTACT, invoices = [], failOn = null} = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const {pathname, search} = new URL(url);
    calls.push({method: init.method, pathname, search, body: init.body ? JSON.parse(init.body) : null, init});
    const reply = (json, status = 200) => new Response(JSON.stringify(json), {status});
    if (failOn && pathname.startsWith(failOn)) return reply({}, 500);
    if (pathname.startsWith('/opportunities/')) return reply({opportunity: opp});
    if (pathname.startsWith('/contacts/')) return reply({contact});
    if (pathname === '/invoices/' && init.method === 'GET') return reply({invoices});
    if (pathname === '/invoices/text2pay') return reply({invoice: {_id: 'inv1'}});
    return reply({}, 404);
  };
  return {fetchImpl, calls};
}

function fakeRes() {
  return {
    statusCode: 0,
    body: null,
    headers: {},
    setHeader(key, value) {
      this.headers[key] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('settings: needs a token and a 32+ character secret; test mode by default', () => {
  assert.equal(settings({}), null);
  assert.equal(settings({...ENV, AUTO_INVOICE_SECRET: 'short'}), null);
  assert.equal(CONFIG.liveMode, false);
  assert.equal(settings({...ENV, GHL_INVOICE_LIVE_MODE: 'true'}).liveMode, true);
  assert.equal(settings({...ENV, AUTO_INVOICE_SECRET: `${SECRET}\r\n`}).secret, SECRET);
});

test('secret: wrong, missing or malformed is rejected', () => {
  assert.equal(checkSecret(`Bearer ${SECRET}`, SECRET), true);
  assert.equal(checkSecret(`Bearer ${'x'.repeat(64)}`, SECRET), false);
  assert.equal(checkSecret(SECRET, SECRET), false);
  assert.equal(checkSecret(undefined, SECRET), false);
});

test('body: GHL webhook payload or a strict direct call', () => {
  assert.equal(readOpportunityId({opportunityId: 'oppAAAAAAAAAA'}), 'oppAAAAAAAAAA');
  assert.equal(readOpportunityId({opportunityId: 'oppAAAAAAAAAA', amount: 1}), null);
  assert.equal(readOpportunityId({opportunityId: '../x'}), null);
  assert.equal(readOpportunityId([]), null);
  assert.equal(readOpportunityId(null), null);
  const ghlBody = {contact_id: 'c', opportunity_value: 99999, customData: {opportunityId: 'oppAAAAAAAAAA'}};
  assert.equal(readOpportunityId(ghlBody), 'oppAAAAAAAAAA');
  assert.equal(readOpportunityId({customData: {}}), null);
  assert.equal(readOpportunityId({customData: {opportunityId: 'a b c d e f g'}}), null);
});

test('creates a DRAFT invoice for the deal value, in test mode, never sends', async () => {
  const {fetchImpl, calls} = stubGhl();
  const result = await createDraftInvoice('oppAAAAAAAAAA', CONFIG, fetchImpl);
  assert.equal(result.outcome, 'created');
  const post = calls.find((call) => call.pathname === '/invoices/text2pay');
  assert.equal(post.body.action, 'draft');
  assert.equal(post.body.liveMode, false);
  assert.equal(post.body.items[0].amount, 2500);
  assert.equal(post.body.altId, GHL_LOCATION_ID);
  assert.equal(post.body.name, invoiceName(OPP));
  assert.equal(post.init.headers.Authorization, `Bearer ${ENV.GHL_INVOICE_TOKEN}`);
  assert.equal(post.init.redirect, 'error');
  assert.ok(!calls.some((call) => call.pathname.includes('/send')));
});

test('the amount comes from GHL, not the webhook', async () => {
  const {fetchImpl, calls} = stubGhl({opp: {...OPP, monetaryValue: 1}});
  await createDraftInvoice('oppAAAAAAAAAA', CONFIG, fetchImpl);
  assert.equal(calls.find((call) => call.pathname === '/invoices/text2pay').body.items[0].amount, 1);
});

for (const [label, patch, outcome] of [
  ['wrong stage', {pipelineStageId: 'other'}, 'skip_not_send_invoice_stage'],
  ['wrong pipeline', {pipelineId: 'other'}, 'skip_not_send_invoice_stage'],
  ['not open', {status: 'won'}, 'skip_not_open'],
  ['no amount', {monetaryValue: 0}, 'skip_no_amount'],
  ['amount too high', {monetaryValue: 250000}, 'skip_amount_too_high'],
  [
    'retainer',
    {customFields: [{id: BILLING_TYPE_FIELD_ID, fieldValueString: 'Retainer'}]},
    'skip_retainer_needs_person',
  ],
  [
    'one-time + retainer',
    {customFields: [{id: BILLING_TYPE_FIELD_ID, fieldValueString: 'One-time + retainer'}]},
    'skip_retainer_needs_person',
  ],
  ['other location', {locationId: 'elsewhere1'}, 'skip_wrong_location'],
]) {
  test(`skips: ${label}`, async () => {
    const {fetchImpl, calls} = stubGhl({opp: {...OPP, ...patch}});
    assert.equal((await createDraftInvoice('oppAAAAAAAAAA', CONFIG, fetchImpl)).outcome, outcome);
    assert.ok(!calls.some((call) => call.pathname === '/invoices/text2pay'));
  });
}

test('skips do-not-contact and a missing email', async () => {
  let stub = stubGhl({contact: {...CONTACT, tags: ['do-not-contact']}});
  assert.equal((await createDraftInvoice('oppAAAAAAAAAA', CONFIG, stub.fetchImpl)).outcome, 'skip_do_not_contact');
  stub = stubGhl({contact: {...CONTACT, email: ''}});
  assert.equal((await createDraftInvoice('oppAAAAAAAAAA', CONFIG, stub.fetchImpl)).outcome, 'skip_no_email');
});

test('a repeated webhook does not create a second invoice; a void one does not block', async () => {
  let stub = stubGhl({invoices: [{_id: 'old', name: invoiceName(OPP), status: 'draft'}]});
  assert.equal((await createDraftInvoice('oppAAAAAAAAAA', CONFIG, stub.fetchImpl)).outcome, 'skip_already_created');
  stub = stubGhl({invoices: [{_id: 'old', name: invoiceName(OPP), status: 'void'}]});
  assert.equal((await createDraftInvoice('oppAAAAAAAAAA', CONFIG, stub.fetchImpl)).outcome, 'created');
});

test('GHL errors throw with the failing step', async () => {
  const {fetchImpl} = stubGhl({failOn: '/contacts/'});
  await assert.rejects(createDraftInvoice('oppAAAAAAAAAA', CONFIG, fetchImpl), (error) => error.status === 500);
});

test('handler: method, config, secret, size and body checks', async () => {
  const create = async () => ({outcome: 'created', invoiceId: 'inv1'});
  const handler = createHandler({create, env: ENV});
  const auth = {authorization: `Bearer ${SECRET}`};
  const run = async (req) => {
    const res = fakeRes();
    await handler({method: 'POST', headers: {}, body: {}, ...req}, res);
    return res;
  };
  assert.equal((await run({method: 'GET'})).statusCode, 405);
  assert.equal((await createHandler({create, env: {}})({method: 'POST', headers: auth}, fakeRes())).statusCode, 500);
  assert.equal((await run({headers: {authorization: 'Bearer nope'}})).statusCode, 401);
  assert.equal((await run({headers: {...auth, 'content-length': '70000'}})).statusCode, 413);
  assert.equal((await run({headers: auth, body: {opportunityId: 'x'}})).statusCode, 400);
  const ok = await run({headers: auth, body: {customData: {opportunityId: 'oppAAAAAAAAAA'}}});
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.body.outcome, 'created');
  assert.equal(ok.headers['Cache-Control'], 'no-store');
});

test('handler: a GHL failure answers 502', async () => {
  const handler = createHandler({
    create: async () => {
      throw Object.assign(new Error('GHL error'), {step: 'GET /contacts', status: 500});
    },
    env: ENV,
  });
  const res = fakeRes();
  await handler(
    {method: 'POST', headers: {authorization: `Bearer ${SECRET}`}, body: {opportunityId: 'oppAAAAAAAAAA'}},
    res,
  );
  assert.equal(res.statusCode, 502);
});
