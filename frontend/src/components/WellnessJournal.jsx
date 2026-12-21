import { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, ChevronLeft, ChevronRight, LockKeyhole, Trash2 } from "lucide-react";
import api, { errMsg } from "../api";
import { useApp } from "../context/AppContext";
import { fmt, parse, addDays } from "../lib";

export function DateNav({ value, onChange, max = fmt(new Date()) }) {
  const shift = (n) => { const next = fmt(addDays(parse(value), n)); if (next <= max) onChange(next); };
  return <div className="flex flex-wrap items-center gap-2">
    <button type="button" aria-label="Previous day" className="btn-ghost !p-2.5" onClick={() => shift(-1)}><ChevronLeft size={18}/></button>
    <div className="relative flex items-center"><input aria-label="Journal date" className="input !w-auto" type="date" value={value} max={max} onChange={(e) => e.target.value && e.target.value <= max && onChange(e.target.value)}/></div>
    <button type="button" aria-label="Next day" className="btn-ghost !p-2.5 disabled:opacity-40" disabled={value >= max} onClick={() => shift(1)}><ChevronRight size={18}/></button>
    <button className="btn-ghost" onClick={() => onChange(fmt(new Date()))}>Today</button>
  </div>;
}

export function WellnessLinks() {
  return <nav className="flex flex-wrap gap-2" aria-label="Wellness modules">
    <Link className="btn-ghost" to="/nutrition">Meal planner</Link>
    <Link className="btn-ghost" to="/hydration">Hydration</Link>
    <Link className="btn-ghost" to="/sleep">Sleep & recovery</Link>
  </nav>;
}

export function PrivacyControls({ kind, onDeleted, title = "Journal privacy", showToggle = true }) {
  const { user, setUser, toast } = useApp();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const enabled = !!user?.consents?.wellness_tracking;
  const act = async (action, message) => {
    setBusy(true);
    try { await action(); toast(message, "success"); setConfirm(false); }
    catch (e) { toast(errMsg(e), "error"); }
    finally { setBusy(false); }
  };
  const toggle = (on) => act(async () => {
    const r = await api.put("/auth/me", { consents: { wellness_tracking: on } });
    setUser(r.data.user);
  }, on ? "Wellness journaling enabled." : "Wellness journaling disabled.");
  return <section className="card space-y-3">
    <div className="flex items-center gap-2"><LockKeyhole className="text-lav" size={18}/><h2 className="font-semibold">{title}</h2></div>
    {showToggle ? <p className="text-sm text-muted">Hydration, sleep and recovery entries are optional and linked to your account. Turning tracking off keeps saved entries until you delete them. No entries are sent to an AI service.</p> : <p className="text-sm text-muted">Delete these records independently of your sleep entries.</p>}
    <div className="flex flex-wrap gap-2">
      {showToggle && <button className={enabled ? "btn-ghost" : "btn"} disabled={busy} onClick={() => toggle(!enabled)}>{enabled ? "Disable wellness journaling" : "Enable wellness journaling"}</button>}
      {!confirm ? <button className="btn-ghost text-red-400" onClick={() => setConfirm(true)}><Trash2 size={16}/>Delete {kind === "all" ? "all wellness" : kind} records</button> : <>
        <button className="btn !bg-red-600" disabled={busy} onClick={() => act(async () => {await api.delete("/wellness/data/" + kind); onDeleted?.();}, "Journal records deleted.")}>Confirm deletion</button><button className="btn-ghost" onClick={() => setConfirm(false)}>Cancel</button>
      </>}
    </div>
  </section>;
}
export function JournalGate({ title, description, icon: Icon, kind, children }) {
  const { user } = useApp();
  if (!user?.consents?.wellness_tracking) return <div className="max-w-3xl space-y-5">
    <WellnessLinks/>
    <div className="card space-y-3"><Icon size={30} className="text-lav"/><h1 className="text-2xl font-bold">{title}</h1><p className="text-sm text-muted">{description}</p><p className="text-sm text-muted">Choose whether you want to save journal entries. You can use the rest of FitSync without enabling this feature.</p></div>
    <PrivacyControls kind={kind}/>
    {kind === "sleep" && <PrivacyControls kind="recovery" title="Recovery records" showToggle={false}/>}
  </div>;
  return children;
}
