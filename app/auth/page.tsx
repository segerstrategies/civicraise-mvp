'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ShieldCheck, Eye, EyeOff, Layers3, CheckCircle2 } from 'lucide-react';
import './login.css';
import { createClient } from '@/lib/supabase-browser';
import { authErrorMessage, callbackUrl, fetchEnabledSocialProviders, safeNextPath, socialCallbackUrl, persistSocialHandoff, socialLoginAllowed, socialProviders, type SocialProvider } from '@/lib/oauth';

function getSafeNextPath() {
  return safeNextPath(new URLSearchParams(window.location.search).get('next'), window.location.origin);
}

export default function Auth() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [message, setMessage] = useState('');
  const [recovery, setRecovery] = useState<'reset' | 'resend' | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [enabledProviders, setEnabledProviders] = useState<SocialProvider[]>([]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 5000);
    async function load() {
      // OAuth is offered only when the hosted Auth instance reports it enabled.
      const error = new URLSearchParams(window.location.search).get('error');
      await Promise.resolve();
      if (active && error) setMessage(authErrorMessage(error));
      const providers = await fetchEnabledSocialProviders(
        process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, controller.signal,
      );
      if (active) setEnabledProviders(providers);
    }
    void load().finally(() => window.clearTimeout(timeout));
    return () => { active = false; controller.abort(); window.clearTimeout(timeout); };
  }, []);

  async function startSocial(provider: SocialProvider) {
    if (isSubmitting || recovery || !socialLoginAllowed(provider, enabledProviders, acknowledged)) return;
    setMessage('');
    setIsSubmitting(true);
    try {
      const supabase = createClient();
      if (!supabase) { setMessage('CivicRaise is not connected to its account service. Try again later.'); setIsSubmitting(false); return; }
      persistSocialHandoff(getSafeNextPath());
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: socialCallbackUrl(window.location.origin) },
      });
      if (error) {
        setMessage('Social sign-in is unavailable. Please try again or sign in with email.');
        setIsSubmitting(false);
      }
      // The Supabase browser client navigates to the provider with PKCE.
    } catch {
      setMessage('Unable to start social sign-in. Try again or sign in with email.');
      setIsSubmitting(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    if (mode === 'signup' && !recovery && !acknowledged) { setMessage('Please acknowledge the demo and data-use notice before registering.'); return; }

    setMessage('');
    setIsSubmitting(true);

    try {
      const supabase = createClient();
      if (!supabase) {
        setMessage('Supabase is not configured. Add the NEXT_PUBLIC variables.');
        return;
      }

      const nextPath = getSafeNextPath();
      const registrationCallback = callbackUrl(location.origin, nextPath);

      if (recovery) {
        const redirect = new URL('/auth/callback', location.origin);
        if (recovery === 'reset') redirect.searchParams.set('flow', 'recovery');
        const result = recovery === 'reset'
          ? await supabase.auth.resetPasswordForEmail(email, { redirectTo: redirect.toString() })
          : await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: registrationCallback } });
        if (result.error?.status === 429) setMessage('Too many requests. Please wait before trying again.');
        else setMessage(recovery === 'reset' ? 'If an account exists, check your inbox for password reset instructions.' : 'If your account needs confirmation, check your inbox for a confirmation email.');
        return;
      }

      const result = mode === 'signin'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: registrationCallback,
          },
        });

      if (result.error) {
        setMessage(result.error.message);
        return;
      }

      if (mode === 'signin') {
        if (!result.data.user?.email_confirmed_at || result.data.user.is_anonymous) {
          await supabase.auth.signOut();
          setMessage('Confirm your email address before signing in.');
          return;
        }
        if (nextPath) {
          location.href = nextPath;
          return;
        }

        const userId = result.data.user?.id;
        if (!userId) {
          setMessage('Sign-in succeeded, but CivicRaise could not load your account. Try again.');
          return;
        }

        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('onboarding_completed_at')
          .eq('id', userId)
          .maybeSingle();

        if (profileError) {
          setMessage(profileError.message);
          return;
        }

        location.href = profile?.onboarding_completed_at ? '/dashboard' : '/onboarding';
        return;
      }

      if (result.data.session && result.data.user?.email_confirmed_at && !result.data.user.is_anonymous) {
        location.href = nextPath || '/onboarding';
        return;
      }

      setMessage('Account created. Check your email to confirm your account, then you can finish onboarding.');
    } catch {
      setMessage('Unable to reach CivicRaise. Check your connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  function toggleMode() {
    setMode((current) => current === 'signin' ? 'signup' : 'signin');
    setRecovery(null);
    setMessage('');
  }

  const signingIn = mode === 'signin';

  return (
    <div className="login-shell">
      <aside className="login-brand-panel">
        <div className="login-wordmark"><span className="login-logo-mark"><Layers3 size={22} aria-hidden="true"/></span>CivicRaise</div>
        <div>
          <h1>Congress, made easier to follow.</h1>
          <p>Browse bills, read the facts and save your position privately.</p>
          <ul className="login-benefits"><li><CheckCircle2 size={20} aria-hidden="true"/> A feed based on issues you choose</li><li><CheckCircle2 size={20} aria-hidden="true"/> Bill details and related news</li><li><CheckCircle2 size={20} aria-hidden="true"/> Swipe or tap to save your position</li></ul>
        </div>
        <div className="login-demo"><span/> DEMO ENVIRONMENT · TEST MONEY ONLY</div>
      </aside>
      <section className="login-panel" aria-labelledby="login-title">
        <div className="login-mobile-brand"><span className="login-logo-mark"><Layers3 size={22} aria-hidden="true"/></span>CivicRaise</div>
        <div className="login-form-box">
          <div className="login-security"><ShieldCheck size={17} aria-hidden="true"/> Account access</div>
          <h2 id="login-title">{recovery === 'reset' ? 'Reset your password' : recovery === 'resend' ? 'Resend confirmation' : signingIn ? 'Welcome back' : 'Create your account'}</h2>
          <p className="login-description">{recovery ? 'Enter the email address you used to register.' : signingIn ? 'Sign in to pick up where you left off.' : 'Create an account to follow legislation and explore the demo.'}</p>
          <div className="login-tabs" role="group" aria-label="Account access">
            <button type="button" aria-pressed={signingIn} disabled={isSubmitting} onClick={() => { setMode('signin'); setRecovery(null); setMessage(''); }}>Sign in</button>
            <button type="button" aria-pressed={!signingIn} disabled={isSubmitting} onClick={() => { setMode('signup'); setRecovery(null); setMessage(''); }}>Create account</button>
          </div>
          {!recovery && (!signingIn || enabledProviders.length > 0) && <label className="login-consent">
            <input type="checkbox" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} disabled={isSubmitting} />
            <span>I understand CivicRaise is a test-money demo. No real payments or advocacy commitments are made. Read the <Link href="/auth/demo-notice" target="_blank" rel="noopener noreferrer">demo and data-use notice</Link>.</span>
          </label>}
          {!recovery && enabledProviders.length > 0 && <div className="login-social" aria-label="Social sign-in">
            {socialProviders.filter(({id}) => enabledProviders.includes(id)).map(({id,label}) => (
              <button key={id} type="button" className="login-provider" disabled={isSubmitting || !acknowledged} onClick={() => void startSocial(id)}>
                Continue with {label}
              </button>
            ))}
            <div className="login-or"><span>or continue with email</span></div>
          </div>}
          <form className="form login-form" onSubmit={submit}>
            <label>Email address
              <input value={email} onChange={event => setEmail(event.target.value)} type="email" placeholder="you@example.com" autoComplete="email" required disabled={isSubmitting}/>
            </label>
            {!recovery && <label>Password
              <div className="login-password">
                <input value={password} onChange={event => setPassword(event.target.value)} type={showPassword ? 'text' : 'password'} autoComplete={signingIn ? 'current-password' : 'new-password'} minLength={signingIn ? undefined : 12} required disabled={isSubmitting} placeholder={signingIn ? 'Enter your password' : 'At least 12 characters'}/>
                <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(v => !v)}>{showPassword ? <EyeOff size={19}/> : <Eye size={19}/>}</button>
              </div>
              {!signingIn && <span className="form-help">Use a unique password with at least 12 characters.</span>}
            </label>}
            <button className="btn primary login-submit" type="submit" disabled={isSubmitting || (!signingIn && !recovery && !acknowledged)}>{isSubmitting ? 'Working…' : recovery === 'reset' ? 'Send reset link' : recovery === 'resend' ? 'Send confirmation email' : signingIn ? 'Sign in to CivicRaise' : 'Create account'}</button>
            {message && <p className="login-status" role="status" aria-live="polite">{message}</p>}
          </form>
          <div className="actions" style={{justifyContent:'space-between', marginTop:8 }}>
            <button className="link-button" type="button" disabled={isSubmitting} onClick={() => { setRecovery('reset'); setMessage(''); }}>Forgot password?</button>
            <button className="link-button" type="button" disabled={isSubmitting} onClick={() => { setRecovery('resend'); setMessage(''); }}>Resend confirmation</button>
          </div>
          <p className="login-footnote">{signingIn ? 'New to CivicRaise?' : 'Already registered?'} <button type="button" className="link-button" onClick={toggleMode} disabled={isSubmitting}>{signingIn ? 'Create an account' : 'Sign in'}</button></p>
          <p className="login-test-note">No real payments are processed in this demo. <Link href="/auth/demo-notice">Demo and data-use notice</Link> · <Link href="/bill-preview/119/hr/22">Preview a public bill</Link></p>
        </div>
      </section>
    </div>
  );
}
