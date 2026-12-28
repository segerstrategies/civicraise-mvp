import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function load(fetchMock) {
  const code = ts.transpileModule(fs.readFileSync('lib/congress.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, URL, AbortSignal, fetch: fetchMock });
  return exports;
}

test('maps only valid official bill URLs', () => {
  const { congressBillPath } = load();
  assert.equal(congressBillPath('https://www.congress.gov/bill/119th-congress/house-bill/4400/titles'), '119/hr/4400');
  assert.equal(congressBillPath('https://congress.gov/bill/119th-congress/senate-bill/231/text'), '119/s/231');
  assert.equal(congressBillPath('https://congress.gov.evil.example/bill/119th-congress/house-bill/4400'), null);
  assert.equal(congressBillPath('not a URL'), null);
});

test('refreshes official action without exposing the key in the URL', async () => {
  let request;
  const { refreshBillActions } = load(async (url, options) => {
    request = { url, options };
    return { ok: true, json: async () => ({ bill: { title: 'Official title', latestAction: { actionDate: '2026-05-01', text: 'Referred to committee.' } } }) };
  });
  const [result] = await refreshBillActions([{ source_url: 'https://www.congress.gov/bill/119th-congress/house-bill/4400', latest_action: 'Old action' }], 'private-test-key');
  assert.equal(request.url, 'https://api.congress.gov/v3/bill/119/hr/4400?format=json');
  assert.equal(request.options.headers['X-Api-Key'], 'private-test-key');
  assert.equal(result.latest_action, '2026-05-01: Referred to committee.');
  assert.equal(result.title, 'Official title');
  assert.equal(result.congress_live, true);
});

test('preserves curated data on missing credentials, malformed responses, or outages', async () => {
  const bill = { source_url: 'https://congress.gov/bill/119th-congress/house-bill/4400', latest_action: 'Curated action' };
  const { refreshBillActions } = load(async () => { throw new Error('offline'); });
  for (const key of [undefined, 'key']) {
    const [result] = await refreshBillActions([bill], key);
    assert.equal(result.latest_action, 'Curated action');
    assert.equal(result.congress_live, false);
  }
  const bad = load(async () => ({ ok: true, json: async () => ({ bill: {} }) }));
  const [result] = await bad.refreshBillActions([bill], 'key');
  assert.equal(result.congress_live, false);
});


test('committee discovery uses explicit latest committee actions and excludes advanced or ambiguous actions', () => {
  const { committeeStage } = load();
  assert.equal(committeeStage('Referred to the House Committee on Agriculture.'), 'Referred');
  assert.equal(committeeStage('Read twice and referred to the Committee on Finance.'), 'Referred');
  assert.equal(committeeStage('Referred to the Subcommittee on Health.'), 'Referred');
  assert.equal(committeeStage('Committee on Finance. Ordered to be reported with an amendment.'), 'Ordered reported');
  assert.equal(committeeStage('Committee on Agriculture. Hearings held.'), 'Hearing held');
  assert.equal(committeeStage('Committee Consideration and Mark-up Session Held.'), 'Markup held');
  assert.equal(committeeStage('Referred to the House Committee on Agriculture; subsequently discharged.'), null);
  assert.equal(committeeStage('Reported to House by House Committee on Agriculture.'), null);
  assert.equal(committeeStage('Passed House by voice vote.'), null);
  assert.equal(committeeStage('Sponsor introductory remarks.'), null);
});

test('current congress transitions at noon Eastern on January 3', () => {
  const { currentCongress, parseCommitteePage } = load();
  assert.equal(currentCongress(new Date('2027-01-03T16:59:59Z')), 119);
  assert.equal(currentCongress(new Date('2027-01-03T17:00:00Z')), 120);
  assert.equal(currentCongress(new Date('2026-12-28T12:00:00Z')), 119);
  assert.equal(parseCommitteePage('2'), 2);
  for (const value of ['-1', '0', '1001', '1e3', ['2'], undefined]) assert.equal(parseCommitteePage(value), 1);
});

test('committee source page deduplicates, rejects prior congress and invalid dates, keeps old referrals, and uses fixed authenticated API URL', async () => {
  const referral = { congress: 119, type: 'HR', number: '4400', title: 'A valid bill', latestAction: { actionDate: '2025-07-15', text: 'Referred to the House Committee on Agriculture.' } };
  const reported = { congress: 119, type: 'S', number: '231', title: 'Ordered reported', latestAction: { actionDate: '2026-12-01', text: 'Committee on Agriculture. Ordered to be reported.' } };
  let request;
  const { fetchCommitteePage } = load(async (url, options) => {
    request = { url, options };
    return { ok: true, json: async () => ({ bills: [
      referral, referral, { ...referral, congress: 118 },
      { ...referral, number: '4401', latestAction: { actionDate: '2025-02-30', text: referral.latestAction.text } },
      { ...referral, number: '4402', latestAction: { actionDate: '2027-01-03', text: referral.latestAction.text } },
      { ...referral, number: '4403', latestAction: { actionDate: '2026-01-01', text: 'Passed House.' } },
      reported,
    ], pagination: { next: 'https://api.congress.gov/v3/bill/119?offset=200' } }) };
  });
  const result = await fetchCommitteePage('private-test-key', '2', new Date('2026-12-28T12:00:00Z'));
  assert.equal(request.url, 'https://api.congress.gov/v3/bill/119?format=json&limit=100&offset=100');
  assert.equal(request.options.headers['X-Api-Key'], 'private-test-key');
  assert.equal(result.unavailable, false);
  assert.equal(result.scanned, 7);
  assert.equal(result.matches.length, 2);
  assert.equal(result.matches[0].code, 'H.R. 4400');
  assert.equal(result.matches[0].daysSinceReferral, 531);
  assert.equal(result.matches[0].source, 'https://www.congress.gov/bill/119th-congress/house-bill/4400/actions');
  assert.equal(result.matches[1].daysSinceReferral, null);
  assert.equal(result.hasNext, true);
});

test('missing credentials and source failures are not reported as no pending bills', async () => {
  const { fetchCommitteePage } = load(async () => { throw new Error('unavailable'); });
  for (const [key, reason] of [[undefined, 'missing-key'], ['key', 'upstream']]) {
    const result = await fetchCommitteePage(key, '1');
    assert.equal(result.unavailable, true);
    assert.equal(result.reason, reason);
    assert.equal(result.matches.length, 0);
  }
});
