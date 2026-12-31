# Auto-invoice relay (`/api/auto-invoice`)

When a deal reaches the **Send invoice** stage, the GHL workflow "BD Funnel | Send invoice" calls this function. It creates a **draft** GHL invoice for the deal value. It never sends the invoice: a person opens Payments > Invoices, checks the amount (or changes it to the agreed deposit), and sends it. The agreement is a separate, signature-only document.

## Caller

A GHL **Webhook** action (not the browser), so there is no Origin check and no BotID on this route. The shared secret is the gate.

- `POST https://www.thebluedotagency.com/api/auto-invoice`
- Header `Authorization: Bearer <AUTO_INVOICE_SECRET>`
- Custom data `opportunityId = {{opportunity.id}}`. A direct call with the body `{"opportunityId": "..."}` (that key only) also works.

## What it checks (`api/_lib/auto-invoice.js`)

The body is only a hint. The deal and the contact are re-read from GHL, and a draft is made only if all of these hold:

- The deal is in the Blue Dot Live location, in the Client acquisition pipeline at Send invoice, and its status is Open.
- The value is between $1 and $100,000.
- Billing type is One-time or empty. Retainer and "One-time + retainer" deals are left to a person.
- The contact has an email and is not tagged `do-not-contact`.
- There is no non-void invoice named "<deal name> - first payment" for the contact yet, so a repeated webhook does nothing.

Every other case is a logged skip (`outcome` in the JSON reply). If GHL itself fails, the function returns 502, so the workflow step shows as failed. Logs hold only the ids, the outcome and the failing step, never contact details.

## Environment (Vercel, server-only)

| Var                     |                                                                                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GHL_INVOICE_TOKEN`     | Its own GHL Private Integration ("AUTO_INVOICE_TOKEN"): invoices read/write, opportunities read, contacts read. Not the website's `GHL_PRIVATE_TOKEN`. |
| `AUTO_INVOICE_SECRET`   | 32 or more random characters. The same value goes in the GHL webhook header. Rotate both together. Surrounding whitespace is trimmed.                  |
| `GHL_INVOICE_LIVE_MODE` | Unset means Stripe test mode. Set it to `true` only when going live.                                                                                   |

Location, pipeline, stage, Billing type field and sender user are fixed in code.

## Notes

- The `/api/*` WAF rate-limit rule covers only `/api/automationbuddy-lead` and `/api/signup`, so GHL's calls here are not throttled.
- Tests: `scripts/test/auto-invoice.test.mjs` (stubbed GHL; `npm test`).
