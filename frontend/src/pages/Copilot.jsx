import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Bot, CalendarDays, ChevronRight, ClipboardList, Dumbbell, History, LockKeyhole, MessageCircle, Send, Settings2, Sparkles, Trash2, Utensils, Heart } from "lucide-react";
import api, {errMsg} from "../api";
import { useApp } from "../context/AppContext";
import { fmt, label } from "../lib";

const DEFAULT_PREFS={location:"any",meal_style:"any"};
const SUGGESTIONS=[
  {intent:"today", text:"What's my workout today?", icon:Dumbbell},
  {intent:"summary", text:"Show my recent workout summary", icon:ClipboardList},
  {intent:"meals", text:"What meals have I planned?", icon:Utensils},
  {intent:"recipes", text:"Browse recipe ideas", icon:Utensils},
  {intent:"reschedule", text:"How do I reschedule a workout?", icon:CalendarDays},
  {intent:"recovery", text:"I feel tired today", icon:Heart},
  {intent:"checkin", text:"Show my sleep journal", icon:Heart},
  {intent:"exercise", text:"Explore the exercise library", icon:Dumbbell}
];
const ALLOWED_PATHS=new Set(["/","/workouts","/progress","/library","/settings","/nutrition","/sleep","/hydration","/period"]);
const safePath=(path)=>typeof path==="string" && ALLOWED_PATHS.has(path.split("?")[0]);
function Reply({reply,saved}){
  return <div className="space-y-3">
    <h3 className="font-semibold text-sm">{reply.title}</h3>
    <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{reply.message}</p>
    {!!reply.facts?.length&&<dl className="rounded-xl border border-line divide-y divide-line">{reply.facts.map((f,i)=><div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-3 px-3 py-2.5 text-sm"><dt className="text-muted break-words">{f.label}</dt><dd className="text-right font-medium break-words">{f.value}</dd></div>)}</dl>}
    {!!reply.actions?.length&&<div className="flex flex-wrap gap-2">{reply.actions.filter(a=>safePath(a.path)).map(a=><Link key={a.path} to={a.path} className="btn-ghost !px-3 !py-2">{a.label}<ChevronRight size={15}/></Link>)}</div>}
    {(reply.source||saved||reply.reference_date)&&<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">{reply.source&&<span>Source: {reply.source}</span>}{reply.reference_date&&<span>Reference date: {reply.reference_date}</span>}{saved&&<span className="text-mint">Saved to history</span>}</div>}
  </div>;
}
const PrefField=({name,value,onChange,values})=><label className="block space-y-1"><span className="text-xs text-muted">{name}</span><select aria-label={name} className="input" value={value} onChange={e=>onChange(e.target.value)}>{values.map(v=><option key={v} value={v}>{v==="any"?"No preference":label(v)}</option>)}</select></label>;

export default function Copilot(){
  const {user,setUser,toast}=useApp();
  const memoryEnabled=!!user?.consents?.copilot_memory;
  const journalAllowed=!!user?.consents?.ai_sensitive_data && !!user?.consents?.wellness_tracking;
  const [state,setState]=useState(null);
  const [stateError,setStateError]=useState("");
  const [prefs,setPrefs]=useState(DEFAULT_PREFS);
  const [messages,setMessages]=useState([]);
  const [question,setQuestion]=useState("");
  const [date,setDate]=useState(fmt(new Date()));
  const [save,setSave]=useState(false);
  const [pending,setPending]=useState(false);
  const [memoryBusy,setMemoryBusy]=useState(false);
  const [confirm,setConfirm]=useState("");
  const chatEnd=useRef(null);
  const inputRef=useRef(null);
  const refresh=useCallback(async (loadPrefs=false)=>{
    try{const {data}=await api.get("/copilot/state");setState(data);setStateError("");if(loadPrefs)setPrefs(data.preferences);}
    catch(e){setStateError(errMsg(e));}
  },[]);
  useEffect(()=>{setState(null);setSave(false);setConfirm("");refresh(true);},[memoryEnabled,user?.id,refresh]);
  useEffect(()=>{if(messages.length)chatEnd.current?.scrollIntoView({behavior:"smooth",block:"nearest"});},[messages,pending]);
  const send=async({intent,text})=>{
    if(pending||!text.trim())return;
    const activeDate=date;
    setMessages(old=>[...old,{role:"user",text:text.trim()}]);
    setQuestion("");setPending(true);
    try{
      const payload= intent?{intent,date:activeDate,save:save&&memoryEnabled}:{question:text.trim(),date:activeDate,save:save&&memoryEnabled};
      const {data}=await api.post("/copilot/ask",payload);
      setMessages(old=>[...old,{role:"assistant",reply:data.reply,saved:data.saved}]);
      if(data.saved)refresh();
      if(save&&memoryEnabled&&!data.saved)toast("This reply is not eligible for saved history.");
    }catch(e){setMessages(old=>[...old,{role:"error",text:errMsg(e)}]);}
    finally{setPending(false);inputRef.current?.focus();}
  };
  const manage=async(fn,msg)=>{
    setMemoryBusy(true);
    try{await fn();toast(msg,"success");setConfirm("");return true;}
    catch(e){toast(errMsg(e),"error");return false;}finally{setMemoryBusy(false);}
  };
  const toggle=()=>manage(async()=>{const r=await api.put("/auth/me",{consents:{copilot_memory:!memoryEnabled}});setUser(r.data.user);},memoryEnabled?"Copilot memory disabled.":"Copilot memory enabled.");
  const savePrefs=()=>manage(async()=>{const r=await api.put("/copilot/preferences",prefs);setPrefs(r.data.preferences);await refresh();},"Preferences saved.");
  const erase=async(kind)=>{
    if(await manage(()=>api.delete("/copilot/"+kind),kind==="memory"?"Copilot memory deleted.":"Saved history deleted.")){await refresh(kind==="memory");}
  };
  const deleteReply=async(id)=>{
    if(await manage(()=>api.delete("/copilot/history/"+id),"Saved reply deleted."))await refresh();
  };
  return <div className="mx-auto max-w-7xl space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex items-center gap-2 text-xs text-mint"><Sparkles size={15}/>Local assistant · No API key required</div><h1 className="text-2xl font-bold md:text-3xl mt-1">AI Copilot</h1><p className="text-sm text-muted mt-1">Ask about your saved plans or find the right tools. No external AI service receives your data.</p></div><Link to="/settings" className="btn-ghost"><Settings2 size={16}/>Privacy settings</Link></div>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
      <section className="card space-y-4 !p-4 sm:!p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3"><div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-purple/15"><Bot size={24} className="text-purple"/></span><div><h2 className="font-semibold">FitSync Copilot</h2><span className="text-xs text-muted">Intent-based, read-only answers</span></div></div><button className="btn-ghost" disabled={pending||!messages.length} onClick={()=>setMessages([])}>Clear chat</button></div>
        {messages.length===0?<div className="space-y-4 py-2"><h3 className="text-lg font-semibold">What would you like to review?</h3><p className="text-sm text-muted">Choose a suggestion or ask a similar question. This local copilot matches supported intents and retrieves your own saved information; it is not a general-purpose AI or medical advisor.</p><div className="grid gap-2 sm:grid-cols-2">{SUGGESTIONS.map(({intent,text,icon:Icon})=><button key={intent} className="btn-ghost !justify-start text-left !p-3 min-w-0" disabled={pending} onClick={()=>send({intent,text})}><Icon size={17} className="shrink-0 text-lav"/><span className="min-w-0">{text}</span></button>)}</div></div>:<>
          <div className="max-h-[540px] min-h-[230px] overflow-y-auto overscroll-contain rounded-xl space-y-4 pr-1" role="log" aria-label="Copilot conversation" aria-live="polite">
            {messages.map((m,i)=>m.role==="user"?<div key={i} className="ml-auto w-fit max-w-[92%] rounded-2xl rounded-tr-sm border border-purple/25 bg-purple/10 px-4 py-3 text-sm break-words">{m.text}</div>:<div key={i} className="flex items-start gap-2"><span className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-line"><Bot size={17} className="text-lav"/></span><div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm border border-line p-3 sm:p-4">{m.role==="error"?<p role="alert" className="text-sm text-red-400">{m.text}</p>:<Reply reply={m.reply} saved={m.saved}/>}</div></div>)}
            {pending&&<div className="text-sm text-muted" role="status">Checking saved information…</div>}
            <div ref={chatEnd}/>
          </div>
          <div className="flex flex-wrap gap-2">{SUGGESTIONS.slice(0,4).map(({intent,text})=><button key={intent} className="btn-ghost !text-xs !py-1.5 !px-2.5" disabled={pending} onClick={()=>send({intent,text})}>{text}</button>)}</div>
        </>}
        <form onSubmit={e=>{e.preventDefault();send({text:question});}} className="space-y-2 border-t border-line pt-3">
          <div className="flex flex-wrap items-center gap-2"><label className="flex items-center gap-2 text-xs text-muted"><CalendarDays size={15}/><span>Reference date</span><input aria-label="Reference date" className="input !w-auto !px-2 !py-1.5" type="date" value={date} max={fmt(new Date())} onChange={e=>e.target.value&&setDate(e.target.value)} disabled={pending}/></label></div>
          <div className="flex gap-2"><input ref={inputRef} aria-label="Ask the copilot" className="input min-w-0 flex-1" required maxLength={300} value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Ask about your workout or meal plan…" disabled={pending}/><button aria-label="Send question" className="btn !px-3" disabled={pending||!question.trim()}><Send size={18}/><span className="hidden sm:inline">Send</span></button></div>
          {memoryEnabled&&<label className="flex items-start gap-2 text-xs text-muted"><input className="mt-0.5 h-4 w-4 accent-purple" type="checkbox" checked={save} onChange={e=>setSave(e.target.checked)} disabled={pending}/>Save eligible replies to my history (raw messages and private check-ins aren't saved)</label>}
          <p className="text-xs text-muted">Questions stay in this current chat unless you choose to save supported replies. Avoid entering passwords or private medical details.</p>
        </form>
      </section>
      <aside className="space-y-4">
        <section className="card space-y-4"><div className="flex items-center justify-between gap-2"><div className="flex items-center gap-2"><LockKeyhole size={19} className="text-lav"/><h2 className="font-semibold">Copilot memory</h2></div><span className={`text-xs rounded-full px-2 py-1 ${memoryEnabled?"bg-mint/10 text-mint":"bg-line text-muted"}`}>{memoryEnabled?"On":"Off"}</span></div>
          <p className="text-sm text-muted">Opt in to remember your selected preferences and chosen replies between sessions. Memory is never used to set body-weight, food or training targets.</p>
          <button className={memoryEnabled?"btn-ghost":"btn"} disabled={memoryBusy||pending} onClick={toggle}>{memoryEnabled?"Disable memory":"Enable memory"}</button>
          {memoryEnabled&&!state?.memory_enabled&&<p className="text-sm text-muted">{stateError || "Loading memory preferences…"}</p>}
          {memoryEnabled&&state?.memory_enabled&&<div className="space-y-3 border-t border-line pt-3">
            {stateError&&<p role="alert" className="text-xs text-muted">{stateError} <button className="text-purple" onClick={()=>refresh(true)}>Retry</button></p>}
            <PrefField name="Workout location" values={["any","home","gym","both"]} value={prefs.location} onChange={v=>setPrefs({...prefs,location:v})}/>
            <PrefField name="Recipe preference" values={["any","vegetarian","vegan","eggetarian","non_vegetarian"]} value={prefs.meal_style} onChange={v=>setPrefs({...prefs,meal_style:v})}/>
            <button type="button" className="btn" disabled={memoryBusy||!state?.memory_enabled} onClick={savePrefs}>Save preferences</button>
          </div>}
          <div className="border-t border-line pt-3 space-y-2"><p className="text-xs text-muted">Disable memory to stop using saved preferences and history. Delete them below to remove the stored data.</p>{confirm==="memory"?<div className="flex flex-wrap gap-2"><button className="btn !bg-red-600" disabled={memoryBusy||pending} onClick={()=>erase("memory")}>Confirm delete memory</button><button className="btn-ghost" onClick={()=>setConfirm("")}>Cancel</button></div>:<button className="btn-ghost text-red-400" disabled={memoryBusy||pending} onClick={()=>setConfirm("memory")}><Trash2 size={15}/>Delete preferences & replies</button>}</div>
        </section>
        <section className="card space-y-3"><div className="flex gap-2 items-center"><History size={19} className="text-mint"/><h2 className="font-semibold">Saved replies</h2></div>
          {!memoryEnabled?<p className="text-sm text-muted">Enable optional memory and select the save checkbox to keep eligible replies.</p>:!state?<p className="text-sm text-muted">{stateError || "Loading saved replies…"}</p>:!state.history.length?<p className="text-sm text-muted">Nothing saved yet.</p>:<>
            <p className="text-xs text-muted">Up to {state.history_limit} recent replies. Original questions are not stored.</p>
            <div className="max-h-80 overflow-y-auto space-y-2">{state.history.map(item=><div key={item.id} className="rounded-xl border border-line p-3 space-y-2"><div className="flex items-start gap-2"><details className="min-w-0 flex-1"><summary className="cursor-pointer text-sm font-medium break-words">{item.question}</summary><p className="text-xs text-muted py-2">{item.date}</p><Reply reply={item.reply}/></details><button className="btn-ghost !p-2 text-red-400" aria-label="Delete saved reply" disabled={memoryBusy} onClick={()=>deleteReply(item.id)}><Trash2 size={14}/></button></div></div>)}</div>
          </>}
          {confirm==="history"?<div className="flex flex-wrap gap-2"><button className="btn !bg-red-600" disabled={memoryBusy||pending} onClick={()=>erase("history")}>Confirm clear history</button><button className="btn-ghost" onClick={()=>setConfirm("")}>Cancel</button></div>:<button className="btn-ghost text-red-400" disabled={memoryBusy||pending} onClick={()=>setConfirm("history")}>Clear saved history</button>}
        </section>
        <section className="card space-y-2"><h2 className="font-semibold">Private journal access</h2><p className="text-sm text-muted">{journalAllowed?"You enabled read-only access to selected sleep and recovery fields. Private journal replies are never saved in chat history.":"Off. Your sleep and recovery records remain private unless you enable both journal tracking and copilot access in Settings."} Menstrual records are not read by the copilot.</p><Link className="btn-ghost" to="/settings">Manage consent</Link></section>
      </aside>
    </div>
  </div>;
}
