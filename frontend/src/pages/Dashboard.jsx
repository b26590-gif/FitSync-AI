import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fmt } from "../lib";
import { motion } from "framer-motion";
import { Dumbbell, Droplets, Moon, Apple, BedDouble, Clock, Flower2, TrendingUp, Bot, FileBarChart } from "lucide-react";
import { LifestyleLinks } from "../components/LifestyleControls";
import api from "../api";
import { useApp } from "../context/AppContext";

const DAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const wellness = [
  { icon: Droplets, title: "Hydration", text: "Optional water journal and history.", c: "text-mint", to: "/hydration" },
  { icon: Moon, title: "Sleep & recovery", text: "Private rest and wellbeing check-ins.", c: "text-lav", to: "/sleep" },
  { icon: Apple, title: "Meal ideas", text: "Plan meals, browse recipes and groceries.", c: "text-mint", to: "/nutrition" },
];
export default function Dashboard() {
  const { user } = useApp(); const [plan, setPlan] = useState(undefined); const [ses, setSes] = useState(null);
  useEffect(() => { api.get("/profile/plan").then((r) => setPlan(r.data.plan)).catch(() => setPlan(null)); }, []);
  useEffect(() => { const t = fmt(new Date()); api.get("/workouts", { params: { start: t, end: t } }).then((r) => setSes(r.data.sessions[0] || null)).catch(() => {}); }, []);
  const h = new Date().getHours();
  const greet = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  const today = (new Date().getDay() + 6) % 7;
  const t = plan?.template?.find((x) => x.day === today);
  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-bold md:text-3xl">{greet}, {user?.name || "there"} 👋</h1>
        <p className="text-muted">Rest days count too. Move in a way that feels good today.</p></div>
      <LifestyleLinks />
      <div className="grid gap-4 lg:grid-cols-3">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="card space-y-3 lg:col-span-2">
          <div className="flex items-center gap-2"><Dumbbell className="text-purple" /><h2 className="font-semibold">Today's workout</h2></div>
          {plan === undefined ? <div className="h-24 animate-pulse rounded-xl bg-line" /> : !t ? <p className="text-sm text-muted">No plan yet. Update your fitness profile in Settings.</p> : (<>
            <div className="flex items-center justify-between"><h3 className="text-xl font-bold">{t.title}</h3>
              {t.duration > 0 && <span className="flex items-center gap-1 text-sm text-muted"><Clock size={14} />{t.duration} min</span>}</div>
            <p className="text-sm text-muted">{t.why}</p>
            {ses && ses.status !== "skipped" && (ses.status === "completed" ? <p className="text-sm font-semibold text-mint">Completed today. Well done!</p> : <Link to={`/workouts/${ses.id}/live`} className="btn w-fit">{ses.status === "in_progress" ? "Continue workout" : "Start workout"}</Link>)}
            {t.type === "rest" ? <p className="flex items-center gap-2 text-sm text-mint"><BedDouble size={16} />Enjoy your recovery. A gentle walk is optional.</p> : (
              <ul className="divide-y divide-line">{t.exercises.map((e) => (
                <li key={e.name} className="py-2"><div className="flex justify-between gap-3"><span className="font-medium">{e.name}</span><span className="text-sm text-mint">{e.prescription}</span></div>
                  <p className="text-xs text-muted">{e.note}</p></li>))}</ul>)}
          </>)}
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.07 }} className="card space-y-3">
          <h2 className="font-semibold">This week</h2>
          {plan?.template ? <ul className="space-y-1.5">{plan.template.map((x) => (
            <li key={x.day} className={`flex justify-between rounded-lg px-3 py-1.5 text-sm ${x.day === today ? "bg-purple/15 font-semibold text-purple" : ""}`}>
              <span>{DAY[x.day]}</span><span className={x.type === "rest" ? "text-muted" : ""}>{x.title}</span></li>))}</ul> : <div className="h-40 animate-pulse rounded-xl bg-line" />}
        </motion.div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Link to="/progress" className="card flex items-center gap-3 hover:border-purple/50"><TrendingUp className="shrink-0 text-mint" /><div><h2 className="font-semibold">My Progress</h2><p className="text-sm text-muted">Review logged workouts and exercise history.</p></div></Link>
        <Link to="/period" className="card flex items-center gap-3 hover:border-purple/50"><Flower2 className="shrink-0 text-lav" /><div><h2 className="font-semibold">Period Tracker</h2><p className="text-sm text-muted">Optional private cycle and symptom journal.</p></div></Link>
      </div>
      <Link to="/reports" className="card flex items-center gap-3 hover:border-purple/50"><FileBarChart className="shrink-0 text-mint" /><div><h2 className="font-semibold">Activity reports</h2><p className="text-sm text-muted">Review saved activities by date and download a summary.</p></div></Link>
      <Link to="/copilot" className="card flex items-center gap-3 hover:border-purple/50"><Bot className="shrink-0 text-purple" /><div><h2 className="font-semibold">AI Copilot</h2><p className="text-sm text-muted">Ask about saved schedules and meal ideas, with optional memory.</p></div></Link>
      {plan?.notes && <div className="card space-y-1"><h2 className="font-semibold">About your plan</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted">{plan.notes.map((n) => <li key={n}>{n}</li>)}</ul></div>}
      <div className="grid gap-4 sm:grid-cols-3">{wellness.map(({ icon: Icon, title, text, c, to }) => (
        <Link to={to} key={title} className="card space-y-2 hover:border-purple/50"><Icon className={c} /><h2 className="font-semibold">{title}</h2><p className="text-sm text-muted">{text}</p></Link>))}</div>
    </div>
  );
}
