// POST /api/auto-invoice: called server-to-server by the GHL workflow
// "BD Funnel | Send invoice" (Webhook action) with header
// "Authorization: Bearer {{custom_values.auto_invoice_secret}}" (a GHL Custom Value
// holding AUTO_INVOICE_SECRET) and customData opportunityId, plus mode "deposit"
// from "BD Funnel | Deposit trial". Mode "first" creates a DRAFT for the deal's
// Payment amount; mode "deposit" creates a DRAFT for its Deposit amount. Neither is
// ever sent from here: the team sends it from GHL. See api/_lib/auto-invoice.js.
//
// Not a browser endpoint: no Origin check and no BotID (GHL is the caller); the
// shared secret is the gate.

import {MAX_BODY, checkSecret, createDraftInvoice, readRequest, settings} from './_lib/auto-invoice.js';
import {clientIp, createLimiter} from './_lib/ghl.js';

const PER_MINUTE = 30; // GHL sends one call per deal move; this only slows guessing

// Bytes in the body. Uses Content-Length when sent; a chunked body is measured after parsing.
export function bodySize(req) {
  const declared = Number(req.headers['content-length']);
  if (Number.isFinite(declared) && declared > 0) return declared;
  try {
    return Buffer.byteLength(typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? null));
  } catch {
    return Infinity;
  }
}

export function createHandler({create = createDraftInvoice, env = process.env, limited = createLimiter(60000)} = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ok: false});
    }
    if (limited(clientIp(req) || 'unknown', PER_MINUTE)) return res.status(429).json({ok: false});

    const config = settings(env);
    // Missing config answers like a bad secret, so callers can't tell the two apart.
    if (!config) console.error(JSON.stringify({route: 'auto-invoice', error: 'not configured'}));
    if (!config || !checkSecret(req.headers.authorization, config.secrets)) return res.status(401).json({ok: false});
    if (bodySize(req) > MAX_BODY) return res.status(413).json({ok: false});

    const request = readRequest(req.body);
    if (!request) return res.status(400).json({ok: false});
    const {opportunityId, mode} = request;

    try {
      const result = await create(opportunityId, config, undefined, undefined, mode);
      // Ids and outcome only; no contact details in logs.
      console.warn(JSON.stringify({route: 'auto-invoice', opportunityId, mode, outcome: result.outcome}));
      return res.status(200).json({ok: true, ...result});
    } catch (error) {
      console.error(
        JSON.stringify({route: 'auto-invoice', opportunityId, mode, step: error.step, status: error.status}),
      );
      // 502 marks the GHL webhook step as failed, so the team sees it.
      return res.status(502).json({ok: false});
    }
  };
}

export default createHandler();
