import {useEffect,useRef,useState} from "react";
import {Link} from "react-router-dom";
import {Check, CheckSquare, PauseCircle, PlayCircle, Plus, Pencil, Trash2, Heart} from "lucide-react";
import api,{errMsg} from "../api";
import {useApp} from "../context/AppContext";
import {fmt,parse,addDays,label} from "../lib";
import {DateNav} from "../components/WellnessJournal";
import {DAY_NAMES,WeekdayPicker,weekday,today,LifestyleLinks} from "../components/LifestyleControls";

export default function Habits(){
  const {toast}=useApp();
  const [date,setDate]=useState(today),[data,setData]=useState(null),[error,setError]=useState(""),[reload,setReload]=useState(0);
  const [editor,setEditor]=useState(null),[busy,setBusy]=useState(false),[confirm,setConfirm]=useState("");
  const ref=useRef(null);
  useEffect(()=>{let active=true;setData(null);setError("");api.get("/lifestyle/habits",{params:{start:fmt(addDays(parse(date),-6)),end:date}}).then(r=>{if(active)setData(r.data);}).catch(e=>{if(active)setError(errMsg(e));});return()=>{active=false;};},[date,reload]);
  useEffect(()=>{if(editor)ref.current?.scrollIntoView({block:"nearest",behavior:"smooth"});},[editor?.id,!!editor]);
  const act=async(fn,msg)=>{setBusy(true);try{await fn();toast(msg,"success");setReload(n=>n+1);return true;}catch(e){toast(errMsg(e),"error");return false;}finally{setBusy(false);}};
  const habits=data?.habits||[],logs=data?.logs||[],available=(data?.templates||[]).filter(t=>!habits.some(h=>h.kind===t.kind));
  const add=()=>setEditor({kind:available[0]?.kind||"",days:[weekday(today())]});
  const submit=async e=>{e.preventDefault();if(await act(()=>editor.id?api.put("/lifestyle/habits/"+editor.id,{days:editor.days}):api.post("/lifestyle/habits",{kind:editor.kind,days:editor.days,start_date:today()}),"Habit saved."))setEditor(null);};
  const findlog=h=>logs.find(l=>l.habit_id===h.id&&l.date===date);
  const scheduled=h=>date>=h.start_date&&!h.paused&&h.days.includes(weekday(date));
  const row=h=>{const log=findlog(h),on=scheduled(h);return <article key={h.id} className="card space-y-3">
    <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><h3 className="font-semibold">{h.title}</h3><p className="text-xs text-muted">{h.days.map(d=>DAY_NAMES[d]).join(", ")} · {h.paused?"Paused":on?"Optional today":"Not scheduled today"}</p></div><div className="flex items-center gap-1"><button aria-label={h.paused?"Resume "+h.title:"Pause "+h.title} className="btn-ghost !p-2" disabled={busy} onClick={()=>act(()=>api.put("/lifestyle/habits/"+h.id,{paused:!h.paused}),h.paused?"Habit resumed.":"Habit paused.")}>{h.paused?<PlayCircle size={18}/>:<PauseCircle size={18}/>}</button><button aria-label={"Edit "+h.title} className="btn-ghost !p-2" onClick={()=>setEditor({...h})}><Pencil size={16}/></button><button aria-label={"Delete "+h.title} className="btn-ghost !p-2 text-red-400" onClick={()=>setConfirm(h.id)}><Trash2 size={16}/></button></div></div>
    {log&&<p className="text-sm text-muted">Recorded choice: <strong className="text-ink">{log.status==="done"?"Done":"Skipped"}</strong></p>}
    {(on||log)&&<div className="flex flex-wrap gap-2"><button className={log?.status==="done"?"btn":"btn-ghost"} aria-label={"Mark done: "+h.title} disabled={busy} onClick={()=>act(()=>api.put(`/lifestyle/habits/${h.id}/log/${date}`,{status:"done"}),"Check-in saved.")}><Check size={16}/>Done</button><button className={log?.status==="skipped"?"btn":"btn-ghost"} aria-label={"Skip: "+h.title} disabled={busy} onClick={()=>act(()=>api.put(`/lifestyle/habits/${h.id}/log/${date}`,{status:"skipped"}),"Choice to skip saved.")}>Skip</button>{log&&<button className="btn-ghost" disabled={busy} onClick={()=>act(()=>api.delete(`/lifestyle/habits/${h.id}/log/${date}`),"Check-in cleared.")}>Clear choice</button>}</div>}
    {confirm===h.id&&<div className="flex flex-wrap gap-2"><p className="w-full text-xs text-muted">Delete this habit and its check-in history?</p><button className="btn !bg-red-600" disabled={busy} onClick={async()=>{if(await act(()=>api.delete("/lifestyle/habits/"+h.id),"Habit deleted."))setConfirm("");}}>Confirm delete</button><button className="btn-ghost" onClick={()=>setConfirm("")}>Cancel</button></div>}
  </article>;};
  return <div className="max-w-5xl space-y-5"><div className="flex flex-wrap justify-between items-start gap-3"><div><h1 className="text-2xl md:text-3xl font-bold">Habit Tracker</h1><p className="text-sm text-muted">Build supportive routines on your terms. Skip or pause whenever you need.</p></div><button className="btn" disabled={!available.length} onClick={add}><Plus size={17}/>Add habit</button></div><LifestyleLinks/><DateNav value={date} onChange={setDate}/>
    <div className="card flex gap-3 items-start"><Heart size={20} className="text-mint shrink-0"/><p className="text-sm text-muted">These are optional activities, not quotas. There are no streaks, penalties, ratings or completion targets. Taking a break is valid.</p></div>
    {error?<div className="card text-sm" role="alert">{error} <button className="text-purple" onClick={()=>setReload(n=>n+1)}>Retry</button></div>:!data?<p className="text-sm text-muted">Loading habits…</p>:habits.length?<div className="grid gap-3 sm:grid-cols-2">{habits.map(row)}</div>:<div className="card text-sm text-muted">No habits chosen. Add one if you would find it helpful.</div>}
    {editor&&<form ref={ref} onSubmit={submit} className="card space-y-4 border-purple/40"><h2 className="font-semibold">{editor.id?"Edit habit schedule":"Choose a supportive habit"}</h2>{editor.id?<p className="text-sm">{editor.title}</p>:<label className="block space-y-1 text-sm"><span className="text-muted">Habit</span><select className="input" aria-label="Habit" value={editor.kind} onChange={e=>setEditor({...editor,kind:e.target.value})}>{available.map(t=><option key={t.kind} value={t.kind}>{t.title}</option>)}</select></label>}<WeekdayPicker value={editor.days} onChange={v=>setEditor({...editor,days:v})}/><div className="flex gap-2"><button className="btn" disabled={busy||!editor.kind||!editor.days.length}>Save habit</button><button className="btn-ghost" type="button" onClick={()=>setEditor(null)}>Cancel</button></div></form>}
    <section className="card space-y-3"><h2 className="font-semibold">Recent check-ins</h2>{!logs.length?<p className="text-sm text-muted">Nothing recorded for the last seven calendar days.</p>:logs.map(l=><div key={l.id} className="flex justify-between gap-2 border-t border-line py-2 text-sm"><div><p className="font-medium">{habits.find(h=>h.id===l.habit_id)?.title||"Habit"}</p><p className="text-xs text-muted">{l.date}</p></div><span className="text-muted">{label(l.status)}</span></div>)}</section>
    <Link to="/achievements" className="card flex gap-3 items-center hover:border-purple/50"><CheckSquare className="text-mint"/><div><h2 className="font-semibold">Positive achievements</h2><p className="text-sm text-muted">One-time app milestones, never a competition.</p></div></Link>
  </div>;
}
