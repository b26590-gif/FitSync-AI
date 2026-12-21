import { useEffect, useState } from "react";
import { Droplets, Plus, Trash2 } from "lucide-react";
import api, { errMsg } from "../api";
import { useApp } from "../context/AppContext";
import { fmt, parse, addDays, label } from "../lib";
import { DateNav, WellnessLinks, PrivacyControls, JournalGate } from "../components/WellnessJournal";

const localTime=()=>new Date().toTimeString().slice(0,5);
function HydrationJournal(){
  const {toast}=useApp();
  const [date,setDate]=useState(fmt(new Date()));
  const [kind,setKind]=useState("glass");
  const [amount,setAmount]=useState("");
  const [time,setTime]=useState(localTime);
  const [data,setData]=useState(null);
  const [error,setError]=useState("");
  const [reload,setReload]=useState(0);
  const [busy,setBusy]=useState(false);
  const [confirm,setConfirm]=useState(null);
  const refresh=()=>setReload(n=>n+1);
  useEffect(()=>{
    let active=true;setData(null);setError("");setConfirm(null);
    api.get("/wellness/hydration",{params:{start:fmt(addDays(parse(date),-6)),end:date}}).then(r=>{if(active)setData(r.data.entries);}).catch(e=>{if(active)setError(errMsg(e));});
    return()=>{active=false;};
  },[date,reload]);
  const act=async(fn,msg)=>{setBusy(true);try{await fn();toast(msg,"success");refresh();return true;}catch(e){toast(errMsg(e),"error");return false;}finally{setBusy(false);}};
  const save=async e=>{e.preventDefault();if(await act(()=>api.post("/wellness/hydration",{date,time,kind,ml:amount===""?null:Number(amount)}),"Water entry saved.")){setAmount("");setTime(localTime());}};
  const today=data?.filter(r=>r.date===date)||[];
  const history=data?.filter(r=>r.date!==date)||[];
  const row=r=><div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
    <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-lg bg-mint/10"><Droplets className="text-mint" size={19}/></span><div><p className="text-sm font-medium">{label(r.kind)} of water{r.ml!=null?` · ${r.ml} mL recorded`:""}</p><p className="text-xs text-muted">{r.date} · {r.time}</p></div></div>
    {confirm===r.id?<div className="flex gap-2"><button className="btn !bg-red-600" disabled={busy} onClick={()=>act(()=>api.delete("/wellness/hydration/"+r.id),"Water entry deleted.")}>Delete entry</button><button className="btn-ghost" onClick={()=>setConfirm(null)}>Cancel</button></div>:<button aria-label="Delete water entry" className="btn-ghost !p-2 text-red-400" onClick={()=>setConfirm(r.id)}><Trash2 size={16}/></button>}
  </div>;
  return <div className="max-w-5xl space-y-5">
    <div className="flex flex-wrap justify-between gap-3"><div><h1 className="text-2xl font-bold md:text-3xl">Hydration</h1><p className="text-sm text-muted">An optional journal of water you've already had.</p></div><Droplets className="text-mint" size={32}/></div>
    <WellnessLinks/><DateNav value={date} onChange={setDate}/>
    <div className="grid gap-3 lg:grid-cols-[1fr_1.15fr]">
      <form className="card space-y-4" onSubmit={save}><h2 className="font-semibold">Log water</h2><p className="text-xs text-muted">Record a drink if useful. There is no required amount, score, or daily target.</p>
        <label className="block space-y-1 text-sm"><span className="text-muted">Container</span><select className="input" value={kind} onChange={e=>setKind(e.target.value)}>{["glass","bottle","cup","other"].map(x=><option key={x} value={x}>{label(x)}</option>)}</select></label>
        <div className="grid gap-3 sm:grid-cols-2"><label className="block space-y-1 text-sm"><span className="text-muted">Amount (mL, optional)</span><input className="input" type="number" min="1" max="2000" step="1" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="Leave blank if unknown"/></label><label className="block space-y-1 text-sm"><span className="text-muted">Time</span><input className="input" type="time" required value={time} onChange={e=>setTime(e.target.value)}/></label></div>
        <button className="btn" disabled={busy}><Plus size={17}/>Save water entry</button>
      </form>
      <section className="card space-y-3"><h2 className="font-semibold">Entries for {date}</h2>{error?<p role="alert" className="text-sm text-muted">{error} <button className="text-purple" onClick={refresh}>Retry</button></p>:!data?<p className="text-sm text-muted">Loading entries…</p>:!today.length?<p className="text-sm text-muted">Nothing recorded on this date. Logging is optional.</p>:today.map(row)}</section>
    </div>
    <section className="card space-y-3"><h2 className="font-semibold">Previous six days</h2>{!history.length?<p className="text-sm text-muted">No other recorded entries in this date range.</p>:history.map(row)}</section>
    <PrivacyControls kind="hydration" onDeleted={refresh}/>
  </div>;
}
export default function Hydration(){return <JournalGate title="Hydration" description="Optionally record drinks and review your history." icon={Droplets} kind="hydration"><HydrationJournal/></JournalGate>;}
