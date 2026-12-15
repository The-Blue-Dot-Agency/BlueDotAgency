# Blue Dot Website release notes

Production uses Vercel through the main branch of The-Blue-Dot-Agency/BlueDotAgency. The public domain points to Vercel. OpenAI Sites version 36 is a separate published copy and does not control the public domain.

## Website 4.0 (Framer design rebuild)

- Homepage and contact rebuilt from the Framer design: dark theme, notch navigation, starfield hero video, automations menu, pricing, comparison, FAQ. Legal pages and the 404 page use the same look.
- `/work` and `/work/the-fold` removed; both 301 to `/#work`. The Framer About page is template content and is not built.
- Removed `src/v3`, the old hero videos, unused cofounder photos and the CapCut hero script. Inter is now self-hosted; the main site no longer loads Google Fonts.

## Website 3.0

Rollback commit: c4f48200d2b57fb1e3e9ebc3f74080d012133c98.

Eleven static HTML entries: home, work, The Fold, contact, privacy, terms, store, store shot guide, skills, startup skills and starter kit. Vercel clean URLs support direct links, with a static 404 fallback. `/live` redirects to `/skills`. Contact prepares an email draft. Booking, newsletter and guide forms use existing LeadConnector destinations, and the form iframes load only when a visitor opens them. Analytics are opt-in.

## December 2026 maintenance

- Security headers (CSP, frame, content-type, referrer, permissions, HSTS) are now set in `vercel.json`. Before this, production served only Vercel's default HSTS because Vercel does not read `public/_headers`. The CSP also allows Clarity's `*.clarity.ms` script host.
- Fixed two findings from the 2026-11-21 security audit: a failed consent save can no longer re-enable analytics after a visitor opts out, and the store guide form no longer loads before the visitor asks for it.
- Removed the unused v2 site components, their styles and assets, and the `lucide-react` dependency.

After deploying, check the response headers on a page, an asset and the 404 page, and confirm that analytics (after opt-in) and each GHL form still load under the CSP.

Lint, build and formatting are checked before push. Wider accessibility, performance and cross-browser audits remain outside these releases, with no compliance claim made.
