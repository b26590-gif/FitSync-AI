import { useEffect,useState } from "react";
import { Bell, Pencil, Trash2, Plus } from "lucide-react";
import api,{errMsg} from "../api";
import { useApp } from "../context/AppContext";
import { LifestyleLinks, WeekdayPicker, today, localTime, weekday, DAY_NAMES, dispatchReminderChange } from "../components/LifestyleControls";
const blank=()=>({template:"personal",title:"",time:localTime(),days:[weekday(today())],active:true});
export default function Reminders(){
 const {toast}=useApp();
 const [data,setData]=useState(null),[settings,setSettings]=useState(null),[due,setDue]=useState([]),[form,setForm]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const refresh=async()=>{try{let a=await api.get("/reminders");setData(a.data);setSettings(a.data.settings);let d=await api.get("/reminders/due",{params:{date:today(),time:localTime()}});setDue(d.data.due);setError("");}catch(e){setError(errMsg(e));}};
 useEffect(()=>{refresh();
  let alive=true;
  const refreshDue=()=>api.get("/reminders/due",{params:{date:today(),time:localTime()}}).then(r=>{if(alive)setDue(r.data.due);}).catch(()=>{});
  const timer=setInterval(refreshDue,60000);
  window.addEventListener("fitsync-reminders-changed",refreshDue);window.addEventListener("focus",refreshDue);
  return()=>{alive=false;clearInterval(timer);window.removeEventListener("fitsync-reminders-changed",refreshDue);window.removeEventListener("focus",refreshDue);};
 },[]);
 const action=async(fn,message)=>{setBusy(true);try{await fn();toast(message,"success");await refresh();dispatchReminderChange();}catch(e){toast(errMsg(e),"error");}finally{setBusy(false);}};
 const save=e=>{e.preventDefault();action(async()=>{let {id,template,title,time,days,active}=form;let payload={template,title,time,days,active};if(id)await api.put("/reminders/"+id,payload);else await api.post("/reminders",{...payload,start_date:today()});setForm(null);},"Reminder saved.");};
 return <div className="space-y-5">
 <div><h1 className="text-2xl font-bold">Reminders</h1><p className="text-muted text-sm">Optional reminders while FitSync is open. No emails, push notifications or background alerts.</p></div><LifestyleLinks/>
 {error&&<p role="alert" className="text-red-400">{error}</p>}
 {!data||!settings?<p className="text-muted">Loading reminders…</p>:<>
 <div className="grid gap-4 lg:grid-cols-2">
 <form className="card space-y-3" onSubmit={e=>{e.preventDefault();action(()=>api.put("/reminders/preferences",settings),"Preferences saved.");}}>
 <h2 className="font-semibold">Reminder preferences</h2>
 <label className="flex gap-3 items-center"><input type="checkbox" checked={settings.enabled} onChange={e=>setSettings({...settings,enabled:e.target.checked})} className="accent-purple"/> Enable in-app reminders</label>
 <label className="flex gap-3 items-center"><input type="checkbox" checked={settings.quiet_enabled} onChange={e=>setSettings({...settings,quiet_enabled:e.target.checked})} className="accent-purple"/> Quiet hours</label>
 {settings.quiet_enabled&&<div className="grid grid-cols-2 gap-3"><label className="text-sm">Quiet from<input className="input mt-1" type="time" required value={settings.quiet_start} onChange={e=>setSettings({...settings,quiet_start:e.target.value})}/></label><label className="text-sm">Quiet until<input className="input mt-1" type="time" required value={settings.quiet_end} onChange={e=>setSettings({...settings,quiet_end:e.target.value})}/></label></div>}
 <button className="btn" disabled={busy}>Save preferences</button></form>
 <section className="card space-y-3"><h2 className="font-semibold flex items-center gap-2"><Bell size={18} className="text-purple"/> Due today</h2>{due.length===0?<p className="text-sm text-muted">No reminders due right now.</p>:due.map(r=><div key={r.id} className="flex items-center justify-between gap-2 border-b border-line pb-2"><div><p>{r.title}</p><p className="text-xs text-muted">{r.time}</p></div><button className="btn-ghost" disabled={busy} onClick={()=>action(()=>api.post("/reminders/"+r.id+"/dismiss",{date:today()}),"Dismissed for today.")}>Dismiss</button></div>)}</section>
 </div>
 <section className="card space-y-3"><div className="flex items-center justify-between gap-2"><h2 className="font-semibold">My reminders</h2><button className="btn" onClick={()=>setForm(blank())}><Plus size={16}/> Add reminder</button></div>
 {form&&<form className="space-y-3 border border-line rounded-xl p-3" onSubmit={save}><label className="block text-sm">Reminder type<select className="input mt-1" value={form.template} onChange={e=>setForm({...form,template:e.target.value,title:""})}>{data.templates.map(x=><option key={x.template} value={x.template}>{x.title}</option>)}</select></label>
 {form.template==="personal"&&<label className="block text-sm">Title<input className="input mt-1" required maxLength={80} value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>}
 <label className="block text-sm">Time<input className="input mt-1" type="time" required value={form.time} onChange={e=>setForm({...form,time:e.target.value})}/></label>
 <WeekdayPicker value={form.days} onChange={days=>setForm({...form,days})}/>
 <label className="flex gap-2 items-center text-sm"><input type="checkbox" className="accent-purple" checked={form.active} onChange={e=>setForm({...form,active:e.target.checked})}/> Active</label><div className="flex flex-wrap gap-2"><button className="btn" disabled={busy||!form.days.length}>Save reminder</button><button type="button" className="btn-ghost" onClick={()=>setForm(null)}>Cancel</button></div></form>}
 {!data.reminders.length&&!form&&<p className="text-sm text-muted">No reminders yet. Add one if it would be helpful.</p>}
 {data.reminders.map(r=><div key={r.id} className="flex flex-wrap items-center gap-3 border-t border-line pt-3"><div className="min-w-0 flex-1"><p className="font-medium break-words">{r.title}</p><p className="text-xs text-muted">{r.time} · {r.days.map(d=>DAY_NAMES[d]).join(", ")} · {r.active?"Active":"Paused"}</p></div><button className="btn-ghost" aria-label={"Edit "+r.title} onClick={()=>setForm({...r})}><Pencil size={16}/></button><button className="btn-ghost" aria-label={r.active?"Pause "+r.title:"Resume "+r.title} disabled={busy} onClick={()=>action(()=>api.put("/reminders/"+r.id,{active:!r.active}),"Reminder updated.")}>{r.active?"Pause":"Resume"}</button><button className="btn-ghost" aria-label={"Delete "+r.title} disabled={busy} onClick={()=>{if(window.confirm("Delete this reminder?"))action(()=>api.delete("/reminders/"+r.id),"Reminder deleted.");}}><Trash2 size={16}/></button></div>)}
 </section></>}
 </div>;
}
