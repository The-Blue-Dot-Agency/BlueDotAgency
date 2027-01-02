# 3D homes

`/walkthrough/juniper-house` is a walkable 3D home. It is invented: no real address or layout. It is noindex and linked from the Juniper House project in the portfolio ring.

- Files live in `public/walkthrough/juniper-house/` and ship as they are. They are built output, so ESLint and Prettier skip the folder. Don't edit them by hand.
- Everything loads from this site (Three.js r160 is bundled into `app.js`), so the Content Security Policy in `vercel.json` needs no changes.
- `night.js` loads only when a visitor taps Evening.
- To rebuild it, use the `3d-home-walkthrough` skill (`sample/` is this house), then bundle the page script and swap the CDN import for the bundle.

The other ring project, A Real Home In 3D, is pictures and a short film only. Never publish the full model of a real home here: it shows the layout, and this repo is public.

## The sales page

`/3d` (`3d/index.html`) is the noindex landing page for luxury real estate. `/3D` redirects to it, because Vercel paths are case-sensitive. It was built from the Claude Design file "Immersive Real Estate landing page".

- Styles, fonts and behavior live in `src/landing/3d.css` and `src/landing/3d.js`. Pictures are in `public/assets/blue-dot/3d/`.
- Headings use Cormorant Garamond. Body, nav, labels and CTAs use Manrope. Both load from Google Fonts with `display=swap`, so `vercel.json` allows `fonts.googleapis.com` and `fonts.gstatic.com`.
- The villa, hall, Full Refresh wall and last wall are Blender renders, and the big words are part of the pictures. Each one also has a real heading for screen readers. Changing a word means a new render.
- The villa and Juniper House are invented, and the footer says so. Keep that line.
- The Open House Juniper House card is the only project card that links out, to `/walkthrough/juniper-house/`. The nav mark goes to `/`.
- The page has no prices. The closing “Tell us about your brand” link opens a filled-in email to team@thebluedotagency.com, and `utm_` tags are added to that email.
