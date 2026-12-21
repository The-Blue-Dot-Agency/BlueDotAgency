# Next agent: rebuild the GHL forms the workflows need

Written 2026-12-20. Read this first, then `docs/ghl-forms-cleanup.md` (gaps per form) and `docs/ghl-forms-backup-2026-12-20.json` (the old field definitions).

## Where things stand

- **The forms:** on 2026-12-20 all 9 forms in the Blue Dot Live location `7yMJ0hc4ep51Mo5uIocj` were deleted at Randy's request, for a fresh start. The location has 0 forms.
- **The workflows:** 27 workflows exist, all published. Every form trigger filters on one specific form ID, and all of those IDs are now deleted. The workflows themselves were not changed.
- **The website:** it still embeds the old form IDs, so the footer newsletter, `/store/shot-guide`, `/skills`, `/startup-skills` and `/starter-kit` show dead forms.
- **The Automation Buddy quiz** failed after its GHL inbound webhook was deleted. The relay now writes contacts through the GHL API (see section 1); it works once this branch is deployed.
- **The branch:** `automationbuddy-ghl-form` holds the answer-to-option mapping for the quiz (`src/lib/automationbuddy-ghl.js`, `npm test`), the cleanup doc and the backup. Nothing is committed yet.

## Rules

- Work on a branch. Don't push, deploy, merge or change Vercel env vars without Randy's approval.
- **Don't submit any live form.** A submission creates a real contact and starts real workflows. Randy runs live tests himself with a test contact.
- **The GHL public API can't create, delete or submit forms.** Forms are built in the GHL UI: Sites → Forms. Randy builds them, or you drive his Chrome through browser-use, with his OK.
- The API can read and update workflow definitions: `get-workflow-definition`, then Update Workflow Definition. Leave the `version` as it comes back. Ask before every workflow write.
- Copy rules:
  - Don't call the quiz AI; its results come from fixed rules.
  - Don't promise results.
  - No phone fields; phone numbers come only from the booking calendar.
- Consent wording for marketing opt-ins: "Send me Blue Dot updates too. I can unsubscribe any time."
- Privacy and Terms links: `https://www.thebluedotagency.com/privacy-policy` and `https://www.thebluedotagency.com/terms-and-conditions`.

## Which forms to rebuild

Only forms that a workflow listens for, a page embeds, or both. In priority order:

| #   | New form (name pattern `Blue Dot \| <offer> \| <page>`) | Old ID                 | Workflows that trigger on it                                                               | Site page and file                                                                                  |
| --- | ------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| 1   | Automation Buddy (no form: API relay, see below)        | `lApUHOJ5eAqeZKSP6skS` | `f3422279` BD Funnel, Lead capture (Automation Buddy)                                      | `/automationbuddy`: `src/lib/automationbuddy-ghl.js` `GHL_FORM_ID`                                  |
| 2   | Newsletter Signup                                       | `ReAP14PpMPi76G2KeYq5` | `91f5677e` BD Funnel, Newsletter source tag                                                | Footer: `src/site/content.js` `newsletterUrl`                                                       |
| 3   | Free Shot Guide                                         | `qZNDLMNslVVJHbTjoqu7` | `7bc35148` Free Shot Guide Delivery (emails the PDF) and `143c4480` Lead magnet source tag | `/store/shot-guide`: `src/store/Storefront.jsx`, then `npm run build` (the store HTML is generated) |
| 4   | 40 Startup Skills                                       | `ViAo1PMhAnyQw97JVru8` | `3b66fe5f` 40 Startup Skills, Form or DM Email to Guide (emails the list) and `143c4480`   | `/startup-skills`: `startup-skills/index.html`                                                      |
| 5   | Master These Skills                                     | `Nhn2AbyplvXJtbGIsjg1` | `143c4480` only                                                                            | `/skills`: `skills/index.html`                                                                      |
| 6   | AI for Business Owners, Waitlist                        | `JEEVbxXrqsiPTBGzKhCb` | `143c4480` only                                                                            | `/starter-kit`: `starter-kit/index.html`                                                            |

Don't rebuild these unless Randy asks:

- **CAC Cheat Sheet** (`sEOTpXbNsDDSrfl0yqKg`): only `143c4480` listened for it, and no page embeds it.
- **A2P** (`CkuVOwboIzpIgXKdvm7X`): nothing references it.
- **Iris, Brand Roadmap, DRAFT** (`FogeouSm8kDpg1MntUAp`): nothing references it.

## Per-form steps (repeat for each)

1. **Agree the fields with Randy:** start from the spec below and the gaps in `docs/ghl-forms-cleanup.md`.
2. **Build the form in GHL:** turn on captcha and make the thank-you message match the page copy. Record the new form ID in `docs/ghl-forms-cleanup.md`.
3. **Repoint the workflow triggers:**
   - Update every trigger that filtered on the old ID to the new one. For `143c4480`, replace only that form's trigger and keep the other 4.
   - Read each definition again afterwards to confirm the change.
4. **Update the site file** listed in the table. Run `npm run lint`, `npm run format`, `npm test` and `npm run build`, then check the page at desktop and 390 px widths. Check that the iframe loads, but don't submit it.
5. **Hand Randy the live test:** a test contact email to use, the tags and fields to expect, and how to delete the test contact afterwards.

## Field specs

### 1. Automation Buddy

Workflow `51a6406e` BD Funnel, Fit score (fixed rules) reads 4 custom fields by ID. The form must write to these existing fields, so don't create new ones.

| Field         | Custom field ID                                  | Query key       | Options (exact)                                                                                   |
| ------------- | ------------------------------------------------ | --------------- | ------------------------------------------------------------------------------------------------- |
| Business type | `e0B6zhVTGjXqm74b6dA8` (`contact.business_type`) | `business_type` | Home services, Clinic or med spa, Coach or consultant, Real estate, Gym or studio, Something else |
| Team size     | `dZLpRNRRRuvEYXrA6yFA` (`contact.team_size`)     | `team_size`     | Just me, 2 to 5, 6 to 20, More than 20                                                            |
| Jobs per week | `eeljsN80OYHaJzdDSrXP` (`contact.jobs_per_week`) | `jobs_per_week` | Under 10, 10 to 50, 50 to 200, More than 200                                                      |
| Lead volume   | `fRSa7DsEyUg1Ci7140t9` (`contact.lead_volume`)   | `lead_volume`   | I'm new, Up to 2,000, More than 2,000                                                             |

- Plus email (required), optional first and last name, and Website (`contact.website`, which the team email reads as `{{contact.website}}`).
- Add a consent checkbox with the wording above.
- Set each field's query key exactly as listed so the quiz can prefill it.

**Decision (2026-12-20): no GHL form for Automation Buddy.** Randy chose to keep the custom quiz UI. The relay `api/automationbuddy-lead.js` now writes the contact through the GHL API with a Private Integration token (security review: `security-reports/cyber-security-2026-12-20-automationbuddy-lead-path.md`). It upserts the 4 fields, adds a note, then adds the tags `automation-buddy` and `route-*`. `/agentify` uses the same relay. Answers that don't fit the options are left out of the fields and go in the note.

Still to do, each with Randy's OK:

- Randy creates the token (Settings → Private Integrations, contacts scope only) and sets `GHL_PRIVATE_TOKEN` in Vercel for Production only, marked Sensitive. Done 2026-12-20; `GHL_WEBHOOK_URL` and the webhook code are removed.
- Change the `f3422279` trigger from "Form submitted" to "Contact tag added: `automation-buddy`". A tag trigger fires only when the tag is new, so a returning visitor won't start it again.
- Booking clicks still send `clicked-book-call`. The Hand-raiser listens for `clicked-booking`. Changing the tag would start the Hand-raiser, so that's Randy's call.
- The email to the visitor is still open.

**Side effect until the token is set:** new Buddy contacts don't get the `automation-buddy` tag. So `faa05831` (Auto-enroll new contacts) enrolls them as manual entries after 10 minutes: `src-manual`, `entry_point` = `manual`, SMS DND on.

### 2. Newsletter Signup

- **Old form:** email, first name and last name (all required); T & C consent (required); 2 optional long-text questions:
  - `contact.what_are_you_working_on_right_now`
  - `contact.what_are_you_hoping_to_learn_from_blue_dot`
- **Proposed:** email (required), first name, the consent checkbox, and the 2 questions as optional.
- **The footer link** currently opens the GHL page in a new tab, so the visitor leaves the site. Ask whether to embed it instead, revealed on click, as on the landing pages.
- `91f5677e` only adds `src-organic`. No workflow sends a welcome email, so ask whether one is needed.

### 3. Free Shot Guide

- **Old form:** "Your name" (required, saved to first name), email (required), T & C consent (optional), and a "Download" button.
- **Proposed:** first name, email and the consent checkbox.
- `7bc35148` emails the PDF `/assets/store/30-phone-video-shot-ideas.pdf`, so check that the file is still in `public/assets/store`.

### 4 to 6. 40 Startup Skills, Master These Skills, Waitlist

- **Old forms:** the same shape as the Free Shot Guide. The Waitlist had no consent field, and its Privacy and Terms links pointed to example.com.
- **Ask Randy:** should these become one lead-magnet form with a hidden `source` field (prefilled by the page), or stay 3 forms? `143c4480` only adds `src-lead-magnet` either way.
- **Gap:** no workflow emails the guide to people who submit the Master These Skills form on `/skills`. `89ba4c7f` triggers only on Instagram DM replies. Fix this when the form is rebuilt.
- **Gap:** the Waitlist form only gets the source tag, with no follow-up.

## Other workflow gaps found (report them; don't fix without approval)

- **`clicked-booking` is never added.** `1587ea73` BD Funnel, Hand-raiser triggers on it, but no workflow adds it. The quiz sends `clicked-book-call` through the relay, which now fails. This is a separate decision for Randy: drop it, add a server-side tag with a GHL private token, or rely on `75929a2f` Call booked.
- **SMS DND is never turned back off.** `791f33b0` Enroll turns it on "until consent", and nothing reads a consent field or turns it off.
- **A misleading workflow name:** `0214a711`, "IG Comment ALL to DM | CAC Cheat Sheet Reel", uses the Master These Skills tags, not the CAC Cheat Sheet.

## Done when

- Forms 1 to 6 (or the merged lead-magnet form) exist, with captcha and consent.
- Every workflow trigger points at a live form ID, confirmed by reading the definitions back.
- The site files use the new IDs, and lint, format, test and build pass. The pages have been checked at desktop and 390 px.
- `docs/ghl-forms-cleanup.md` lists the new IDs.
- Randy has run a live test of each form and of the Automation Buddy relay.
