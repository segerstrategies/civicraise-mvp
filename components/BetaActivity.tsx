'use client';
import {useEffect} from 'react';
import {usePathname} from 'next/navigation';
import {createClient} from '@/lib/supabase-browser';
import {recordBetaActivity} from '@/lib/beta-activity';
export default function BetaActivity(){
 const path=usePathname();
 useEffect(()=>{const kind=path==='/dashboard'?'feed':(/^\/campaigns(?:\/|$)/.test(path)?'campaign':null);if(!kind)return;
 let cancelled=false;
 async function run(){const sb=createClient();if(!sb)return;const {data}=await sb.auth.getUser();if(cancelled||!data.user)return;
 try{const key='civicraise:beta:'+data.user.id+':'+kind+':'+new Date().toISOString().slice(0,10);if(sessionStorage.getItem(key))return;sessionStorage.setItem(key,'1');recordBetaActivity(kind!);}catch{/* Optional metric. */}}
 void run().catch(()=>{});return()=>{cancelled=true;};},[path]);return null;
}
