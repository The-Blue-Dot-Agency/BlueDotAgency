// Website signups (newsletter and free guides): the offers the shared signup form
// can send, and the consent wording it shows. Read by the form in the browser and
// by /api/signup, so the text the visitor agreed to is the text saved in GHL.
// `thanks` promises an email only where a GHL workflow sends one.
// Tags are not here: the server picks them (api/signup.js).

export const SIGNUP_OFFERS = {
  newsletter: {name: 'Blue Dot newsletter', page: '/', consentRequired: true, thanks: 'Thanks, you’re on the list.'},
  'shot-guide': {
    name: '30 Phone Video Shot Ideas',
    page: '/store/shot-guide',
    consentRequired: false,
    thanks: 'Thanks! The guide is on its way to your inbox.',
  },
  'startup-skills': {
    name: '40 Startup Skills',
    page: '/startup-skills',
    consentRequired: false,
    thanks: 'Thanks! The guide is on its way to your inbox.',
  },
  skills: {name: 'Master These Skills', page: '/skills', consentRequired: false, thanks: 'Thanks, you’re on the list.'},
  'starter-kit': {
    name: 'AI for Business Owners waitlist',
    page: '/starter-kit',
    consentRequired: false,
    thanks: 'Thanks, you’re on the list.',
  },
};

export const NEWSLETTER_CONSENT =
  'Yes, email me Blue Dot’s welcome series and newsletter with ideas, builds, and things to try. I can unsubscribe at any time.';
export const MARKETING_CONSENT = 'Also send me Blue Dot updates. I can unsubscribe at any time.';

export function consentText(offer) {
  return offer === 'newsletter' ? NEWSLETTER_CONSENT : MARKETING_CONSENT;
}
