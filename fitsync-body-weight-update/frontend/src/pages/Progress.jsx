import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, CheckCircle2, Dumbbell, Heart } from "lucide-react";
import api, { errMsg } from "../api";
import { fmt, addDays, parse, label } from "../lib";

export default function Progress() {
  const [range, setRange] = useState("30");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [exercise, setExercise] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true; setError(""); setData(null); setExercise("");
    const today = new Date();
    api.get("/progress", { params: { start: fmt(addDays(today, 1 - Number(range))), end: fmt(today) } })
      .then((r) => { if (active) setData(r.data); })
      .catch((e) => { if (active) setError(errMsg(e)); });
    return () => { active = false; };
  }, [range, reload]);
  const names = [...new Set(data?.exercises.map((x) => x.name) || [])].sort();
  const records = data?.exercises.filter((x) => !exercise || x.name === exercise) || [];
  const readable = (s) => parse(s).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  return <div className="mx-auto max-w-6xl space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-bold md:text-3xl">My Progress</h1><p className="mt-1 text-sm text-muted">Review your workout history and how you felt, at your own pace.</p></div>
      <label className="flex items-center gap-2 text-sm text-muted"><CalendarDays size={18}/><select aria-label="Date range" className="input !w-auto" value={range} onChange={(e) => setRange(e.target.value)}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="365">Last year</option></select></label>
    </div>
    {error ? <div role="alert" className="card text-sm">{error} <button className="text-purple" onClick={() => setReload((n) => n + 1)}>Retry</button></div> : !data ? <div className="card text-sm text-muted">Loading workout history…</div> : <>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card space-y-2"><CheckCircle2 size={20} className="text-mint"/><p className="text-xs text-muted">Completed sessions</p><p className="text-3xl font-bold">{data.completed}</p></div>
        <div className="card space-y-2"><Heart size={20} className="text-lav"/><p className="text-xs text-muted">Skipped sessions</p><p className="text-3xl font-bold">{data.skipped}</p><p className="text-xs text-muted">Taking breaks is okay.</p></div>
        <div className="card space-y-2"><Dumbbell size={20} className="text-purple"/><p className="text-xs text-muted">Exercises recorded</p><p className="text-3xl font-bold">{names.length}</p></div>
      </div>
      <section className="card space-y-4">
        <h2 className="font-semibold">Workout history</h2>
        {data.sessions.length === 0 ? <div className="rounded-xl bg-line/30 p-4 text-sm text-muted">No completed or skipped sessions recorded in this period. <Link className="text-purple" to="/workouts">View workouts</Link></div> : <div className="space-y-2">{data.sessions.map((x) => <div key={x.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3"><div><p className="text-sm font-medium">{x.title}</p><p className="text-xs text-muted">{readable(x.date)}{x.duration_s != null ? ` · ${Math.round(x.duration_s / 60)} min recorded` : ""}</p></div><span className={`rounded-full px-3 py-1 text-xs ${x.status === "completed" ? "bg-mint/10 text-mint" : "bg-line text-muted"}`}>{label(x.status)}</span></div>)}</div>}
      </section>
      <section className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Exercise log</h2><select aria-label="Filter by exercise" className="input !w-auto max-w-full" value={exercise} onChange={(e) => setExercise(e.target.value)}><option value="">All exercises</option>{names.map((n) => <option key={n}>{n}</option>)}</select></div>
        <p className="text-xs text-muted">Resistance below is the amount recorded during a past workout, not a new weight target.</p>
        {!records.length ? <p className="text-sm text-muted">No exercise logs in this date range.</p> : <div className="space-y-3">{records.map((x) => <article key={x.id} className="rounded-xl border border-line p-3"><div className="flex items-center justify-between gap-2"><p className="text-sm font-medium">{x.name}</p><span className="text-xs text-muted">{readable(x.date)}</span></div><div className="mt-2 flex flex-wrap gap-2">{x.sets.map((s, i) => <span key={i} className="rounded-lg bg-line/40 px-2 py-1 text-xs"><span className="text-muted">Set {i + 1}: </span>{s.reps} reps{s.weight != null ? ` · ${s.weight} kg` : ""}</span>)}</div>{x.difficulty && <p className="mt-2 text-xs text-muted">Recorded difficulty: {label(x.difficulty)}</p>}{(x.pain || x.discomfort) && <p className="mt-2 text-xs text-lav">Discomfort recorded. Consider resting and getting appropriate guidance before continuing.</p>}</article>)}</div>}
      </section>
    </>}
    <div className="text-xs text-muted">Exercise resistance is separate from a body-weight record. <Link to="/health-record" className="text-purple">Manage optional private health record</Link></div>
    <section className="card space-y-2"><h2 className="font-semibold">Training at your own pace</h2><p className="text-sm text-muted">This history is for reflection, not for setting automatic resistance increases. A qualified trainer can help you decide when a change is right for you.</p></section>
  </div>;
}
