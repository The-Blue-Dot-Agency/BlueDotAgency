# 3D homes

`/walkthrough/juniper-house` is a walkable 3D home. It is invented: no real address or layout. It is noindex and linked from the Juniper House project in the portfolio ring.

- Files live in `public/walkthrough/juniper-house/` and ship as they are. They are built output, so ESLint and Prettier skip the folder. Don't edit them by hand.
- Everything loads from this site (Three.js r160 is bundled into `app.js`), so the Content Security Policy in `vercel.json` needs no changes.
- `night.js` loads only when a visitor taps Evening.
- To rebuild it, use the `3d-home-walkthrough` skill (`sample/` is this house), then bundle the page script and swap the CDN import for the bundle.

The other ring project, A Real Home In 3D, is pictures and a short film only. Never publish the full model of a real home here: it shows the layout, and this repo is public.

## The sales page

`/3d` (`3d/index.html`) is the noindex landing page for LinkedIn outreach. `/3D` redirects to it, because Vercel paths are case-sensitive. It was built from the Claude Design file "Immersive Real Estate landing page".

- Fonts, film controls and the utm_ pass-through live in `src/landing/3d-fonts.css` and `src/landing/3d.js`. Pictures are in `public/assets/blue-dot/3d/`.
- Package buttons open a filled-in email to team@thebluedotagency.com, because the booking calendar has no name or email fields (checked 2026-12-28). Switch them back to the calendar, or to Stripe links, once that is fixed. There is no checkout yet.
- Prices and the 1 day promise are written in the page itself.
