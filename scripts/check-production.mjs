import assert from 'node:assert/strict';
const base = 'https://civicraise-mvp.vercel.app';
async function request(path, expected, options = {}) {
  const response = await fetch(base + path, { ...options, redirect: 'manual', signal: AbortSignal.timeout(15000) });
  assert.equal(response.status, expected, path);
  return response;
}
const health = await request('/api/health', 200);
const data = await health.json();
assert.equal(data.ok, true);
assert.equal(data.database, 'connected');
assert.equal(data.environment, 'test-money-only');
assert.match(health.headers.get('cache-control') || '', /no-store/);
for (const path of ['/auth', '/auth/demo-notice']) {
  const response = await request(path, 200);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
}
for (const path of ['/dashboard', '/admin', '/advocate/dashboard']) {
  const response = await request(path, 303);
  const target = new URL(response.headers.get('location'), base);
  assert.equal(target.origin, base);
  assert.equal(target.pathname, '/auth');
  assert.match(response.headers.get('cache-control') || '', /no-store/);
}
// Unauthenticated GET must be rejected before the demo job can execute.
await request('/api/cron/demo-personas', 401);
console.log('Production health, test-money flag, security headers, registration privacy notice, protected pages and cron authentication passed. No accounts or data modified.');
