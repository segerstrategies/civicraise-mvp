'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ShieldCheck, Eye, EyeOff } from 'lucide-react';
import './login.css';
import { createClient } from '@/lib/supabase-browser';

function getSafeNextPath() {
  const requested = new URLSearchParams(window.location.search).get('next');
  if (!requested?.startsWith('/') || requested.startsWith('//') || requested.includes('\\')) return null;

  const destination = new URL(requested, window.location.origin);
  return destination.origin === window.location.origin && !destination.pathname.startsWith('/auth') && !destination.pathname.startsWith('/api/')
    ? destination.pathname + destination.search + destination.hash
    : null;
}

export default function Auth() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [message, setMessage] = useState('');
  const [recovery, setRecovery] = useState<'reset' | 'resend' | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setMessage('');
    setIsSubmitting(true);

    try {
      const supabase = createClient();
      if (!supabase) {
        setMessage('Supabase is not configured. Add the NEXT_PUBLIC variables.');
        return;
      }

      const nextPath = getSafeNextPath();
      const callbackUrl = new URL('/auth/callback', location.origin);
      if (nextPath) callbackUrl.searchParams.set('next', nextPath);

      if (recovery) {
        const redirect = new URL('/auth/callback', location.origin);
        if (recovery === 'reset') redirect.searchParams.set('flow', 'recovery');
        const result = recovery === 'reset'
          ? await supabase.auth.resetPasswordForEmail(email, { redirectTo: redirect.toString() })
          : await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: callbackUrl.toString() } });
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
            emailRedirectTo: callbackUrl.toString(),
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
        <div className="login-wordmark">CIVICRAISE</div>
        <div>
          <p className="login-kicker">A NEW WAY TO TAKE ACTION</p>
          <h1>Fund the change<br/><em>you want to see.</em></h1>
          <p>Discover issues, explore campaigns, and see how transparent advocacy works.</p>
        </div>
        <div className="login-demo"><span/> DEMO ENVIRONMENT · TEST MONEY ONLY</div>
      </aside>
      <section className="login-panel" aria-labelledby="login-title">
        <div className="login-mobile-brand">CIVICRAISE</div>
        <div className="login-form-box">
          <div className="login-security"><ShieldCheck size={18} aria-hidden="true"/> Registered access</div>
          <h2 id="login-title">{recovery === 'reset' ? 'Reset your password' : recovery === 'resend' ? 'Resend confirmation' : signingIn ? 'Welcome back' : 'Create your account'}</h2>
          <p className="login-description">{recovery ? 'Enter the email address you used to register.' : signingIn ? 'Sign in to enter CivicRaise, including the demo.' : 'Register with your email to explore the CivicRaise demo.'}</p>
          <div className="login-tabs" role="group" aria-label="Account access">
            <button type="button" aria-pressed={signingIn} disabled={isSubmitting} onClick={() => { setMode('signin'); setRecovery(null); setMessage(''); }}>Sign in</button>
            <button type="button" aria-pressed={!signingIn} disabled={isSubmitting} onClick={() => { setMode('signup'); setRecovery(null); setMessage(''); }}>Create account</button>
          </div>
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
            {!signingIn && !recovery && <label style={{display:'flex',alignItems:'flex-start',gap:10,fontWeight:400}}><input type="checkbox" required style={{width:18,height:18,margin:0}} /> <span>I understand CivicRaise is a test-money demo. No real payments or advocacy commitments are made. Read the <Link href="/auth/demo-notice" target="_blank" rel="noopener noreferrer">demo and data-use notice</Link> before registering.</span></label>}
            <button className="btn primary login-submit" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Working…' : recovery === 'reset' ? 'Send reset link' : recovery === 'resend' ? 'Send confirmation email' : signingIn ? 'Sign in to CivicRaise' : 'Create account'}</button>
            {message && <p className="login-status" role="status" aria-live="polite">{message}</p>}
          </form>
          <div className="actions" style={{justifyContent:'space-between', marginTop:8 }}>
            <button className="link-button" type="button" disabled={isSubmitting} onClick={() => { setRecovery('reset'); setMessage(''); }}>Forgot password?</button>
            <button className="link-button" type="button" disabled={isSubmitting} onClick={() => { setRecovery('resend'); setMessage(''); }}>Resend confirmation</button>
          </div>
          <p className="login-footnote">{signingIn ? 'New to CivicRaise?' : 'Already registered?'} <button type="button" className="link-button" onClick={toggleMode} disabled={isSubmitting}>{signingIn ? 'Create an account' : 'Sign in'}</button></p>
          <p className="login-test-note">No real payments are processed in this demo. <Link href="/auth/demo-notice">Demo and data-use notice</Link></p>
        </div>
      </section>
    </div>
  );
}
