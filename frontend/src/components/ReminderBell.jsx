import {useEffect,useState} from "react";
import { Bell } from "lucide-react";
import { Link } from "react-router-dom";
import api from "../api";
import {today,localTime,dispatchReminderChange} from "./LifestyleControls";
export default function ReminderBell(){
 const [due,setDue]=useState([]),[open,setOpen]=useState(false),[error,setError]=useState(false);
 useEffect(()=>{
  let alive=true;
  const refresh=()=>api.get("/reminders/due",{params:{date:today(),time:localTime()}}).then(r=>{if(alive){setDue(r.data.due);setError(false);}}).catch(()=>{if(alive){setDue([]);setError(true);}});
  refresh();const timer=setInterval(refresh,60000);
  window.addEventListener("focus",refresh);window.addEventListener("fitsync-reminders-changed",refresh);
  return()=>{alive=false;clearInterval(timer);window.removeEventListener("focus",refresh);window.removeEventListener("fitsync-reminders-changed",refresh);};
 },[]);
 const dismiss=async(id)=>{try{await api.post("/reminders/"+id+"/dismiss",{date:today()});setDue(a=>a.filter(r=>r.id!==id));dispatchReminderChange();}catch{setError(true);}};
 return <div className="relative"><button className="btn-ghost !px-3 relative" aria-label="Reminders" aria-expanded={open} onClick={()=>setOpen(!open)}><Bell size={16}/>{due.length>0&&<span className="absolute -right-1 -top-1 rounded-full bg-purple px-1.5 text-[10px] font-semibold text-white">{due.length}</span>}</button>
 {open&&<section className="absolute right-0 top-full z-50 mt-2 w-[min(18rem,75vw)] rounded-xl border border-line bg-card shadow-xl p-3 space-y-3" aria-label="Due reminders"><div className="flex items-center justify-between"><h2 className="font-semibold">Reminders</h2><button className="text-xs text-muted" onClick={()=>setOpen(false)}>Close</button></div>{error?<p className="text-sm text-muted">Unable to refresh reminders.</p>:!due.length?<p className="text-sm text-muted">Nothing due right now.</p>:due.map(r=><div className="border-b border-line flex gap-2 items-center pb-2" key={r.id}><div className="flex-1 min-w-0"><p className="text-sm break-words">{r.title}</p><p className="text-xs text-muted">{r.time}</p></div><button className="btn-ghost !px-2" onClick={()=>dismiss(r.id)}>Dismiss</button></div>)}<Link className="btn-ghost w-full justify-center" to="/reminders" onClick={()=>setOpen(false)}>Manage reminders</Link></section>}</div>;
}
