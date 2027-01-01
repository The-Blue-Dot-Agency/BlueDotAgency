// The auto-invoice relay against a stubbed GHL: nothing here reaches GHL or Stripe.
import assert from 'node:assert/strict';
import {afterEach, beforeEach, test} from 'node:test';
import {bodySize, createHandler} from '../../api/auto-invoice.js';
import {
  BILLING_TYPE_FIELD_ID,
  DEFAULT_DEPOSIT,
  DEPOSIT_FIELD_ID,
  DEPOSIT_TRIAL_STAGE_ID,
  MAX_BODY,
  PIPELINE_ID,
  SEND_INVOICE_STAGE_ID,
  checkSecret,
  createDraftInvoice,
  dealAmount,
  depositAmount,
  depositPaid,
  defaultDepositFrom,
  NOTHING_DUE_TITLE,
  invoiceName,
  localDate,
  readOpportunityId,
  readRequest,
  settings,
} from '../../api/_lib/auto-invoice.js';
import {GHL_LOCATION_ID} from '../../api/_lib/ghl.js';

const SECRET = 's'.repeat(64);
const NEXT = 'n'.repeat(64);
const ENV = {GHL_INVOICE_TOKEN: 'pit-test-0000000000000000000000', AUTO_INVOICE_SECRET: SECRET};
const CONFIG = settings(ENV);
const OPP_ID = 'oppAAAAAAAAAA';

const OPP = {
  id: OPP_ID,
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

// A tiny in-memory GHL. `invoices` is the shared store, so concurrent runs see each other's drafts.
function stubGhl({
  opp = OPP,
  contact = CONTACT,
  invoices = [],
  failOn = null,
  listShape = null,
  delay = 0,
  customValues = [{id: 'cvSECRET00001', name: 'Auto invoice secret', value: 'x'.repeat(40)}],
  tasks = [],
} = {}) {
  const calls = [];
  let next = 1;
  function invoiceRoute(pathname, searchParams, init, reply) {
    if (pathname === '/invoices/' && init.method === 'GET') {
      if (listShape) return reply(listShape);
      const offset = Number(searchParams.get('offset'));
      const limit = Number(searchParams.get('limit'));
      return reply({invoices: invoices.slice(offset, offset + limit), total: invoices.length});
    }
    if (pathname === '/invoices/text2pay') {
      const invoice = {_id: `inv${String(next++).padStart(10, '0')}`, name: init.body && JSON.parse(init.body).name};
      invoices.push({...invoice, status: 'draft', createdAt: new Date(Date.now() + invoices.length).toISOString()});
      return reply({invoice});
    }
    if (pathname.endsWith('/send') && init.method === 'POST') {
      const id = pathname.split('/')[2];
      const invoice = invoices.find((item) => item._id === id);
      if (!invoice) return reply({}, 404);
      invoice.status = 'sent';
      return reply({invoice});
    }
    if (pathname.startsWith('/invoices/') && init.method === 'DELETE') {
      const id = pathname.split('/')[2];
      const index = invoices.findIndex((invoice) => invoice._id === id);
      if (index === -1) return reply({}, 404);
      invoices.splice(index, 1);
      return reply({});
    }
    return reply({}, 404);
  }
  const fetchImpl = async (url, init) => {
    const {pathname, searchParams} = new URL(url);
    calls.push({method: init.method, pathname, searchParams, body: init.body ? JSON.parse(init.body) : null, init});
    if (delay) {
      await new Promise((resolve) => {
        setTimeout(resolve, delay);
      });
    }
    const reply = (json, status = 200) => new Response(JSON.stringify(json), {status});
    if (failOn === 'network') throw new TypeError('fetch failed');
    if (failOn && pathname.startsWith(failOn)) return reply({}, 500);
    if (pathname.startsWith('/opportunities/')) return reply({opportunity: opp});
    if (pathname === `/locations/${GHL_LOCATION_ID}/customValues`) return reply({customValues});
    if (pathname.endsWith('/tasks') && init.method === 'GET') return reply({tasks});
    if (pathname.endsWith('/tasks') && init.method === 'POST') {
      tasks.push({id: `task${tasks.length}`, ...JSON.parse(init.body)});
      return reply({task: tasks.at(-1)}, 201);
    }
    if (pathname.startsWith('/contacts/')) return reply({contact});
    if (pathname.startsWith('/invoices/')) return invoiceRoute(pathname, searchParams, init, reply);
    return reply({}, 404);
  };
  return {fetchImpl, calls, invoices, tasks};
}

const posts = (calls) => calls.filter((call) => call.pathname === '/invoices/text2pay');
const run = (stub, now) => createDraftInvoice(OPP_ID, CONFIG, stub.fetchImpl, now);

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

// Capture logs so tests can check they carry no contact details.
let logs;
let realWarn;
let realError;
beforeEach(() => {
  logs = [];
  realWarn = console.warn;
  realError = console.error;
  console.warn = (line) => logs.push(line);
  console.error = (line) => logs.push(line);
});
afterEach(() => {
  console.warn = realWarn;
  console.error = realError;
});

test('settings: needs a token and a 32+ character secret; test mode by default', () => {
  assert.equal(settings({}), null);
  assert.equal(settings({...ENV, AUTO_INVOICE_SECRET: 'short'}), null);
  assert.equal(CONFIG.liveMode, false);
  assert.equal(settings({...ENV, GHL_INVOICE_LIVE_MODE: 'true'}).liveMode, true);
  assert.deepEqual(settings({...ENV, AUTO_INVOICE_SECRET: `${SECRET}\r\n`}).secrets, [SECRET]);
  assert.deepEqual(settings({...ENV, AUTO_INVOICE_SECRET_NEXT: NEXT}).secrets, [SECRET, NEXT]);
});

test('secret: wrong, missing or malformed is rejected; the next secret works during rotation', () => {
  assert.equal(checkSecret(`Bearer ${SECRET}`, [SECRET]), true);
  assert.equal(checkSecret(`Bearer ${'x'.repeat(64)}`, [SECRET]), false);
  assert.equal(checkSecret(SECRET, [SECRET]), false);
  assert.equal(checkSecret(`bearer ${SECRET}`, [SECRET]), false);
  assert.equal(checkSecret(undefined, [SECRET]), false);
  assert.equal(checkSecret(`Bearer ${NEXT}`, [SECRET, NEXT]), true);
  assert.equal(checkSecret(`Bearer ${NEXT}`, [SECRET]), false);
});

test('body: GHL webhook payload or a strict direct call', () => {
  assert.equal(readOpportunityId({opportunityId: OPP_ID}), OPP_ID);
  assert.equal(readOpportunityId({opportunityId: OPP_ID, amount: 1}), null);
  assert.equal(readOpportunityId({opportunityId: '../x'}), null);
  assert.equal(readOpportunityId([]), null);
  assert.equal(readOpportunityId(null), null);
  assert.equal(readOpportunityId('{"opportunityId":"oppAAAAAAAAAA"}'), null);
  const ghlBody = {contact_id: 'c', opportunity_value: 99999, customData: {opportunityId: OPP_ID}};
  assert.equal(readOpportunityId(ghlBody), OPP_ID);
  assert.equal(readOpportunityId({customData: {}}), null);
  assert.equal(readOpportunityId({customData: {opportunityId: 'a b c d e f g'}}), null);
});

test('creates a DRAFT invoice for the deal value, in test mode, never sends', async () => {
  const stub = stubGhl();
  const result = await run(stub);
  assert.equal(result.outcome, 'created');
  const [post] = posts(stub.calls);
  assert.equal(post.body.action, 'draft');
  assert.equal(post.body.liveMode, false);
  assert.equal(post.body.items[0].amount, 2500);
  assert.equal(post.body.altId, GHL_LOCATION_ID);
  assert.equal(post.body.name, invoiceName(OPP));
  assert.equal(post.init.headers.Authorization, `Bearer ${ENV.GHL_INVOICE_TOKEN}`);
  assert.equal(post.init.redirect, 'error');
  assert.ok(post.init.signal instanceof AbortSignal);
  assert.ok(!stub.calls.some((call) => call.pathname.includes('/send')));
});

test('dates: Pacific calendar day, due in 7 days', async () => {
  // 2026-12-31 18:00 Pacific is already 2027-01-01 in UTC.
  const now = new Date('2027-01-01T02:00:00Z');
  assert.equal(localDate(now), '2026-12-31');
  const stub = stubGhl();
  await run(stub, now);
  const [post] = posts(stub.calls);
  assert.equal(post.body.issueDate, '2026-12-31');
  assert.equal(post.body.dueDate, '2027-01-07');
});

test('amount: plain dollars only, $1 to $100,000, rounded to cents', () => {
  assert.equal(dealAmount({monetaryValue: 2500}), 2500);
  assert.equal(dealAmount({monetaryValue: '1999.99'}), 1999.99);
  assert.equal(dealAmount({monetaryValue: '1e5'}), null);
  assert.equal(dealAmount({monetaryValue: 10.005}), null);
  assert.equal(dealAmount({monetaryValue: -5}), null);
  assert.equal(dealAmount({monetaryValue: [5]}), null);
});

test('handler: the amount comes from GHL, not the webhook body', async () => {
  const stub = stubGhl({opp: {...OPP, monetaryValue: 1}});
  const handler = createHandler({create: (id, config) => createDraftInvoice(id, config, stub.fetchImpl), env: ENV});
  const res = fakeRes();
  const body = {opportunity_value: 99999, monetaryValue: 99999, customData: {opportunityId: OPP_ID}};
  await handler({method: 'POST', headers: {authorization: `Bearer ${SECRET}`}, body}, res);
  assert.equal(res.statusCode, 200);
  assert.equal(posts(stub.calls)[0].body.items[0].amount, 1);
});

const RETAINER = (value) => ({customFields: [{id: BILLING_TYPE_FIELD_ID, ...value}]});
for (const [label, patch, outcome] of [
  ['wrong stage', {pipelineStageId: 'other'}, 'skip_not_send_invoice_stage'],
  ['wrong pipeline', {pipelineId: 'other'}, 'skip_not_send_invoice_stage'],
  ['not open', {status: 'won'}, 'skip_not_open'],
  ['no amount', {monetaryValue: 0}, 'skip_no_amount'],
  ['under $1', {monetaryValue: 0.5}, 'skip_no_amount'],
  ['amount too high', {monetaryValue: 250000}, 'skip_amount_too_high'],
  ['retainer', RETAINER({fieldValueString: 'Retainer'}), 'skip_retainer_needs_person'],
  ['one-time + retainer', RETAINER({fieldValueString: 'One-time + retainer'}), 'skip_retainer_needs_person'],
  ['billing type as a list', RETAINER({fieldValueArray: ['Retainer']}), 'skip_retainer_needs_person'],
  ['billing type as a list of One-time', RETAINER({fieldValueArray: ['One-time']}), 'skip_retainer_needs_person'],
  ['billing type as a number', RETAINER({fieldValue: 2}), 'skip_retainer_needs_person'],
  ['other location', {locationId: 'elsewhere1'}, 'skip_wrong_location'],
  ['missing location', {locationId: undefined}, 'skip_wrong_location'],
  ['a different deal id', {id: 'oppBBBBBBBBBB'}, 'skip_no_opportunity'],
  ['bad contact id', {contactId: '../x'}, 'skip_no_contact'],
]) {
  test(`skips: ${label}`, async () => {
    const stub = stubGhl({opp: {...OPP, ...patch}});
    assert.equal((await run(stub)).outcome, outcome);
    assert.equal(posts(stub.calls).length, 0);
  });
}

test('an empty billing type counts as One-time', async () => {
  for (const patch of [{customFields: []}, RETAINER({fieldValueString: ''})]) {
    assert.equal((await run(stubGhl({opp: {...OPP, ...patch}}))).outcome, 'created');
  }
});

test('skips do-not-contact, a bad email and a mismatched contact', async () => {
  assert.equal((await run(stubGhl({contact: {...CONTACT, tags: ['do-not-contact']}}))).outcome, 'skip_do_not_contact');
  assert.equal((await run(stubGhl({contact: {...CONTACT, email: ''}}))).outcome, 'skip_no_email');
  assert.equal((await run(stubGhl({contact: {...CONTACT, email: 'not-an-email'}}))).outcome, 'skip_no_email');
  assert.equal((await run(stubGhl({contact: {...CONTACT, id: 'conBBBBBBBBBB'}}))).outcome, 'skip_no_contact');
});

test('a repeated webhook does not create a second invoice; a void one does not block', async () => {
  let stub = stubGhl({invoices: [{_id: 'old0000000', name: invoiceName(OPP), status: 'draft'}]});
  assert.equal((await run(stub)).outcome, 'skip_already_created');
  stub = stubGhl({invoices: [{_id: 'old0000000', name: invoiceName(OPP), status: 'void'}]});
  assert.equal((await run(stub)).outcome, 'created');
});

test('the duplicate check reads every page of invoices', async () => {
  const filler = Array.from({length: 150}, (_, i) => ({_id: `fill${String(i).padStart(6, '0')}`, name: 'Other'}));
  const stub = stubGhl({invoices: [...filler, {_id: 'old0000000', name: invoiceName(OPP), status: 'sent'}]});
  assert.equal((await run(stub)).outcome, 'skip_already_created');
  assert.deepEqual(
    stub.calls.filter((call) => call.pathname === '/invoices/').map((call) => call.searchParams.get('offset')),
    ['0', '100'],
  );
});

test('an unexpected invoice list fails closed (no draft)', async () => {
  const stub = stubGhl({listShape: {data: []}});
  await assert.rejects(run(stub), (error) => error.step === 'GET /invoices/ shape');
  assert.equal(posts(stub.calls).length, 0);
});

test('two deliveries at once on one instance create one draft', async () => {
  const stub = stubGhl({delay: 5});
  const results = await Promise.all([run(stub), run(stub)]);
  assert.deepEqual(results.map((result) => result.outcome).sort(), ['created', 'skip_in_progress']);
  assert.equal(posts(stub.calls).length, 1);
});

test('cross-instance race: after creating, a newer duplicate draft is removed', async () => {
  const name = invoiceName(OPP);
  // Another instance made a draft a moment ago, after our duplicate check but before our POST.
  const stub = stubGhl();
  const realFetch = stub.fetchImpl;
  let listed = 0;
  const racing = async (url, init) => {
    const {pathname} = new URL(url);
    if (pathname === '/invoices/' && init.method === 'GET' && listed++ === 0) {
      const response = await realFetch(url, init);
      stub.invoices.push({_id: 'other00001', name, status: 'draft', createdAt: '2000-01-01T00:00:00Z'});
      return response;
    }
    return realFetch(url, init);
  };
  const result = await createDraftInvoice(OPP_ID, CONFIG, racing);
  assert.equal(result.outcome, 'skip_duplicate_removed');
  assert.equal(result.invoiceId, 'other00001');
  assert.deepEqual(
    stub.invoices.map((invoice) => invoice._id),
    ['other00001'],
  );
});

test('a newer copy that was already sent is never deleted', async () => {
  const name = invoiceName(OPP);
  const stub = stubGhl();
  const realFetch = stub.fetchImpl;
  let posted = false;
  const racing = async (url, init) => {
    const response = await realFetch(url, init);
    if (new URL(url).pathname === '/invoices/text2pay' && !posted) {
      posted = true;
      stub.invoices.push({_id: 'sent000001', name, status: 'sent', createdAt: '2999-01-01T00:00:00Z'});
    }
    return response;
  };
  await createDraftInvoice(OPP_ID, CONFIG, racing);
  assert.ok(stub.invoices.some((invoice) => invoice._id === 'sent000001'));
});

test('GHL errors throw with the failing step; network errors are labelled', async () => {
  await assert.rejects(
    run(stubGhl({failOn: '/contacts/'})),
    (error) => error.status === 500 && error.step === 'GET /contacts/:id',
  );
  await assert.rejects(run(stubGhl({failOn: 'network'})), (error) => error.step === 'GET /opportunities/:id');
});

test('body size: Content-Length or the parsed body', () => {
  assert.equal(bodySize({headers: {'content-length': '70000'}, body: {}}), 70000);
  assert.ok(bodySize({headers: {}, body: {pad: 'x'.repeat(MAX_BODY)}}) > MAX_BODY);
  assert.ok(bodySize({headers: {}, body: {a: 1}}) < 100);
});

test('handler: method, config, secret, size and body checks', async () => {
  const create = async () => ({outcome: 'created', invoiceId: 'inv1'});
  const handler = createHandler({create, env: ENV});
  const auth = {authorization: `Bearer ${SECRET}`};
  const call = async (req, h = handler) => {
    const res = fakeRes();
    await h({method: 'POST', headers: {}, body: {}, ...req}, res);
    return res;
  };
  assert.equal((await call({method: 'GET'})).statusCode, 405);
  // Not configured answers like a bad secret.
  assert.equal((await call({headers: auth}, createHandler({create, env: {}}))).statusCode, 401);
  assert.equal((await call({headers: {authorization: 'Bearer nope'}})).statusCode, 401);
  assert.equal((await call({headers: {...auth, 'content-length': '70000'}})).statusCode, 413);
  assert.equal((await call({headers: auth, body: {pad: 'x'.repeat(MAX_BODY), customData: {}}})).statusCode, 413);
  assert.equal((await call({headers: auth, body: {opportunityId: 'x'}})).statusCode, 400);
  const ok = await call({headers: auth, body: {customData: {opportunityId: OPP_ID}}});
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.body.outcome, 'created');
  assert.equal(ok.headers['Cache-Control'], 'no-store');
});

test('handler: rate limit per IP', async () => {
  const handler = createHandler({create: async () => ({outcome: 'created'}), env: ENV});
  const codes = [];
  for (let i = 0; i < 32; i += 1) {
    const res = fakeRes();
    await handler({method: 'POST', headers: {'x-vercel-forwarded-for': '203.0.113.9'}, body: {}}, res);
    codes.push(res.statusCode);
  }
  assert.equal(codes.filter((code) => code === 429).length, 2);
});

test('handler: a GHL failure answers 502; logs hold ids, never contact details', async () => {
  const stub = stubGhl({failOn: '/invoices/text2pay'});
  const handler = createHandler({create: (id, config) => createDraftInvoice(id, config, stub.fetchImpl), env: ENV});
  const res = fakeRes();
  await handler({method: 'POST', headers: {authorization: `Bearer ${SECRET}`}, body: {opportunityId: OPP_ID}}, res);
  assert.equal(res.statusCode, 502);
  assert.deepEqual(res.body, {ok: false});
  const text = logs.join('\n');
  assert.ok(text.includes(OPP_ID));
  for (const secretish of [CONTACT.email, CONTACT.firstName, CONTACT.lastName, SECRET, ENV.GHL_INVOICE_TOKEN]) {
    assert.ok(!text.includes(secretish), `log leaked ${secretish}`);
  }
});

// Deposit mode (Deposit trial task 1): the Deposit trial workflow sends mode "deposit".
const DEP_OPP = {...OPP, pipelineStageId: DEPOSIT_TRIAL_STAGE_ID, monetaryValue: 2, customFields: []};
const DEP_CONTACT = {...CONTACT, tags: ['test', 'trial-active', 'trial-deposit']};
const runDeposit = (stub, now) => createDraftInvoice(OPP_ID, CONFIG, stub.fetchImpl, now, 'deposit');
const sends = (calls) => calls.filter((call) => call.pathname.endsWith('/send'));

test('body: mode is "first" by default, "deposit" when asked, anything else is rejected', () => {
  assert.deepEqual(readRequest({opportunityId: OPP_ID}), {opportunityId: OPP_ID, mode: 'first'});
  assert.deepEqual(readRequest({customData: {opportunityId: OPP_ID}}), {opportunityId: OPP_ID, mode: 'first'});
  assert.deepEqual(readRequest({customData: {opportunityId: OPP_ID, mode: ''}}), {
    opportunityId: OPP_ID,
    mode: 'first',
  });
  assert.deepEqual(readRequest({customData: {opportunityId: OPP_ID, mode: 'deposit'}}), {
    opportunityId: OPP_ID,
    mode: 'deposit',
  });
  assert.equal(readRequest({customData: {opportunityId: OPP_ID, mode: 'balance'}}), null);
  assert.equal(readRequest({customData: {opportunityId: OPP_ID, mode: ['deposit']}}), null);
  assert.equal(readRequest({customData: {mode: 'deposit'}}), null);
});

test('deposit: default amount, "- refundable deposit" name, due next day, created as draft then emailed once', async () => {
  const stub = stubGhl({opp: DEP_OPP, contact: DEP_CONTACT});
  const result = await runDeposit(stub);
  assert.equal(result.outcome, 'sent');
  assert.equal(result.amount, DEFAULT_DEPOSIT);
  assert.equal(DEFAULT_DEPOSIT, 1000);
  const [post] = posts(stub.calls);
  assert.equal(post.body.action, 'draft');
  assert.equal(post.body.name, 'Acme Build - refundable deposit');
  assert.equal(post.body.name, invoiceName(DEP_OPP, 'deposit'));
  assert.equal(post.body.items[0].amount, 1000, 'never the deal value');
  assert.equal(post.body.items[0].name, 'Refundable deposit - Acme Build');
  assert.equal(post.body.liveMode, false);
  assert.equal(post.body.dueDate, localDate(new Date(), 1), 'the deposit holds the spot for 24 hours');
  const [send] = sends(stub.calls);
  assert.equal(send.pathname, `/invoices/${result.invoiceId}/send`);
  assert.equal(send.body.action, 'email');
  assert.equal(send.body.liveMode, false);
  assert.equal(send.body.altId, GHL_LOCATION_ID);
  assert.equal(stub.invoices[0].status, 'sent');
});

test('deposit: ignores billing type, so a retainer deal still gets its deposit', async () => {
  const opp = {...DEP_OPP, customFields: [{id: BILLING_TYPE_FIELD_ID, fieldValueString: 'Retainer'}]};
  assert.equal((await runDeposit(stubGhl({opp, contact: DEP_CONTACT}))).outcome, 'sent');
});

test('deposit: wrong stage, missing trial-deposit tag, do-not-contact and bad email all skip', async () => {
  assert.equal((await runDeposit(stubGhl({contact: DEP_CONTACT}))).outcome, 'skip_not_deposit_trial_stage');
  assert.equal((await runDeposit(stubGhl({opp: DEP_OPP}))).outcome, 'skip_not_deposit_trial');
  const dnc = {...DEP_CONTACT, tags: [...DEP_CONTACT.tags, 'do-not-contact']};
  assert.equal((await runDeposit(stubGhl({opp: DEP_OPP, contact: dnc}))).outcome, 'skip_do_not_contact');
  const noEmail = {...DEP_CONTACT, email: 'nope'};
  assert.equal((await runDeposit(stubGhl({opp: DEP_OPP, contact: noEmail}))).outcome, 'skip_no_email');
  // "first" mode at the Deposit trial stage stays a skip.
  assert.equal((await run(stubGhl({opp: DEP_OPP, contact: DEP_CONTACT}))).outcome, 'skip_not_send_invoice_stage');
});

test('deposit: a repeated webhook sends nothing new; a first-payment invoice does not block it', async () => {
  const invoices = [{_id: 'invOLD0000001', name: 'Acme Build - first payment', status: 'sent'}];
  const stub = stubGhl({opp: DEP_OPP, contact: DEP_CONTACT, invoices});
  assert.equal((await runDeposit(stub)).outcome, 'sent');
  const again = await runDeposit(stub);
  assert.equal(again.outcome, 'skip_already_created');
  assert.equal(posts(stub.calls).length, 1);
  assert.equal(sends(stub.calls).length, 1);
});

test('deposit: a cross-instance race that loses the duplicate check sends nothing', async () => {
  const name = invoiceName(DEP_OPP, 'deposit');
  const stub = stubGhl({opp: DEP_OPP, contact: DEP_CONTACT});
  const realFetch = stub.fetchImpl;
  let listed = 0;
  const racing = async (url, init) => {
    const {pathname} = new URL(url);
    if (pathname === '/invoices/' && init.method === 'GET' && listed++ === 0) {
      const response = await realFetch(url, init);
      // The other instance's older draft; that instance sends it.
      stub.invoices.push({_id: 'other00001', name, status: 'draft', createdAt: '2000-01-01T00:00:00Z'});
      return response;
    }
    return realFetch(url, init);
  };
  const result = await createDraftInvoice(OPP_ID, CONFIG, racing, undefined, 'deposit');
  assert.equal(result.outcome, 'skip_duplicate_removed');
  assert.equal(sends(stub.calls).length, 0, 'the losing instance emails nothing');
  assert.deepEqual(
    stub.invoices.map((invoice) => invoice._id),
    ['other00001'],
  );
});

test('deposit: a failed send throws with the step; the retry sends the same draft', async () => {
  const invoices = [];
  const failing = stubGhl({opp: DEP_OPP, contact: DEP_CONTACT, invoices, failOn: '/invoices/inv'});
  await assert.rejects(runDeposit(failing), (error) => error.step === 'POST /invoices/:id/send');
  assert.equal(invoices.length, 1);
  assert.equal(invoices[0].status, 'draft');
  const retry = stubGhl({opp: DEP_OPP, contact: DEP_CONTACT, invoices});
  const result = await runDeposit(retry);
  assert.equal(result.outcome, 'sent');
  assert.equal(result.invoiceId, invoices[0]._id);
  assert.equal(posts(retry.calls).length, 0, 'no second invoice');
  assert.equal(invoices[0].status, 'sent');
});

test('first payment: an existing draft is never sent on retry', async () => {
  const invoices = [{_id: 'invOLD0000001', name: invoiceName(OPP), status: 'draft'}];
  const stub = stubGhl({invoices});
  assert.equal((await run(stub)).outcome, 'skip_already_created');
  assert.equal(sends(stub.calls).length, 0);
});

test('handler: passes the mode through and logs it', async () => {
  const seen = [];
  const create = async (id, config, fetchImpl, now, mode) => {
    seen.push(mode);
    return {outcome: 'sent'};
  };
  const handler = createHandler({create, env: ENV});
  const res = fakeRes();
  await handler(
    {
      method: 'POST',
      headers: {authorization: `Bearer ${SECRET}`},
      body: {customData: {opportunityId: OPP_ID, mode: 'deposit'}},
    },
    res,
  );
  assert.equal(res.statusCode, 200);
  assert.deepEqual(seen, ['deposit']);
  assert.ok(logs.some((line) => line.includes('"mode":"deposit"')));
  const bad = fakeRes();
  await handler(
    {
      method: 'POST',
      headers: {authorization: `Bearer ${SECRET}`},
      body: {customData: {opportunityId: OPP_ID, mode: 'x'}},
    },
    bad,
  );
  assert.equal(bad.statusCode, 400);
});

test('deposit amount: the deal field when set, $1,000 when empty, no invoice when invalid', async () => {
  const withDeposit = (value) => ({...DEP_OPP, customFields: [{id: DEPOSIT_FIELD_ID, fieldValueNumber: value}]});
  assert.equal(depositAmount(DEP_OPP), 1000);
  assert.equal(depositAmount(withDeposit(1500)), 1500);
  assert.equal(depositAmount(withDeposit('750.50')), 750.5);
  assert.equal(depositAmount(withDeposit('$2,000')), 2000);
  assert.equal(depositAmount(withDeposit('')), 1000);
  for (const bad of [0, -5, 100001, 'abc', [500], {v: 1}])
    assert.equal(depositAmount(withDeposit(bad)), null, String(bad));

  const stub = stubGhl({opp: withDeposit(1500), contact: DEP_CONTACT});
  const result = await runDeposit(stub);
  assert.equal(result.outcome, 'sent');
  assert.equal(posts(stub.calls)[0].body.items[0].amount, 1500);

  const bad = stubGhl({opp: withDeposit('abc'), contact: DEP_CONTACT});
  assert.equal((await runDeposit(bad)).outcome, 'skip_bad_deposit_amount');
  assert.equal(posts(bad.calls).length, 0);
});

const paidDeposit = (amountPaid, extra = {}) => ({
  _id: `invDEP${String(amountPaid).replace('.', '').padStart(7, '0')}`,
  name: invoiceName(OPP, 'deposit'),
  status: 'paid',
  amountPaid,
  createdAt: '2027-01-01T00:00:00Z',
  ...extra,
});
const taskPosts = (calls) => calls.filter((call) => call.pathname.endsWith('/tasks') && call.method === 'POST');

test('conversion, no deposit: full deal value, "- first payment", no task', async () => {
  const stub = stubGhl();
  const result = await run(stub);
  assert.equal(result.outcome, 'created');
  assert.equal(result.amount, 2500);
  assert.equal(result.credit, 0);
  const [post] = posts(stub.calls);
  assert.equal(post.body.name, 'Acme Build - first payment');
  assert.equal(post.body.items[0].name, 'Acme Build');
  assert.equal(post.body.items[0].amount, 2500);
  assert.equal(taskPosts(stub.calls).length, 0);
  assert.equal(
    stub.calls.some((call) => call.pathname.includes('customValues')),
    false,
    'first-payment mode never reads custom values',
  );
});

test('conversion, deposit paid: deal value minus the amount actually paid, "- balance", still a draft', async () => {
  const invoices = [paidDeposit(1000, {total: 1200})];
  assert.equal(depositPaid(invoices), 1000, 'amountPaid, not the invoice total');
  const stub = stubGhl({invoices});
  const result = await run(stub);
  assert.equal(result.outcome, 'created');
  assert.equal(result.amount, 1500);
  assert.equal(result.credit, 1000);
  const [post] = posts(stub.calls);
  assert.equal(post.body.name, 'Acme Build - balance');
  assert.equal(post.body.name, invoiceName(OPP, 'balance'));
  assert.equal(post.body.items[0].amount, 1500);
  assert.equal(post.body.items[0].name, 'Acme Build (balance after $1,000 deposit paid)');
  assert.equal(post.body.action, 'draft');
  assert.equal(post.body.dueDate, localDate(new Date(), 7));
  assert.equal(sends(stub.calls).length, 0, 'the balance is still a draft for review');
  // The retry finds the balance draft.
  assert.equal((await run(stub)).outcome, 'skip_already_created');
  assert.equal(posts(stub.calls).length, 1);
});

test('conversion, deposit paid: the $2 deal with a $1 deposit gives a $1 balance', async () => {
  const opp = {...OPP, monetaryValue: 2};
  const invoices = [{...paidDeposit(1), name: invoiceName(opp, 'deposit')}];
  const stub = stubGhl({opp, invoices});
  const result = await run(stub);
  assert.equal(result.amount, 1);
  assert.equal(posts(stub.calls)[0].body.name, 'Acme Build - balance');
});

test('conversion: every paid deposit of the contact counts, whatever the deal is called now', async () => {
  const invoices = [
    paidDeposit(500),
    {...paidDeposit(300), _id: 'invDEPRENAMED', name: 'Old Deal Name - refundable deposit'},
  ];
  assert.equal(depositPaid(invoices), 800);
  const result = await run(stubGhl({invoices}));
  assert.equal(result.amount, 1700);
  assert.equal(result.credit, 800);
});

test('conversion, deposit unpaid: sent, draft, void or partly paid deposits are not taken off', async () => {
  const invoices = [
    paidDeposit(1000, {_id: 'invDEPSENT001', status: 'sent', amountPaid: 0, total: 1000}),
    paidDeposit(1000, {_id: 'invDEPDRAFT01', status: 'draft', amountPaid: 0}),
    paidDeposit(1000, {_id: 'invDEPVOID001', status: 'void'}),
    paidDeposit(400, {_id: 'invDEPPART001', status: 'partially_paid'}),
    {_id: 'invOTHER00001', name: 'Acme Build - something else', status: 'paid', amountPaid: 700},
  ];
  assert.equal(depositPaid(invoices), 0);
  const stub = stubGhl({invoices});
  const result = await run(stub);
  assert.equal(result.outcome, 'created');
  assert.equal(result.amount, 2500);
  assert.equal(posts(stub.calls)[0].body.name, 'Acme Build - first payment');
});

for (const [label, paid] of [
  ['equal to', 2500],
  ['more than', 3000],
  ['within a dollar of', 2499.5],
]) {
  test(`conversion, deposit ${label} the deal value: no invoice, skip_nothing_due and one task`, async () => {
    const stub = stubGhl({invoices: [paidDeposit(paid)]});
    const result = await run(stub, new Date('2027-01-02T18:00:00Z'));
    assert.equal(result.outcome, 'skip_nothing_due');
    assert.equal(result.credit, paid);
    assert.equal(result.task, 'created');
    assert.equal(posts(stub.calls).length, 0);
    const [task] = taskPosts(stub.calls);
    assert.equal(task.pathname, `/contacts/${CONTACT.id}/tasks`);
    assert.equal(task.body.title, NOTHING_DUE_TITLE('Acme Build'));
    assert.equal(task.body.completed, false);
    assert.equal(task.body.dueDate, '2027-01-02T18:00:00.000Z');
    assert.match(task.body.body, /Deal value \$2,500; paid refundable deposits \$/);
    // A retry neither invoices nor adds a second open task.
    const again = await run(stub);
    assert.equal(again.outcome, 'skip_nothing_due');
    assert.equal(again.task, 'exists');
    assert.equal(taskPosts(stub.calls).length, 1);
  });
}

test('conversion: an existing first-payment or balance invoice still answers skip_already_created', async () => {
  for (const name of [invoiceName(OPP), invoiceName(OPP, 'balance')]) {
    const stub = stubGhl({invoices: [paidDeposit(2500), {_id: 'invOLD0000001', name, status: 'sent'}]});
    assert.equal((await run(stub)).outcome, 'skip_already_created', name);
    assert.equal(taskPosts(stub.calls).length, 0);
  }
});

test('conversion: a GHL failure on the task step throws with the step (502)', async () => {
  const stub = stubGhl({invoices: [paidDeposit(2500)], failOn: `/contacts/${CONTACT.id}/tasks`});
  await assert.rejects(run(stub), (error) => error.step === 'GET /contacts/:id/tasks');
});

test('default deposit: the "Default deposit amount" custom value when the deal field is empty', async () => {
  assert.equal(defaultDepositFrom([]), DEFAULT_DEPOSIT, 'no custom value: $1,000');
  assert.equal(defaultDepositFrom([{name: 'Default deposit amount', value: '750'}]), 750);
  assert.equal(defaultDepositFrom([{name: ' default DEPOSIT amount ', value: '$1,250.50'}]), 1250.5);
  assert.equal(
    defaultDepositFrom([{name: 'Renamed', fieldKey: '{{ custom_values.default_deposit_amount }}', value: '900'}]),
    900,
  );
  for (const bad of ['', 'abc', '0', '100001', null]) {
    assert.equal(defaultDepositFrom([{name: 'Default deposit amount', value: bad}]), null, String(bad));
  }

  const customValues = [
    {id: 'cvSECRET00001', name: 'Auto invoice secret', value: 'x'.repeat(40)},
    {id: 'cvDEPOSIT0001', name: 'Default deposit amount', value: '750'},
  ];
  const stub = stubGhl({opp: DEP_OPP, contact: DEP_CONTACT, customValues});
  const result = await runDeposit(stub);
  assert.equal(result.outcome, 'sent');
  assert.equal(posts(stub.calls)[0].body.items[0].amount, 750);
  assert.equal(posts(stub.calls)[0].body.name, 'Acme Build - refundable deposit');

  // The deal field wins, and then the custom values are not read at all.
  const withField = {...DEP_OPP, customFields: [{id: DEPOSIT_FIELD_ID, fieldValueNumber: 2}]};
  const fieldStub = stubGhl({opp: withField, contact: DEP_CONTACT, customValues});
  assert.equal((await runDeposit(fieldStub)).outcome, 'sent');
  assert.equal(posts(fieldStub.calls)[0].body.items[0].amount, 2);
  assert.equal(
    fieldStub.calls.some((call) => call.pathname.includes('customValues')),
    false,
  );

  // A bad default means no invoice; an odd custom values reply fails closed.
  const badStub = stubGhl({
    opp: DEP_OPP,
    contact: DEP_CONTACT,
    customValues: [{name: 'Default deposit amount', value: 'lots'}],
  });
  assert.equal((await runDeposit(badStub)).outcome, 'skip_bad_deposit_amount');
  assert.equal(posts(badStub.calls).length, 0);
  const oddStub = stubGhl({opp: DEP_OPP, contact: DEP_CONTACT, customValues: 'nope'});
  await assert.rejects(runDeposit(oddStub), (error) => error.step === 'GET /locations/:id/customValues shape');
});

test('handler: the custom values (and the secret in them) never reach the reply or the logs', async () => {
  const stub = stubGhl({opp: DEP_OPP, contact: DEP_CONTACT});
  const handler = createHandler({
    create: (id, config, _f, now, mode) => createDraftInvoice(id, config, stub.fetchImpl, now, mode),
    env: ENV,
  });
  const res = fakeRes();
  await handler(
    {
      method: 'POST',
      headers: {authorization: `Bearer ${SECRET}`},
      body: {customData: {opportunityId: OPP_ID, mode: 'deposit'}},
    },
    res,
  );
  assert.equal(res.statusCode, 200);
  assert.equal(JSON.stringify(res.body).includes('x'.repeat(40)), false);
  assert.equal(logs.join('\n').includes('x'.repeat(40)), false);
});
