'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { createClient } from '@/lib/supabase-browser';
import Link from 'next/link';
import Image from 'next/image';

type Factor={id:string;friendly_name?:string;status:string};
export default function Security() {
  const [factors,setFactors]=useState<Factor[]>([]);
  const [selected,setSelected]=useState('');
  const [qr,setQr]=useState('');
  const [secret,setSecret]=useState('');
  const [code,setCode]=useState('');
  const [ready,setReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const [verified,setVerified]=useState(false);
  const [message,setMessage]=useState('');
  useEffect(()=>{
    let cancelled=false;
    async function load(){
      try{
        const sb=createClient();if(!sb)throw new Error('Account service unavailable.');
        const [f,a]=await Promise.all([sb.auth.mfa.listFactors(),sb.auth.mfa.getAuthenticatorAssuranceLevel()]);
        if(f.error||a.error)throw new Error(f.error?.message||a.error?.message||'Unable to load account security.');
        if(cancelled)return;setFactors(f.data.totp);setSelected(f.data.totp[0]?.id||'');setVerified(a.data.currentLevel==='aal2');setReady(true);
      }catch(e){if(!cancelled)setMessage(e instanceof Error?e.message:'Unable to load account security.');}
    }void load();return()=>{cancelled=true;};
  },[]);
  async function enroll(){
    if(busy)return;setBusy(true);setMessage('');
    try{
      const sb=createClient();if(!sb)throw new Error('Account service unavailable.');
      const {data,error}=await sb.auth.mfa.enroll({factorType:'totp',friendlyName:'CivicRaise '+Date.now()});
      if(error)throw error;
      setSelected(data.id);setQr(data.totp.qr_code);setSecret(data.totp.secret);setCode('');
    }catch(e){setMessage(e instanceof Error?e.message:'Unable to start setup.');}finally{setBusy(false);}
  }
  async function verify(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(busy||!selected||!/^\d{6}$/.test(code))return;setBusy(true);setMessage('');
    try{
      const sb=createClient();if(!sb)throw new Error('Account service unavailable.');
      const result=await sb.auth.mfa.challengeAndVerify({factorId:selected,code});
      if(result.error)throw result.error;
      setQr('');setSecret('');setCode('');setVerified(true);
      const target=new URLSearchParams(location.search).get('next')||'/dashboard';
      const url=new URL(target,location.origin);
      location.assign(url.origin===location.origin && !url.pathname.startsWith('/api/') && url.pathname!=='/auth/security' ? url.pathname+url.search+url.hash : '/dashboard');
    }catch(e){setMessage(e instanceof Error?e.message:'Verification failed. Try a new code.');}finally{setBusy(false);}
  }
  return <div className="narrow"><div className="eyebrow">ACCOUNT SECURITY</div><h1>Two-factor authentication</h1><p className="muted">Use an authenticator app to protect your account. Keep access to your authenticator and a secure backup before continuing.</p>
    <section className="card form">
      {ready && verified && !qr && <p role="status">Your current session is verified with two factors.</p>}
      {ready && !qr && factors.length===0 && <button type="button" className="btn primary" onClick={enroll} disabled={busy}>Set up authenticator</button>}
      {ready && verified && !qr && factors.length>0 && <button type="button" className="btn" onClick={enroll} disabled={busy}>Add a backup authenticator</button>}
      {qr && <div><p>Scan with your authenticator app or enter the setup key manually. Do not share this key.</p><Image src={qr} width={180} height={180} alt="Authenticator setup QR code" unoptimized/><p style={{overflowWrap:'anywhere'}}><strong>Setup key:</strong> <code>{secret}</code></p></div>}
      {(qr || (ready && !verified && factors.length>0)) && <form className="form" onSubmit={verify}>{!qr && factors.length>1 && <label>Authenticator<select value={selected} onChange={e=>setSelected(e.target.value)}>{factors.map((f,i)=><option key={f.id} value={f.id}>{f.friendly_name||'Authenticator '+(i+1)}</option>)}</select></label>}<label>Six-digit code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))} required /></label><button className="btn primary" type="submit" disabled={busy}>Verify authenticator</button></form>}
      {message&&<p role="status">{message}</p>}
    </section><div className="actions"><Link href="/dashboard" className="btn">Back to dashboard</Link></div></div>;
}
