// Checks that every Automation Buddy answer maps to an exact option of the GHL custom fields.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {NICHES, QUESTIONS} from '../../src/lib/automationbuddy.js';
import {
  GHL_FIELD_IDS,
  GHL_OPTIONS,
  QUIZ_TO_GHL,
  ghlCustomFields,
  ghlFields,
} from '../../src/lib/automationbuddy-ghl.js';

test('every quiz option maps to an exact GHL option', () => {
  for (const [field, {from, map}] of Object.entries(QUIZ_TO_GHL)) {
    const quiz = QUESTIONS.find((q) => q.key === from).options;
    for (const answer of quiz) {
      assert.ok(Object.hasOwn(map, answer), `${from}: "${answer}" has no mapping`);
      assert.ok(GHL_OPTIONS[field].includes(map[answer]), `${field}: "${map[answer]}" is not a GHL option`);
    }
  }
});

test('every GHL option is reachable from the quiz', () => {
  for (const [field, {map}] of Object.entries(QUIZ_TO_GHL)) {
    assert.deepEqual(new Set(Object.values(map)), new Set(GHL_OPTIONS[field]), field);
  }
});

test('a finished quiz fills all 4 required fields', () => {
  const answers = {
    niche: 'Home services',
    sub_type: 'Plumbing',
    lead_volume: 'Up to 2,000 a week',
    jobs_per_week: '10 to 50',
    team_size: '2 to 5',
  };
  assert.deepEqual(ghlFields(answers), {
    business_type: 'Home services',
    team_size: '2 to 5',
    jobs_per_week: '10 to 50',
    lead_volume: 'Up to 2,000',
  });
  assert.deepEqual(ghlCustomFields(answers), [
    {id: GHL_FIELD_IDS.business_type, fieldValue: 'Home services'},
    {id: GHL_FIELD_IDS.team_size, fieldValue: '2 to 5'},
    {id: GHL_FIELD_IDS.jobs_per_week, fieldValue: '10 to 50'},
    {id: GHL_FIELD_IDS.lead_volume, fieldValue: 'Up to 2,000'},
  ]);
});

test('unknown answers are left out, never guessed', () => {
  assert.deepEqual(ghlFields({niche: 'Bakery', team_size: '6 to 15', lead_volume: '<script>'}), {});
  assert.deepEqual(ghlFields({niche: 'toString'}), {});
});

test('the quiz business types are exactly the GHL options', () => {
  assert.deepEqual(Object.keys(NICHES), GHL_OPTIONS.business_type);
});
