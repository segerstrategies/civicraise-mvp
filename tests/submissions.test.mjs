import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cents, pledgeCents, beforeDeadline } from '../lib/submissions.mjs';

test('exact cents at the bid budget and decimal inputs', () => {
  assert.equal(cents(0.07), 7);
  assert.equal(cents('19.90'), 1990);
  assert.equal(cents('.01'), 1);
  assert.equal(cents('1.1'), 110);
});

test('invalid inputs cannot become pledges or bids through coercion or rounding', () => {
  for (const input of [true, false, [], [12], {}, null, undefined, Infinity, NaN, '', 'custom', '0', '-1', '1e3', '0x10', '1.009', 0.999, Number.MAX_SAFE_INTEGER])
    assert.equal(cents(input), null);
});

test('pledge boundaries are inclusive', () => {
  assert.equal(pledgeCents('.98'), null);
  assert.equal(pledgeCents('.99'), 99);
  assert.equal(pledgeCents('10000.00'), 1000000);
  assert.equal(pledgeCents('10000.01'), null);
});

test('bid window closes at the exact instant across time zones', () => {
  const deadline = '2027-01-01T00:00:00-05:00';
  const now = Date.parse('2027-01-01T05:00:00Z');
  assert.equal(beforeDeadline(deadline, now - 1), true);
  assert.equal(beforeDeadline(deadline, now), false);
  assert.equal(beforeDeadline(deadline, now + 1), false);
  assert.equal(beforeDeadline(null, now), true);
  assert.equal(beforeDeadline('invalid', now), false);
});
