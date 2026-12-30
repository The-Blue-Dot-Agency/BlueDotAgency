# Website signups through /api/signup

The footer newsletter, `/store/shot-guide`, `/startup-skills` and `/starter-kit` used GHL form embeds. Those forms were deleted on 2026-12-20. These four signups now use one shared form (`src/lib/signup-form.js`) that posts to `/api/signup`. That endpoint uses the same GHL connection as the Automation Buddy relay (`api/_lib/ghl.js`, `GHL_PRIVATE_TOKEN`).

## Flow

1. The page sets the offer: `newsletter`, `shot-guide`, `startup-skills` or `starter-kit`.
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

| Offer          | Tags (set in `api/signup.js`)                 | GHL workflow                                          |
| -------------- | --------------------------------------------- | ----------------------------------------------------- |
| newsletter     | `signup-newsletter`                           | Newsletter source tag `91f5677e` (adds `src-organic`) |
| shot-guide     | `src-lead-magnet`, `signup-shot-guide`        | Free Shot Guide Delivery `7bc35148`                   |
| startup-skills | `src-lead-magnet`, `signup-40-startup-skills` | 40 Startup Skills, Website signup to Guide `0b8d7a65` |
| starter-kit    | `src-lead-magnet`, `signup-starter-kit`       | AI for Business Owners, Waitlist signup `ed89b091`    |

The GHL tag triggers were set on 2026-12-27 and 12-28 (client folder `work/funnel-brain/ghl/signup-tags/README.md`).

## Before deploy (needs approval)

1. **GHL triggers:** done (see above). `/starter-kit` starts AI for Business Owners | Waitlist signup `ed89b091`. `/skills` was removed on 2026-12-29 and redirects to `/`.
2. **Vercel WAF rate-limit rule:** live since 2026-12-30. The Hobby plan allows one rate-limit rule, so one rule covers both relays: POST `/api/signup` or POST `/api/automationbuddy-lead`, fixed window 60 s, 5 requests per IP (shared counter), then 429. Rule id `rule_rate_limit_automation_buddy_lead_relay_NSaNzn`.
3. **BotID:** both relays check it (`api/_lib/bot.js`); `src/lib/botid.js` starts it once per page for both paths. It works on Vercel deployments only (local always returns human). After a preview deploy, submit from the page, not with curl, which is reported as a bot.
4. **Live test:** `GHL_PRIVATE_TOKEN` is set for Production only. Either add it to Preview for one test, or test after the production deploy. Use one test contact per offer, check the tags and workflow runs, then delete the contacts.
