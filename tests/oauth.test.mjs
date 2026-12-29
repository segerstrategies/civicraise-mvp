import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enabledSocialProviders, fetchEnabledSocialProviders, safeNextPath, callbackUrl, socialCallbackUrl, socialHandoffCookie, socialHandoffNext, socialLoginAllowed, callbackDestination, authErrorMessage } from '../lib/oauth.ts';

const origin = 'https://civicraise.example';
test('offers only explicitly enabled Google and LinkedIn OIDC', () => {
  assert.deepEqual(enabledSocialProviders({external:{google:true,linkedin_oidc:true,linkedin:true,github:true}}), ['google','linkedin_oidc']);
  assert.deepEqual(enabledSocialProviders({external:{google:false,linkedin:true}}), []);
  assert.deepEqual(enabledSocialProviders({external:{google:'true',linkedin_oidc:1}}), []);
  assert.deepEqual(enabledSocialProviders(null), []);
});

test('public provider settings read fails closed and keeps provider secrets out of requests', async () => {
  const original = globalThis.fetch;
  let request;
  try {
    globalThis.fetch = async (url,options) => {
      request = {url,options};
      return {ok:true,json:async()=>({external:{google:true,linkedin_oidc:false}})};
    };
    assert.deepEqual(await fetchEnabledSocialProviders('https://demo.supabase.co','public-fixture-key'), ['google']);
    assert.equal(request.url,'https://demo.supabase.co/auth/v1/settings');
    assert.equal(request.options.headers.apikey,'public-fixture-key');
    assert.equal(request.options.credentials,'omit');
    assert.equal(request.options.headers.Authorization,undefined);
    assert.deepEqual(await fetchEnabledSocialProviders(undefined,'fixture'), []);
    globalThis.fetch = async () => ({ok:false});
    assert.deepEqual(await fetchEnabledSocialProviders('https://demo.supabase.co','fixture'), []);
    globalThis.fetch = async () => {throw Error('offline')};
    assert.deepEqual(await fetchEnabledSocialProviders('https://demo.supabase.co','fixture'), []);
  } finally {globalThis.fetch = original;}
});

test('safe callback paths reject external, malformed and protected auth/API destinations', () => {
  assert.equal(safeNextPath('/campaigns?topic=health#list',origin),'/campaigns?topic=health#list');
  for (const path of [null,'https://evil.example','//evil.example','/\\evil.example','/%2fevil.example','/%5cfoo','/auth/callback','/%61uth/callback','/api','/api/private','/api%2Fprivate','/foo/../auth/callback','/%','/\n/evil.example']) {
    assert.equal(safeNextPath(path,origin),null,String(path));
  }
  const redirect = new URL(callbackUrl(origin,'/campaigns?topic=health','oauth'));
  assert.equal(redirect.origin,origin);
  assert.equal(redirect.pathname,'/auth/callback');
  assert.equal(redirect.searchParams.get('flow'),'oauth');
  assert.equal(redirect.searchParams.get('next'),'/campaigns?topic=health');
  assert.equal(new URL(callbackUrl(origin,'//evil.example','oauth')).searchParams.has('next'),false);
  assert.equal(new URL(callbackUrl(origin,'/dashboard','recovery')).searchParams.has('next'),false);
});

test('social auth requires explicit demo acknowledgement and enabled provider', () => {
  assert.equal(socialLoginAllowed('google',['google'],true),true);
  assert.equal(socialLoginAllowed('linkedin_oidc',['google'],true),false);
  assert.equal(socialLoginAllowed('google',['google'],false),false);
});

test('OAuth registration goes to onboarding before any deep link; returning accounts keep safe next', () => {
  assert.equal(callbackDestination('oauth','/campaigns',false),'/onboarding');
  assert.equal(callbackDestination('oauth','/campaigns',true),'/campaigns');
  assert.equal(callbackDestination('oauth',null,true),'/dashboard');
  assert.equal(callbackDestination(null,null,false),'/onboarding');
  assert.equal(callbackDestination('recovery','/dashboard',true),'/auth/reset');
  assert.match(authErrorMessage('oauth_denied'),/canceled/);
  assert.equal(authErrorMessage('untrusted provider description'), '');
});

test('social callback has a precise allowlist path and a short-lived safe next cookie', () => {
  assert.equal(socialCallbackUrl(origin), origin+'/auth/callback/oauth');
  const cookie=socialHandoffCookie(origin,'/campaigns?topic=health');
  assert.match(cookie,/Path=\/auth\/callback\/oauth/);
  assert.match(cookie,/Max-Age=900/);
  assert.match(cookie,/SameSite=Lax/);
  assert.match(cookie,/Secure/);
  assert.equal(socialHandoffNext(cookie.split(';')[0],origin),'/campaigns?topic=health');
  assert.equal(socialHandoffNext('civicraise_oauth_next='+encodeURIComponent('//evil.example'),origin),null);
  assert.equal(socialHandoffNext('civicraise_oauth_next=%',origin),null);
  assert.equal(socialHandoffNext(null,origin),null);
  assert(!socialHandoffCookie('http://127.0.0.1:3000','/dashboard').includes('Secure'));
});
