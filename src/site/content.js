// Homepage and contact copy, taken from the approved Framer design.
// Mockup figures inside the decorative visuals (Visuals.jsx) are illustrations, hidden from screen readers.
export {bookingUrl} from '../content/site.js';

export const automationBuddyUrl = '/automationbuddy';
export const newsletterUrl = 'https://api.leadconnectorhq.com/widget/form/ReAP14PpMPi76G2KeYq5';
export const email = 'team@thebluedotagency.com';
export const socials = [
  ['LinkedIn', 'https://www.linkedin.com/in/iristsui1'],
  ['Facebook', 'https://www.facebook.com/profile.php?id=61589153195013'],
];

const asset = (name) => `/assets/blue-dot/site/${name}`;

export const heroMedia = {video: asset('hero-stars.mp4'), poster: asset('hero-stars-poster.jpg')};

export const clientLogos = [
  {src: asset('logo-harris.webp'), alt: 'Eric Harris', width: 86, height: 80},
  {src: asset('logo-fold.webp'), alt: 'The Fold by Canary MedTech', width: 129, height: 80},
  {src: asset('logo-whiteout.webp'), alt: 'Whiteout Tequila', width: 80, height: 80},
  {src: asset('logo-ticos.webp'), alt: "Tico's Housekeeping", width: 240, height: 74},
];

export const steps = [
  {
    title: 'Free Automation Audit',
    body: 'We map your tools and processes and find the highest-ROI automations to build first.',
  },
  {
    title: 'We Build & Test',
    body: 'We build the workflows, agents, and integrations on your stack and test them on real cases.',
  },
  {
    title: 'Go Live & Support',
    body: 'We deploy, monitor, and keep improving the automation as your business grows.',
  },
];

export const about = [
  'Blue Dot was built to give non-technical business owners access to frontier-level agentic systems, without the implementation headaches.',
  'Our co-founder and CTO is a software engineer who helps us create, audit and ship enterprise-level solutions. Every build comes with maintenance and support packages to keep your business running.',
  'We hold our own business to the same standard we hold for every client: cybersecurity, compliance and revenue growth come first.',
  "We guarantee our work, and we don't stop until the job is done.",
];

export const work = [
  {
    name: 'Eric Harris',
    site: 'ericlharris.com',
    href: 'https://ericlharris.com',
    body: 'Personal brand website for Eric Harris, founder and strategist.',
    image: {src: asset('work-eric.webp'), alt: 'Portrait of Eric Harris', position: '78% center'},
  },
  {
    name: 'The Fold',
    site: 'getthefold.com',
    href: 'https://getthefold.com',
    body: 'Pre-order website, email newsletter and inventory system for Fold, the at-home wheelchair scale.',
    image: {src: asset('work-fold.webp'), alt: 'Fold by Canary MedTech logo', position: 'center'},
  },
  {
    name: 'Whiteout Tequila',
    site: 'whiteouttequila.com',
    href: 'https://whiteouttequila.com',
    body: 'Additive-free 100% blue agave tequila from Jalisco, Mexico.',
    image: {src: asset('work-whiteout.webp'), alt: 'Bottle of Whiteout Tequila', position: 'center 62%'},
  },
  {
    name: "Tico's Housekeeping",
    site: 'Scheduling app',
    body: 'Custom scheduling app that plans each month of cleanings from client routines, for a family-run housekeeping business.',
    image: {src: asset('work-ticos.webp'), alt: "Tico's Housekeeping logo", position: 'center'},
  },
];

export const plans = [
  {
    icon: 'star',
    name: 'Quick Launch',
    price: '$997',
    body: 'A premium website. Paid in full. Does not include hosting fees.',
    features: [
      'Single-page website',
      'Mobile responsive',
      'Contact form',
      'Basic SEO setup',
      '1 revision round',
      '3 day delivery',
    ],
  },
  {
    icon: 'crown',
    name: 'Business Brain Build',
    price: 'Custom',
    body: 'Your whole business, connected. Custom scoped and fully comprehensive. Best for businesses making $5K+ a month.',
    features: [
      'Custom scoped design and strategy',
      'Full automation suite',
      'AI agents trained on your business',
      'CRM setup and cleanup',
      'Booking and payment integrations',
      '60-day priority support',
    ],
    popular: true,
  },
];

export const comparison = {
  manual: [
    'Repetitive tasks eat staff time',
    'Leads wait hours for a reply',
    '20+ hours a week on busywork',
    'Variable, inconsistent results',
    'No after-hours coverage',
    'Scaling means hiring more staff',
  ],
  automated: [
    'Repetitive tasks run automatically',
    'Leads get a reply in seconds, 24/7',
    'Near-zero hours on busywork',
    '100% consistent results',
    'Always on after hours',
    'Scales instantly',
  ],
};

export const faqs = [
  [
    'How can AI automation help my business?',
    'AI automation eliminates repetitive tasks, improves efficiency, and reduces errors. It allows your team to focus on high-value work while increasing productivity and lowering operational costs.',
  ],
  [
    'Is AI automation difficult to integrate?',
    'Not at all. Our co-founder and CTO has 10+ years in software engineering for global tech and gaming companies, so setup is handled for you.',
  ],
  [
    'What industries can benefit from AI automation?',
    'AI automation is beneficial across various industries, including marketing, sales, finance, healthcare, customer support, and operations. Any business looking to improve efficiency can leverage AI.',
  ],
  [
    'Do I need technical knowledge to use AI automation?',
    'Not at all! Our platform is user-friendly and built for all skill levels. We provide onboarding, tutorials, and customer support to ensure you can easily navigate and use the system.',
  ],
  [
    'What kind of support do you offer?',
    'We offer comprehensive support, including onboarding assistance, troubleshooting, and ongoing updates. Our team is available to help with any questions or technical issues you may have.',
  ],
];

export const toolIcons = {
  projects: [1, 2, 3].map((n) => asset(`tool-${n}.webp`)),
  chat: [4, 5].map((n) => asset(`tool-${n}.webp`)),
  sales: [asset('tool-6.webp'), asset('tool-11.svg'), asset('tool-7.webp'), asset('tool-8.webp')],
  support: [9, 10, 9].map((n) => asset(`tool-${n}.webp`)),
};

export const aboutPage = {
  left: ['Automation', 'King'],
  right: ['Brand', 'Queen'],
  tagline: 'Luxury Automations and Branding House',
  intro: 'An engineer and a creative director building AI systems and brands for business owners.',
  randyNote: 'Randy: Engineer (not a vibe coder)',
  irisNote: 'Creative Director: Iris',
  photoAlt: 'Randy and Iris, the founders of The Blue Dot Agency',
  story: [
    'Randy has been in software engineering for 10 years, working for tech giants such as Microsoft (Minecraft) and International Game Technology.',
    'Iris has worked for Tesla, Burberry and Prada while also moonlighting in real estate enterprises.',
    'Together, they followed their passion for learning what this AI era can do on a practical level.',
    'There is a massive wave of new technology coming, and this duo is here to help people get ready for it.',
  ],
  moat: 'Blue Dot is your digital moat around your business.',
  whyTitle: 'Why the Name Blue Dot',
  why: [
    'When was the last time you looked around you and felt a sense of wonder?',
    'Blue Dot was born from this reverie of life. Before there was the concept of business or money, there was the planet.',
    'Watch the video below to see how fragile it all is.',
  ],
  whyVideo: {id: 'wupToqz1e2g', title: 'Pale Blue Dot by Carl Sagan'},
  whyAfter: ['We are believers in hope, and we believe in building a future that fosters the best of humankind.'],
  whyClose: 'We are one blue dot.',
  dream:
    'Our dream is to build an empire that supports ethical AI adoption and growth, and to grow a community of future-minded juggernaut brands.',
};
