# Prompt: rewrite thebluedotagency.com/3d as the Listing Sales Machine page

You are rewriting one page, https://thebluedotagency.com/3d, on The Blue Dot Agency site (a DBA of Employ AI S-Corp, Las Vegas). The site runs on Vercel and auto-deploys from `main` of the GitHub repo `thebluedotagency/BlueDotAgency`. Work on a branch and open a pull request. Never push to main (main auto-deploys to the live site). Nothing merges or goes live until Iris Tsui approves it. Use the Vercel preview deployment of the PR for review.

## The pivot (decided 2026-12-29)

Blue Dot no longer sells hand-built 3D tours. It is the operator who plugs a listing into a sales machine. The tour comes from proven software (Matterport for real homes, Strukt-style tools for homes not built yet). Blue Dot builds what sits behind it.
Primary buyer: listing agents. Secondary: home builders.

## The offer

"I'll plug your next listing into a sales machine, free. If you like it, I'll run it for the next 50."

## What the machine includes

1. A landing page for each listing: tour, photos, key facts, one link to text or post.
2. Lead capture: visitors leave name and phone to unlock the floor plan, price sheet or full tour.
3. Speed-to-lead follow-up: instant text and email from the agent's number through GoHighLevel (the CRM).
4. Showing booking straight into the agent's calendar.
5. A weekly seller report (views, leads, showings booked) the agent forwards to the homeowner.

## Page structure

1. Hero: the outcome (more showings, faster follow-up), not "3D". Lead with the free first listing offer.
2. The problem for listing agents: sellers judge effort they can see; leads from tours go quiet.
3. The machine: the 5 parts above, plain words, one line each.
4. Proof / builds section with these three cards (see rules below):
   - Juniper House: a sample 3D home we built. Link https://thebluedotagency.com/walkthrough/juniper-house. Must be labeled clearly as an invented sample home and "Virtual rendering".
   - The Vista: Iris's own Las Vegas furnished rental, with a live rental funnel (landing page, screening, follow-up). Frame it as a real case study of the sales machine. Do NOT publish the full 3D model, address or interior details of this real home without Iris's explicit approval; use approved photos or stills only, and ask Iris which numbers (leads, response time) may be shown. Never invent numbers.
   - Agentify quiz: "Automation Buddy for Real Estate", live at https://thebluedotagency.com/agentify (verified 2026-12-29: 11 questions on role, lead sources, response time, leads, close rate, commission, database size, then email for a personalized plan). Link it as the free 3-minute check for teams and brokers. Do not invent results or stats from it.
5. How it works: 3 steps (we set up your next listing free, you see the leads, we run the next 50).
6. One call to action: "Plug in your next listing" to the existing apply form / team@thebluedotagency.com.
7. Footer note: which homes are invented samples.

## Rules

- Never call The Blue Dot Agency a marketing agency. It does landing pages, funnels, backend plumbing, tech strategy and digitization. It does not run ads or create content.
- Authenticity and accuracy over flash. No "AI slop" claims, no invented stats, testimonials, client names or results.
- Do not write "REALTOR"; use "licensed real estate agent" or "listing agent". No IGT or Microsoft names in public copy.
- No pricing on the page.
- Background wording: "nearly 10 years in real estate". Never "REALTOR" (NAR trademark; Iris's license is on hold).
- If the guarantee appears, use it exactly: "If we don't get every new lead a reply in under 5 minutes by day 30, we work for free until we do." (labor only).
- Agentify (per Agentify HQ, Dec 7) targets brokers and team leads first; /3d targets listing agents. Link /3d and /agentify to each other as two doors, not competing offers. Agentify positioning line: "We don't replace the agent. We agentify everything around them."
- Keep the existing Content-Security-Policy working (LeadConnector forms and frames are allowed).
- Mobile first. Plain, warm copy. No em-dashes.
- Keep the old 3D walkthrough pages working; this only changes /3d.

## Site link map (approved plan from 2026-12-29, links only)

The homepage is the lobby; one "Real Estate" path splits into two doors.

- Homepage: add a "Real Estate" item to the top menu linking to /3d. Add a short "Built for real estate" section with two cards: (1) "Listing agents: plug your next listing into a sales machine" -> /3d; (2) "Teams and brokers: take the free 3-minute check" -> /agentify. Add both pages to the footer. Do not change any other homepage copy, pricing or FAQ.
- /3d: under the offer, "Running a team? Take the 3-minute check" -> /agentify. Agentify card -> /agentify. Logo and footer -> home.
- /agentify: NO link in the middle of the quiz (every exit before the email step loses a lead). Add a /3d link only on the screen after "Send my plan" and in the footer. Logo already goes home.
- Juniper House walkthrough (/walkthrough/juniper-house): its "Back To Blue Dot" button goes to /3d instead of the homepage.

## Repo artifacts

Commit this prompt as docs/real-estate/3d-page-rewrite-prompt.md and the link map as docs/real-estate/site-link-map.md (with the mermaid diagram below) on the same branch. The repo is public: no real home addresses, client data, credit or account details.

```mermaid
flowchart TD
  H[Homepage] -->|Nav: Real Estate| T[/3d: Listing Sales Machine/]
  H -->|Card: listing agents| T
  H -->|Card: teams and brokers| A[/agentify: Automation Buddy quiz/]
  T -->|Running a team? 3-minute check| A
  A -->|After Send my plan| T
  T -->|Sample home| J[Juniper House walkthrough]
  J -->|Back button| T
  T -->|Logo and footer| H
  A -->|Logo and footer| H
```

## Deliver

A pull request with the rewritten page, mobile and desktop screenshots, and a list of every open question for Iris (Vista photos and numbers allowed, Agentify quiz status).
