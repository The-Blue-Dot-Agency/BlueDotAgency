// Quiz answers -> the 4 GHL contact custom fields the "Fit score (fixed rules)"
// workflow reads. The lead relay (api/automationbuddy-lead.js) writes them by ID.
// Options are the dropdown values in GHL (read 2026-12-20). If someone renames an
// option in GHL, change it here too, or that field is left blank.
import {QUESTIONS} from './automationbuddy.js';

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
