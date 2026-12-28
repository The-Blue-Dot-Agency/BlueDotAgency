# Work Ring (Homepage Portfolio)

The spinning Rolodex of project cards right under the "Voice receptionists, chatbots..." line. Clicking a card pulls it out of the ring, flips it open, and lands on that project's case study in a full-screen dialog.

## Files

| File                                    | What it holds                                                           |
| --------------------------------------- | ----------------------------------------------------------------------- |
| `src/site/portfolio.js`                 | Every project: words, card list, page count, `hidden` switch            |
| `public/assets/blue-dot/work/<folder>/` | `card-N.webp` (600 x 400), `page-N.webp` and `poster.webp` (1280 x 720) |
| `src/site/WorkRing.jsx`                 | The ring, the open animation and the case study dialog                  |
| `src/site/work-ring.css`                | Its styles (uses the site tokens in `src/styles.css`)                   |
| `src/lib/ring-order.js`                 | Orders cards so no project or card type sits next to itself             |

## Add a Project

1. Make a folder: `public/assets/blue-dot/work/<folder>/`.
2. Add 3 cards as `card-1.webp` to `card-3.webp`. Landscape, 600 x 400. One subject, no cut-off text, no "brand book" text.
3. Add `poster.webp`, 1280 x 720. It is the corner preview on hover and the hero at the top of the case study. Logo or one strong frame, centered.
4. Add the case study pages as `page-2.webp`, `page-3.webp` and so on, 1280 x 720. There is no `page-1`: the poster takes its place.
5. For a film, add `film.mp4` and set `video: true`. It plays as the first block on the case study.
6. In `src/site/portfolio.js`, copy a project block and change it:
   - `id`: short, lowercase, with dashes (`spirits-website`)
   - `folder`: the folder name from step 1
   - `name`, `year`, `category`, `made`: the facts list on the case study. Name the thing you built, never the client.
   - `text`: one or two short paragraphs, also without client names
   - `link`: optional button, `{label: 'Visit the site', href: '...'}`
   - `pages`: the number of the last page file
   - `tags`: which category buttons it shows under (`Websites`, `Brand Books`, `Apps`, `3D Homes`, `Commercials`, `Email Campaigns`, `AI Video`, `Passion Projects`)
   - `genre`: the one genre it sits under in the row below the ring (`Real Estate 3D Walkthroughs`, `Personal Brands`, `Business Apps`, `Product Websites`, `AI Films`). Add a new genre to the `genres` list first.
   - `cards`: one kind per card file, in order (`logo`, `icon`, `photo`, `type`, `palette`, `aa`, `cards`, `app`, `tee`, `book`, `icons`)
7. Push. The ring re-orders itself.

## Update a Project

- Words: edit the block in `portfolio.js`.
- Images: replace the file with one of the same name and size.
- Hide it: `hidden: true`. Show it again: delete that line.

## Rules

- Real work only. Credit anything Blue Dot didn't make with `credit`.
- **No client names.** The page shows what Blue Dot built. Logos can appear, names in copy cannot.
- **Held-back work stays out of this repo.** Anything in `portfolio.js` ships in the public JavaScript, even with `hidden: true`, and anything in `public/` can be opened by URL. Add a project only once the client has cleared it.
- No em dashes in any copy.

## Behavior Notes

- Drag spins the ring. Hovering a card stops the ring, lifts only that card and shows its project in the bottom right corner.
- The category buttons at the top right bring that category's cards forward and sink the rest. A category only appears once a visible project is tagged with it.
- The genres under the ring bring that genre's cards forward and list its projects by name. Pick the same genre again to clear it. The names open the same case studies without the animation (keyboard and screen reader path).
- Reduced motion: no spin, no flight. The case study opens straight away.
- Escape or Close shuts the dialog and puts focus back on the card or name that opened it.
