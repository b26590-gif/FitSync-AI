import { useEffect, useRef, useState } from "react";
import { Moon, Heart, BedDouble, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import api,{errMsg} from "../api";
import { useApp } from "../context/AppContext";
import { fmt,parse,addDays,label } from "../lib";
import { DateNav, WellnessLinks, PrivacyControls, JournalGate } from "../components/WellnessJournal";

const EMPTY_SLEEP={bedtime:"",wake_time:"",quality:"not_recorded",notes:""};
const EMPTY_REC={energy:"not_recorded",soreness:"not_recorded",stress:"not_recorded",mood:"not_recorded",notes:""};
const OPTIONS={energy:["not_recorded","low","okay","good"],soreness:["not_recorded","none","mild","uncomfortable"],stress:["not_recorded","calm","some","high"],mood:["not_recorded","good","neutral","low","mixed"]};
const duration=(m)=>m==null?"Times not recorded":`${Math.floor(m/60)}h ${m%60}m recorded`;
function Picker({name,values,value,onChange}){return <label className="block space-y-1 text-sm"><span className="text-muted">{name}</span><select aria-label={name} className="input" value={value} onChange={e=>onChange(e.target.value)}>{values.map(v=><option value={v} key={v}>{label(v)}</option>)}</select></label>;}
function SleepJournal(){
  const {toast}=useApp();
  const [date,setDate]=useState(fmt(new Date()));
  const [sleep,setSleep]=useState(EMPTY_SLEEP);
  const [rec,setRec]=useState(EMPTY_REC);
  const [data,setData]=useState(null);
  const [error,setError]=useState("");
  const [reload,setReload]=useState(0);
  const [busy,setBusy]=useState(false);
  const [confirm,setConfirm]=useState("");
  const lastLoaded = useRef(null);
  const refresh=()=>setReload(n=>n+1);
  useEffect(()=>{
    let active=true;setData(null);setError("");setConfirm("");
    api.get("/wellness/sleep",{params:{start:fmt(addDays(parse(date),-6)),end:date}}).then(r=>{
      if(!active)return;setData(r.data);
      if (lastLoaded.current === date) return;
      lastLoaded.current = date;
      const s=r.data.sleep.find(x=>x.date===date),c=r.data.recovery.find(x=>x.date===date);
      setSleep(s?{bedtime:s.bedtime||"",wake_time:s.wake_time||"",quality:s.quality,notes:s.notes}:EMPTY_SLEEP);
      setRec(c?{energy:c.energy,soreness:c.soreness,stress:c.stress,mood:c.mood,notes:c.notes}:EMPTY_REC);
    }).catch(e=>{if(active)setError(errMsg(e));});
    return()=>{active=false;};
  },[date,reload]);
  const mutate=async(fn,msg)=>{setBusy(true);try{await fn();toast(msg,"success");refresh();}catch(e){toast(errMsg(e),"error");}finally{setBusy(false);}};
  const savedSleep=data?.sleep.find(x=>x.date===date);
  const savedRec=data?.recovery.find(x=>x.date===date);
  const history=Array.from({length:7},(_,i)=>fmt(addDays(parse(date),-i))).filter(day=>data?.sleep.some(x=>x.date===day)||data?.recovery.some(x=>x.date===day));
  const remove=kind=><div className="flex flex-wrap gap-2">{confirm===kind?<><button type="button" className="btn !bg-red-600" disabled={busy} onClick={()=>mutate(async()=>{await api.delete(`/wellness/${kind}/${date}`);if(kind==="sleep")setSleep(EMPTY_SLEEP);else setRec(EMPTY_REC);},"Entry deleted.")}>Confirm delete</button><button type="button" className="btn-ghost" onClick={()=>setConfirm("")}>Cancel</button></>:<button type="button" className="btn-ghost text-red-400" onClick={()=>setConfirm(kind)}><Trash2 size={15}/>Delete {kind} entry</button>}</div>;
  return <div className="max-w-6xl space-y-5">
    <div className="flex justify-between gap-3"><div><h1 className="text-2xl font-bold md:text-3xl">Sleep & Recovery</h1><p className="text-sm text-muted">Reflect on your rest and how you're feeling, without targets or scores.</p></div><Moon size={30} className="text-lav shrink-0"/></div>
    <WellnessLinks/><DateNav value={date} onChange={setDate}/>
    {error&&<div role="alert" className="card text-sm">{error} <button className="text-purple" onClick={refresh}>Retry</button></div>}
    {!data?<div className="card text-sm text-muted">Loading journal…</div>:<div className="grid gap-4 lg:grid-cols-2">
      <form className="card space-y-4" onSubmit={e=>{e.preventDefault();mutate(()=>api.put("/wellness/sleep/"+date,sleep),"Sleep entry saved.");}}>
        <div className="flex items-center gap-2"><BedDouble size={22} className="text-lav"/><h2 className="font-semibold">Sleep journal</h2></div>
        {savedSleep&&<div className="rounded-xl bg-lav/10 p-3 text-sm"><span className="font-semibold">{duration(savedSleep.duration_minutes)}</span><p className="text-xs text-muted">Sleep quality: {label(savedSleep.quality)}</p></div>}
        <p className="text-xs text-muted">Select the date you woke up. An evening bedtime later than the wake time is treated as the previous day. Times are optional.</p>
        <div className="grid gap-3 sm:grid-cols-2"><label className="block space-y-1 text-sm"><span className="text-muted">Bedtime</span><input aria-label="Bedtime" className="input" type="time" value={sleep.bedtime} onChange={e=>setSleep({...sleep,bedtime:e.target.value})}/></label><label className="block space-y-1 text-sm"><span className="text-muted">Wake time</span><input aria-label="Wake time" className="input" type="time" value={sleep.wake_time} onChange={e=>setSleep({...sleep,wake_time:e.target.value})}/></label></div>
        <Picker name="Sleep quality" values={["not_recorded","restful","okay","restless"]} value={sleep.quality} onChange={v=>setSleep({...sleep,quality:v})}/>
        <label className="block space-y-1 text-sm"><span className="text-muted">Sleep notes (optional)</span><textarea className="input" rows={3} maxLength={500} value={sleep.notes} onChange={e=>setSleep({...sleep,notes:e.target.value})}/></label>
        <div className="flex flex-wrap gap-2"><button className="btn" disabled={busy}>Save sleep entry</button>{savedSleep&&remove("sleep")}</div>
      </form>
      <form className="card space-y-4" onSubmit={e=>{e.preventDefault();mutate(()=>api.put("/wellness/recovery/"+date,rec),"Recovery check-in saved.");}}>
        <div className="flex items-center gap-2"><Heart size={22} className="text-mint"/><h2 className="font-semibold">Recovery check-in</h2></div>
        <p className="text-xs text-muted">Choose only what you want to record. This is a reflection, not a medical or training readiness assessment.</p>
        <div className="grid gap-3 sm:grid-cols-2">{Object.entries(OPTIONS).map(([k,v])=><Picker key={k} name={label(k)} values={v} value={rec[k]} onChange={x=>setRec({...rec,[k]:x})}/>)}</div>
        <label className="block space-y-1 text-sm"><span className="text-muted">Recovery notes (optional)</span><textarea className="input" rows={3} maxLength={500} value={rec.notes} onChange={e=>setRec({...rec,notes:e.target.value})}/></label>
        <div className="flex flex-wrap gap-2"><button className="btn" disabled={busy}>Save recovery check-in</button>{savedRec&&remove("recovery")}</div>
      </form>
    </div>}
    <section className="card space-y-3"><h2 className="font-semibold">Adjust your schedule</h2><p className="text-sm text-muted">Rest or reschedule if you don't feel up to your planned session. Your check-in does not automatically change a workout or increase resistance.</p><Link to="/workouts" className="btn-ghost">Review workout schedule</Link></section>
    <section className="card space-y-3"><h2 className="font-semibold">Recent journal history</h2>{!history.length?<p className="text-sm text-muted">No sleep or recovery entries recorded in this date range.</p>:history.map(day=>{const s=data.sleep.find(x=>x.date===day),r=data.recovery.find(x=>x.date===day);return <div key={day} className="flex flex-wrap justify-between gap-2 border-t border-line pt-3"><div><p className="font-medium text-sm">{day}</p><p className="text-xs text-muted">{[s&&duration(s.duration_minutes),r&&`Energy: ${label(r.energy)}`].filter(Boolean).join(" · ")}</p></div><button className="btn-ghost" onClick={()=>setDate(day)}>Review entry</button></div>;})}</section>
    <PrivacyControls kind="sleep" onDeleted={()=>{setSleep(EMPTY_SLEEP);refresh();}}/>
    <PrivacyControls title="Recovery records" kind="recovery" showToggle={false} onDeleted={()=>{setRec(EMPTY_REC);refresh();}}/>
  </div>;
}
export default function Sleep(){return <JournalGate title="Sleep & Recovery" description="Optionally record sleep times, rest quality, mood, energy and recovery." icon={Moon} kind="sleep"><SleepJournal/></JournalGate>;}
