"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {Bookmark,BookmarkCheck} from "lucide-react";
import {createClient} from "@/lib/supabase-browser";
import type {Bill} from "@/lib/intelligence";
export default function WatchButton({bill,userId,initial,compact=false,refreshOnChange=false}:{bill:Bill;userId:string;initial:boolean;compact?:boolean;refreshOnChange?:boolean}){
 const router=useRouter();
 const [saved,setSaved]=useState(initial),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function toggle(){if(busy)return;setBusy(true);setMessage("");try{const sb=createClient();if(!sb)throw Error();const r=saved?await sb.from("legislative_watchlist").delete().eq("user_id",userId).eq("bill_id",bill.id):await sb.from("legislative_watchlist").insert({user_id:userId,bill_id:bill.id,title:bill.title,last_seen_date:bill.date,last_seen_action:bill.action});if(r.error)throw r.error;setSaved(!saved);setMessage(saved?"Removed.":"Watching.");if(refreshOnChange)router.refresh();}catch{setMessage("Watchlist change could not be saved.");}finally{setBusy(false);}}
 return <span><button className={compact?"feed-watch":"btn"} type="button" disabled={busy} aria-pressed={saved} onClick={toggle}>{compact&&(saved?<BookmarkCheck size={17} aria-hidden="true"/>:<Bookmark size={17} aria-hidden="true"/>)}{compact?(saved?"Following":"Follow bill"):(saved?"Remove from watchlist":"Watch bill")}</button> <span className={compact?"feed-watch-status":undefined} role="status">{message}</span></span>;
}
