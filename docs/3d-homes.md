# 3D homes

`/walkthrough/juniper-house` is a walkable 3D home. It is invented: no real address or layout. It is noindex and linked from the Juniper House project in the portfolio ring, and from `/3d`.

- Files live in `public/walkthrough/juniper-house/` and ship as they are. They are built output, so ESLint and Prettier skip the folder. Don't edit them by hand.
- Everything loads from this site (Three.js r160 is bundled into `app.js`), so the Content Security Policy in `vercel.json` needs no changes.
- `night.js` loads only when a visitor taps Evening.
- To rebuild it, use the `3d-home-walkthrough` skill (`sample/` is this house), then bundle the page script and swap the CDN import for the bundle.
- The Back To Blue Dot button goes to `/3d`.

The other ring project, A Real Home In 3D, is pictures and a short film only. Never publish the full model of a real home here: it shows the layout, and this repo is public.

## The sales page

`/3d` (`3d/index.html`) is the noindex Listing Sales Machine page for listing agents. `/3D` redirects to it, because Vercel paths are case-sensitive.

- The hero line lives in `src/landing/3d-copy.js`. Keep the same sentence in the HTML heading for visitors without JavaScript.
- A lightweight Three.js house sits behind the copy. Scroll moves the camera from the front of the house, through the front door, and into the rooms. Each stop carries one part of the offer.
- The pointer opens nearby windows and the door, moves curtains, rustles trees, and ripples the pool and fountain. There is no flashlight or daylight cursor.
- Phones use a lighter scene: lower pixel ratio, no shadows, fewer trees. `prefers-reduced-motion` keeps a still frame.
- Fonts are Fraunces for headings and Outfit for body, both self-hosted.
- Juniper House is an invented sample home, labeled Virtual rendering. The footer says so. Keep that line.
- The Vista card is a real case study of the sales machine. Do not add photos, the address, interior details or numbers until Iris approves them.
- The page has no prices. Plug in your next listing opens a filled-in email to team@thebluedotagency.com, and `utm_` tags are added to that email.
- Teams and brokers are sent to `/agentify`. See `docs/real-estate/site-link-map.md`.
