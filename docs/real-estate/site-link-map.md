# Site link map

Approved plan from 2026-12-29. Links only.

The homepage is the lobby. One Real Estate path splits into two doors: `/3d` for listing agents, and `/agentify` for teams and brokers.

## Homepage

- Add a Real Estate item to the top menu, linking to `/3d`.
- Add a short Built for real estate section with two cards:
  1. Listing agents: plug your next listing into a sales machine, linking to `/3d`.
  2. Teams and brokers: take the free 3-minute check, linking to `/agentify`.
- Add both pages to the footer.
- Do not change any other homepage copy, pricing or FAQ.

## `/3d`

- Under the offer: Running a team? Take the 3-minute check, linking to `/agentify`.
- The Agentify card links to `/agentify`.
- Logo and footer link home.

## `/agentify`

- No link in the middle of the quiz. Every exit before the email step loses a lead.
- Add a `/3d` link only on the screen after Send my plan, and in the footer.
- Logo already goes home.

## Juniper House walkthrough

- `/walkthrough/juniper-house`: the Back To Blue Dot button goes to `/3d` instead of the homepage.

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
