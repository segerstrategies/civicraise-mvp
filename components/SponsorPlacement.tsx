'use client';
import {useEffect,useRef} from 'react';
import {ExternalLink} from 'lucide-react';
import {createClient} from '@/lib/supabase-browser';
export type SponsorAd={id:string;sponsor:string;headline:string;body:string;destination_url:string;side?:string};
function record(id:string,kind:'impression'|'click'){
 try{const key='civicraise:sponsor:'+id+':'+kind+':'+new Date().toISOString().slice(0,10);if(sessionStorage.getItem(key))return;sessionStorage.setItem(key,'1');const sb=createClient();if(sb)void sb.rpc('record_sponsor_event',{p_placement:id,p_kind:kind}).then(()=>{});}catch{/* Optional analytics never block viewing. */}
}
export default function SponsorPlacement({ad,track=true}:{ad:SponsorAd;track?:boolean}){
 const ref=useRef<HTMLElement>(null);
 useEffect(()=>{const el=ref.current;if(!track||!el||!('IntersectionObserver' in window))return;
  const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting&&e.intersectionRatio>=0.5)){record(ad.id,'impression');observer.disconnect();}},{threshold:0.5});observer.observe(el);return()=>observer.disconnect();
 },[ad.id,track]);
 return <article ref={ref} className="bill-sponsored" aria-label="Paid advertisement"><span className="bill-sponsored-label">Paid advertisement · Paid for by {ad.sponsor}{ad.side?' · '+(ad.side==='SUPPORT'?'Supports':'Opposes')+' this bill':''}</span><h4>{ad.headline}</h4><p>{ad.body}</p>{/^https:\/\//i.test(ad.destination_url)&&<a href={ad.destination_url} target="_blank" rel="sponsored noopener noreferrer" onClick={()=>{if(track)record(ad.id,'click');}}>Visit sponsor <ExternalLink size={14}/></a>}</article>;
}
