import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Pause, Play, Check, Plus, ArrowLeft, Timer } from "lucide-react";
import api, { errMsg } from "../api";
import { useApp } from "../context/AppContext";
import Swap from "../components/Swap";
import { clock, LIB_TYPE } from "../lib";

const mk = (e) => { const timed = !/sets/.test(e.prescription); const n = parseInt(e.prescription.match(/\d/)?.[0]) || 2;
  return { name: e.name, prescription: e.prescription, timed, skipped: e.skipped, done: false, difficulty: "", level: "", note: "", sets: timed ? [] : [...Array(n)].map(() => ({ reps: "", weight: "", done: false })) }; };
const prevText = (p) => p && `Last time: ${p.sets.map((s) => `${s.reps}${s.weight ? ` × ${s.weight}kg` : ""}`).join(", ") || "completed"}`;

export default function LiveWorkout() {
  const { id } = useParams(); const { toast } = useApp();
  const [s, setS] = useState(null); const [prev, setPrev] = useState({}); const [logs, setLogs] = useState([]);
  const [secs, setSecs] = useState(0); const [running, setRunning] = useState(true); const [rest, setRest] = useState(0); const [restLen, setRestLen] = useState(60);
  const [fin, setFin] = useState({ energy: 3, note: "" }); const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get(`/workouts/${id}`).then(async (r) => {
      setS(r.data.session); setPrev(r.data.previous); setLogs(r.data.session.exercises.map(mk));
      if (r.data.session.status === "planned") api.post(`/workouts/${id}/start`).catch(() => {});
    }).catch((x) => toast(errMsg(x), "error"));
  }, [id, toast]);
  useEffect(() => { const t = setInterval(() => { if (running) setSecs((v) => v + 1); setRest((v) => (v > 0 ? v - 1 : 0)); }, 1000); return () => clearInterval(t); }, [running]);
  const upd = (i, patch) => setLogs((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const updSet = (i, k, patch) => setLogs((l) => l.map((x, j) => (j === i ? { ...x, sets: x.sets.map((y, m) => (m === k ? { ...y, ...patch } : y)) } : x)));
  const swap = async (i, name) => { try { const { data } = await api.post(`/workouts/${id}/replace`, { index: i, name }); setS(data.session); upd(i, { name }); } catch (x) { toast(errMsg(x), "error"); } };
  const finish = async () => {
    setBusy(true);
    try {
      const exercises = logs.map((l) => ({ name: l.name, skipped: l.skipped, completed: !l.skipped && (l.timed ? l.done : l.sets.some((x) => x.done)), difficulty: l.difficulty || null,
        discomfort: l.level === "discomfort", pain: l.level === "pain", note: l.note,
        sets: l.sets.filter((x) => x.done).map((x) => ({ reps: parseInt(x.reps) || 0, weight: x.weight === "" ? null : Number(x.weight), rest_s: restLen })) }));
      const { data } = await api.post(`/workouts/${id}/log`, { exercises, duration_s: secs, energy: fin.energy, note: fin.note });
      setS(data.session); setRunning(false);
    } catch (x) { toast(errMsg(x), "error"); } finally { setBusy(false); }
  };
  if (!s) return <div className="h-40 animate-pulse rounded-2xl bg-line" />;
  if (s.status === "completed") {
    const m = s.summary; return (
      <div className="mx-auto max-w-xl space-y-4">
        <h1 className="text-2xl font-bold">Workout complete 🎉</h1>
        <div className="card grid grid-cols-2 gap-4 text-center">{[["Time", clock(m.duration_s)], ["Exercises", m.exercises_done], ["Sets", m.total_sets], ["Volume", `${m.total_volume} kg`]].map(([k, v]) => (
          <div key={k}><p className="text-2xl font-bold text-mint">{v}</p><p className="text-xs text-muted">{k}</p></div>))}</div>
        <div className={`card text-sm ${m.progression_hold ? "border-lav/60" : ""}`}>{m.message}</div>
        <Link to="/workouts" className="btn w-full">Back to workouts</Link></div>);
  }
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-10">
      <Link to="/workouts" className="inline-flex items-center gap-1 text-sm text-muted hover:text-purple"><ArrowLeft size={14} />Workouts</Link>
      <div className="card sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="font-bold">{s.title}</h1><p className="text-xs text-muted">{s.warmup}</p></div>
        <div className="flex items-center gap-3"><span className="font-mono text-xl text-mint" aria-label="Workout time">{clock(secs)}</span>
          <button className="btn-ghost !px-3" onClick={() => setRunning(!running)} aria-label={running ? "Pause" : "Resume"}>{running ? <Pause size={16} /> : <Play size={16} />}</button></div>
        <div className="flex w-full items-center gap-2 text-sm"><Timer size={14} className="text-lav" />
          {rest > 0 ? <span className="font-mono text-lav">Rest {clock(rest)}</span> : <span className="text-muted">Rest timer</span>}
          {[30, 60, 90].map((n) => <button key={n} className={`rounded-lg border px-2 py-0.5 text-xs ${restLen === n ? "border-lav text-lav" : "border-line text-muted"}`} onClick={() => { setRestLen(n); setRest(n); }}>{n}s</button>)}
          {rest > 0 && <button className="text-xs text-muted underline" onClick={() => setRest(0)}>Skip rest</button>}</div></div>
      {logs.map((l, i) => (
        <div key={i} className={`card space-y-3 ${l.skipped ? "opacity-50" : ""}`}>
          <div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="font-semibold">{l.name}</h2><p className="text-xs text-mint">{l.prescription}</p>
            {prev[l.name] && <p className="text-xs text-muted">{prevText(prev[l.name])}</p>}</div>
            <div className="flex gap-3 text-xs"><Swap type={LIB_TYPE[s.type]} current={l.name} onPick={(n) => swap(i, n)} />
              <button className="text-muted hover:text-purple" onClick={() => upd(i, { skipped: !l.skipped })}>{l.skipped ? "Undo skip" : "Skip"}</button></div></div>
          {!l.skipped && (<>
            {l.timed ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-purple" checked={l.done} onChange={(e) => upd(i, { done: e.target.checked })} />Completed</label> : (
              <div className="space-y-2">{l.sets.map((x, k) => (
                <div key={k} className="flex items-center gap-2"><span className="w-12 text-xs text-muted">Set {k + 1}</span>
                  <input className="input !w-20" inputMode="numeric" placeholder="Reps" aria-label={`Set ${k + 1} reps`} value={x.reps} onChange={(e) => updSet(i, k, { reps: e.target.value })} />
                  <input className="input !w-24" inputMode="decimal" placeholder="Weight kg" aria-label={`Set ${k + 1} weight`} value={x.weight} onChange={(e) => updSet(i, k, { weight: e.target.value })} />
                  <button className={`rounded-lg border p-2 ${x.done ? "border-mint bg-mint/20 text-mint" : "border-line text-muted"}`} aria-label={`Complete set ${k + 1}`} aria-pressed={x.done}
                    onClick={() => { updSet(i, k, { done: !x.done }); if (!x.done) setRest(restLen); }}><Check size={16} /></button></div>))}
                <button className="text-xs text-muted hover:text-purple" onClick={() => upd(i, { sets: [...l.sets, { reps: "", weight: "", done: false }] })}><Plus size={12} className="mr-1 inline" />Add set</button></div>)}
            <div className="flex flex-wrap gap-2">
              <select className="input !w-auto !py-1.5 text-xs" value={l.difficulty} onChange={(e) => upd(i, { difficulty: e.target.value })} aria-label="Perceived difficulty">
                <option value="">How did it feel?</option><option value="easy">Easy</option><option value="right">Just right</option><option value="hard">Hard</option></select>
              <select className="input !w-auto !py-1.5 text-xs" value={l.level} onChange={(e) => upd(i, { level: e.target.value })} aria-label="Discomfort or pain">
                <option value="">No discomfort</option><option value="discomfort">Mild discomfort</option><option value="pain">Pain</option></select>
              <input className="input !py-1.5 text-xs" placeholder="Notes" value={l.note} onChange={(e) => upd(i, { note: e.target.value })} aria-label="Notes" /></div>
            {l.level === "pain" && <p className="text-xs text-lav">Stop this exercise if it hurts. Swapping to a gentler option is a good choice.</p>}</>)}
        </div>))}
      <div className="card space-y-3"><h2 className="font-semibold">Finish up</h2>
        <label className="block text-sm"><span className="text-muted">Energy level: <b className="text-ink">{fin.energy}/5</b></span>
          <input type="range" min={1} max={5} value={fin.energy} onChange={(e) => setFin({ ...fin, energy: +e.target.value })} className="mt-1 w-full accent-purple" /></label>
        <textarea className="input" rows={2} placeholder="How was the session? (optional)" value={fin.note} onChange={(e) => setFin({ ...fin, note: e.target.value })} />
        <button className="btn w-full" disabled={busy} onClick={finish}>{busy ? "Saving…" : "Complete workout"}</button></div>
    </div>
  );
}
