// Portfolio projects for the spinning Work ring on the homepage.
//
// To add a project:
//   1. Make a folder in public/assets/blue-dot/work/<folder>/ with:
//      - card-1.webp, card-2.webp, card-3.webp: landscape cards, 600 x 400
//      - poster.webp: 1280 x 720, the corner preview and the hero at the top of the case study
//      - page-2.webp, page-3.webp, ...: case study pages, 1280 x 720 (there is no page-1)
//   2. Copy one project block below, change the words, and set `cards` and `pages`.
// To update a project: edit its words here, or replace an image file with the same name.
// To hide a project without deleting it: set `hidden: true`.
// `scenes: N` shows scene-1.webp to scene-N.webp (vertical, 9:16) in a 3 column grid instead of pages.
// `verticalVideo: true` shows a 9:16 film narrower and centered.
// `video: true` plays film.mp4 from the project folder as the first block on the case study.
// `tags` puts a project under the category buttons at the top right of the ring.
// A category only shows once at least one visible project has it.
//
// `kind` on each card keeps look-alike cards apart in the ring, so two "aa" cards
// or two "palette" cards never sit next to each other. Use one of:
// logo, icon, photo, type, palette, aa, cards, app, tee, book, icons.

// Names and words describe what Blue Dot built. Never the client's name.

export const categories = [
  'Websites',
  'Brand Books',
  'Apps',
  'Commercials',
  'Email Campaigns',
  'AI Video',
  'Passion Projects',
];

const base = (folder) => `/assets/blue-dot/work/${folder}`;

export const portfolio = [
  {
    id: 'speaker-brand',
    folder: 'david',
    name: 'Speaker Brand',
    year: '2026',
    category: 'Brand Identity',
    tags: ['Brand Books', 'Websites'],
    made: 'Logo, brand book, book cover, speaker website',
    text: [
      'A brand for a debate champion who speaks to students, youth groups and teams.',
      'The logo stacks the name like a marquee, with a green quote mark for the moment right before someone speaks. The brand book covers the logo, colors, type, a book cover and how it all looks on stage, posters and social.',
    ],
    pages: 17,
    cards: ['app', 'palette', 'logo'],
  },
  {
    id: 'founder-brand',
    folder: 'eric',
    name: 'Founder Brand',
    year: '2026',
    category: 'Personal Brand',
    tags: ['Websites', 'Brand Books'],
    made: 'Personal brand website, brand book',
    text: [
      'A personal brand for the founder of a medical tech company.',
      'Black and white, with heavy magazine-cover type around a monogram where the E and the H share one crossbar. The brand book turns the website’s look into rules for cards, talks and social.',
    ],
    pages: 15,
    cards: ['logo', 'photo', 'cards'],
  },
  {
    id: 'housekeeping-app',
    folder: 'ticos',
    name: 'Housekeeping App',
    year: '2026',
    category: 'App and Brand',
    tags: ['Apps', 'Brand Books'],
    made: 'Scheduling app, brand book',
    text: [
      'A custom scheduling app that plans each month of cleanings from client routines, for a family-run housekeeping business.',
      'The brand book keeps the app, uniforms, signs and cards in one forest green and cream look.',
    ],
    pages: 15,
    cards: ['logo', 'icon', 'app'],
  },
  {
    id: 'pre-order-website',
    folder: 'fold',
    // Hidden until the client approves in writing. The contract requires it.
    // Its images are not in the repo yet, so nothing is public.
    hidden: true,
    name: 'Pre-Order Website',
    year: '2026',
    category: 'Website and Systems',
    tags: ['Websites'],
    made: 'Pre-order website, email newsletter, inventory system',
    text: ['A pre-order website, email newsletter and inventory system for an at-home wheelchair scale.'],
    credit:
      'The product’s brand identity and brand book were made by the client’s team. Blue Dot built the website, newsletter and inventory system on top of it.',
    pages: 18,
    cards: ['photo', 'logo', 'tee'],
  },
  {
    id: 'spirits-website',
    folder: 'whiteout',
    name: 'Spirits Website',
    year: '2026',
    category: 'Website',
    tags: ['Websites'],
    made: 'Brand website with age gate, product pages, store finder and scratch-off discount',
    link: {label: 'Visit the site', href: 'https://whiteoutv2.vercel.app/'},
    text: [
      'A website for a tequila brand with a name you remember.',
      'Floating cans and bottles open the page, then a scratch-off card gives a first-order discount. Shoppers find both drinks, a store finder, cocktail recipes and merch.',
    ],
    pages: 6,
    cards: ['photo', 'app', 'type'],
  },
  {
    id: 'product-commercial',
    folder: 'foldfilm',
    // Same client as the pre-order website: hidden until written approval.
    // Its film.mp4 (fold-story-inter.mp4 on the 4TB drive) goes in with the images.
    hidden: true,
    name: 'Product Commercial',
    video: true,
    year: '2026',
    category: 'Commercial',
    tags: ['Commercials'],
    made: '28 second product commercial',
    text: [
      'A 28 second look at an at-home wheelchair scale, made to show it in action.',
      'The scale lights up under the chair, then shows up at home in the kitchen and the bedroom before it ends on the line: built for the person.',
    ],
    pages: 7,
    cards: ['logo', 'photo', 'photo'],
  },
  {
    id: 'email-flows',
    folder: 'foldmail',
    // Same client as the pre-order website: hidden until written approval.
    hidden: true,
    name: 'Email Flows',
    year: '2026',
    category: 'Email Campaign',
    tags: ['Email Campaigns'],
    made: '26 email flows',
    text: [
      '26 email flows for a product launch.',
      'Shown here is the first email after someone buys: a thank-you from the team, the story behind the product and clear next steps, so new customers feel looked after until it ships.',
    ],
    credit: 'The product’s brand identity was made by the client’s team. Blue Dot designed and built the emails.',
    pages: 6,
    cards: ['type', 'photo', 'photo'],
  },
  {
    id: 'ai-short-film',
    folder: 'bachata',
    name: 'AI Short Film',
    year: '2026',
    category: 'Made in Higgsfield',
    tags: ['AI Video'],
    made: 'AI short film, 20 scenes, made in Higgsfield',
    text: [
      'A woman’s journey to becoming a dancer. The story captures her first moment hearing the music, training through injury and falling in love.',
      'This unfinished chronicle is looking for an SFX designer to bring it to life.',
    ],
    pages: 1,
    scenes: 20,
    cards: ['photo', 'photo', 'photo'],
  },
  {
    id: 'doorway',
    folder: 'portal',
    name: 'Doorway',
    year: '2026',
    category: 'AI Video Effect',
    tags: ['AI Video'],
    made: 'AI video effect from real footage, made in Higgsfield',
    text: [
      'Real footage of a hallway door, turned into a doorway to another world.',
      'The original house video is the reference, so the hallway, the door and the walk stay real until the door opens onto a valley folding into the sky.',
    ],
    pages: 1,
    video: true,
    cards: ['photo', 'photo', 'photo'],
  },
  {
    id: 'eyes-in',
    folder: 'eyesin',
    name: 'Eyes In',
    year: '2026',
    category: '3 Second AI Effect',
    tags: ['AI Video'],
    made: 'AI video effect from a selfie video, made in Higgsfield',
    text: [
      'A selfie video that dives into the eye.',
      'The camera pushes from the face to the eye to the iris in one move, a scroll-stopping open for a vertical video.',
    ],
    pages: 1,
    video: true,
    verticalVideo: true,
    cards: ['photo', 'photo', 'photo'],
  },
  {
    id: 'blue-dot-commercial',
    folder: 'bluedot',
    name: 'Blue Dot',
    year: '2026',
    category: 'Brand Commercial',
    tags: ['Commercials', 'AI Video'],
    made: 'Animated brand commercial, made in Higgsfield',
    text: [
      'An animated commercial for The Blue Dot Agency, made with AI video in Higgsfield.',
      'An owl and a rabbit pass a glowing gem between them as emails, phones and paperwork get handled, and it lands on the Blue Dot mark: Business Brain Builders.',
    ],
    pages: 6,
    video: true,
    cards: ['logo', 'photo', 'icon'],
  },
];

export const cardSrc = (project, n) => `${base(project.folder)}/card-${n}.webp`;
export const pageSrc = (project, n) => `${base(project.folder)}/page-${n}.webp`;
export const posterSrc = (project) => `${base(project.folder)}/poster.webp`;
export const sceneSrc = (project, n) => `${base(project.folder)}/scene-${n}.webp`;
export const videoSrc = (project) => `${base(project.folder)}/film.mp4`;
