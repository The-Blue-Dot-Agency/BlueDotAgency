# Website signups through /api/signup

The footer newsletter, `/store/shot-guide`, `/startup-skills`, `/skills` and `/starter-kit` used GHL form embeds. Those forms were deleted on 2026-12-20. These five signups now use one shared form (`src/lib/signup-form.js`) that posts to `/api/signup`. That endpoint uses the same GHL connection as the Automation Buddy relay (`api/_lib/ghl.js`, `GHL_PRIVATE_TOKEN`).

## Flow

1. The page sets the offer: `newsletter`, `shot-guide`, `startup-skills`, `skills` or `starter-kit`.
2. The browser sends `{offer, first_name, email, consent, website, elapsed_ms}`.
3. The server runs its checks in this order:
   - origin, method and JSON
   - size
   - honeypot and minimum fill time (dropped quietly)
   - offer allowlist; the newsletter needs consent
   - Vercel BotID (403)
   - per-IP and per-email limits (429)
4. The server writes to GHL:
   - upsert the contact by email only
   - fill the first name only if it's blank; set source `Website signup` only on new contacts
   - add a note with the page and consent wording
   - add the offer's tags last
5. The tags start the GHL workflows.

| Offer          | Tags (set in `api/signup.js`)               | GHL workflow                        |
| -------------- | ------------------------------------------- | ----------------------------------- |
| newsletter     | `src-organic`                               | Newsletter source tag `91f5677e`    |
| shot-guide     | `src-lead-magnet`, `lm-shot-guide`          | Free Shot Guide Delivery `7bc35148` |
| startup-skills | `src-lead-magnet`, `lm-40-startup-skills`   | 40 Startup Skills `3b66fe5f`        |
| skills         | `src-lead-magnet`, `lm-master-these-skills` | none yet                            |
| starter-kit    | `src-lead-magnet`, `lm-starter-kit`         | none yet                            |

## Before deploy (needs approval)

1. **GHL triggers:** add a "Contact tag added" trigger for the tag in the table above to `91f5677e`, `7bc35148` and `3b66fe5f`, and remove their dead form triggers. Keep the Instagram triggers on `3b66fe5f`. Auto-enroll already skips `src-organic` and `src-lead-magnet`.
2. **Vercel WAF rate-limit rule:** the in-code limits are per instance only. Suggested rule:
   - Request path equals `/api/signup`, method POST
   - Fixed window, 60 s, 5 requests per IP, action Deny (429)
   - Same idea for `/api/automationbuddy-lead`, as earlier recommended
3. **BotID:** works on Vercel deployments only (local always returns human). After a preview deploy, submit from the page, not with curl, which is reported as a bot.
4. **Live test:** `GHL_PRIVATE_TOKEN` is set for Production only. Either add it to Preview for one test, or test after the production deploy. Use one test contact per offer, check the tags and workflow runs, then delete the contacts.
