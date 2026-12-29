// Automation Buddy questions, fix matching and the lead relay call.
// The page in src/automationbuddy renders these; it never talks to the relay directly.
import {readAttribution} from './attribution.js';

export const NICHES = {
  'Home services': {
    question: 'What kind of home services?',
    options: ['Plumbing', 'HVAC', 'Electrical', 'Cleaning', 'Landscaping', 'Other'],
    fixes: [
      {id: 'missed-call-text-back', title: 'Text back missed calls'},
      {id: 'quote-follow-up', title: 'Follow up on quotes'},
      {id: 'payment-links', title: 'Send a payment link after every job'},
    ],
  },
  'Clinic or med spa': {
    question: 'What kind of clinic?',
    options: ['Med spa', 'Dental', 'Chiropractic', 'Physical therapy', 'Dermatology', 'Other'],
    fixes: [
      {id: 'appointment-reminders', title: 'Send appointment reminders'},
      {id: 'waitlist-fill', title: 'Fill cancellations from a waitlist'},
      {id: 'rebooking', title: 'Remind clients to rebook'},
    ],
  },
  'Coach or consultant': {
    question: 'What kind of coaching or consulting?',
    options: ['Business coach', 'Life coach', 'Fitness coach', 'Marketing consultant', 'Financial adviser', 'Other'],
    fixes: [
      {id: 'booking-funnel', title: 'Let leads book a call on their own'},
      {id: 'nurture-emails', title: 'Send a nurture email series'},
      {id: 'client-onboarding', title: 'Onboard new clients automatically'},
    ],
  },
  'Real estate': {
    question: 'Which part of real estate?',
    options: ['Residential agent', 'Team or brokerage', 'Property management', 'Mortgage broker', 'Other'],
    fixes: [
      {id: 'instant-lead-reply', title: 'Reply to new leads in 5 minutes'},
      {id: 'long-term-follow-up', title: 'Follow up for months, not days'},
      {id: 'past-client-check-ins', title: 'Check in with past clients'},
    ],
  },
  'Gym or studio': {
    question: 'What kind of gym or studio?',
    options: ['Gym', 'Yoga or pilates', 'Martial arts', 'Dance', 'CrossFit', 'Other'],
    fixes: [
      {id: 'trial-conversion', title: 'Turn trials into memberships'},
      {id: 'win-back', title: 'Win back members who stopped coming'},
      {id: 'class-reminders', title: 'Send class reminders'},
    ],
  },
  'Something else': {
    question: 'Which is closest?',
    options: ['Retail shop', 'Restaurant or cafe', 'Salon or barber', 'Agency', 'Other'],
    fixes: [
      {id: 'instant-lead-reply', title: 'Reply to every lead in 5 minutes'},
      {id: 'missed-call-text-back', title: 'Text back missed calls'},
      {id: 'review-requests', title: 'Ask happy customers for reviews'},
    ],
  },
};

// One question per screen. `key` is the answer's name in state and in the lead payload.
export const QUESTIONS = [
  {key: 'niche', question: 'What kind of business do you run?', options: Object.keys(NICHES)},
  {
    key: 'sub_type',
    question: (answers) => NICHES[answers.niche].question,
    options: (answers) => NICHES[answers.niche].options,
  },
  {
    key: 'lead_volume',
    question: 'How many new leads do you get?',
    options: ["I'm new, just getting started", 'Up to 2,000 a week', 'More than 2,000 a week'],
  },
  {
    key: 'jobs_per_week',
    question: 'How many jobs do you do a week?',
    options: ['Under 10', '10 to 50', '50 to 200', 'More than 200'],
  },
  {
    key: 'team_size',
    question: 'How many people are on your team?',
    options: ['Just me', '2 to 5', '6 to 20', 'More than 20'],
  },
];

export const STEPS = [
  {label: 'Your business', from: 0, to: 1},
  {label: 'Size', from: 2, to: 4},
  {label: 'Your email', from: 5, to: 5},
  {label: 'Your map', from: 6, to: 6},
];

export const EMAIL_STEP = QUESTIONS.length;
export const MAP_STEP = QUESTIONS.length + 1;

// Every fix title the page can show, by id. The lead relay only forwards these titles,
// so a forged request can't put its own text in the emails GHL sends.
export const FIX_TITLES = {};
for (const {fixes} of Object.values(NICHES)) {
  for (const {id, title} of fixes) (FIX_TITLES[id] ||= []).push(title);
}

export const CONSENT_LABEL = 'Send me Blue Dot updates too. I can unsubscribe any time.';

export function resolve(value, answers) {
  return typeof value === 'function' ? value(answers) : value;
}

export function fixesFor(answers) {
  return NICHES[answers.niche]?.fixes ?? NICHES['Something else'].fixes;
}

export function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function newMapId() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const RELAY = '/api/automationbuddy-lead';

export async function sendMap({email, consent, website, mapId, answers}) {
  const fixes = fixesFor(answers);
  try {
    const response = await fetch(RELAY, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        event: 'email',
        email: email.trim(),
        consent,
        website,
        map_id: mapId,
        attribution: readAttribution(),
        business_type: answers.niche,
        sub_type: answers.sub_type,
        lead_volume: answers.lead_volume,
        jobs_per_week: answers.jobs_per_week,
        team_size: answers.team_size,
        top_3_ideas: fixes.map(({id, title}) => ({id, title})),
        summary: `${answers.sub_type}, ${answers.team_size} on the team, ${answers.lead_volume} leads, ${answers.jobs_per_week} jobs a week`,
      }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export function trackBookCall({email, mapId}) {
  fetch(RELAY, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({event: 'click', button: 'book-call', email: email.trim(), map_id: mapId}),
    keepalive: true,
  }).catch(() => {});
}
