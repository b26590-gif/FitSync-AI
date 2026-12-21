import {useEffect,useState} from "react";
import {Link} from "react-router-dom";
import {LockKeyhole,Eye,EyeOff,Trash2,ArrowLeft} from "lucide-react";
import api,{errMsg} from "../api";
import {useApp} from "../context/AppContext";
import {fmt,parse} from "../lib";

const EMPTY={date:"",measurement:"",unit:"kg",from_health_visit:false};

export default function HealthRecord(){
  const {user,setUser,toast}=useApp();
  const enabled=!!user?.consents?.health_record_tracking;
  const [record,setRecord]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState("");
  const [visible,setVisible]=useState(false),[editing,setEditing]=useState(false),[form,setForm]=useState(EMPTY);
  const [busy,setBusy]=useState(false),[confirm,setConfirm]=useState(false),[reload,setReload]=useState(0);
  useEffect(()=>{
    let live=true;
    const controller=new AbortController();
    setRecord(null);setVisible(false);setEditing(false);setForm(EMPTY);setError("");
    if(!enabled){setLoading(false);return()=>{live=false;controller.abort();};}
    setLoading(true);
    api.get("/health-record",{signal:controller.signal}).then(r=>{if(live)setRecord(r.data.record);})
      .catch(e=>{if(live)setError(errMsg(e));}).finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;controller.abort();};
  },[enabled,reload]);
  const action=async(fn,success)=>{
    setBusy(true);
    try{await fn();toast(success,"success");return true;}
    catch(e){toast(errMsg(e),"error");return false;}
    finally{setBusy(false);}
  };
  const toggle=async()=>{
    if(await action(async()=>{const r=await api.put("/auth/me",{consents:{health_record_tracking:!enabled}});setUser(r.data.user);},enabled?"Health record disabled.":"Health record enabled.")){
      setVisible(false);setEditing(false);setConfirm(false);setForm(EMPTY);
    }
  };
  const save=async e=>{
    e.preventDefault();
    if(!enabled||!form.from_health_visit)return;
    if(await action(()=>api.put("/health-record",form),"Private record saved.")){
      setEditing(false);setForm(EMPTY);setVisible(false);setReload(n=>n+1);
    }
  };
  const erase=async()=>{
    if(await action(()=>api.delete("/health-record"),"Private record deleted.")){
      setRecord(null);setForm(EMPTY);setEditing(false);setVisible(false);setConfirm(false);setReload(n=>n+1);
    }
  };
  return <div className="max-w-3xl mx-auto space-y-5">
    <Link to="/settings" className="inline-flex items-center gap-2 text-sm text-muted"><ArrowLeft size={16}/> Privacy settings</Link>
    <div className="flex gap-3 items-start">
      <div className="rounded-xl bg-lav/10 text-lav p-3 shrink-0"><LockKeyhole size={22}/></div>
      <div><h1 className="text-2xl md:text-3xl font-bold">Private health record</h1><p className="mt-1 text-sm text-muted">Optional body-weight measurement from a health visit.</p></div>
    </div>
    <section className="card space-y-3">
      <h2 className="font-semibold">Record privacy</h2>
      <p className="text-sm text-muted">Keep a measurement you already have for a healthcare discussion, if useful. This is not a weigh-in routine or a fitness target. Only one record is retained; replacing it removes the previous value.</p>
      <p className="text-xs text-muted">It is not used by workouts, meal ideas, Copilot, charts, calendar or reports. Account data export includes it. Use fictional information in hosted demos.</p>
      <button className={enabled?"btn-ghost":"btn"} onClick={toggle} disabled={busy}>{enabled?"Disable health record":"Enable optional health record"}</button>
    </section>
    {enabled&&<section className="card space-y-4">
      <div><h2 className="font-semibold">Saved measurement</h2><p className="text-xs text-muted">The value is hidden unless you choose to view it.</p></div>
      {loading?<p className="text-muted text-sm" role="status">Loading record…</p>:error?<div role="alert" className="text-sm">{error} <button className="text-purple" onClick={()=>setReload(n=>n+1)}>Retry</button></div>:<>
        {record?<div className="rounded-xl border border-line p-3 space-y-2">
          <div className="flex flex-wrap gap-2 items-center justify-between">
            <span className="text-sm text-muted">Health visit · {parse(record.date).toLocaleDateString(undefined,{year:"numeric",month:"short",day:"numeric"})}</span>
            <button className="btn-ghost !px-3 !py-2" onClick={()=>setVisible(v=>!v)}>{visible?<EyeOff size={16}/>:<Eye size={16}/>} {visible?"Hide measurement":"View measurement"}</button>
          </div>
          {visible&&<p className="font-medium text-sm">Recorded measurement: {record.measurement} {record.unit}</p>}
        </div>:<p className="text-sm text-muted">No health record is saved.</p>}
        {!editing?<button className="btn-ghost" disabled={busy} onClick={()=>{setForm(EMPTY);setEditing(true);setVisible(false);}}>{record?"Replace record":"Add existing measurement"}</button>:
          <form className="space-y-4 border-t border-line pt-4" onSubmit={save}>
            <h3 className="font-medium">{record?"Replace existing record":"Add existing measurement"}</h3>
            <label className="block text-sm">Date of health visit<input className="input mt-1" type="date" required max={fmt(new Date())} value={form.date} onChange={e=>setForm({...form,date:e.target.value})}/></label>
            <div className="grid grid-cols-[minmax(0,1fr)_100px] gap-3">
              <label className="text-sm">Recorded body weight<input className="input mt-1" type="text" inputMode="decimal" autoComplete="off" maxLength={7} required pattern="[0-9]{1,4}(\.[0-9]{1,2})?" value={form.measurement} onChange={e=>setForm({...form,measurement:e.target.value})}/></label>
              <label className="text-sm">Unit<select className="input mt-1" value={form.unit} onChange={e=>setForm({...form,unit:e.target.value})}><option value="kg">kg</option><option value="lb">lb</option></select></label>
            </div>
            <label className="flex items-start gap-2 text-sm"><input className="mt-1 accent-purple" type="checkbox" required checked={form.from_health_visit} onChange={e=>setForm({...form,from_health_visit:e.target.checked})}/> This measurement is from an existing health visit.</label>
            {record&&<p className="text-xs text-muted">Saving replaces the previous record. No history or comparison is kept.</p>}
            <div className="flex flex-wrap gap-2"><button className="btn" disabled={busy||!form.from_health_visit}>{record?"Replace record":"Save record"}</button><button type="button" className="btn-ghost" onClick={()=>{setEditing(false);setForm(EMPTY);}}>Cancel</button></div>
          </form>}
      </>}
    </section>}
    <section className="card space-y-3">
      <h2 className="font-semibold">Delete saved data</h2>
      <p className="text-sm text-muted">Disabling the feature hides the record without deleting it. You can permanently remove the record at any time, even while disabled.</p>
      {confirm?<div className="flex flex-wrap gap-2"><button className="btn !bg-red-600" onClick={erase} disabled={busy}>Confirm deletion</button><button className="btn-ghost" onClick={()=>setConfirm(false)}>Cancel</button></div>:<button className="btn-ghost text-red-400" onClick={()=>setConfirm(true)}><Trash2 size={16}/>Delete health record</button>}
    </section>
  </div>;
}
