# Automation Buddy

A five-question quiz at `/automationbuddy`. Visitors pick their business type, a follow-up based on it, lead volume, jobs a week and team size, then give an email and see their top 3 fixes with a link to book a call.

## Files

- `automationbuddy/index.html`: the page entry, listed in `vite.config.js`.
- `src/automationbuddy/`: the React page and its CSS. DM Sans is self-hosted through `@fontsource-variable/dm-sans`, so nothing loads from Google before consent.
- `src/lib/automationbuddy.js`: the questions, the follow-up options and 3 fixes for each business type, and the calls to the relay. Edit questions and fixes here.
- `api/automationbuddy-lead.js`: the relay to GoHighLevel.
- `src/lib/automationbuddy-ghl.js`: quiz answers to the 4 GHL custom fields (business type, team size, jobs per week, lead volume) and their IDs. Tested by `npm test`.
- `docs/automationbuddy-feature-design.html`: the feature design.

The fixes come from a fixed list per business type. The size answers are sent to GHL but don't change the fixes yet, and the page shows no hours or dollar estimates.

## Lead relay

The email step posts `event: "email"` with the answers, the 3 fixes and a random 16-character `map_id`. Clicking "Book a free call" posts `event: "click"`, `button: "book-call"`. If the relay fails, the visitor still sees their fixes, with a note that the email didn't go out.

`api/automationbuddy-lead.js` writes the lead through the GHL API (`services.leadconnectorhq.com`, location Blue Dot Live) in 3 calls: upsert the contact by email with only the 4 custom fields, add a note with the answers, fixes, consent and time, then add the tags (`automation-buddy`, plus `route-<route>`; a booking click adds `clicked-booking`, which starts the Hand-raiser workflow). Tags go last because they start the GHL Lead capture workflow, which needs the fields set. Two rules protect contacts that already exist, since anyone can type any email: the upsert never sends `tags` (GHL would replace all the contact's tags) and never sends names, company or website. A map id is written once per instance, so a double click doesn't add a second note. GHL's Lead capture only starts when `automation-buddy` is new, so when the upsert shows the contact already has it, the relay removes and re-adds `buddy-rescore`, which starts the GHL "BD Funnel | Buddy re-score" workflow (Fit score on the new answers; Call task (once) still allows one call task). Booking clicks never re-score.

It rebuilds every GHL write from a per-event allowlist and sets tags, consent text and source itself. Its `CONSENT_TEXT` must match `CONSENT_LABEL` in `src/lib/automationbuddy.js`. It accepts only same-site origins (production or this deployment's own Vercel URL) and JSON bodies, and only the two events above: anything else gets a 400, so a new event or button needs a relay change first. Any new field the page sends must be added to the relay, or it is dropped. Idea titles are never taken from the request: the relay keeps only ids in `FIX_TITLES` (`src/lib/automationbuddy.js`) and `OFFER_TITLES` (`src/lib/automationbuddy-realestate.js`) and only the titles listed there, which it imports so they can't drift. Other visitor text has `<` and `>` removed, links defanged (scheme dropped, `example[.]com`) and a leading `= + - @` neutralized before it reaches GHL. The consent flag is still the visitor's claim, so the GHL workflow should use double opt-in before marketing. `page: "agentify"` makes the emailed link point to `/agentify` instead of `/automationbuddy`. The in-memory rate limit is per instance, so production also needs a Vercel Firewall rate-limit rule on `/api/automationbuddy-lead`.

Needs `GHL_PRIVATE_TOKEN` in Vercel, **Production only**, marked Sensitive: a GHL Private Integration token with the contacts scope and nothing else. Preview deployments accept their own origins, so they must not hold the live token. Without it the relay returns 503 and nothing reaches GHL. The relay logs only the failed step and status, never the token or GHL's response.

Submitting the email step on a deployment with the token set creates or updates a real GHL contact and starts the workflows. `npm test` runs the relay against a stubbed `fetch`.

## Real estate edition (/agentify)

Draft for Randy's review. Noindex, not linked from the site yet. Lives at `/agentify`. The old path `/automationbuddy/real-estate` redirects there (temporary redirect in `vercel.json`).

- Files: `src/lib/automationbuddy-realestate.js` (questions, offers, leak math, relay call), `src/automationbuddy/RealEstateApp.jsx`, `src/automationbuddy/real-estate.jsx`, `agentify/index.html`.
- One question per screen: role, team size, lead sources (multi), CRM, reply speed, biggest leak, then 6 optional number questions (leads a month, missed out of 10, closings per 100, average commission, database size, past clients), then email, then the plan.
- The plan orders the 3 Agentify offers (speed-to-lead, database reactivation, past-client referrals) by the visitor's biggest leak and recommends Solo Pro, Team or Brokerage by team size. No prices shown.
- Money leak = leads a month x (missed out of 10 / 10) x (closings per 100 / 100) x average commission. Shown only when the visitor typed all four numbers, with the math on screen. No default numbers, ever.
- Payload sends `page: "agentify"` (so the emailed link returns to /agentify) and otherwise only the shared fields: `business_type` is `Real estate`, `tools` holds CRM and sources, `estimate_1` monthly leak, `estimate_total` yearly leak, `summary` holds package fit, reply speed and raw numbers. Open question for Randy: a `real-estate` tag in the relay so GHL can route these separately.
- Results page (Dec 8): a "why this is first" line built from their answers on fix 1; "Pick a time" opens the GHL calendar on the page (iframe loads only on click, logs the book-call event); a "Not Ready for a Call?" second door (`NOT_READY` in the lib, Instagram for now, swap for the Agentify starter kit); a second "Pick a time" at the bottom (opens the same calendar and scrolls to it); a "Start over" button at the bottom.
