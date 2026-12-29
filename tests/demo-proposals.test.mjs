import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { demoProposalCandidate } from '../lib/demo-proposals.mjs';

const bills = [
  { bill_code: 'H.R. 42', title: 'Example Act', issue_areas: ['Health care'], source_url: 'https://www.congress.gov/bill/example' },
  { bill_code: 'S. 1', title: 'Another Act', issue_areas: ['Education'], source_url: 'javascript:alert(1)' },
];
const input = { index: 0, dayIndex: 3, bills, interests: ['Health care'], existing: false };

test('creates a labeled issue-matched proposal for the normal review queue', () => {
  const proposal = demoProposalCandidate(input);
  assert.equal(proposal.bill, 'H.R. 42');
  assert.match(proposal.title, /^DEMO — Support/);
  assert.match(proposal.objective, /simulated activity/);
  assert.deepEqual(proposal.issue_areas, ['Health care']);
  assert.equal(proposal.proposed_goal_cents, 500000);
});

test('caps proposals and skips invalid profiles, wrong days, and unrelated bills', () => {
  assert.equal(demoProposalCandidate({ ...input, existing: true }), null);
  assert.equal(demoProposalCandidate({ ...input, index: 9, dayIndex: 3 }), null);
  assert.equal(demoProposalCandidate({ ...input, index: 10 }), null);
  assert.equal(demoProposalCandidate({ ...input, dayIndex: 4 }), null);
  assert.equal(demoProposalCandidate({ ...input, interests: ['Housing'] }), null);
});

test('produces an opposing proposal and strips unsafe source URLs', () => {
  const proposal = demoProposalCandidate({ ...input, index: 1, dayIndex: 4, interests: ['Education'] });
  assert.equal(proposal.stance, 'OPPOSE');
  assert.equal(proposal.source_url, null);
});
