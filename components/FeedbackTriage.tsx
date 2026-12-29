"use client";
import {useState} from "react";
import {createClient} from "@/lib/supabase-browser";
import {useRouter} from "next/navigation";
export default function FeedbackTriage({id,status}:{id:string;status:string}){
 const router=useRouter(),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function save(value:string){setBusy(true);try{const sb=createClient();if(!sb)throw Error();const r=await sb.from("beta_feedback").update({status:value}).eq("id",id).select("status").single();if(r.error)throw r.error;setMessage("Saved.");router.refresh();}catch{setMessage("Unable to update status.");}finally{setBusy(false);}}
 return <label>Review status <select value={status} disabled={busy} onChange={e=>save(e.target.value)}><option value="new">New</option><option value="reviewing">Reviewing</option><option value="resolved">Resolved</option></select> <span role="status">{message}</span></label>;
}
