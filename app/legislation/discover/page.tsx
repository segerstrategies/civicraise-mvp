import {redirect} from 'next/navigation';
export default async function Discover({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const p=await searchParams,next=new URLSearchParams({view:'latest'});
 for(const k of ['page','type','q'])if(typeof p[k]==='string')next.set(k,p[k]);
 redirect('/dashboard?'+next.toString());
}