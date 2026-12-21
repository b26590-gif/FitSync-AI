import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Play, CalendarClock, SkipForward, Timer, PauseCircle, PlayCircle, Check } from "lucide-react";
import api, { errMsg } from "../api";
import { useApp } from "../context/AppContext";
import Swap from "../components/Swap";
import { fmt, parse, addDays, monday, LIB_TYPE } from "../lib";

const SKIP = [["tired", "Feeling tired"], ["busy", "Too busy"], ["unwell", "Not feeling well"], ["injury", "Discomfort or injury"], ["period_discomfort", "Period discomfort"], ["low_energy", "Low energy"], ["other", "Other"]];
const BADGE = { planned: "bg-purple/15 text-purple", in_progress: "bg-mint/15 text-mint", completed: "bg-mint/20 text-mint", skipped: "bg-line text-muted" };
const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function Workouts() {
  const { toast } = useApp();
  const [week, setWeek] = useState(monday(new Date())); const [data, setData] = useState(null); const [panel, setPanel] = useState(null);
  const [val, setVal] = useState("");
  const load = useCallback(() => api.get("/workouts", { params: { start: fmt(week), end: fmt(addDays(week, 6)) } }).then((r) => setData(r.data)).catch((x) => toast(errMsg(x), "error")), [week, toast]);
  useEffect(() => { setData(null); load(); }, [load]);
  const act = async (fn, ok) => { try { await fn(); toast(ok, "success"); setPanel(null); load(); } catch (x) { toast(errMsg(x), "error"); } };
  const open = (id, kind, v = "") => { setPanel({ id, kind }); setVal(v); };
  const days = [...Array(7)].map((_, i) => addDays(week, i));
  const today = fmt(new Date());
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">My Workouts</h1>
        <div className="flex items-center gap-2">
          <button className="btn-ghost !px-3" onClick={() => setWeek(addDays(week, -7))} aria-label="Previous week"><ChevronLeft size={16} /></button>
          <span className="text-sm text-muted">{week.toLocaleDateString(undefined, { day: "numeric", month: "short" })} – {addDays(week, 6).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>
          <button className="btn-ghost !px-3" onClick={() => setWeek(addDays(week, 7))} aria-label="Next week"><ChevronRight size={16} /></button>
          <button className="btn-ghost" onClick={() => act(() => api.post("/workouts/plan/pause", { paused: !data?.plan_paused }), data?.plan_paused ? "Plan resumed." : "Plan paused.")}>
            {data?.plan_paused ? <><PlayCircle size={16} />Resume plan</> : <><PauseCircle size={16} />Pause plan</>}</button>
        </div>
      </div>
      {data?.plan_paused && <div className="card border-lav/50 text-sm">Your plan is paused. No new workouts are scheduled, and your history is safe. Resume whenever you're ready.</div>}
      {!data ? <div className="space-y-3">{[...Array(3)].map((_, i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-line" />)}</div> : days.map((d) => {
        const key = fmt(d); const list = data.sessions.filter((s) => s.date === key);
        return (
          <div key={key} className="space-y-2">
            <h2 className={`text-sm font-semibold ${key === today ? "text-purple" : "text-muted"}`}>{WD[(d.getDay() + 6) % 7]} {d.getDate()} {key === today && "· Today"}</h2>
            {list.length === 0 ? <div className="card !py-3 text-sm text-muted">Rest day. Recovery is part of progress.</div> : list.map((s) => (
              <div key={s.id} className="card space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><h3 className="font-semibold">{s.title}</h3><p className="text-xs text-muted">{s.duration} min{s.rescheduled_from && ` · moved from ${parse(s.rescheduled_from).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`}</p></div>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs ${BADGE[s.status]}`}>{s.status.replace("_", " ")}</span></div>
                <ul className="space-y-1 text-sm">{s.exercises.map((e, i) => (
                  <li key={i} className="flex flex-wrap items-center justify-between gap-2"><span className={e.skipped ? "text-muted line-through" : ""}>{e.name}{e.replaced_from && <span className="text-xs text-muted"> (swapped)</span>}</span>
                    <span className="flex items-center gap-3"><span className="text-xs text-mint">{e.prescription}</span>
                      {["planned", "skipped"].includes(s.status) && <Swap type={LIB_TYPE[s.type]} current={e.name} onPick={(name) => act(() => api.post(`/workouts/${s.id}/replace`, { index: i, name }), "Exercise swapped.")} />}</span></li>))}</ul>
                {s.status === "completed" ? <p className="flex items-center gap-1 text-sm text-mint"><Check size={14} />{s.summary?.message}</p> : (
                  <div className="flex flex-wrap gap-2">
                    {s.status !== "skipped" && <Link to={`/workouts/${s.id}/live`} className="btn"><Play size={14} />{s.status === "in_progress" ? "Continue" : "Start"}</Link>}
                    <button className="btn-ghost" onClick={() => open(s.id, "resched", s.date)}><CalendarClock size={14} />{s.status === "skipped" ? "Do it later" : "Reschedule"}</button>
                    {s.status !== "skipped" && <button className="btn-ghost" onClick={() => open(s.id, "skip", "tired")}><SkipForward size={14} />Skip</button>}
                    <button className="btn-ghost" onClick={() => open(s.id, "dur", String(s.duration))}><Timer size={14} />Duration</button></div>)}
                {panel?.id === s.id && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl bg-line/30 p-3">
                    {panel.kind === "resched" && <><input type="date" className="input !w-auto" value={val} onChange={(e) => setVal(e.target.value)} />
                      <button className="btn" onClick={() => act(() => api.post(`/workouts/${s.id}/reschedule`, { date: val }), "Workout rescheduled.")}>Move</button></>}
                    {panel.kind === "skip" && <><select className="input !w-auto" value={val} onChange={(e) => setVal(e.target.value)}>{SKIP.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                      <button className="btn" onClick={() => act(() => api.post(`/workouts/${s.id}/skip`, { reason: val }), "Skipped. No penalty, rest well.")}>Skip workout</button></>}
                    {panel.kind === "dur" && <><input type="number" min={10} max={120} className="input !w-24" value={val} onChange={(e) => setVal(e.target.value)} /><span className="text-sm text-muted">minutes</span>
                      <button className="btn" onClick={() => act(() => api.patch(`/workouts/${s.id}`, { duration: +val }), "Duration updated.")}>Save</button></>}
                    <button className="btn-ghost" onClick={() => setPanel(null)}>Cancel</button>
                    {panel.kind === "skip" && <p className="w-full text-xs text-muted">Skipping is okay. Your plan won't be penalized or doubled up.</p>}
                  </div>)}
              </div>))}
          </div>);
      })}
    </div>
  );
}
