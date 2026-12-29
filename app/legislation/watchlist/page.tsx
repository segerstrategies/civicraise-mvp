import {redirect} from 'next/navigation';
export default async function LegacyTracking({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const p=await searchParams,next=new URLSearchParams({view:'following'});
 if(typeof p.page==='string')next.set('page',p.page);
 redirect('/dashboard?'+next.toString());
}