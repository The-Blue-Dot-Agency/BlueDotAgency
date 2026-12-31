// POST /api/auto-invoice: called server-to-server by the GHL workflow
// "BD Funnel | Send invoice" (Webhook action) with header
// "Authorization: Bearer <AUTO_INVOICE_SECRET>" and customData opportunityId.
// Creates a DRAFT invoice for the deal value; never sends it. See api/_lib/auto-invoice.js.
//
// Not a browser endpoint: no Origin check and no BotID (GHL is the caller); the
// shared secret is the gate.

import {MAX_BODY, checkSecret, createDraftInvoice, readOpportunityId, settings} from './_lib/auto-invoice.js';

export function createHandler({create = createDraftInvoice, env = process.env} = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ok: false});
    }
    const config = settings(env);
    if (!config) return res.status(500).json({ok: false});
    if (!checkSecret(req.headers.authorization, config.secret)) return res.status(401).json({ok: false});
    if (Number(req.headers['content-length'] || 0) > MAX_BODY) return res.status(413).json({ok: false});

    const opportunityId = readOpportunityId(req.body);
    if (!opportunityId) return res.status(400).json({ok: false});

    try {
      const result = await create(opportunityId, config);
      // Ids and outcome only; no contact details in logs.
      console.warn(JSON.stringify({route: 'auto-invoice', opportunityId, outcome: result.outcome}));
      return res.status(200).json({ok: true, ...result});
    } catch (error) {
      console.error(JSON.stringify({route: 'auto-invoice', opportunityId, step: error.step, status: error.status}));
      // 502 marks the GHL webhook step as failed, so the team sees it.
      return res.status(502).json({ok: false});
    }
  };
}

export default createHandler();
