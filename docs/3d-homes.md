# 3D homes

`/walkthrough/juniper-house` is a walkable 3D home. It is invented: no real address or layout. It is noindex and linked from the Juniper House project in the portfolio ring.

- Files live in `public/walkthrough/juniper-house/` and ship as they are. They are built output, so ESLint and Prettier skip the folder. Don't edit them by hand.
- Everything loads from this site (Three.js r160 is bundled into `app.js`), so the Content Security Policy in `vercel.json` needs no changes.
- `night.js` loads only when a visitor taps Evening.
- To rebuild it, use the `3d-home-walkthrough` skill (`sample/` is this house), then bundle the page script and swap the CDN import for the bundle.

The other ring project, A Real Home In 3D, is pictures and a short film only. Never publish the full model of a real home here: it shows the layout, and this repo is public.
