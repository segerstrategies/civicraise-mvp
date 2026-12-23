import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { deadlineLabel } from '../lib/deadlines.mjs';

const now = Date.parse('2026-12-23T15:00:00Z');
const date = (hours) => new Date(now + hours * 60 * 60 * 1000).toISOString();

test('distinguishes missing and invalid deadlines', () => {
  assert.equal(deadlineLabel(null, now), 'No deadline announced');
  assert.equal(deadlineLabel('not a date', now), 'Deadline unavailable');
});

test('marks a recently expired deadline and the exact deadline as passed', () => {
  assert.equal(deadlineLabel(date(-0.01), now), 'Deadline passed');
  assert.equal(deadlineLabel(date(0), now), 'Deadline passed');
});

test('labels approaching deadlines without implying a calendar date', () => {
  assert.equal(deadlineLabel(date(0.01), now), 'Due within 24 hours');
  assert.equal(deadlineLabel(date(24), now), 'Due within 24 hours');
  assert.equal(deadlineLabel(date(24.01), now), '2 days left');
  assert.equal(deadlineLabel(date(48), now), '2 days left');
});
