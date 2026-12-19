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
