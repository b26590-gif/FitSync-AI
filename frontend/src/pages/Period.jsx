import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, ChevronLeft, ChevronRight, Flower2, Heart, LockKeyhole, Plus, Trash2, Pencil, Droplets, Check } from "lucide-react";
import api, { errMsg } from "../api";
import { useApp } from "../context/AppContext";
import { fmt, parse, addDays, label } from "../lib";

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const SYMPTOMS = ["cramps", "headache", "bloating", "fatigue", "backache", "nausea", "tenderness"];
const OPTIONS = {
  flow: ["not_recorded", "spotting", "light", "moderate", "heavy"],
  energy: ["not_recorded", "low", "okay", "high"],
  mood: ["not_recorded", "calm", "happy", "neutral", "low", "irritable", "anxious"],
  sleep: ["not_recorded", "poor", "okay", "good"]
};
const EMPTY = { flow: "not_recorded", energy: "not_recorded", mood: "not_recorded", sleep: "not_recorded", symptoms: [], notes: "" };
const monthStart = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
const displayDate = (s) => parse(s).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const isPeriod = (d, periods, today) => periods.some((p) => p.start_date <= d && d <= (p.end_date || today));

export default function Period() {
  const { user, setUser, toast } = useApp();
  const enabled = !!user?.consents?.menstrual_tracking;
  const today = fmt(new Date());
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const [selected, setSelected] = useState(today);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [entry, setEntry] = useState(EMPTY);
  const [period, setPeriod] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [reload, setReload] = useState(0);
  const editorRef = useRef(null);
  useEffect(() => { if (period) editorRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [period?.id, !!period]);
  const monthKey = fmt(month).slice(0, 7);
  const refresh = useCallback(() => setReload((n) => n + 1), []);

  useEffect(() => {
    let active = true;
    setData(null); setError("");
    if (!enabled) return;
    api.get("/cycle", { params: { month: monthKey, today } }).then((r) => {
      if (active) setData(r.data);
    }).catch((e) => { if (active) setError(errMsg(e)); });
    return () => { active = false; };
  }, [enabled, user?.id, monthKey, today, reload]);

  const saved = data?.symptoms?.find((s) => s.date === selected);
  useEffect(() => {
    setEntry(saved ? { flow: saved.flow, symptoms: saved.symptoms, energy: saved.energy, mood: saved.mood, sleep: saved.sleep, notes: saved.notes } : { ...EMPTY, symptoms: [] });
  }, [saved, selected]);

  const chooseMonth = (step) => {
    const d = new Date(month.getFullYear(), month.getMonth() + step, 1);
    setMonth(d); setSelected(fmt(d));
  };
  const run = async (action, message) => {
    setBusy(true);
    try { await action(); toast(message, "success"); refresh(); return true; }
    catch (e) { toast(errMsg(e), "error"); return false; }
    finally { setBusy(false); }
  };
  const toggle = async (value) => {
    if (await run(async () => {
      const r = await api.put("/auth/me", { consents: { menstrual_tracking: value } });
      setUser(r.data.user);
    }, value ? "Period tracking enabled." : "Period tracking paused.")) {
      setData(null); setPeriod(null); setConfirm(""); setEntry(EMPTY);
    }
  };
  const erase = async () => {
    if (await run(() => api.delete("/cycle/data"), "Period and symptom history deleted.")) {
      setConfirm(""); setEntry(EMPTY); setPeriod(null); setData(null);
    }
  };

  if (!enabled) return (
    <div className="max-w-3xl space-y-5">
      <div><h1 className="text-2xl font-bold">Period Tracker</h1><p className="text-muted text-sm mt-1">An optional, private space for menstrual wellness.</p></div>
      <div className="card space-y-5">
        <div className="grid h-14 w-14 place-items-center rounded-2xl bg-lav/15"><Flower2 className="text-lav" size={28} /></div>
        <h2 className="text-xl font-semibold">Track your cycle, on your terms</h2>
        <p className="text-sm text-muted">Record period dates, symptoms and how you're feeling. Your entries are linked only to your own account. They are not sent to an AI service or shared with external calendars.</p>
        <button className="btn" disabled={busy} onClick={() => toggle(true)}><LockKeyhole size={17} />Enable period tracking</button>
        <p className="text-xs text-muted">You can disable tracking or delete your entries at any time. Only enable this if you're comfortable storing this information.</p>
      </div>
      <div className="card space-y-3">
        <h2 className="font-semibold">Previously saved data</h2>
        <p className="text-sm text-muted">Disabling tracking keeps existing entries until you delete them.</p>
        {confirm === "all" ? <div className="flex flex-wrap gap-2"><button disabled={busy} className="btn !bg-red-600" onClick={erase}>Confirm deletion</button><button className="btn-ghost" onClick={() => setConfirm("")}>Cancel</button></div> : <button className="btn-ghost text-red-400" onClick={() => setConfirm("all")}><Trash2 size={16} />Delete all menstrual records</button>}
      </div>
    </div>
  );

  const periods = data?.periods || [];
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const days = Array.from({ length: Math.ceil((offset + count) / 7) * 7 }, (_, i) => addDays(first, i - offset));
  const active = periods.find((p) => p.end_date === null);
  const todayEntry = data?.today_entry;
  const comfort = todayEntry && (todayEntry.energy === "low" || todayEntry.symptoms.length > 0 || todayEntry.sleep === "poor");
  const savePeriod = async (e) => {
    e.preventDefault();
    const body = { start_date: period.start_date, end_date: period.end_date || null };
    if (await run(() => period.id ? api.put(`/cycle/periods/${period.id}`, body) : api.post("/cycle/periods", body), "Period entry saved.")) setPeriod(null);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><div className="flex items-center gap-2 text-xs font-medium text-lav"><LockKeyhole size={13} /> PRIVATE JOURNAL</div><h1 className="mt-1 text-2xl font-bold md:text-3xl">Period Tracker</h1><p className="mt-1 text-sm text-muted">Your cycle, symptoms and daily wellbeing.</p></div>
        <button className="btn" disabled={busy || !data} onClick={() => setPeriod({ start_date: selected > today ? today : selected, end_date: "" })}><Plus size={18}/>Log period</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card space-y-2"><Flower2 size={18} className="text-lav"/><p className="text-xs text-muted">Last recorded start</p><p className="text-xl font-bold">{periods.length ? displayDate(periods[0].start_date) : "Not recorded"}</p>{active && <p className="text-xs text-mint">Ongoing period</p>}</div>
        <div className="card space-y-2"><CalendarDays size={18} className="text-purple"/><p className="text-xs text-muted">Next estimated start</p><p className="text-xl font-bold">{data?.estimate ? displayDate(data.estimate.date) : "No future estimate"}</p><p className="text-xs text-muted">{data?.estimate ? `Based on ${data.estimate.recorded_intervals} recorded intervals; dates can vary.` : "Needs at least three starts and a completed latest entry; an estimate is not shown after its date passes."}</p></div>
        <div className="card space-y-2"><Heart size={18} className="text-mint"/><p className="text-xs text-muted">Today's check-in</p><p className="text-xl font-bold">{todayEntry ? "Recorded" : "Optional"}</p><button className="text-sm font-medium text-purple" onClick={() => {setMonth(monthStart(new Date())); setSelected(today);}}>Go to today</button></div>
      </div>
      {error && <div role="alert" className="card border-red-400/50 text-sm">{error} <button className="ml-2 text-purple" onClick={refresh}>Retry</button></div>}
      <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <section className="card space-y-4">
          <div className="flex items-center justify-between gap-2">
            <button aria-label="Previous month" className="btn-ghost !px-2.5" onClick={() => chooseMonth(-1)}><ChevronLeft size={18}/></button>
            <h2 className="font-semibold">{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h2>
            <button aria-label="Next month" className="btn-ghost !px-2.5" onClick={() => chooseMonth(1)}><ChevronRight size={18}/></button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center sm:gap-2">
            {WEEK.map((d) => <div key={d} className="pb-1 text-xs text-muted">{d}</div>)}
            {days.map((d) => {
              const key = fmt(d), inMonth = d.getMonth() === month.getMonth();
              const loggedPeriod = isPeriod(key, periods, today);
              const predicted = key === data?.estimate?.date;
              const hasSymptom = data?.symptoms.some((x) => x.date === key);
              return <button key={key} disabled={!inMonth} aria-label={`${displayDate(key)}${loggedPeriod ? ", recorded period" : ""}${predicted ? ", estimated period start" : ""}${hasSymptom ? ", check-in recorded" : ""}`} aria-pressed={key === selected} onClick={() => setSelected(key)} className={`relative flex min-h-10 flex-col items-center justify-center rounded-lg border text-sm sm:min-h-14 ${!inMonth ? "opacity-25" : "hover:border-purple"} ${key === selected ? "!border-purple ring-1 ring-purple" : "border-transparent"} ${loggedPeriod ? "bg-pink-500/15 text-pink-400" : predicted ? "border-dashed !border-lav text-lav" : "bg-line/30"} ${key === today ? "font-bold" : ""}`}>
                {d.getDate()}
                <span className="flex h-2 items-center gap-1">{key === today && <span className="h-1 w-1 rounded-full bg-purple"/>}{hasSymptom && <span className="h-1.5 w-1.5 rounded-full bg-mint"/>}</span>
              </button>;
            })}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted">
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-pink-500/25"/>Recorded period</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-dashed border-lav"/>Estimated start</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-mint"/>Check-in</span>
          </div>
          <p className="text-xs text-muted">Calendar estimates are only approximations, not medical or fertility guidance.</p>
          {!data && !error && <p role="status" className="text-sm text-muted">Loading journal…</p>}
        </section>
        <section className="card space-y-4">
          <div><h2 className="font-semibold">Daily check-in</h2><p className="text-sm text-muted">{displayDate(selected)}</p></div>
          {selected > today ? <p className="text-sm text-muted">Choose today or an earlier date to record how you felt.</p> : !data ? <p className="text-sm text-muted">Journal not ready.</p> : <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); await run(() => api.put(`/cycle/symptoms/${selected}`, entry), "Check-in saved."); }}>
            <div className="grid grid-cols-2 gap-3">
              {Object.entries(OPTIONS).map(([key, values]) => <label key={key} className="space-y-1"><span className="block text-xs text-muted">{label(key)}</span><select className="input" value={entry[key]} onChange={(e) => setEntry((old) => ({...old, [key]: e.target.value}))}>{values.map((v) => <option key={v} value={v}>{label(v)}</option>)}</select></label>)}
            </div>
            <fieldset><legend className="mb-2 text-xs text-muted">Symptoms (optional)</legend><div className="flex flex-wrap gap-2">{SYMPTOMS.map((s) => <button type="button" key={s} aria-pressed={entry.symptoms.includes(s)} className={`rounded-full border px-3 py-1.5 text-xs ${entry.symptoms.includes(s) ? "border-purple bg-purple/15 text-purple" : "border-line text-muted"}`} onClick={() => setEntry((old) => ({ ...old, symptoms: old.symptoms.includes(s) ? old.symptoms.filter((x) => x !== s) : [...old.symptoms, s] }))}>{label(s)}</button>)}</div></fieldset>
            <label className="block space-y-1"><span className="text-xs text-muted">Private notes</span><textarea className="input resize-y" rows={2} maxLength={500} value={entry.notes} onChange={(e) => setEntry((old) => ({ ...old, notes: e.target.value }))} placeholder="Anything you'd like to remember"/></label>
            <div className="flex flex-wrap gap-2"><button className="btn" type="submit" disabled={busy}><Check size={16}/>Save check-in</button>{saved && <button type="button" className="btn-ghost text-red-400" disabled={busy} onClick={() => setConfirm("symptom:" + selected)}><Trash2 size={15}/>Delete</button>}</div>
            {confirm === "symptom:" + selected && <div className="flex gap-2"><button type="button" className="btn !bg-red-600" disabled={busy} onClick={async () => { if (await run(() => api.delete(`/cycle/symptoms/${selected}`), "Check-in deleted.")) {setConfirm(""); setEntry(EMPTY);} }}>Confirm</button><button type="button" className="btn-ghost" onClick={() => setConfirm("")}>Cancel</button></div>}
          </form>}
        </section>
      </div>
      {period && <section ref={editorRef} className="card space-y-4 border-purple/40" aria-label="Period entry editor">
        <h2 className="font-semibold">{period.id ? "Edit period dates" : "Record a period"}</h2>
        <form className="space-y-3" onSubmit={savePeriod}>
          <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1"><span className="text-xs text-muted">Start date</span><input required type="date" className="input" max={today} value={period.start_date} onChange={(e) => setPeriod({...period, start_date: e.target.value})}/></label>
          <label className="space-y-1"><span className="text-xs text-muted">End date (leave blank if ongoing)</span><input type="date" className="input" min={period.start_date} max={today} value={period.end_date || ""} onChange={(e) => setPeriod({...period, end_date: e.target.value})}/></label></div>
          <div className="flex gap-2"><button type="submit" disabled={busy} className="btn">Save period</button><button type="button" className="btn-ghost" onClick={() => setPeriod(null)}>Cancel</button></div>
        </form>
      </section>}
      <section className="card space-y-3">
        <div className="flex items-center gap-2"><Heart className="text-mint" size={20}/><h2 className="font-semibold">Movement & recovery</h2></div>
        <p className="text-sm text-muted">{comfort ? "Your check-in mentions symptoms or lower energy. You're free to rest, reschedule, or choose comfortable movement." : "Your schedule can adapt to how you feel. There is no need to change your workouts just because of a calendar date."} No workout changes are made automatically.</p>
        <Link className="btn-ghost" to="/workouts">Review my workout schedule</Link>
      </section>
      <section className="card space-y-3">
        <h2 className="font-semibold">Period history</h2>
        {!periods.length ? <p className="text-sm text-muted">No periods recorded yet. Add dates when you want to.</p> : periods.map((p) => <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          <div className="flex items-center gap-3"><div className="rounded-xl bg-pink-500/10 p-2"><Droplets className="text-pink-400" size={19}/></div><div><p className="font-medium text-sm">{displayDate(p.start_date)} – {p.end_date ? displayDate(p.end_date) : "Ongoing"}</p><p className="text-xs text-muted">{p.end_date ? "Completed entry" : "Add an end date when ready."}</p></div></div>
          <div className="flex gap-2"><button aria-label="Edit period" className="btn-ghost !p-2.5" onClick={() => setPeriod({...p, end_date: p.end_date || ""})}><Pencil size={16}/></button><button aria-label="Delete period" className="btn-ghost !p-2.5 text-red-400" onClick={() => setConfirm(p.id)}><Trash2 size={16}/></button></div>
          {confirm === p.id && <div className="flex w-full gap-2"><span className="self-center text-xs text-muted">Delete this entry?</span><button className="btn !bg-red-600" disabled={busy} onClick={async () => { if (await run(() => api.delete(`/cycle/periods/${p.id}`), "Period deleted.")) setConfirm(""); }}>Delete</button><button className="btn-ghost" onClick={() => setConfirm("")}>Cancel</button></div>}
        </div>)}
      </section>
      <section className="card space-y-3"><h2 className="font-semibold">Privacy controls</h2><p className="text-sm text-muted">Disable the journal to stop tracking, or permanently delete only these records without affecting your workouts.</p>
        <div className="flex flex-wrap gap-2"><button className="btn-ghost" disabled={busy} onClick={() => toggle(false)}>Disable tracking</button>{confirm === "all" ? <><button className="btn !bg-red-600" disabled={busy} onClick={erase}>Confirm delete all records</button><button className="btn-ghost" onClick={() => setConfirm("")}>Cancel</button></> : <button className="btn-ghost text-red-400" onClick={() => setConfirm("all")}><Trash2 size={16}/>Delete journal data</button>}</div>
      </section>
    </div>
  );
}
