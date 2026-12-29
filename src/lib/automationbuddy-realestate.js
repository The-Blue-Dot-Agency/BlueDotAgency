// Automation Buddy, real estate edition (/agentify).
// Questions, offer matching, the money leak math and the lead relay call.
// Every dollar figure comes only from numbers the visitor types in. Never add defaults.
import {readAttribution} from './attribution.js';
import {isEmail, newMapId} from './automationbuddy.js';

export {isEmail, newMapId};
export {CONSENT_LABEL} from './automationbuddy.js';

// The 3 Agentify offers. Order on the results page follows the visitor's biggest leak.
const OFFERS = {
  speed: {
    id: 'speed-to-lead',
    title: 'Reply to every new lead in under 5 minutes',
    team: 'Plus an alert to the team lead when an agent lets a lead sit.',
  },
  speedBroker: {
    title: 'Route every lead and see every follow-up, live',
    team: 'A dashboard shows which agent has each lead and who stalled.',
  },
  reactivation: {
    id: 'database-reactivation',
    title: 'Wake up the old leads already in your CRM',
  },
  referral: {
    id: 'past-client-referrals',
    title: 'Turn past clients into referrals and reviews',
  },
};

// Every offer title the plan can show, by id (the broker path renames speed-to-lead).
// The lead relay only forwards these titles.
export const OFFER_TITLES = {
  [OFFERS.speed.id]: [OFFERS.speed.title, OFFERS.speedBroker.title],
  [OFFERS.reactivation.id]: [OFFERS.reactivation.title],
  [OFFERS.referral.id]: [OFFERS.referral.title],
};

const AGENTS_PAIN = "Agents on the team don't follow up";
const PAINS = {
  'New leads go cold before anyone reaches them': 'speed',
  'Old leads just sit in the CRM': 'reactivation',
  'Past clients forget about us': 'referral',
  [AGENTS_PAIN]: 'speed',
};

// Every pick-from-a-list question ends with Other. Iris asks what it means on the call,
// so otherPicks() lists them in the GHL summary where she can spot them.
// Picking Other shows an optional text box on the same screen (answers.other[key]).
export const OTHER = 'Other';
export const OTHER_MAX = 100;

// Screen 1 splits the quiz. Each role gets its own questions, diagnosis and fixes.
export const ROLES = {solo: 'Solo agent', team: 'Team lead', broker: 'Broker or owner'};

function pathFor(answers) {
  if (answers.role === ROLES.solo) return 'solo';
  if (answers.role === ROLES.broker) return 'broker';
  return 'team'; // Team lead and Other
}

// The money leak inputs. One per screen, all optional. Values live in answers.numbers.
const NUMBER_FIELDS = [
  {key: 'leads_per_month', question: 'How many new leads do you get a month?', placeholder: '40'},
  {
    key: 'missed_of_10',
    question: 'Out of 10 new leads, how many never get a real conversation?',
    placeholder: '3',
    max: 10,
  },
  {
    key: 'deals_per_100',
    question: 'Out of 100 leads you do talk to, how many become a closing?',
    placeholder: '3',
    max: 100,
  },
  {key: 'avg_commission', question: 'What is your average commission per closing?', placeholder: '9,000', prefix: '$'},
  {key: 'database_size', question: 'About how many contacts are in your database?', placeholder: '2,500'},
  {key: 'past_clients', question: 'About how many past clients do you have?', placeholder: '120'},
];

// type: one (pick one), many (pick any), number (typed, optional). group: the progress rail label.
const Q = {
  role: {
    key: 'role',
    group: 'You',
    type: 'one',
    question: 'What do you do in real estate?',
    options: [ROLES.solo, ROLES.team, ROLES.broker, OTHER],
  },
  team_size: {
    key: 'team_size',
    group: 'You',
    type: 'one',
    question: 'How many agents are on your team?',
    options: ['2 to 5', '6 to 15', '16 to 50', 'More than 50', OTHER],
  },
  find_out: {
    key: 'find_out',
    group: 'You',
    type: 'one',
    question: 'When an agent lets a lead sit, when do you find out?',
    options: ['Right away', 'At our weekly meeting', 'At the end of the month', 'Usually never', OTHER],
  },
  agent_count: {
    key: 'agent_count',
    group: 'You',
    type: 'one',
    question: 'How many agents are in your brokerage?',
    options: ['Under 15', '16 to 50', '51 to 200', 'More than 200', OTHER],
  },
  routing: {
    key: 'routing',
    group: 'You',
    type: 'one',
    question: 'How do new leads get to agents today?',
    options: ['Round robin', 'Team leads hand them out', 'First agent to claim it', 'Agents bring their own', OTHER],
  },
  visibility: {
    key: 'visibility',
    group: 'You',
    type: 'one',
    question: "Can you see which agents follow up and which don't?",
    options: ['Yes, live', 'Only in reports', 'Not really', OTHER],
  },
  sources: {
    key: 'sources',
    group: 'Your leads',
    type: 'many',
    question: 'Where do your leads come from?',
    options: [
      'Zillow or other portals',
      'Your website',
      'Facebook or Instagram ads',
      'Open houses',
      'Sign calls',
      'Sphere and referrals',
      OTHER,
    ],
  },
  crm: {
    key: 'crm',
    group: 'Your leads',
    type: 'many',
    question: 'Where do your leads live today?',
    options: [
      'Follow Up Boss',
      'kvCORE or BoldTrail',
      'Lofty',
      'BoomTown',
      'Sierra',
      'GoHighLevel',
      'Excel',
      'My phone',
      'Notion',
      'monday.com',
      'Google Drive',
      'Email only',
      OTHER,
    ],
  },
  reply_speed: {
    key: 'reply_speed',
    group: 'Your leads',
    type: 'one',
    question: 'When a new lead comes in, how fast do they usually hear back?',
    options: ['Under 5 minutes', '5 to 30 minutes', 'A few hours', 'Next day or later', 'Honestly, not sure', OTHER],
  },
  pain: {
    key: 'pain',
    group: 'Your leads',
    type: 'one',
    question: 'Where do you lose the most business?',
    options: [...Object.keys(PAINS), OTHER],
  },
};

const NUMBERS = NUMBER_FIELDS.map((field) => ({...field, group: 'Your numbers', type: 'number'}));
const SOLO_PAIN = {...Q.pain, options: Q.pain.options.filter((o) => o !== AGENTS_PAIN)};

const PATHS = {
  solo: [Q.role, Q.sources, Q.crm, Q.reply_speed, SOLO_PAIN, ...NUMBERS],
  team: [Q.role, Q.team_size, Q.find_out, Q.sources, Q.crm, Q.reply_speed, Q.pain, ...NUMBERS],
  broker: [Q.role, Q.agent_count, Q.routing, Q.visibility, Q.sources, Q.crm, Q.reply_speed, Q.pain, ...NUMBERS],
};

// Every question any path can ask (for the Other summary).
const QUESTIONS = Object.values(Q).concat(NUMBERS);

export function questionsFor(answers) {
  return PATHS[pathFor(answers)];
}

// Progress rail: question groups in order, then email and plan.
export function stepsFor(questions) {
  const steps = [];
  questions.forEach(({group}, i) => {
    const last = steps[steps.length - 1];
    if (last?.label === group) last.to = i;
    else steps.push({label: group, from: i, to: i});
  });
  const n = questions.length;
  return [...steps, {label: 'Your email', from: n, to: n}, {label: 'Your plan', from: n + 1, to: n + 1}];
}

export function answered(question, answers) {
  const value = answers[question.key];
  if (question.type === 'many') return Array.isArray(value) && value.length > 0;
  if (question.type === 'number') return !numberError(question, answers);
  return Boolean(value);
}

// A new role is a different set of questions, so answers from the old path must not leak
// into the plan or the CRM. The typed numbers apply to every path and stay.
export function withRole(answers, role) {
  if (pathFor({role}) === pathFor(answers)) return {...answers, role};
  return {role, numbers: answers.numbers, other: answers.other?.role ? {role: answers.other.role} : undefined};
}

function parseNumber(raw) {
  return Number(String(raw).replace(/[$,\s]/g, ''));
}

// Whole, non-negative numbers only. Anything else counts as "not given".
export function num(answers, key, max) {
  const raw = answers.numbers?.[key];
  if (raw === undefined || raw === '') return null;
  const value = parseNumber(raw);
  if (!Number.isInteger(value) || value < 0) return null;
  if (max !== undefined && value > max) return null;
  return value;
}

// The message shown under a number field the visitor filled in wrong. Blank is fine: every number is optional.
export function numberError(question, answers) {
  const raw = answers.numbers?.[question.key];
  if (raw === undefined || raw === '' || num(answers, question.key, question.max) !== null) return '';
  const value = parseNumber(raw);
  if (Number.isFinite(value) && value >= 0 && question.max !== undefined && value > question.max) {
    return `Enter a number from 0 to ${question.max}, or leave it blank.`;
  }
  return 'Enter a whole number, or leave it blank.';
}

// Money leak: missed leads x their own close rate x their own commission.
// Returns null unless all four numbers came from the visitor.
export function leakFor(answers) {
  const leads = num(answers, 'leads_per_month');
  const missedOf10 = num(answers, 'missed_of_10', 10);
  const per100 = num(answers, 'deals_per_100', 100);
  const commission = num(answers, 'avg_commission');
  if ([leads, missedOf10, per100, commission].some((v) => v === null)) return null;
  const missed = (leads * missedOf10) / 10;
  const deals = (missed * per100) / 100;
  const monthly = Math.round(deals * commission);
  return {leads, missedOf10, per100, commission, missed, deals, monthly, yearly: monthly * 12};
}

function otherPicks(answers) {
  return QUESTIONS.filter(({key, type}) => {
    const value = answers[key];
    if (type === 'many') return Array.isArray(value) && value.includes(OTHER);
    return value === OTHER;
  }).map(({key}) => {
    const typed = (answers.other?.[key] || '').trim().slice(0, OTHER_MAX);
    return typed ? `${key} ("${typed}")` : key;
  });
}

export function picked(question, answers) {
  const value = answers[question.key];
  return question.type === 'many' ? Array.isArray(value) && value.includes(OTHER) : value === OTHER;
}

export function packageFor(answers) {
  const path = pathFor(answers);
  if (path === 'solo') return {id: 'solo-pro', name: 'Solo Pro', line: 'Speed-to-lead set up for one agent.'};
  const big = path === 'broker' ? answers.agent_count !== 'Under 15' : answers.team_size === 'More than 50';
  if (big) {
    return {id: 'brokerage', name: 'Brokerage', line: 'All 3 fixes, a follow-up dashboard and agent onboarding.'};
  }
  return {id: 'team', name: 'Team', line: 'All 3 fixes for your whole team.'};
}

// "Does This Sound Familiar?": short lines built only from their answers.
export function diagnosisFor(answers) {
  const path = pathFor(answers);
  const lines = [];
  const speed = answers.reply_speed;
  if (path === 'solo') lines.push("You're the whole team, so every new lead waits on you.");
  if (path === 'team') {
    lines.push('Leads stall between you and your agents.');
    const when = {
      'At our weekly meeting': 'You find out about a dropped lead at the weekly meeting.',
      'At the end of the month': 'You find out about a dropped lead at the end of the month.',
      'Usually never': 'Most of the time, you never find out a lead was dropped.',
    }[answers.find_out];
    if (when) lines.push(when);
  }
  if (path === 'broker') {
    lines.push('Leads get routed, then go quiet.');
    const see = {
      'Only in reports': 'You only see who followed up when the report comes out.',
      'Not really': "You can't really see which agents follow up.",
    }[answers.visibility];
    if (see) lines.push(see);
  }
  if (speed && speed !== 'Under 5 minutes' && speed !== OTHER) {
    lines.push(
      speed === 'Honestly, not sure'
        ? "You're not sure how fast new leads hear back."
        : `New leads usually hear back in ${speed.toLowerCase()}.`,
    );
  }
  if (answers.pain && answers.pain !== OTHER) lines.push(`${answers.pain}.`);
  return lines.slice(0, 4);
}

function rightNow(key, answers) {
  const db = num(answers, 'database_size');
  const past = num(answers, 'past_clients');
  if (key === 'speed') {
    const speed = answers.reply_speed;
    if (speed === 'Under 5 minutes')
      return 'You are already fast. This keeps it that way at 2 a.m. and on showing days.';
    if (speed === 'Honestly, not sure' || speed === OTHER)
      return 'You are not sure how fast leads hear back. This makes it under 5 minutes, every time.';
    return `You said new leads usually hear back in ${speed?.toLowerCase()}.`;
  }
  if (key === 'reactivation') {
    return db !== null
      ? `You have about ${fmt(db)} contacts in your database. Each one already raised a hand once.`
      : 'Every old lead already raised a hand once. Most just stopped hearing from you.';
  }
  return past !== null
    ? `You have about ${fmt(past)} past clients. They already trust you.`
    : 'Past clients already trust you. They just need a reason to think of you.';
}

// "Why this is first": names the answers that put the first fix on top. Only their own answers.
export function whyFirst(answers) {
  const first = PAINS[answers.pain] ? answers.pain : null;
  if (!first) return '';
  const said = [`"${first[0].toLowerCase()}${first.slice(1)}"`];
  const db = num(answers, 'database_size');
  const speed = answers.reply_speed;
  const key = PAINS[first];
  if (key === 'reactivation' && db !== null) said.push(`you have about ${fmt(db)} contacts`);
  if (key === 'speed' && speed && !['Under 5 minutes', 'Honestly, not sure', OTHER].includes(speed)) {
    said.push(`leads usually hear back in ${speed.toLowerCase()}`);
  }
  if (key === 'speed' && answers.find_out && !['Right away', OTHER].includes(answers.find_out)) {
    said.push(`you find out about dropped leads ${answers.find_out.toLowerCase()}`);
  }
  if (key === 'referral' && num(answers, 'past_clients') !== null) {
    said.push(`you have about ${fmt(num(answers, 'past_clients'))} past clients`);
  }
  return `We put this first because you said ${said.join(' and ')}.`;
}

// The second door for visitors not ready to book. Swap for the Agentify starter kit when it exists.
export const NOT_READY = {
  title: 'Not Ready for a Call?',
  line: "We're building this on our own business first. Follow along and steal what works.",
  label: 'Watch us build it on Instagram',
  href: 'https://www.instagram.com/irisdtsui/',
};

export function offersFor(answers) {
  const first = PAINS[answers.pain] ?? 'speed';
  const order = [first, ...['speed', 'reactivation', 'referral'].filter((k) => k !== first)];
  const path = pathFor(answers);
  const team = path !== 'solo';
  return order.map((key) => ({
    ...OFFERS[key],
    ...(key === 'speed' && path === 'broker' ? OFFERS.speedBroker : {}),
    key,
    team: key !== 'speed' || !team ? '' : path === 'broker' ? OFFERS.speedBroker.team : OFFERS.speed.team,
    right_now: rightNow(key, answers),
  }));
}

export function fmt(value) {
  return Math.round(value).toLocaleString('en-US');
}

export function money(value) {
  return `$${fmt(value)}`;
}

const RELAY = '/api/automationbuddy-lead';

// Path answers ride inside the summary, which the relay already accepts.
function pathNotes(answers) {
  const path = pathFor(answers);
  if (path === 'team') return `Team lead path. Finds out about dropped leads: ${answers.find_out || 'not said'}`;
  if (path === 'broker') {
    return `Broker path. Agents: ${answers.agent_count || 'not said'}. Routing: ${answers.routing || 'not said'}. Sees follow-up: ${answers.visibility || 'not said'}`;
  }
  return 'Solo path';
}

// Only fields the relay allowlist already accepts. A new field needs a relay change first.
export async function sendPlan({email, consent, website, mapId, answers}) {
  const offers = offersFor(answers);
  const leak = leakFor(answers);
  const pkg = packageFor(answers);
  const numbers = NUMBER_FIELDS.map(({key, max}) => [key, num(answers, key, max)])
    .filter(([, v]) => v !== null)
    .map(([k, v]) => `${k} ${v}`)
    .join(', ');
  try {
    const response = await fetch(RELAY, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        event: 'email',
        page: 'agentify',
        email: email.trim(),
        consent,
        website,
        map_id: mapId,
        attribution: readAttribution(),
        route: 'call',
        business_type: 'Real estate',
        sub_type: answers.role,
        team_size: pathFor(answers) === 'broker' ? answers.agent_count : answers.team_size,
        lead_volume: num(answers, 'leads_per_month') === null ? '' : `${num(answers, 'leads_per_month')} a month`,
        leads_per_month: num(answers, 'leads_per_month'),
        tools: `CRM: ${(answers.crm || []).join(', ')}. Sources: ${(answers.sources || []).join(', ')}`,
        top_pains: [answers.pain],
        top_3_ideas: offers.map(({id, title, right_now}) => ({id, title, right_now})),
        estimate_1: leak ? leak.monthly : null,
        estimate_total: leak ? leak.yearly : null,
        summary: [
          otherPicks(answers).length ? `ASK ABOUT OTHER: ${otherPicks(answers).join(', ')}` : '',
          pathNotes(answers),
          `Package fit: ${pkg.name}. Reply speed: ${answers.reply_speed}. Numbers: ${numbers || 'none given'}`,
        ]
          .filter(Boolean)
          .join('. '),
      }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
