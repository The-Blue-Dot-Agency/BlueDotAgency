# Auto-invoice relay (`/api/auto-invoice`)

When a deal reaches the **Send invoice** stage, the GHL workflow "BD Funnel | Send invoice" calls this function. It creates a **draft** GHL invoice for the deal value, minus any refundable deposit the contact has paid (see Conversion below). It never sends the invoice: a person opens Payments > Invoices, checks the amount (or changes it to the agreed deposit), and sends it. The agreement is a separate, signature-only document.

## Caller

A GHL **Webhook** action (not the browser), so there is no Origin check and no BotID on this route. The shared secret is the gate.

- `POST https://www.thebluedotagency.com/api/auto-invoice`
- Header `Authorization: Bearer {{custom_values.auto_invoice_secret}}`. The secret is stored in the GHL Custom Value "Auto invoice secret" (Settings > Custom Values), not in the workflow, so exporting or copying the workflow doesn't leak it. GHL shows custom values in plain text to anyone with settings access.
- Custom data `opportunityId = {{opportunity.id}}`. A direct call with the body `{"opportunityId": "..."}` (that key only) also works.

## What it checks (`api/_lib/auto-invoice.js`)

The body is only a hint. The deal and the contact are re-read from GHL, and a draft is made only if all of these hold. Every check fails closed: a missing or oddly shaped value from GHL means no draft.

- The deal id matches, and the deal is in the Blue Dot Live location (`locationId` must be present), in the Client acquisition pipeline at Send invoice, with status Open.
- The value is a plain dollar amount from $1 to $100,000 (at most 2 decimals; `1e5` and the like are refused).
- Billing type is exactly `One-time`, or empty. Anything else (Retainer, "One-time + retainer", a list, a number) is left to a person.
- The contact id is well formed and matches the deal, the contact has a valid email, and it is not tagged `do-not-contact`.
- There is no non-void invoice named "<deal name> - first payment" or "<deal name> - balance" for the contact yet (`skip_already_created`). Every page of the contact's invoices is read; an unexpected list shape is an error (502), never "no invoices".

The draft is dated today in Pacific time and due in 7 days. The reviewer can change both before sending.

### Duplicate deliveries

- On one instance, a second call for the same deal while the first is running answers `skip_in_progress`.
- Across instances, two calls can both pass the check. After creating, the function lists again, keeps the oldest copy and deletes newer **drafts** (never a sent invoice). The losing call answers `skip_duplicate_removed`.

Every other case is a logged skip (`outcome` in the JSON reply). If GHL fails or takes longer than 9 seconds overall, the function returns 502, so the workflow step shows as failed. Logs hold only the ids, the outcome and the failing step (for example `GET /contacts/:id`), never contact details.

## Deposit mode (`customData.mode = deposit`)

"BD Funnel | Deposit trial" calls the same URL with custom data `opportunityId = {{opportunity.id}}` and `mode = deposit` (owner decision 2027-01-01: the deposit trial invoice goes out automatically). Any other `mode` value answers 400; no `mode` means the first-payment mode above.

- The deal must be in Client acquisition at **Deposit trial** (`skip_not_deposit_trial_stage`), Open, and the contact must carry `trial-deposit` (`skip_not_deposit_trial`), plus the same DNC, email and contact checks. Billing type and deal value are ignored.
- Amount, in this order:
  1. The deal's **Deposit amount** field (opportunity custom field `pjVYsJLLL3M13HElFbhS`), set per deal.
  2. When that is empty: the GHL Custom Value **Default deposit amount** (Settings > Custom Values, key `default_deposit_amount`), which the owner sets, for example `1000`. It is read with `GET /locations/:id/customValues`, matched by name (case ignored) or key; only that one value is used.
  3. When that custom value does not exist: `DEFAULT_DEPOSIT`, **$1,000**.
- A deal field or custom value that is not a plain amount from $1 to $100,000 (`$` and commas allowed) means no invoice (`skip_bad_deposit_amount`). An unexpected custom values reply is an error (502).
- Invoice "<deal name> - refundable deposit", one line "Refundable deposit - <deal name>", due the next day: the deposit holds the spot for 24 hours.
- It is created as a draft, the duplicate check runs (same rules as above), and only the one kept copy is **emailed** (`POST /invoices/:id/send`, action `email`, from the Invoices sender). Outcome `sent`. If the send fails the step answers 502; a retry finds the unsent draft and sends it instead of creating another. A sent deposit is never sent again (`skip_already_created`).
- Test mode unless `GHL_INVOICE_LIVE_MODE=true`, like the first-payment mode.

## Conversion: balance only (first-payment mode)

When a deposit trial converts and the deal reaches Send invoice, the draft is for what is left:

- Credit = the sum **actually paid** (`amountPaid`) on the contact's invoices named "... - refundable deposit" with status `paid`. Any deal name counts, so renaming the deal does not lose the credit. Sent, draft, void and partly paid deposits count for nothing. The Deposit amount field is not used here.
- No paid deposit: the full deal value, "<deal name> - first payment" (unchanged for non-trial deals).
- Paid deposit: deal value minus the credit, named "<deal name> - balance", one line "<deal name> (balance after $X deposit paid)". Still a draft for review, never sent.
- Less than $1 left (the deposit equals or exceeds the deal value): no invoice, outcome `skip_nothing_due`, and one open task on the contact, "Nothing due on conversion: <deal name>", assigned to the invoice sender, with the deal value and the deposits paid. A retry finds the open task and does not add another (`task: "exists"`).
- The duplicate check runs first, so a retry after a balance draft answers `skip_already_created`.

Known limits: a contact's deposit from an earlier deal also counts (one open deal per contact is the funnel rule). A deposit refunded in Stripe counts only while GHL still shows the invoice as `paid`.

## Requests

- Method POST only (405). At most 30 requests a minute per IP on one instance (429).
- A missing config answers 401, the same as a wrong secret, and logs `not configured`.
- Body at most 32 KiB, from `Content-Length` or, for a chunked body, the parsed size (413).

## Environment (Vercel, server-only)

| Var                        |                                                                                                                                                                                                                               |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GHL_INVOICE_TOKEN`        | Its own GHL Private Integration ("AUTO_INVOICE_TOKEN"): invoices read/write, opportunities read, contacts read/write (the nothing-due task), custom values read (the default deposit). Not the website's `GHL_PRIVATE_TOKEN`. |
| `AUTO_INVOICE_SECRET`      | 32 or more random characters. The same value goes in the GHL Custom Value `auto_invoice_secret`. Surrounding whitespace is trimmed.                                                                                           |
| `AUTO_INVOICE_SECRET_NEXT` | Optional, for rotation with no downtime: set it, change the GHL Custom Value to it, move it to `AUTO_INVOICE_SECRET`, then remove it.                                                                                         |
| `GHL_INVOICE_LIVE_MODE`    | Unset means Stripe test mode. Set it to `true` when going live, or real clients get drafts they can't pay.                                                                                                                    |

Location, pipeline, stage, Billing type field and sender user are fixed in code.

## Notes

- The Vercel WAF rate-limit rule covers only `/api/automationbuddy-lead` and `/api/signup` (Hobby allows one rule), so this route relies on the secret and the in-code limit.
- Creating a draft sends no email (checked in test mode 2026-12-31). Amounts are dollars, not cents ($1 deal gave a $1.00 draft).
- Never paste the secret into the workflow step, a file or a chat; generate it locally and enter it straight into Vercel and the Custom Value.
- Tests: `scripts/test/auto-invoice.test.mjs` (stubbed GHL; `npm test`).
