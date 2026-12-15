# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Project principles (minimal JS, static-first, consent-gated third parties, integration logic in `src/lib`) live in `AGENTS.md`; follow them. `MARKETING_SITE_STANDARDS.md` holds the fuller MUST/SHOULD policy applied per feature.

Live site: https://www.thebluedotagency.com. Repo: `The-Blue-Dot-Agency/BlueDotAgency`. Production is Vercel, auto-deployed from `main`.

## Commands

Node >= 20, npm (lockfile committed).

```bash
npm run dev           # Vite dev server (marketing site)
npm run dev:store     # Store preview at http://127.0.0.1:5194/store (STORE_PORT overrides)
npm run build         # Prerenders store HTML, then vite build -> dist/
npm run preview       # Serve dist/ locally
npm run lint          # ESLint: core habits, React, react-hooks, jsx-a11y; browser vs Node globals
npm run format        # Prettier check; format:write to fix
```

There is no test suite. Verify with `npm run lint`, `npm run format` and `npm run build`. Line endings are LF via `.gitattributes`.

CI (`.github/workflows/`): `ci.yml` runs lint, format, `npm audit` and build; `codeql.yml` runs CodeQL's security-and-quality queries; `dependency-review.yml` blocks PRs that add high-severity vulnerable packages; `claude-security-review.yml` runs the vendored `/cyber-security` skill (`.claude/skills/cyber-security`) on every PR push, comments findings and sets the required `security-review` status (needs the `CLAUDE_CODE_OAUTH_TOKEN` secret); `security-review.yml` lets a collaborator override it with a `security-review: <head SHA> pass|fail` comment, which `/security-signoff` posts. ESLint's code-smell rules that existing code still breaks (`complexity`, `no-nested-ternary`, `consistent-return`) are warnings; promote them to errors once fixed.

## Architecture

**Multi-page Vite build.** Each route is a real static HTML file with its own title/description/canonical/OG tags, listed in `vite.config.js` `build.rollupOptions.input`. Adding a route means adding `<route>/index.html`, its `vite.config.js` entry, and (if indexable) a `public/sitemap.xml` entry. Vercel `cleanUrls` serves these; `public/404.html` handles unknown URLs; redirects live in `vercel.json`.

**Four kinds of page share the build:**

- **Marketing site** (`/`, `/about`, `/contact`, `/privacy-policy`, `/terms-and-conditions`): a dark design rebuilt from the Framer project (unusual-pudding-653016.framer.app). Every HTML entry loads `src/main.jsx`, which branches on `window.location.pathname`. Legal paths render `LegalPage` (`src/legal.jsx`); everything else renders `src/site/Site.jsx`. In `src/site/`, `Layout.jsx` holds the notch nav, footer and shell that legal pages also use, `Home.jsx` the homepage sections, `About.jsx` the founders page (lazy-loaded, with its own `about.css` and subset Anton/Caveat fonts in `src/site/fonts/`), `Visuals.jsx` the decorative product mockups (aria-hidden; their figures are illustrations, not claims) and `content.js` all copy. `src/styles.css` holds tokens, shell, legal and consent styles; `src/site/home.css` the homepage. Inter is self-hosted with the optical-size axis pinned to the Display cut. `main.jsx` rewrites title/description/canonical/OG per path client-side, so keep its `pages` table in sync with the static HTML heads. `/about` is our own founders page, not the Framer template's About page (fake team, stats, office). `/work` and `/work/the-fold` were removed and 301 to `/#work` in `vercel.json`.
- **Store** (`/store`, `/store/shot-guide`): `src/store/Storefront.jsx` driven by `src/store/seed.json`. `scripts/store/prerender.mjs` SSR-renders it into `store/index.html` and `store/shot-guide/index.html` during `npm run build`, and `src/store/main.jsx` hydrates it. **Those two HTML files are generated:** edit the component, seed or prerender script instead. Any client-only state must render identically on the server to avoid hydration mismatches. The guide form is live GoHighLevel: submitting it (even locally) creates real CRM contacts. Public store assets go in `public/assets/store` (never private/paid content). See `docs/store-integration.md`.
- **Standalone landing pages** (`/skills`, `/startup-skills`, `/starter-kit`): hand-written static HTML, noindex. Each signup button carries `data-form-url`/`data-form-title`, and `src/lib/form-reveal.js` creates the GHL iframe on click. `/live` redirects to `/skills`.
- **Automation Buddy quizzes** (`/automationbuddy`, and the noindex real estate edition at `/agentify`): React pages in `src/automationbuddy/`, with questions, matching and relay calls in `src/lib/automationbuddy*.js`. The email step posts to the Vercel function `api/automationbuddy-lead.js`, which relays to GHL and creates real contacts. See `docs/automationbuddy.md`.

**Consent and third parties.** `src/lib/consent.js` stores the choice in localStorage and injects Plausible and Clarity only after opt-in; `src/components/PrivacyChoices.jsx` is the UI (on the main site and legal pages). GHL form iframes always load only on a user click. Booking links use the LeadConnector calendar URL in `src/content/site.js`.

**Security headers** live only in `vercel.json`. A CSP change, such as allowing a new third-party origin, goes there.

`security-reports/` is local audit output and is git-, lint- and prettier-ignored.
