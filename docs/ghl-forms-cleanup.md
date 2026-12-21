# GHL forms cleanup

Task: rebuild the GoHighLevel forms from scratch, one at a time, fixing the gaps below. Started 2026-12-20.

## Status

On 2026-12-20 all 9 forms in the Blue Dot Live location (`7yMJ0hc4ep51Mo5uIocj`) were deleted, at Randy's request, for a fresh start. The location now has 0 forms (checked through the API).

- The field definitions of every deleted form are saved in `docs/ghl-forms-backup-2026-12-20.json`.
- The 4 form submissions (Nov 23 to 24) went with the forms. The contacts themselves remain in GHL.

## What broke when the forms were deleted

These pages now show a dead GHL form until each one gets a new form and the site is updated with its new ID.

| Page                                        | Old form                                                    | Where the ID lives                                                     |
| ------------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------- |
| Footer "Subscribe" (main site, legal pages) | Blue Dot Newsletter Signup `ReAP14PpMPi76G2KeYq5`           | `src/site/content.js` `newsletterUrl`                                  |
| `/store/shot-guide`                         | Blue Dot Store, Free Shot Guide `qZNDLMNslVVJHbTjoqu7`      | `src/store/Storefront.jsx` (then rebuild; the store HTML is generated) |
| `/skills` (and `/live`)                     | Master These Skills, Tech Alley Live `Nhn2AbyplvXJtbGIsjg1` | `skills/index.html`                                                    |
| `/startup-skills`                           | 40 Startup Skills, IG Reel `ViAo1PMhAnyQw97JVru8`           | `startup-skills/index.html`                                            |
| `/starter-kit`                              | AI for Business Owners, Waitlist `JEEVbxXrqsiPTBGzKhCb`     | `starter-kit/index.html`                                               |

GHL workflows that were triggered by these forms now have a trigger with nothing behind it. Check them in Automation → Workflows.

Not affected: the booking calendar `84uGAB8xpgv8JhNiVShL`, which isn't a form.

## Gaps to fix, form by form

### Automation Buddy (`/automationbuddy`, `/agentify`)

- The quiz posts to `api/automationbuddy-lead.js`. It used to forward to a GHL inbound webhook, which was deleted, so every submission failed with a 502.
- **Decided 2026-12-20: no form.** The relay writes the contact through the GHL API instead (see `docs/automationbuddy.md`). The relay keeps its own protections, so the captcha and lost-protection gaps below don't apply.
- **Fields to recreate:** email (required); first and last name and website (optional); and business type, team size, jobs per week and lead volume, all required. Their custom fields still exist, and their options already match the `/automationbuddy` answers.
- **`/agentify` doesn't fit those fields:**
  - It has no jobs-per-week question.
  - Its team sizes (6 to 15, 16 to 50, Under 15, Other) don't match the GHL options.
  - Its lead volume is an optional monthly number.
  - Decide: give it its own form, map its answers, or add options.
- **No consent field:** the quiz's checkbox ("Send me Blue Dot updates too. I can unsubscribe any time.") has nowhere to go. Add a checkbox field with that wording.
- **Lost protections:** an embedded form skips the relay's honeypot, rate limits and length limits. Turn on the form's captcha.
- **No email to the visitor:** the quiz says the fixes are emailed, but the old form had its autoresponder off and the workflow sent the visitor nothing.
- **Booking-click tag mismatch:** the quiz sends the tag `clicked-book-call`, but the Hand-raiser workflow listens for `clicked-booking`. Choose how to send booking clicks, if at all.
- **Webhook removed (2026-12-20):** the relay's webhook code is gone and `GHL_WEBHOOK_URL` was deleted from Vercel.

### Blue Dot Newsletter Signup (footer)

- The footer button opens the GHL form page directly, so the visitor leaves the site.
- First and last name were both required, which is a lot of friction for a newsletter.
- Marketing consent was collected through GHL's "T & C" field type. Confirm the wording is a marketing opt-in, not a terms agreement.

### Free Shot Guide, Master These Skills, 40 Startup Skills

- "Your name" was saved into first name, so a full name ended up in the first name field.
- Consent used the T & C field with this text: "I agree to receive marketing emails from Blue Dot Agency. I can unsubscribe at any time." It was optional, so check that the workflows only market to people who ticked it.
- The 3 forms were nearly identical. Consider one lead-magnet form with a hidden "source" field instead of three.

### AI for Business Owners, Waitlist (`/starter-kit`)

- The Privacy Policy and Terms links pointed to `https://www.example.com`.
- There was no consent field.

### A2P (not used on the site)

- The privacy link was `/privacy-policy-6498`. That page doesn't exist; the real path is `/privacy-policy`.
- The button label contained a broken custom value: `{{custom_<a ...>values.booking</a>_link}}`.
- It had a phone field and redirected to the "unlock" booking calendar. Decide whether A2P (SMS registration) needs a public form at all, and on which page.

### Blue Dot, CAC Cheat Sheet (not used on the site)

- It isn't linked from any page. Rebuild it only if a page for it is planned.

### Iris, Brand Roadmap, DRAFT (not used on the site)

- It redirected to a GHL Sites preview URL, not a published page.

## Rules for the rebuilt forms

- Use one naming pattern: `Blue Dot | <offer> | <page>`.
- Give every form a consent checkbox with clear marketing wording, and real Privacy and Terms links (`https://www.thebluedotagency.com/privacy-policy` and `/terms-and-conditions`).
- No phone fields, except on the booking calendar.
- Turn on captcha for every form embedded on the site.
- Record each new form ID in this doc and in the site file listed above.
