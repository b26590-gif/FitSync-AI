import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Check } from "lucide-react";
import api, { errMsg } from "../api";
import { useApp } from "../context/AppContext";

const EXPERIENCE = [["complete_beginner", "Complete Beginner", "Brand new to exercise"], ["beginner", "Beginner", "Some experience, still learning"],
  ["intermediate", "Intermediate", "Comfortable with regular training"], ["advanced", "Advanced", "Years of consistent training"]];
const GOALS = [["improve_strength", "Improve strength"], ["improve_stamina", "Improve stamina"], ["improve_flexibility", "Improve flexibility"],
  ["build_consistency", "Build exercise consistency"], ["improve_mobility", "Improve mobility"], ["general_wellness", "General fitness and wellness"]];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const EQUIP = [["dumbbells", "Dumbbells"], ["bands", "Resistance bands"], ["bench", "Bench"], ["machines", "Gym machines"], ["barbell", "Barbell"],
  ["stationary_bike", "Stationary bike"], ["treadmill", "Treadmill"], ["mat", "Yoga mat"]];
const PREFS = [["strength", "Strength"], ["cardio", "Cardio"], ["yoga", "Yoga"], ["mobility", "Mobility"], ["stretching", "Stretching"], ["walking", "Walking"], ["cycling", "Cycling"]];
const DIET = [["vegetarian", "Vegetarian"], ["non_vegetarian", "Non-vegetarian"], ["vegan", "Vegan"], ["eggetarian", "Eggetarian"]];
const CUISINE = [["indian", "Indian"], ["south_indian", "South Indian"], ["other", "Other"]];
const AGES = [["13_17", "13–17"], ["18_29", "18–29"], ["30_44", "30–44"], ["45_59", "45–59"], ["60_plus", "60+"]];

const Chip = ({ on, onClick, children }) => (
  <button type="button" aria-pressed={on} onClick={onClick}
    className={`rounded-xl border px-3 py-2 text-sm transition ${on ? "border-purple bg-purple/15 font-semibold text-purple" : "border-line hover:bg-purple/10"}`}>
    {on && <Check size={14} className="mr-1 inline" />}{children}
  </button>
);

export default function Onboarding() {
  const { user, setUser, toast } = useApp(); const nav = useNavigate();
  const [step, setStep] = useState(0); const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ name: user?.name || "", age_group: user?.age_group || "18_29", experience: "", goals: [], days: [0, 2, 4], duration: 30,
    location: "home", equipment: [], exercise_prefs: [], limitations: "", diet: [], cuisines: [], allergies: "", bedtime: "22:30", wake_time: "06:30", cycle_tracking: false });
  const toggle = (k, v) => setF((s) => ({ ...s, [k]: s[k].includes(v) ? s[k].filter((x) => x !== v) : [...s[k], v] }));
  const multi = (k, opts) => <div className="flex flex-wrap gap-2">{opts.map(([v, l]) => <Chip key={v} on={f[k].includes(v)} onClick={() => toggle(k, v)}>{l}</Chip>)}</div>;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const steps = [
    { title: "Let's start with you", ok: f.name.trim(), body: (<div className="space-y-4">
      <input className="input" placeholder="Your name" value={f.name} onChange={set("name")} aria-label="Name" />
      <div><p className="mb-2 text-sm text-muted">Age group</p><div className="flex flex-wrap gap-2">{AGES.map(([v, l]) => <Chip key={v} on={f.age_group === v} onClick={() => setF({ ...f, age_group: v })}>{l}</Chip>)}</div></div></div>) },
    { title: "What's your fitness experience?", ok: f.experience, body: (<div className="grid gap-2">{EXPERIENCE.map(([v, l, d]) => (
      <button key={v} type="button" onClick={() => setF({ ...f, experience: v })} className={`rounded-xl border p-3 text-left transition ${f.experience === v ? "border-purple bg-purple/15" : "border-line hover:bg-purple/10"}`}>
        <span className="font-semibold">{l}</span><span className="block text-sm text-muted">{d}</span></button>))}</div>) },
    { title: "What would you like to work on?", sub: "Pick as many as you like.", ok: f.goals.length, body: multi("goals", GOALS) },
    { title: "When can you work out?", sub: "Pick up to 6 days. Rest days are part of the plan.", ok: f.days.length >= 1 && f.days.length <= 6, body: (<div className="space-y-5">
      <div className="flex flex-wrap gap-2">{DAYS.map((d, i) => <Chip key={d} on={f.days.includes(i)} onClick={() => toggle("days", i)}>{d}</Chip>)}</div>
      <label className="block text-sm"><span className="text-muted">Session length: <b className="text-ink">{f.duration} min</b></span>
        <input type="range" min={10} max={90} step={5} value={f.duration} onChange={(e) => setF({ ...f, duration: +e.target.value })} className="mt-2 w-full accent-purple" /></label></div>) },
    { title: "Where will you train?", ok: true, body: (<div className="space-y-5">
      <div className="flex gap-2">{[["home", "At home"], ["gym", "At a gym"], ["both", "Both"]].map(([v, l]) => <Chip key={v} on={f.location === v} onClick={() => setF({ ...f, location: v })}>{l}</Chip>)}</div>
      <div><p className="mb-2 text-sm text-muted">Equipment you can use (optional)</p>{multi("equipment", EQUIP)}</div></div>) },
    { title: "Preferences and limitations", ok: true, body: (<div className="space-y-5">
      <div><p className="mb-2 text-sm text-muted">Activities you enjoy (optional)</p>{multi("exercise_prefs", PREFS)}</div>
      <label className="block text-sm"><span className="text-muted">Injuries or mobility limitations (optional, kept private)</span>
        <textarea className="input mt-1" rows={3} maxLength={500} value={f.limitations} onChange={set("limitations")} /></label></div>) },
    { title: "Food and sleep", ok: true, body: (<div className="space-y-5">
      <div><p className="mb-2 text-sm text-muted">Dietary preference</p>{multi("diet", DIET)}</div>
      <div><p className="mb-2 text-sm text-muted">Cuisine</p>{multi("cuisines", CUISINE)}</div>
      <label className="block text-sm"><span className="text-muted">Food allergies (comma separated)</span><input className="input mt-1" value={f.allergies} onChange={set("allergies")} /></label>
      <div className="grid grid-cols-2 gap-3"><label className="text-sm"><span className="text-muted">Usual bedtime</span><input type="time" className="input mt-1" value={f.bedtime} onChange={set("bedtime")} /></label>
        <label className="text-sm"><span className="text-muted">Usual wake-up</span><input type="time" className="input mt-1" value={f.wake_time} onChange={set("wake_time")} /></label></div></div>) },
    { title: "Period tracking (optional)", ok: true, body: (<div className="space-y-4">
      <p className="text-sm text-muted">A private tracker that can help you adjust workouts to how you actually feel. It is never required, never shared, and you can turn it off any time in Settings.</p>
      <div className="flex gap-2"><Chip on={f.cycle_tracking} onClick={() => setF({ ...f, cycle_tracking: true })}>Yes, enable it</Chip>
        <Chip on={!f.cycle_tracking} onClick={() => setF({ ...f, cycle_tracking: false })}>No, skip</Chip></div></div>) },
  ];
  const last = step === steps.length - 1; const s = steps[step];

  const finish = async () => {
    setBusy(true);
    try {
      await api.post("/profile/onboarding", { ...f, allergies: f.allergies.split(",").map((a) => a.trim()).filter(Boolean) });
      setUser({ ...user, name: f.name, onboarded: true }); toast("Your starter plan is ready!", "success"); nav("/");
    } catch (x) { toast(errMsg(x), "error"); } finally { setBusy(false); }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="card w-full max-w-xl space-y-6 !p-7">
        <div><div className="mb-2 flex justify-between text-xs text-muted"><span>Step {step + 1} of {steps.length}</span></div>
          <div className="h-1.5 rounded-full bg-line"><motion.div className="h-full rounded-full bg-gradient-to-r from-purple to-mint" animate={{ width: `${((step + 1) / steps.length) * 100}%` }} /></div></div>
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} className="space-y-4">
            <div><h1 className="text-2xl font-bold">{s.title}</h1>{s.sub && <p className="text-sm text-muted">{s.sub}</p>}</div>{s.body}
          </motion.div>
        </AnimatePresence>
        <div className="flex justify-between">
          <button className="btn-ghost" disabled={step === 0} onClick={() => setStep(step - 1)}><ChevronLeft size={16} />Back</button>
          {last ? <button className="btn" disabled={busy} onClick={finish}>{busy ? "Building your plan…" : "Create my plan"}</button>
            : <button className="btn" disabled={!s.ok} onClick={() => setStep(step + 1)}>Next<ChevronRight size={16} /></button>}
        </div>
      </div>
    </div>
  );
}
