// The auto-invoice relay against a stubbed GHL: nothing here reaches GHL or Stripe.
import assert from 'node:assert/strict';
import {afterEach, beforeEach, test} from 'node:test';
import {bodySize, createHandler} from '../../api/auto-invoice.js';
import {
  BILLING_TYPE_FIELD_ID,
  DEPOSIT_FIELD_ID,
  DEPOSIT_TRIAL_STAGE_ID,
  MAX_BODY,
  PAYMENT_FIELD_ID,
  PIPELINE_ID,
  SEND_INVOICE_STAGE_ID,
  checkSecret,
  createDraftInvoice,
  dealName,
  dealRef,
  enteredAmount,
  invoiceName,
  invoiceNames,
  localDate,
  readOpportunityId,
  readRequest,
  settings,
} from '../../api/_lib/auto-invoice.js';
import {GHL_LOCATION_ID} from '../../api/_lib/ghl.js';

const SECRET = 's'.repeat(64);
const NEXT = 'n'.repeat(64);
const ENV = {
  GHL_INVOICE_TOKEN: 'pit-test-0000000000000000000000',
  AUTO_INVOICE_SECRET: SECRET,
  GHL_INVOICE_TEST_EMAILS: 't@example.com',
};
const CONFIG = settings(ENV);
const OPP_ID = 'oppAAAAAAAAAA';

const OPP = {
  id: OPP_ID,
  name: 'Acme Build',
  locationId: GHL_LOCATION_ID,
  pipelineId: PIPELINE_ID,
  pipelineStageId: SEND_INVOICE_STAGE_ID,
  status: 'open',
  monetaryValue: 99999, // the deal value is never billed; the Payment amount field is
  contactId: 'conAAAAAAAAAA',
  customFields: [
    {id: BILLING_TYPE_FIELD_ID, fieldValueString: 'One-time'},
    {id: PAYMENT_FIELD_ID, fieldValueNumber: 2500},
  ],
};
const PAY = (value) => ({id: PAYMENT_FIELD_ID, fieldValueNumber: value});
const withPayment = (value) => ({...OPP, customFields: [OPP.customFields[0], PAY(value)]});
const CONTACT = {id: 'conAAAAAAAAAA', firstName: 'Test', lastName: 'Client', email: 't@example.com', tags: ['test']};

// A tiny in-memory GHL. `invoices` is the shared store, so concurrent runs see each other's drafts.
function stubGhl({opp = OPP, contact = CONTACT, invoices = [], failOn = null, listShape = null, delay = 0} = {}) {
  const calls = [];
  let next = invoices.length + 1; // ids stay unique when two stubs share a store
  function invoiceRoute(pathname, searchParams, init, reply) {
    if (pathname === '/invoices/' && init.method === 'GET') {
      if (listShape) return reply(listShape);
      const offset = Number(searchParams.get('offset'));
      const limit = Number(searchParams.get('limit'));
      return reply({invoices: invoices.slice(offset, offset + limit), total: invoices.length});
    }
    if (pathname === '/invoices/text2pay') {
      // Like GHL (checked 2027-01-01): items come back as invoiceItems and termsNotes is dropped.
      const {name, items: invoiceItems} = JSON.parse(init.body);
      const invoice = {_id: `inv${String(next++).padStart(10, '0')}`, name, invoiceItems, termsNotes: ''};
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
    if (pathname.startsWith('/contacts/')) return reply({contact});
    if (pathname.startsWith('/invoices/')) return invoiceRoute(pathname, searchParams, init, reply);
    return reply({}, 404);
  };
  return {fetchImpl, calls, invoices};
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

test('creates the invoice for the Payment amount (not the deal value), in test mode, then emails it once', async () => {
  const stub = stubGhl();
  const result = await run(stub);
  assert.equal(result.outcome, 'sent');
  const [post] = posts(stub.calls);
  assert.equal(post.body.action, 'draft');
  assert.equal(post.body.liveMode, false);
  assert.equal(post.body.items[0].amount, 2500);
  assert.equal(post.body.altId, GHL_LOCATION_ID);
  assert.equal(post.body.name, invoiceName(OPP));
  assert.equal(post.init.headers.Authorization, `Bearer ${ENV.GHL_INVOICE_TOKEN}`);
  assert.equal(post.init.redirect, 'error');
  assert.ok(post.init.signal instanceof AbortSignal);
  const [send, ...more] = sends(stub.calls);
  assert.equal(more.length, 0);
  assert.equal(send.pathname, `/invoices/${result.invoiceId}/send`);
  assert.equal(send.body.action, 'email');
  assert.equal(send.body.liveMode, false);
  assert.equal(send.body.altId, GHL_LOCATION_ID);
  assert.equal(stub.invoices[0].status, 'sent');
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

test('amount: exactly what was entered, plain dollars only, $1 to $100,000, no default', () => {
  assert.deepEqual(enteredAmount(withPayment(2500)), {amount: 2500});
  assert.deepEqual(enteredAmount(withPayment('1999.99')), {amount: 1999.99});
  assert.deepEqual(enteredAmount(withPayment('$2,000')), {amount: 2000});
  for (const bad of ['1e5', 10.005, 1000.0000000001, 1e21, -5, 0, 0.5, 100001, [5], {v: 1}, 'abc']) {
    assert.deepEqual(enteredAmount(withPayment(bad)), {skip: 'skip_bad_payment_amount'}, String(bad));
  }
  assert.deepEqual(enteredAmount({...OPP, customFields: []}), {skip: 'skip_no_payment_amount'});
  assert.deepEqual(enteredAmount(withPayment('')), {skip: 'skip_no_payment_amount'});
  assert.deepEqual(enteredAmount(withPayment(null)), {skip: 'skip_no_payment_amount'});
});

test('handler: the amount comes from GHL, not the webhook body', async () => {
  const stub = stubGhl({opp: withPayment(1)});
  const handler = createHandler({create: (id, config) => createDraftInvoice(id, config, stub.fetchImpl), env: ENV});
  const res = fakeRes();
  const body = {opportunity_value: 99999, monetaryValue: 99999, customData: {opportunityId: OPP_ID}};
  await handler({method: 'POST', headers: {authorization: `Bearer ${SECRET}`}, body}, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.amount, 1);
  assert.equal(posts(stub.calls)[0].body.items[0].amount, 1, 'the Payment amount, never the body or deal value');
});

const RETAINER = (value) => ({customFields: [{id: BILLING_TYPE_FIELD_ID, ...value}, PAY(2500)]});
for (const [label, patch, outcome] of [
  ['wrong stage', {pipelineStageId: 'other'}, 'skip_not_send_invoice_stage'],
  ['wrong pipeline', {pipelineId: 'other'}, 'skip_not_send_invoice_stage'],
  ['not open', {status: 'won'}, 'skip_not_open'],
  ['no Payment amount', {customFields: [OPP.customFields[0]]}, 'skip_no_payment_amount'],
  ['Payment amount $0', {customFields: [OPP.customFields[0], PAY(0)]}, 'skip_bad_payment_amount'],
  ['Payment amount under $1', {customFields: [OPP.customFields[0], PAY(0.5)]}, 'skip_bad_payment_amount'],
  ['Payment amount too high', {customFields: [OPP.customFields[0], PAY(250000)]}, 'skip_bad_payment_amount'],
  ['only a deal value', {customFields: [OPP.customFields[0]], monetaryValue: 2500}, 'skip_no_payment_amount'],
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
  for (const patch of [{customFields: [PAY(2500)]}, RETAINER({fieldValueString: ''})]) {
    assert.equal((await run(stubGhl({opp: {...OPP, ...patch}}))).outcome, 'sent');
  }
});

test('skips do-not-contact, a bad email and a mismatched contact', async () => {
  assert.equal((await run(stubGhl({contact: {...CONTACT, tags: ['do-not-contact']}}))).outcome, 'skip_do_not_contact');
  assert.equal((await run(stubGhl({contact: {...CONTACT, email: ''}}))).outcome, 'skip_no_email');
  assert.equal((await run(stubGhl({contact: {...CONTACT, email: 'not-an-email'}}))).outcome, 'skip_no_email');
  assert.equal((await run(stubGhl({contact: {...CONTACT, id: 'conBBBBBBBBBB'}}))).outcome, 'skip_no_contact');
});

test('a repeated webhook does not create or send a second invoice; an unsent draft is left alone; void does not block', async () => {
  let stub = stubGhl({invoices: [{_id: 'old0000000', name: invoiceName(OPP), status: 'sent'}]});
  assert.equal((await run(stub)).outcome, 'skip_already_created');
  assert.equal(sends(stub.calls).length, 0);
  stub = stubGhl({invoices: [{_id: 'old0000000', name: invoiceName(OPP), status: 'draft'}]});
  const retry = await run(stub);
  assert.equal(retry.outcome, 'skip_unsent_draft', 'an existing draft is never emailed from here');
  assert.equal(retry.invoiceId, 'old0000000');
  assert.equal(posts(stub.calls).length, 0);
  assert.equal(sends(stub.calls).length, 0);
  stub = stubGhl({invoices: [{_id: 'old0000000', name: invoiceName(OPP), status: 'void'}]});
  assert.equal((await run(stub)).outcome, 'sent');
});

test('a renamed deal is not billed twice, in either mode', async () => {
  for (const [mode, opp, contact] of [
    ['first', OPP, CONTACT],
    ['deposit', DEP_OPP, DEP_CONTACT],
  ]) {
    const first = stubGhl({opp, contact});
    const sent = await createDraftInvoice(OPP_ID, CONFIG, first.fetchImpl, undefined, mode);
    assert.equal(sent.outcome, 'sent');
    assert.equal(posts(first.calls)[0].body.items[0].description, dealRef(OPP_ID, mode));
    const renamed = stubGhl({opp: {...opp, name: 'Acme Build + SEO'}, contact, invoices: first.invoices});
    const again = await createDraftInvoice(OPP_ID, CONFIG, renamed.fetchImpl, undefined, mode);
    assert.deepEqual(again, {outcome: 'skip_already_created', invoiceId: sent.invoiceId});
    assert.equal(posts(renamed.calls).length, 0);
    assert.equal(sends(renamed.calls).length, 0);
  }
});

test('a second deal with the same name and contact is billed, and the first invoice is untouched', async () => {
  const first = stubGhl();
  await run(first);
  const otherId = 'oppBBBBBBBBBB';
  const second = stubGhl({opp: {...OPP, id: otherId}, invoices: first.invoices});
  assert.equal((await createDraftInvoice(otherId, CONFIG, second.fetchImpl)).outcome, 'sent');
  assert.deepEqual(
    first.invoices.map((invoice) => [invoice.invoiceItems[0].description, invoice.status]),
    [
      [dealRef(OPP_ID), 'sent'],
      [dealRef(otherId), 'sent'],
    ],
  );
});

test('the deal ref is found inside HTML; a deposit ref does not block a payment', async () => {
  const invoice = (mode) => ({
    _id: 'old0000000',
    name: 'Old',
    status: 'paid',
    invoiceItems: [{name: 'Old'}, {description: `<p>${dealRef(OPP_ID, mode)}</p>`}],
  });
  assert.equal((await run(stubGhl({invoices: [invoice('first')]}))).outcome, 'skip_already_created');
  assert.equal((await run(stubGhl({invoices: [invoice('deposit')]}))).outcome, 'sent');
});

test('if GHL does not keep the deal ref, the draft is left and nothing is emailed', async () => {
  const stub = stubGhl();
  const dropping = async (url, init) => {
    const response = await stub.fetchImpl(url, init);
    for (const invoice of stub.invoices) delete invoice.invoiceItems;
    return response;
  };
  assert.equal((await createDraftInvoice(OPP_ID, CONFIG, dropping)).outcome, 'skip_no_deal_ref');
  assert.equal(stub.invoices[0].status, 'draft');
  assert.equal(sends(stub.calls).length, 0);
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
  assert.deepEqual(results.map((result) => result.outcome).sort(), ['sent', 'skip_in_progress']);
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
  assert.equal(sends(stub.calls).length, 0, 'the losing instance emails nothing');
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

// Deposit mode: the Deposit trial workflow sends mode "deposit".
const DEP = (value) => ({id: DEPOSIT_FIELD_ID, fieldValueNumber: value});
const DEP_OPP = {...OPP, pipelineStageId: DEPOSIT_TRIAL_STAGE_ID, monetaryValue: 2, customFields: [DEP(1000)]};
const withDeposit = (value) => ({...DEP_OPP, customFields: [DEP(value)]});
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

test('deposit: the Deposit amount entered, "- refundable deposit", due next day, emailed once', async () => {
  const stub = stubGhl({opp: DEP_OPP, contact: DEP_CONTACT});
  const result = await runDeposit(stub);
  assert.equal(result.outcome, 'sent');
  assert.equal(result.amount, 1000);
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
  assert.equal(sends(stub.calls).length, 1);
  assert.equal(stub.invoices[0].status, 'sent');
});

test('deposit: no default; blank or invalid Deposit amount means no invoice', async () => {
  assert.deepEqual(enteredAmount({...DEP_OPP, customFields: []}, 'deposit'), {skip: 'skip_no_deposit_amount'});
  assert.deepEqual(enteredAmount(withDeposit(''), 'deposit'), {skip: 'skip_no_deposit_amount'});
  assert.deepEqual(enteredAmount(withDeposit('750.50'), 'deposit'), {amount: 750.5});
  assert.deepEqual(enteredAmount(withDeposit(2), 'deposit'), {amount: 2});
  for (const bad of [0, -5, 100001, 'abc', [500], {v: 1}, 1000.0000000001]) {
    assert.deepEqual(enteredAmount(withDeposit(bad), 'deposit'), {skip: 'skip_bad_deposit_amount'}, String(bad));
  }
  const blank = stubGhl({opp: {...DEP_OPP, customFields: []}, contact: DEP_CONTACT});
  assert.equal((await runDeposit(blank)).outcome, 'skip_no_deposit_amount');
  assert.equal(posts(blank.calls).length, 0);
  const bad = stubGhl({opp: withDeposit('abc'), contact: DEP_CONTACT});
  assert.equal((await runDeposit(bad)).outcome, 'skip_bad_deposit_amount');
  assert.equal(posts(bad.calls).length, 0);
  // The Payment amount is not used for a deposit.
  const payOnly = stubGhl({opp: {...DEP_OPP, customFields: [PAY(2500)]}, contact: DEP_CONTACT});
  assert.equal((await runDeposit(payOnly)).outcome, 'skip_no_deposit_amount');
});

test('payment: the Payment amount entered, whatever deposits were paid (no math)', async () => {
  const invoices = [{_id: 'invDEP0000001', name: invoiceName(OPP, 'deposit'), status: 'paid', amountPaid: 1, total: 1}];
  const stub = stubGhl({opp: withPayment(1), invoices});
  const result = await run(stub);
  assert.equal(result.outcome, 'sent');
  assert.equal(result.amount, 1);
  const [post] = posts(stub.calls);
  assert.equal(post.body.name, 'Acme Build - first payment');
  assert.equal(post.body.items[0].name, 'Acme Build');
  assert.equal(post.body.items[0].amount, 1);
  assert.equal(post.body.dueDate, localDate(new Date(), 7));
  assert.equal(sends(stub.calls).length, 1);
  // The Deposit amount is not used for a payment.
  const depOnly = stubGhl({opp: {...OPP, customFields: [OPP.customFields[0], DEP(500)]}});
  assert.equal((await run(depOnly)).outcome, 'skip_no_payment_amount');
});

test('deposit: ignores billing type, so a retainer deal still gets its deposit', async () => {
  const opp = {...DEP_OPP, customFields: [{id: BILLING_TYPE_FIELD_ID, fieldValueString: 'Retainer'}, DEP(1000)]};
  assert.equal((await runDeposit(stubGhl({opp, contact: DEP_CONTACT}))).outcome, 'sent');
});

test('deposit: wrong stage, missing trial-deposit tag, do-not-contact and bad email all skip', async () => {
  assert.equal(
    (await runDeposit(stubGhl({opp: {...OPP, customFields: [DEP(1000)]}, contact: DEP_CONTACT}))).outcome,
    'skip_not_deposit_trial_stage',
  );
  assert.equal((await runDeposit(stubGhl({opp: DEP_OPP}))).outcome, 'skip_not_deposit_trial');
  const dnc = {...DEP_CONTACT, tags: [...DEP_CONTACT.tags, 'do-not-contact']};
  assert.equal((await runDeposit(stubGhl({opp: DEP_OPP, contact: dnc}))).outcome, 'skip_do_not_contact');
  const noEmail = {...DEP_CONTACT, email: 'nope'};
  assert.equal((await runDeposit(stubGhl({opp: DEP_OPP, contact: noEmail}))).outcome, 'skip_no_email');
  // "first" mode at the Deposit trial stage stays a skip.
  const both = {...DEP_OPP, customFields: [DEP(1000), PAY(2500)]};
  assert.equal((await run(stubGhl({opp: both, contact: DEP_CONTACT}))).outcome, 'skip_not_send_invoice_stage');
});

test('deposit: a repeated run makes nothing new; a first-payment invoice does not block it; void does not block', async () => {
  const invoices = [{_id: 'invOLD0000001', name: 'Acme Build - first payment', status: 'sent'}];
  const stub = stubGhl({opp: DEP_OPP, contact: DEP_CONTACT, invoices});
  assert.equal((await runDeposit(stub)).outcome, 'sent');
  const again = await runDeposit(stub);
  assert.equal(again.outcome, 'skip_already_created');
  assert.equal(posts(stub.calls).length, 1);
  // To bill a different amount: void the draft, change the field, run again.
  assert.equal(sends(stub.calls).length, 1);
  stub.invoices.find((invoice) => invoice.name.endsWith('refundable deposit')).status = 'void';
  assert.equal((await runDeposit(stub)).outcome, 'sent');
  assert.equal(sends(stub.calls).length, 2);
});

test('deposit: a cross-instance race keeps one draft', async () => {
  const name = invoiceName(DEP_OPP, 'deposit');
  const stub = stubGhl({opp: DEP_OPP, contact: DEP_CONTACT});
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
  const result = await createDraftInvoice(OPP_ID, CONFIG, racing, undefined, 'deposit');
  assert.equal(result.outcome, 'skip_duplicate_removed');
  assert.deepEqual(
    stub.invoices.map((invoice) => invoice._id),
    ['other00001'],
  );
});

test('names: a long or messy deal name never loses the " - refundable deposit" / " - first payment" ending', () => {
  const long = {name: `${'Very long deal name '.repeat(10)}end`};
  for (const mode of ['first', 'deposit']) {
    const name = invoiceName(long, mode);
    assert.ok(name.length <= 120, `${mode}: ${name.length}`);
    assert.ok(name.endsWith(mode === 'deposit' ? ' - refundable deposit' : ' - first payment'), name);
  }
  assert.notEqual(invoiceName(long, 'first'), invoiceName(long, 'deposit'));
  assert.equal(dealName({name: '  Acme\n\tBuild  '}), 'Acme Build');
  assert.equal(dealName({}), 'Custom Build');
  assert.equal(dealName({name: 42}), 'Custom Build');
  assert.equal(invoiceName({name: 'Acme Build'}, 'deposit'), 'Acme Build - refundable deposit');
});

test('handler: passes the mode through and logs it', async () => {
  const seen = [];
  const create = async (id, config, fetchImpl, now, mode) => {
    seen.push(mode);
    return {outcome: 'created'};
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

test('duplicates: an invoice named by the old code still blocks a second one', async () => {
  const cases = [
    {name: 'Acme Build ', old: 'Acme Build  - first payment'},
    {name: '', old: 'Custom Build - first payment'},
    {name: `${'x'.repeat(110)}`, old: `${'x'.repeat(110)} - first payment`.slice(0, 120)},
  ];
  for (const {name, old} of cases) {
    const opp = {...OPP, name};
    assert.ok(invoiceNames(opp).includes(old), name);
    const stub = stubGhl({opp, invoices: [{_id: 'invLEGACY0001', name: old, status: 'sent'}]});
    assert.equal((await run(stub)).outcome, 'skip_already_created', JSON.stringify(name));
    assert.equal(posts(stub.calls).length, 0);
  }
  const dep = {...DEP_OPP, name: 'Acme Build '};
  const stub = stubGhl({
    opp: dep,
    contact: DEP_CONTACT,
    invoices: [{_id: 'invLEGACY0002', name: 'Acme Build  - refundable deposit', status: 'sent'}],
  });
  assert.equal((await runDeposit(stub)).outcome, 'skip_already_created');
});

test('names: emoji are never split; control and bidi characters are removed', () => {
  const emoji = {name: '🚀'.repeat(150)};
  const name = invoiceName(emoji);
  assert.ok(name.endsWith(' - first payment'));
  assert.ok(!name.includes('\uFFFD'));
  assert.ok(Array.from(name).length <= 120);
  assert.ok(Array.from(name.replace(' - first payment', '')).every((ch) => ch === '🚀'));
  assert.equal(dealName({name: 'Acme\u202EBuild\u0007'}), 'Acme Build');
});

test('a failed send throws with the step (502); the retry sends nothing and points to the draft', async () => {
  for (const [mode, opp, contact] of [
    ['first', OPP, CONTACT],
    ['deposit', DEP_OPP, DEP_CONTACT],
  ]) {
    const invoices = [];
    const failing = stubGhl({opp, contact, invoices, failOn: '/invoices/inv'});
    await assert.rejects(
      createDraftInvoice(OPP_ID, CONFIG, failing.fetchImpl, undefined, mode),
      (error) => error.step === 'POST /invoices/:id/send',
    );
    assert.equal(invoices.length, 1);
    assert.equal(invoices[0].status, 'draft');
    const retry = stubGhl({opp, contact, invoices});
    const result = await createDraftInvoice(OPP_ID, CONFIG, retry.fetchImpl, undefined, mode);
    assert.equal(result.outcome, 'skip_unsent_draft', mode);
    assert.equal(result.invoiceId, invoices[0]._id);
    assert.equal(posts(retry.calls).length, 0);
    assert.equal(sends(retry.calls).length, 0);
  }
});

test('never emails a draft it did not just make: old-code, hand-made or other-amount drafts', async () => {
  for (const draft of [
    {_id: 'invOLDCODE001', name: 'Acme Build - first payment', status: 'draft', total: 99999},
    {_id: 'invHAND00001', name: invoiceName(OPP), status: 'draft', total: 9999},
  ]) {
    const stub = stubGhl({invoices: [draft]});
    const result = await run(stub);
    assert.equal(result.outcome, 'skip_unsent_draft');
    assert.equal(sends(stub.calls).length, 0);
    assert.equal(posts(stub.calls).length, 0);
  }
});

test('the amount is edited while the run is in flight: the draft is left, nothing is emailed', async () => {
  let reads = 0;
  const stub = stubGhl();
  const realFetch = stub.fetchImpl;
  const editing = async (url, init) => {
    const {pathname} = new URL(url);
    if (pathname.startsWith('/opportunities/') && reads++ > 0) {
      return new Response(JSON.stringify({opportunity: withPayment(3000)}), {status: 200});
    }
    return realFetch(url, init);
  };
  const result = await createDraftInvoice(OPP_ID, CONFIG, editing);
  assert.equal(result.outcome, 'skip_amount_changed');
  assert.equal(sends(stub.calls).length, 0);
  assert.equal(stub.invoices.length, 1);
  assert.equal(stub.invoices[0].status, 'draft');
});

test('a create reply without an invoice id is an error (502), never a send', async () => {
  const stub = stubGhl();
  const realFetch = stub.fetchImpl;
  const noId = async (url, init) => {
    const response = await realFetch(url, init);
    if (new URL(url).pathname === '/invoices/text2pay') return new Response('{"invoice":{}}', {status: 200});
    return response;
  };
  await assert.rejects(
    createDraftInvoice(OPP_ID, CONFIG, noId),
    (error) => error.step === 'POST /invoices/text2pay shape',
  );
  assert.equal(sends(stub.calls).length, 0);
});

test('test mode: a contact not listed as a test address gets no draft and no email', async () => {
  const noList = settings({...ENV, GHL_INVOICE_TEST_EMAILS: undefined});
  for (const config of [noList, settings({...ENV, GHL_INVOICE_TEST_EMAILS: 'other@example.com'})]) {
    const stub = stubGhl();
    assert.deepEqual(await createDraftInvoice(OPP_ID, config, stub.fetchImpl), {outcome: 'skip_test_mode'});
    assert.ok(stub.calls.every((call) => call.method === 'GET'));
  }
});

test('test mode: a listed address is matched whatever its case or spacing', async () => {
  const config = settings({...ENV, GHL_INVOICE_TEST_EMAILS: ' a@example.com, T@Example.com '});
  assert.equal((await createDraftInvoice(OPP_ID, config, stubGhl().fetchImpl)).outcome, 'sent');
});

test('live mode: any client is invoiced, with no test list needed', async () => {
  const config = settings({...ENV, GHL_INVOICE_TEST_EMAILS: undefined, GHL_INVOICE_LIVE_MODE: 'true'});
  const stub = stubGhl();
  assert.equal((await createDraftInvoice(OPP_ID, config, stub.fetchImpl)).outcome, 'sent');
  assert.equal(posts(stub.calls)[0].body.liveMode, true);
});
