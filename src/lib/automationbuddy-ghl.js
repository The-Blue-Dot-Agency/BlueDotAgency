// Quiz answers -> the 4 GHL contact custom fields the "Fit score (fixed rules)"
// workflow reads. The lead relay (api/automationbuddy-lead.js) writes them by ID.
// Options are the dropdown values in GHL (read 2026-12-20). If someone renames an
// option in GHL, change it here too, or that field is left blank.
import {QUESTIONS} from './automationbuddy.js';
import {OTHER, ROLES} from './automationbuddy-realestate.js';

// Field key -> GHL custom field ID (contact.<key>).
export const GHL_FIELD_IDS = {
  business_type: 'e0B6zhVTGjXqm74b6dA8',
  team_size: 'dZLpRNRRRuvEYXrA6yFA',
  jobs_per_week: 'eeljsN80OYHaJzdDSrXP',
  lead_volume: 'fRSa7DsEyUg1Ci7140t9',
};

// Field key -> the exact option values GHL accepts.
export const GHL_OPTIONS = {
  business_type: [
    'Home services',
    'Clinic or med spa',
    'Coach or consultant',
    'Real estate',
    'Gym or studio',
    'Something else',
  ],
  team_size: ['Just me', '2 to 5', '6 to 20', 'More than 20'],
  jobs_per_week: ['Under 10', '10 to 50', '50 to 200', 'More than 200'],
  lead_volume: ["I'm new", 'Up to 2,000', 'More than 2,000'],
};

// Quiz answer -> GHL option, per question. Only lead volume is worded differently.
const options = (key) => QUESTIONS.find((q) => q.key === key).options;
const same = (key) => Object.fromEntries(options(key).map((o) => [o, o]));

export const QUIZ_TO_GHL = {
  business_type: {from: 'niche', map: same('niche')},
  team_size: {from: 'team_size', map: same('team_size')},
  jobs_per_week: {from: 'jobs_per_week', map: same('jobs_per_week')},
  lead_volume: {
    from: 'lead_volume',
    map: {
      "I'm new, just getting started": "I'm new",
      'Up to 2,000 a week': 'Up to 2,000',
      'More than 2,000 a week': 'More than 2,000',
    },
  },
};

// The GHL values for a finished quiz. Unknown answers are left out, not guessed, so
// /agentify answers that don't fit these options (team sizes, monthly leads) are skipped.
export function ghlFields(answers) {
  const fields = {};
  for (const [key, {from, map}] of Object.entries(QUIZ_TO_GHL)) {
    const value = Object.hasOwn(map, answers[from]) ? map[answers[from]] : undefined;
    if (value !== undefined && GHL_OPTIONS[key].includes(value)) fields[key] = value;
  }
  return fields;
}

// The upsert's customFields array.
export function ghlCustomFields(answers) {
  return Object.entries(ghlFields(answers)).map(([key, value]) => ({id: GHL_FIELD_IDS[key], fieldValue: value}));
}

// /agentify (real estate) answers -> the same 4 GHL fields, so the GHL Fit score grades
// them with its existing rules. Mapping approved by the owner 2026-12-27:
// - Team size from role and agent count. Solo agent -> Just me. Team "Other" -> 2 to 5.
// - Jobs per week and lead volume from new leads a month, as leads a week.
// - Blank or unknown answers are left out (GHL then gives its default grade, C).
export const WEEKS_PER_MONTH = 52 / 12;
const AGENTIFY_TEAM = {
  '2 to 5': '2 to 5',
  '6 to 15': '6 to 20',
  'Under 15': '6 to 20', // broker
  '16 to 50': 'More than 20',
  'More than 50': 'More than 20',
  '51 to 200': 'More than 20', // broker
  'More than 200': 'More than 20', // broker
};

function agentifyTeam(role, size) {
  if (role === ROLES.solo) return 'Just me';
  if (typeof size === 'string' && Object.hasOwn(AGENTIFY_TEAM, size)) return AGENTIFY_TEAM[size];
  if (role !== ROLES.broker && size === OTHER) return '2 to 5';
  return undefined;
}

function agentifyVolume(leadsPerMonth) {
  if (typeof leadsPerMonth !== 'number' || !Number.isFinite(leadsPerMonth) || leadsPerMonth < 0) return {};
  const perWeek = leadsPerMonth / WEEKS_PER_MONTH;
  let jobs = 'More than 200';
  if (perWeek < 10) jobs = 'Under 10';
  else if (perWeek <= 50) jobs = '10 to 50';
  else if (perWeek <= 200) jobs = '50 to 200';
  let volume = 'Up to 2,000';
  if (leadsPerMonth === 0) volume = "I'm new";
  else if (perWeek > 2000) volume = 'More than 2,000';
  return {jobs_per_week: jobs, lead_volume: volume};
}

// role: one of ROLES or Other. team_size: the team or agent
// count answer. leads_per_month: a number or null.
export function agentifyGhlFields({role, team_size, leads_per_month}) {
  const fields = {business_type: 'Real estate'};
  const team = agentifyTeam(role, team_size);
  if (team) fields.team_size = team;
  Object.assign(fields, agentifyVolume(leads_per_month));
  return fields;
}

export function agentifyGhlCustomFields(answers) {
  return Object.entries(agentifyGhlFields(answers)).map(([key, value]) => ({
    id: GHL_FIELD_IDS[key],
    fieldValue: value,
  }));
}
