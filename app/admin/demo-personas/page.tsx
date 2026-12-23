'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase-browser';

type Persona = { user_id: string; affiliation: string; background: string; budget_cents: number; profiles: { full_name: string | null } | { full_name: string | null }[] | null };
type Pledge = { user_id: string; amount_cents: number };

export default function DemoPersonas() {
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [pledges, setPledges] = useState<Pledge[]>([]);
  const [message, setMessage] = useState('Loading demo personas…');
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const sb = createClient();
        if (!sb) throw new Error('Account service is unavailable.');
        const { data: { user }, error: authError } = await sb.auth.getUser();
        if (authError || !user) throw new Error('Sign in as an administrator to view demo personas.');
        const { data: profile, error: profileError } = await sb.from('profiles').select('role').eq('id', user.id).maybeSingle();
        if (profileError || profile?.role !== 'admin') throw new Error('Administrator access is required.');
        const { data, error } = await sb.from('demo_personas').select('user_id,affiliation,background,budget_cents,profiles(full_name)').order('created_at');
        if (error) throw new Error('Demo personas are not available. Check that the demo setup is complete.');
        const rows = (data ?? []) as Persona[];
        let allPledges: Pledge[] = [];
        if (rows.length) {
          const result = await sb.from('pledges').select('user_id,amount_cents').in('user_id', rows.map((row) => row.user_id)).eq('provider', 'mock');
          if (result.error) throw new Error('Could not load demo budgets.');
          allPledges = result.data ?? [];
        }
        if (!cancelled) { setPersonas(rows); setPledges(allPledges); setMessage(''); }
      } catch (error) {
        if (!cancelled) setMessage(error instanceof Error ? error.message : 'Could not load demo personas.');
      }
    }
    void load();
    return () => { cancelled = true; };
  }, []);

  return <>
    <div className="interior-intro"><div className="eyebrow">ADMIN · SIMULATED DATA</div><h1>Demo personas</h1><p className="muted">These people and the advocate are fictional. Their activity uses test money and is not evidence of real users or public support.</p><Link href="/admin" className="btn">Back to operations console</Link></div>
    {message ? <div className="notice" role="status">{message}</div> : personas.length === 0 ? <div className="card">No demo personas have been created.</div> : <div className="grid two">{personas.map((persona) => {
      const profile = Array.isArray(persona.profiles) ? persona.profiles[0] : persona.profiles;
      const spent = pledges.filter((p) => p.user_id === persona.user_id).reduce((total, p) => total + Number(p.amount_cents), 0);
      return <article className="card" key={persona.user_id}><div className="eyebrow">FICTIONAL DEMO · {persona.affiliation.toUpperCase()}</div><h2>{profile?.full_name || 'Demo persona'}</h2><p>{persona.background}</p><p className="muted">Test budget: ${(persona.budget_cents / 100).toFixed(2)} · Remaining: ${(Math.max(0, persona.budget_cents - spent) / 100).toFixed(2)}</p></article>;
    })}</div>}
  </>;
}
