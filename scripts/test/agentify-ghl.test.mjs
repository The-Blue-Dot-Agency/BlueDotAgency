// /agentify (real estate) answers -> the 4 GHL fields the Fit score reads.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
  GHL_FIELD_IDS,
  GHL_OPTIONS,
  agentifyGhlCustomFields,
  agentifyGhlFields,
} from '../../src/lib/automationbuddy-ghl.js';
import {questionsFor} from '../../src/lib/automationbuddy-realestate.js';

const options = (role, key) => questionsFor({role}).find((q) => q.key === key).options;

test('every team and agent count answer maps to a GHL option or is left out', () => {
  for (const [role, key] of [
    ['Team lead', 'team_size'],
    ['Other', 'team_size'],
    ['Broker or owner', 'agent_count'],
  ]) {
    for (const answer of options(role, key)) {
      const {team_size} = agentifyGhlFields({role, team_size: answer, leads_per_month: null});
      if (role === 'Broker or owner' && answer === 'Other') assert.equal(team_size, undefined);
      else assert.ok(GHL_OPTIONS.team_size.includes(team_size), `${role} ${answer} -> ${team_size}`);
    }
  }
});

test('approved team size mapping', () => {
  const team = (role, size) => agentifyGhlFields({role, team_size: size}).team_size;
  assert.equal(team('Solo agent', undefined), 'Just me');
  assert.equal(team('Team lead', '2 to 5'), '2 to 5');
  assert.equal(team('Team lead', '6 to 15'), '6 to 20');
  assert.equal(team('Team lead', '16 to 50'), 'More than 20');
  assert.equal(team('Team lead', 'More than 50'), 'More than 20');
  assert.equal(team('Team lead', 'Other'), '2 to 5');
  assert.equal(team('Broker or owner', 'Under 15'), '6 to 20');
  assert.equal(team('Broker or owner', '16 to 50'), 'More than 20');
  assert.equal(team('Broker or owner', '51 to 200'), 'More than 20');
  assert.equal(team('Broker or owner', 'More than 200'), 'More than 20');
  assert.equal(team('Team lead', 'toString'), undefined);
});

test('leads a month -> jobs per week and lead volume, as leads a week', () => {
  const vol = (n) => {
    const f = agentifyGhlFields({role: 'Team lead', team_size: '2 to 5', leads_per_month: n});
    return [f.jobs_per_week, f.lead_volume];
  };
  assert.deepEqual(vol(0), ['Under 10', "I'm new"]);
  assert.deepEqual(vol(40), ['Under 10', 'Up to 2,000']); // 9.2 a week
  assert.deepEqual(vol(44), ['10 to 50', 'Up to 2,000']); // 10.2 a week
  assert.deepEqual(vol(216), ['10 to 50', 'Up to 2,000']); // 49.8 a week
  assert.deepEqual(vol(220), ['50 to 200', 'Up to 2,000']);
  assert.deepEqual(vol(1000), ['More than 200', 'Up to 2,000']);
  assert.deepEqual(vol(9000), ['More than 200', 'More than 2,000']);
});

test('blank or bad numbers leave both volume fields out', () => {
  for (const n of [null, undefined, -1, Number.NaN, '40']) {
    assert.deepEqual(agentifyGhlFields({role: 'Team lead', team_size: '2 to 5', leads_per_month: n}), {
      business_type: 'Real estate',
      team_size: '2 to 5',
    });
  }
});

test('custom fields use the GHL field ids', () => {
  assert.deepEqual(agentifyGhlCustomFields({role: 'Solo agent', leads_per_month: 40}), [
    {id: GHL_FIELD_IDS.business_type, fieldValue: 'Real estate'},
    {id: GHL_FIELD_IDS.team_size, fieldValue: 'Just me'},
    {id: GHL_FIELD_IDS.jobs_per_week, fieldValue: 'Under 10'},
    {id: GHL_FIELD_IDS.lead_volume, fieldValue: 'Up to 2,000'},
  ]);
});
