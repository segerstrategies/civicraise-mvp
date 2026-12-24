'use client';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase-browser';

export default function ResetPassword() {
  const [password,setPassword]=useState('');
  const [confirm,setConfirm]=useState('');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if(password.length<12 || password!==confirm){setMessage('Use at least 12 characters and make sure both passwords match.');return;}
    setBusy(true);setMessage('');
    try {
      const sb=createClient(); if(!sb) throw new Error('Account service is unavailable.');
      const {data:{user},error}=await sb.auth.getUser();
      if(error||!user) throw new Error('This recovery session is no longer valid. Request a new reset email.');
      const updated=await sb.auth.updateUser({password});
      if(updated.error) throw new Error(updated.error.message);
      const out=await sb.auth.signOut({scope:'global'});
      if(out.error) throw new Error('Password changed. Please sign out and sign in again.');
      window.location.assign('/auth');
    } catch(error){setMessage(error instanceof Error?error.message:'Unable to reset your password.');}
    finally{setBusy(false);}
  }
  return <div className="narrow"><h1>Choose a new password</h1><p className="muted">Use a unique password of at least 12 characters. You will sign in again after saving.</p><form className="card form" onSubmit={save}><label>New password<input type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} minLength={12} required /></label><label>Confirm password<input type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} minLength={12} required /></label><button type="submit" className="btn primary" disabled={busy}>{busy?'Saving…':'Save new password'}</button>{message&&<p role="status">{message}</p>}</form><Link className="btn" href="/auth">Back to sign in</Link></div>;
}
