import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, ChevronLeft, ChevronRight, Download, Plus, Pencil, Trash2, LockKeyhole } from "lucide-react";
import api,{errMsg} from "../api";
import {useApp} from "../context/AppContext";
import {fmt,parse,addDays,monday,label} from "../lib";
import {DAY_NAMES,dateText,today,LifestyleLinks} from "../components/LifestyleControls";

const KINDS={workout:"Workouts",meal:"Meals",habit:"Habits",reminder:"Reminders",personal:"Personal events",private:"Private journal markers"};
const COLORS={workout:"bg-purple/15 text-purple",meal:"bg-mint/15 text-mint",habit:"bg-blue-500/15 text-blue-400",reminder:"bg-amber-500/15 text-amber-400",personal:"bg-lav/15 text-lav",private:"bg-pink-500/15 text-pink-400"};
const DOT={workout:"bg-purple",meal:"bg-mint",habit:"bg-blue-400",reminder:"bg-amber-400",personal:"bg-lav",private:"bg-pink-400"};
function getDays(view,selected){
  const d=parse(selected);
  if(view==="day")return [selected];
  if(view==="week")return Array.from({length:7},(_,i)=>fmt(addDays(monday(d),i)));
  const first=new Date(d.getFullYear(),d.getMonth(),1);
  const last=new Date(d.getFullYear(),d.getMonth()+1,0);
  const begin=monday(first),end=addDays(monday(last),6);
  const days=[];for(let x=begin;x<=end;x=addDays(x,1))days.push(fmt(x));return days;
}
const blank=(date)=>({title:"",category:"personal",date,start_time:"",end_time:"",notes:""});
export default function Calendar(){
  const {toast,user}=useApp();
  const [view,setView]=useState("month"),[selected,setSelected]=useState(today);
  const [includePrivate,setIncludePrivate]=useState(false),[filter,setFilter]=useState("all");
  const [data,setData]=useState(null),[error,setError]=useState(""),[reload,setReload]=useState(0);
  const [editor,setEditor]=useState(null),[confirm,setConfirm]=useState(""),[busy,setBusy]=useState(false);
  const [exportWorkouts,setExportWorkouts]=useState(false);
  const editorRef=useRef(null);
  const days=getDays(view,selected), start=days[0], end=days[days.length-1];
  const hasConsent=!!(user?.consents?.wellness_tracking||user?.consents?.journal_tracking||user?.consents?.menstrual_tracking);
  useEffect(()=>{let active=true;setData(null);setError("");api.get("/calendar",{params:{start,end,include_private:includePrivate&&hasConsent?"1":"0",today:today()}}).then(r=>{if(active)setData(r.data.entries);}).catch(e=>{if(active)setError(errMsg(e));});return()=>{active=false;};},[start,end,includePrivate,hasConsent,reload]);
  useEffect(()=>{if(editor)editorRef.current?.scrollIntoView({block:"nearest",behavior:"smooth"});},[editor?.event_id,!!editor]);
  const visible=(data||[]).filter(e=>filter==="all"||e.kind===filter);
  const list=visible.filter(e=>e.date===selected);
  const move=(n)=>{const d=parse(selected);if(view==="month")setSelected(fmt(new Date(d.getFullYear(),d.getMonth()+n,1)));else setSelected(fmt(addDays(d,n*(view==="week"?7:1))));setEditor(null);setConfirm("");};
  const act=async(fn,msg)=>{setBusy(true);try{await fn();toast(msg,"success");setReload(n=>n+1);return true;}catch(e){toast(errMsg(e),"error");return false;}finally{setBusy(false);}};
  const save=async e=>{e.preventDefault();const payload={title:editor.title,category:editor.category,date:editor.date,start_time:editor.start_time||null,end_time:editor.end_time||null,notes:editor.notes};
    if(await act(()=>editor.event_id?api.put("/calendar/events/"+editor.event_id,payload):api.post("/calendar/events",payload),"Calendar event saved.")){setSelected(editor.date);setEditor(null);}};
  const download=async()=>{setBusy(true);try{const r=await api.get("/calendar/export",{params:{start,end,include_workouts:exportWorkouts?"1":"0"},responseType:"blob"});const url=URL.createObjectURL(r.data);const a=document.createElement("a");a.href=url;a.download="fitsync-calendar.ics";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast("Calendar file prepared.","success");}catch(e){toast("Calendar export failed.","error");}finally{setBusy(false);}};
  const title=view==="month"?parse(selected).toLocaleDateString(undefined,{month:"long",year:"numeric"}):view==="week"?`${parse(start).toLocaleDateString(undefined,{month:"short",day:"numeric"})} – ${parse(end).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})}`:dateText(selected);
  return <div className="mx-auto max-w-7xl space-y-5">
    <div className="flex flex-wrap justify-between items-start gap-3"><div><h1 className="text-2xl md:text-3xl font-bold">Fitness Calendar</h1><p className="text-sm text-muted">See planned workouts, meal ideas, habits, reminders and personal events together.</p></div><button className="btn" onClick={()=>setEditor(blank(selected))}><Plus size={18}/>Add event</button></div>
    <LifestyleLinks/>
    <section className="card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><button aria-label="Previous calendar period" className="btn-ghost !p-2" onClick={()=>move(-1)}><ChevronLeft size={20}/></button><h2 className="font-semibold">{title}</h2><button aria-label="Next calendar period" className="btn-ghost !p-2" onClick={()=>move(1)}><ChevronRight size={20}/></button></div><div className="flex flex-wrap gap-2"><button className="btn-ghost" onClick={()=>{setSelected(today());setEditor(null);}}>Today</button>{["month","week","day"].map(v=><button key={v} aria-pressed={view===v} className={view===v?"btn":"btn-ghost"} onClick={()=>setView(v)}>{label(v)}</button>)}</div></div>
      <div className="flex flex-wrap gap-2">{[["all","All"],...Object.entries(KINDS).filter(([k])=>k!=="private"||includePrivate&&hasConsent)].map(([k,v])=><button key={k} aria-pressed={filter===k} className={`rounded-full border px-3 py-1.5 text-xs ${filter===k?"border-purple bg-purple/15":"border-line text-muted"}`} onClick={()=>setFilter(k)}>{k!=="all"&&<span className={`inline-block w-2 h-2 rounded-full mr-1.5 ${DOT[k]}`}/>} {v}</button>)}</div>
      <label className="flex gap-2 items-start text-xs text-muted"><input className="mt-0.5 accent-purple" type="checkbox" checked={includePrivate&&hasConsent} disabled={!hasConsent} onChange={e=>{setIncludePrivate(e.target.checked);if(!e.target.checked&&filter==="private")setFilter("all");}}/><span><LockKeyhole size={12} className="inline mr-1"/>Show private journal markers for enabled journals. Off by default; these markers are never exported. {!hasConsent&&"Enable an optional journal in Settings first."}</span></label>
      {error&&<p className="text-sm text-muted" role="alert">{error} <button className="text-purple" onClick={()=>setReload(n=>n+1)}>Retry</button></p>}
      {view!=="day"&&<div className="grid grid-cols-7 gap-1 sm:gap-2">
        {DAY_NAMES.map(day=><span className="text-xs text-muted text-center py-1" key={day}>{day}</span>)}
        {days.map(day=>{const ev=visible.filter(e=>e.date===day),other=view==="month"&&parse(day).getMonth()!==parse(selected).getMonth();return <button key={day} aria-label={dateText(day)} aria-pressed={selected===day} onClick={()=>{setSelected(day);setEditor(null);setConfirm("");}} className={`min-w-0 min-h-[58px] sm:min-h-24 rounded-lg border p-1 sm:p-2 text-left flex flex-col gap-1 ${selected===day?"border-purple bg-purple/10":"border-line hover:border-purple/50"} ${other?"opacity-50":""}`}><span className={`text-sm font-semibold ${day===today()?"text-mint":""}`}>{parse(day).getDate()}</span><div className="flex flex-wrap gap-1 sm:hidden">{[...new Set(ev.map(e=>e.kind))].map(k=><span key={k} className={`h-2 w-2 rounded-full ${DOT[k]}`}/>)}</div><div className="hidden sm:flex flex-col gap-1 w-full">{ev.slice(0,2).map(e=><span className={`rounded px-1 text-[10px] truncate w-full ${COLORS[e.kind]}`} key={e.id}>{e.title}</span>)}{ev.length>2&&<span className="text-[10px] text-muted">+{ev.length-2} more</span>}</div></button>;})}
      </div>}
      {!data&&!error&&<p role="status" className="text-sm text-muted">Loading calendar…</p>}
    </section>
    <section className="card space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{dateText(selected)}</h2><button className="btn-ghost" onClick={()=>setEditor(blank(selected))}><Plus size={16}/>Add personal event</button></div>
      {data&&list.length===0?<p className="text-sm text-muted">Nothing scheduled in the selected categories.</p>:list.map(e=><div key={e.id} className="flex flex-wrap items-start justify-between gap-3 border-t border-line pt-3"><div className="min-w-0 flex-1 space-y-1"><div className="flex flex-wrap gap-2 items-center"><span className={`text-xs rounded-full px-2 py-1 ${COLORS[e.kind]}`}>{KINDS[e.kind]}</span>{e.status&&<span className="text-xs text-muted">{label(e.status)}</span>}</div><p className="font-medium text-sm break-words">{e.title}</p><p className="text-xs text-muted">{e.start_time?`${e.start_time}${e.end_time?" – "+e.end_time:""}`:"No time specified"}</p>{e.notes&&<p className="text-xs text-muted break-words">{e.notes}</p>}</div>
        {e.kind==="personal"?<div className="flex gap-2"><button aria-label="Edit personal event" className="btn-ghost !p-2" onClick={()=>setEditor({...e,category:e.status,start_time:e.start_time||"",end_time:e.end_time||""})}><Pencil size={16}/></button><button aria-label="Delete personal event" className="btn-ghost !p-2 text-red-400" onClick={()=>setConfirm(e.event_id)}><Trash2 size={16}/></button></div>:e.path&&<Link className="btn-ghost !py-2 !px-3" to={e.path}>Open module</Link>}
        {confirm===e.event_id&&e.kind==="personal"&&<div className="w-full flex gap-2"><button className="btn !bg-red-600" disabled={busy} onClick={async()=>{if(await act(()=>api.delete("/calendar/events/"+e.event_id),"Event deleted."))setConfirm("");}}>Confirm delete</button><button className="btn-ghost" onClick={()=>setConfirm("")}>Cancel</button></div>}</div>)}
    </section>
    {editor&&<form ref={editorRef} className="card space-y-4 border-purple/40" onSubmit={save}><h2 className="font-semibold">{editor.event_id?"Edit personal event":"New personal event"}</h2>
      <label className="block space-y-1 text-sm"><span className="text-muted">Event title</span><input className="input" required maxLength={100} value={editor.title} onChange={e=>setEditor({...editor,title:e.target.value})}/></label>
      <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-sm"><span className="text-muted">Event date</span><input className="input" type="date" required value={editor.date} onChange={e=>setEditor({...editor,date:e.target.value})}/></label><label className="space-y-1 text-sm"><span className="text-muted">Category</span><select className="input" value={editor.category} onChange={e=>setEditor({...editor,category:e.target.value})}>{["personal","school","appointment","wellbeing"].map(c=><option key={c} value={c}>{label(c)}</option>)}</select></label><label className="space-y-1 text-sm"><span className="text-muted">Start time (optional)</span><input className="input" type="time" value={editor.start_time} onChange={e=>setEditor({...editor,start_time:e.target.value})}/></label><label className="space-y-1 text-sm"><span className="text-muted">End time (optional)</span><input className="input" type="time" value={editor.end_time} onChange={e=>setEditor({...editor,end_time:e.target.value})}/></label></div>
      <label className="block space-y-1 text-sm"><span className="text-muted">Notes (optional; never exported)</span><textarea className="input" maxLength={300} rows={2} value={editor.notes} onChange={e=>setEditor({...editor,notes:e.target.value})}/></label><div className="flex gap-2"><button className="btn" disabled={busy}>Save event</button><button className="btn-ghost" type="button" onClick={()=>setEditor(null)}>Cancel</button></div>
    </form>}
    <section className="card space-y-3"><div className="flex gap-2 items-center"><Download size={18} className="text-mint"/><h2 className="font-semibold">Calendar export</h2></div><p className="text-sm text-muted">Download a standard .ics file for {start} to {end}. It contains personal event titles, dates and times only, plus planned workouts if selected. It excludes private journal markers, notes, meals, habits and reminders. Review event titles before importing into another calendar.</p><label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-purple" checked={exportWorkouts} onChange={e=>setExportWorkouts(e.target.checked)}/>Include planned workouts and rest-day templates</label><button className="btn" disabled={busy} onClick={download}><Download size={16}/>Export calendar (.ics)</button></section>
  </div>;
}
