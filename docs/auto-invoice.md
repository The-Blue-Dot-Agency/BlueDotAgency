# Auto-invoice relay (`/api/auto-invoice`)

The team starts it by hand (owner decisions 2027-01-01): enter the amount on the deal, then move the deal to the stage, which runs the GHL workflow. The function creates the GHL invoice for **exactly the amount entered** and **emails it to the client** (from the Invoices sender, billing@). No amount is worked out here (deposits are not subtracted) and there is **no default amount** anywhere. The agreement is a separate, signature-only document.

| Mode              | Deal stage (Client acquisition) | Amount field (opportunity)                  | Invoice name                  | Due      |
| ----------------- | ------------------------------- | ------------------------------------------- | ----------------------------- | -------- |
| `first` (default) | Send invoice                    | **Payment amount** (`GC0WFJy24u8t17lD2IGn`) | `<deal> - first payment`      | 7 days   |
| `deposit`         | Deposit trial                   | **Deposit amount** (`pjVYsJLLL3M13HElFbhS`) | `<deal> - refundable deposit` | next day |

A blank field means no invoice (`skip_no_payment_amount` / `skip_no_deposit_amount`). A value that is not a plain amount from $1 to $100,000 (at most 2 decimals; `$` and commas allowed; `1e5` and the like refused) means no invoice (`skip_bad_payment_amount` / `skip_bad_deposit_amount`). The deal value (`monetaryValue`) is never billed.

## Caller

A GHL **Webhook** action (not the browser), so there is no Origin check and no BotID on this route. The shared secret is the gate.

- `POST https://www.thebluedotagency.com/api/auto-invoice`
- Header `Authorization: Bearer {{custom_values.auto_invoice_secret}}`. The secret is stored in the GHL Custom Value "Auto invoice secret" (Settings > Custom Values), not in the workflow, so exporting or copying the workflow doesn't leak it. GHL shows custom values in plain text to anyone with settings access.
- Custom data `opportunityId = {{opportunity.id}}`. A direct call with the body `{"opportunityId": "..."}` (that key only) also works.

## What it checks (`api/_lib/auto-invoice.js`)

The body is only a hint. The deal and the contact are re-read from GHL, and an invoice is made only if all of these hold. Every check fails closed: a missing or oddly shaped value from GHL means no invoice.

- The deal id matches, and the deal is in the Blue Dot Live location (`locationId` must be present), in the Client acquisition pipeline at the mode's stage, with status Open.
- The mode's amount field is filled in and valid (table above).
- First-payment mode only: billing type is exactly `One-time`, or empty. Anything else (Retainer, "One-time + retainer", a list, a number) is left to a person.
- The contact id is well formed and matches the deal, the contact has a valid email, and it is not tagged `do-not-contact`.
- The contact has no non-void invoice for this deal and mode yet (`skip_already_created`). Each invoice carries `Deal ref: <deal id>-<mode>` in its line item description, which the client can see (GHL drops the terms field), and that decides the match, so renaming a deal doesn't bill it twice and two deals with the same name are both billed. Only an invoice without a ref (made by hand or by the old code) is matched by name. Don't remove the ref in GHL; if you clone an invoice for another deal, clear it. To bill a different amount, void the old invoice in GHL, change the field and run the workflow again.
- Names are capped at 120 characters by shortening only the deal name, so the ` - first payment` / ` - refundable deposit` ending is always kept. Runs of whitespace in the deal name become one space. Every page of the contact's invoices is read; an unexpected list shape is an error (502), never "no invoices".

The invoice is dated today in Pacific time. It is created as a draft, the duplicate check runs again (below), the deal is re-read, and only the one kept copy is emailed (`POST /invoices/:id/send`, action `email`), and only if the amount field still holds the amount billed (otherwise the draft is left unsent: `skip_amount_changed`). Outcome `sent`.

An existing invoice is **never** emailed from here. A sent one answers `skip_already_created`. An unsent draft for the same deal (a failed send, which answered 502, or one made by hand or by the old code) answers `skip_unsent_draft`: check its amount in Payments > Invoices and send or void it. GHL's create reply without an invoice id is an error (502). If GHL didn't keep the deal ref on the new draft, it is left unsent (`skip_no_deal_ref`).

### Duplicate deliveries

- On one instance, a second call for the same deal while the first is running answers `skip_in_progress`.
- Across instances, two calls can both pass the check. After creating, the function lists again, keeps the oldest copy and deletes newer **drafts** (never a sent invoice). The losing call answers `skip_duplicate_removed`.

Every other case is a logged skip (`outcome` in the JSON reply). If GHL fails or takes longer than 9 seconds overall, the function returns 502, so the workflow step shows as failed. Logs hold only the ids, the outcome and the failing step (for example `GET /contacts/:id`), never contact details.

## Deposit mode (`customData.mode = deposit`)

"BD Funnel | Deposit trial" calls the same URL with custom data `opportunityId = {{opportunity.id}}` and `mode = deposit`. Any other `mode` value answers 400; no `mode` means first-payment mode.

- The contact must also carry `trial-deposit` (`skip_not_deposit_trial`), plus the same DNC, email and contact checks. Billing type is ignored.
- Invoice "<deal name> - refundable deposit", one line "Refundable deposit - <deal name>", due the next day (the deposit holds the spot for 24 hours). Emailed, like first-payment mode.
- The balance after a deposit is whatever the team enters as Payment amount; paid deposits are not subtracted.

## Requests

- Method POST only (405). At most 30 requests a minute per IP on one instance (429).
- A missing config answers 401, the same as a wrong secret, and logs `not configured`.
- Body at most 32 KiB, from `Content-Length` or, for a chunked body, the parsed size (413).

## Environment (Vercel, server-only)

| Var                        |                                                                                                                                                          |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GHL_INVOICE_TOKEN`        | Its own GHL Private Integration ("AUTO_INVOICE_TOKEN"): invoices read/write, opportunities read, contacts read. Not the website's `GHL_PRIVATE_TOKEN`.   |
| `AUTO_INVOICE_SECRET`      | 32 or more random characters. The same value goes in the GHL Custom Value `auto_invoice_secret`. Surrounding whitespace is trimmed.                      |
| `AUTO_INVOICE_SECRET_NEXT` | Optional, for rotation with no downtime: set it, change the GHL Custom Value to it, move it to `AUTO_INVOICE_SECRET`, then remove it.                    |
| `GHL_INVOICE_LIVE_MODE`    | Set it to `true` to bill real clients. Anything else means Stripe test mode, where only `GHL_INVOICE_TEST_EMAILS` addresses get an invoice.              |
| `GHL_INVOICE_TEST_EMAILS`  | Optional, test mode only: comma-separated contact emails that may get test invoices. Everyone else answers `skip_test_mode`, with no draft and no email. |

Location, pipeline, stages, amount and Billing type fields, and sender user are fixed in code.

## Notes

- The Vercel WAF rate-limit rule covers only `/api/automationbuddy-lead` and `/api/signup` (Hobby allows one rule), so this route relies on the secret and the in-code limit.
- Creating a draft sends no email (checked in test mode 2026-12-31). Amounts are dollars, not cents ($1 deal gave a $1.00 draft).
- Never paste the secret into the workflow step, a file or a chat; generate it locally and enter it straight into Vercel and the Custom Value.
- Tests: `scripts/test/auto-invoice.test.mjs` (stubbed GHL; `npm test`).
