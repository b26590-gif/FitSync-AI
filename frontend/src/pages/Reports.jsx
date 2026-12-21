import {useEffect,useState} from "react";
import {Link} from "react-router-dom";
import {CalendarDays,Dumbbell,Apple,CheckSquare,FileBarChart,Download,ChevronLeft,ChevronRight,ArrowUpRight,LockKeyhole,NotebookPen,Moon,Droplets,Heart,RefreshCw} from "lucide-react";
import api,{errMsg} from "../api";
import {fmt,parse,addDays,label} from "../lib";
import {useApp} from "../context/AppContext";

const METRICS=[
 {key:"workout_sessions",title:"Workout records",description:"Completed or skipped",to:"/progress",icon:Dumbbell,color:"text-purple",bar:"bg-purple"},
 {key:"meal_ideas",title:"Meal ideas",description:"Saved meal plans",to:"/nutrition",icon:Apple,color:"text-mint",bar:"bg-mint"},
 {key:"personal_events",title:"Personal events",description:"Saved calendar events",to:"/calendar",icon:CalendarDays,color:"text-lav",bar:"bg-lav"},
 {key:"habit_checkins",title:"Habit check-ins",description:"Recorded choices",to:"/habits",icon:CheckSquare,color:"text-blue-400",bar:"bg-blue-400"},
];
const JOURNALS=[
 {key:"hydration",title:"Water journal",to:"/hydration",icon:Droplets},
 {key:"sleep",title:"Sleep journal",to:"/sleep",icon:Moon},
 {key:"recovery",title:"Recovery journal",to:"/sleep",icon:Heart},
 {key:"reflection",title:"Wellness journal",to:"/journal",icon:NotebookPen},
];
const presetRange=n=>{let d=new Date();return {start:fmt(addDays(d,1-n)),end:fmt(d)};};
const currentDay=()=>fmt(new Date());
const shortDate=(day)=>parse(day).toLocaleDateString(undefined,{month:"short",day:"numeric"});
const longDate=(day)=>parse(day).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"});
const rangeTitle=(start,end)=>start===end?longDate(start):shortDate(start)+" – "+longDate(end);

function useReportRequest(path,params,reload){
 const key=JSON.stringify(params)+"|"+reload;
 const [state,setState]=useState({key:"",data:null,error:""});
 useEffect(()=>{
  const controller=new AbortController();
  let active=true;
  setState({key,data:null,error:""});
  api.get(path,{params,signal:controller.signal}).then(r=>{if(active)setState({key,data:r.data,error:""});}).catch(e=>{if(active)setState({key,data:null,error:errMsg(e)});});
  return()=>{active=false;controller.abort();};
 },[path,key]);
 return state.key===key?state:{data:null,error:""};
}
function ErrorCard({message,retry}){
 return <div className="card text-sm flex gap-3 flex-wrap items-center" role="alert">{message}<button className="btn-ghost !px-3 !py-2" onClick={retry}><RefreshCw size={15}/>Retry</button></div>;
}
function MetricCard({item,value}){
 const Icon=item.icon;
 return <Link to={item.to} className="card space-y-3 min-w-0 hover:border-purple/50 transition">
  <div className="flex items-center justify-between gap-2"><Icon className={item.color} size={21}/><ArrowUpRight size={15} className="text-muted"/></div>
  <div><p className="text-sm text-muted">{item.title}</p><p className="text-3xl font-bold mt-1 tabular-nums">{value}</p></div>
  <p className="text-xs text-muted">{item.description}</p>
 </Link>;
}
function PeriodChart({periods,group,metric,setMetric}){
 const detail=METRICS.find(m=>m.key===metric);
 const max=Math.max(1,...periods.map(p=>p[metric]));
 return <section className="card space-y-4">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 className="font-semibold text-lg">Records by {group==="week"?"week":"month"}</h2><p className="text-xs text-muted mt-1">Calendar periods clipped to the selected dates.</p></div>
   <label className="text-xs text-muted">Record type<select aria-label="Record type" className="input mt-1" value={metric} onChange={e=>setMetric(e.target.value)}>{METRICS.map(m=><option key={m.key} value={m.key}>{m.title}</option>)}</select></label>
  </div>
  {periods.every(p=>p[metric]===0)&&<p className="text-sm text-muted">No saved records of this type in this period.</p>}
  <div role="list" aria-label={detail.title+" by "+group} className="space-y-3">
   {periods.map(p=><div role="listitem" key={p.start} className="grid grid-cols-[minmax(90px,116px)_minmax(0,1fr)_2.2rem] items-center gap-2 text-sm">
    <span className="text-xs text-muted" title={rangeTitle(p.start,p.end)}>{shortDate(p.start)}{p.start!==p.end?" – "+shortDate(p.end):""}</span>
    <div className="h-3 rounded bg-line/50 overflow-hidden" aria-hidden="true"><div className={`h-full rounded ${detail.bar}`} style={{width:(p[metric]/max*100)+"%"}}/></div><span className="tabular-nums text-right font-medium">{p[metric]}</span>
   </div>)}
  </div>
  <details className="border-t border-line pt-3">
   <summary className="cursor-pointer text-sm font-medium">View all record counts</summary>
   <div className="overflow-x-auto mt-3"><table className="text-xs w-full min-w-[480px] text-left"><thead className="text-muted"><tr><th className="py-2 pr-3 font-medium">Dates</th>{METRICS.map(m=><th key={m.key} className="py-2 px-2 text-right font-medium">{m.title}</th>)}</tr></thead><tbody>{periods.map(p=><tr key={p.start} className="border-t border-line"><th scope="row" className="py-2 pr-3 font-normal">{shortDate(p.start)} – {shortDate(p.end)}</th>{METRICS.map(m=><td key={m.key} className="py-2 px-2 text-right tabular-nums">{p[m.key]}</td>)}</tr>)}</tbody></table></div>
  </details>
 </section>;
}
function JournalCards({data,canWellness,canReflection}){
 const allowed=JOURNALS.filter(j=>j.key==="reflection"?canReflection:canWellness);
 return <div className="grid gap-3 sm:grid-cols-2">
  {allowed.map(j=>{
   const r=data[j.key],Icon=j.icon;if(!r)return null;
   return <article className="rounded-xl border border-line p-4 space-y-3" key={j.key}>
    <div className="flex items-center gap-2"><Icon size={18} className="text-lav"/><h3 className="font-medium">{j.title}</h3></div>
    <p className="text-sm"><strong className="tabular-nums">{r.recorded_days}</strong> {r.recorded_days===1?"day":"days"} with an entry</p>
    {r.category&&Object.keys(r.values).length>0&&<div className="flex flex-wrap gap-2">{Object.entries(r.values).map(([v,count])=><span className="rounded-lg bg-line/40 px-2 py-1 text-xs" key={v}>{label(v)}: {count}</span>)}</div>}
    {r.recorded_days===0&&<p className="text-xs text-muted">No entries in these dates.</p>}
    <Link className="text-sm text-purple" to={j.to}>Open journal</Link>
   </article>;
  })}
 </div>;
}

export default function Reports(){
 const {user,toast}=useApp();
 const [preset,setPreset]=useState("30"),[range,setRange]=useState(()=>presetRange(30)),[draft,setDraft]=useState(()=>presetRange(30)),[dateError,setDateError]=useState("");
 const [group,setGroup]=useState("week"),[metric,setMetric]=useState("meal_ideas"),[showJournals,setShowJournals]=useState(false),[reload,setReload]=useState(0);
 const [status,setStatus]=useState("all"),[page,setPage]=useState(1),[download,setDownload]=useState("");
 const canWellness=!!user?.consents?.wellness_tracking,canReflection=!!user?.consents?.journal_tracking;
 const include=showJournals&&(canWellness||canReflection);
 const params={...range,group,include_journals:include?1:0};
 const result=useReportRequest("/reports",params,reload);
 const history=useReportRequest("/reports/workouts",{...range,status,page},reload);
 const data=result.data;
 const historyData=history.data;
 const applyRange=next=>{setRange(next);setPage(1);setDateError("");};
 const choosePreset=value=>{setPreset(value);setDateError("");if(value!=="custom"){const next=presetRange(Number(value));setDraft(next);applyRange(next);}else setDraft(range);};
 const applyCustom=e=>{e.preventDefault();const delta=Date.parse(draft.end)-Date.parse(draft.start);if(!draft.start||!draft.end||!Number.isFinite(delta)||delta<0||delta>91*86400000||draft.end>currentDay()){setDateError("Choose up to 92 calendar days, ending today or earlier.");return;}applyRange({...draft});};
 const exportReport=async(format)=>{
  setDownload(format);
  try{
   const r=await api.get("/reports/export",{params:{...range,group,format},responseType:"blob"});
   const u=URL.createObjectURL(r.data),a=document.createElement("a");a.href=u;a.download=`fitsync-report-${range.start}-to-${range.end}.${format}`;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
   toast("Report downloaded.","success");
  }catch{toast("Unable to download report. Please retry.","error");}
  finally{setDownload("");}
 };
 const retry=()=>{setPage(1);setReload(n=>n+1);};
 const pageCount=historyData?Math.max(1,Math.ceil(historyData.total/historyData.page_size)):1;
 return <div className="mx-auto max-w-7xl space-y-5">
  <div className="flex flex-wrap justify-between gap-3 items-start">
   <div><h1 className="text-2xl md:text-3xl font-bold">Activity reports</h1><p className="text-sm text-muted mt-1">A descriptive view of saved schedules, workout history and optional journal entries.</p></div>
   <Link className="btn-ghost" to="/calendar"><CalendarDays size={16}/>Fitness calendar</Link>
  </div>
  <section className="card space-y-4">
   <div className="flex flex-wrap justify-between gap-4 items-end">
    <div className="space-y-2"><h2 className="text-sm font-medium">Date range</h2><div className="flex flex-wrap gap-2" aria-label="Report date range">{[["7","Last 7 days"],["30","Last 30 days"],["90","Last 90 days"],["custom","Custom"]].map(([v,name])=><button type="button" key={v} aria-pressed={preset===v} className={preset===v?"btn":"btn-ghost"} onClick={()=>choosePreset(v)}>{name}</button>)}</div></div>
    <label className="text-xs text-muted">Group by<select aria-label="Group by" className="input mt-1" value={group} onChange={e=>setGroup(e.target.value)}><option value="week">Calendar week</option><option value="month">Calendar month</option></select></label>
   </div>
   {preset==="custom"&&<form className="flex flex-wrap gap-3 items-end" onSubmit={applyCustom}><label className="text-xs text-muted flex-1 min-w-[132px]">Start date<input type="date" className="input mt-1" required value={draft.start} max={currentDay()} onChange={e=>setDraft({...draft,start:e.target.value})}/></label><label className="text-xs text-muted flex-1 min-w-[132px]">End date<input type="date" className="input mt-1" required value={draft.end} max={currentDay()} onChange={e=>setDraft({...draft,end:e.target.value})}/></label><button className="btn">Apply dates</button>{dateError&&<p className="text-red-400 text-sm w-full" role="alert">{dateError}</p>}</form>}
   <div className="flex justify-between items-center flex-wrap gap-2 border-t border-line pt-3"><p className="text-sm text-muted flex items-center gap-2"><CalendarDays size={15}/>{rangeTitle(range.start,range.end)}</p><button type="button" className="btn-ghost !px-3 !py-2 text-sm" onClick={retry}><RefreshCw size={14}/>Refresh records</button></div>
  </section>
  {result.error?<ErrorCard message={result.error} retry={retry}/>:!data?<div className="card text-sm text-muted" role="status">Loading report…</div>:<>
   <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{METRICS.map(m=><MetricCard key={m.key} item={m} value={data.counts[m.key]}/>)}</div>
   <div className="grid gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
    <PeriodChart periods={data.periods} group={group} metric={metric} setMetric={setMetric}/>
    <section className="card space-y-4"><h2 className="font-semibold text-lg">Recorded choices</h2>
     <div className="space-y-2"><h3 className="text-sm text-muted">Workout history</h3>{[["Completed",data.workout_status.completed],["Skipped",data.workout_status.skipped]].map(([name,n])=><div key={name} className="flex justify-between items-center rounded-lg bg-line/20 px-3 py-2 text-sm"><span>{name}</span><strong className="tabular-nums">{n}</strong></div>)}</div>
     <div className="space-y-2"><h3 className="text-sm text-muted">Habit check-ins</h3>{[["Done",data.habit_choices.done],["Skipped",data.habit_choices.skipped]].map(([name,n])=><div key={name} className="flex justify-between items-center rounded-lg bg-line/20 px-3 py-2 text-sm"><span>{name}</span><strong className="tabular-nums">{n}</strong></div>)}</div>
     <p className="text-xs text-muted">These counts describe existing records only. Planned workouts and future template days are not counted. Skipping or resting is a valid choice.</p>
    </section>
   </div>
  </>}
  <section className="card space-y-4">
   <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold text-lg">Workout history</h2><p className="text-xs text-muted mt-1">Completed and skipped sessions, newest dates first.</p></div><label className="text-xs text-muted">Status<select aria-label="Status" className="input mt-1" value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}><option value="all">All recorded sessions</option><option value="completed">Completed</option><option value="skipped">Skipped</option></select></label></div>
   {history.error?<ErrorCard message={history.error} retry={retry}/>:!historyData?<p className="text-sm text-muted" role="status">Loading history…</p>:historyData.total===0?<p className="text-sm text-muted">No matching saved sessions in these dates.</p>:<>
    <div className="divide-y divide-line">{historyData.sessions.map(r=><div key={r.id} className="flex flex-wrap items-center gap-2 justify-between py-3"><div className="flex-1 min-w-0"><p className="text-sm font-medium break-words">{r.title}</p><p className="text-xs text-muted">{longDate(r.date)}</p></div><span className="rounded-full border border-line px-3 py-1 text-xs">{label(r.status)}</span></div>)}</div>
    <div className="flex flex-wrap gap-2 items-center justify-between text-xs text-muted"><span>{historyData.total} matching {historyData.total===1?"record":"records"} · Page {page} of {pageCount}</span><div className="flex gap-2"><button className="btn-ghost !p-2 disabled:opacity-40" aria-label="Previous history page" disabled={page<=1} onClick={()=>setPage(p=>p-1)}><ChevronLeft size={16}/></button><button className="btn-ghost !p-2 disabled:opacity-40" aria-label="Next history page" disabled={page>=pageCount} onClick={()=>setPage(p=>p+1)}><ChevronRight size={16}/></button></div></div>
   </>}
   <Link className="text-sm text-purple inline-flex items-center gap-1" to="/progress">View detailed exercise history <ArrowUpRight size={14}/></Link>
  </section>
  <section className="card space-y-4">
   <div className="flex gap-3 items-start"><LockKeyhole size={20} className="text-lav shrink-0 mt-1"/><div><h2 className="font-semibold text-lg">Optional journal summaries</h2><p className="text-sm text-muted">Show recorded days and selected check-in categories only. Notes, cycle records, amounts and sleep times are not included.</p></div></div>
   <label className="flex gap-2 items-center text-sm"><input type="checkbox" className="accent-purple h-4 w-4" disabled={!(canWellness||canReflection)} checked={include} onChange={e=>setShowJournals(e.target.checked)}/> Show enabled journal summaries</label>
   {!(canWellness||canReflection)?<p className="text-sm text-muted">Journals are disabled. <Link to="/settings" className="text-purple">Manage privacy settings</Link></p>:!include?<p className="text-sm text-muted">Hidden by default. You can view these summaries if useful.</p>:data?<JournalCards data={data.journal_summary} canWellness={canWellness} canReflection={canReflection}/>:null}
   <p className="text-xs text-muted">These are recorded descriptions, not health scores, recommendations or diagnoses. Journal summaries are excluded from downloads.</p>
  </section>
  <section className="card space-y-3"><div className="flex items-center gap-2"><FileBarChart className="text-mint" size={21}/><h2 className="font-semibold text-lg">Download activity report</h2></div><p className="text-sm text-muted">Export aggregate counts for the selected date range and grouping. Downloads exclude private journals, event titles and notes, detailed exercise logs and account details.</p><div className="flex flex-wrap gap-2"><button className="btn" disabled={!!download||!data} onClick={()=>exportReport("csv")}><Download size={16}/>{download==="csv"?"Preparing…":"Download CSV"}</button><button className="btn-ghost" disabled={!!download||!data} onClick={()=>exportReport("json")}><Download size={16}/>{download==="json"?"Preparing…":"Download JSON"}</button></div></section>
 </div>;
}
