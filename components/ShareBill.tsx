'use client';
import {useState} from 'react';
import {Share2} from 'lucide-react';
export default function ShareBill({id,title}:{id:string;title:string}){
 const [message,setMessage]=useState('');
 async function share(){const url=new URL('/bill-preview/'+id,location.origin).href;try{if(navigator.share){await navigator.share({title,url});setMessage('');}else if(navigator.clipboard){await navigator.clipboard.writeText(url);setMessage('Bill link copied.');}else setMessage(url);}catch(e){if(!(e instanceof Error&&e.name==='AbortError'))setMessage(url);}}
 return <span className="bill-share"><button type="button" className="bill-share-button" onClick={()=>void share()} aria-label="Share public bill preview"><Share2 size={17} aria-hidden="true"/> Share</button>{message&&<span role="status">{message}</span>}</span>;
}
