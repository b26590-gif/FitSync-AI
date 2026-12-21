import { Link } from "react-router-dom";
import { CalendarDays, CheckSquare, NotebookPen, Bell, Award } from "lucide-react";
import { fmt, parse } from "../lib";
export const DAY_NAMES=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
export const today=()=>fmt(new Date());
export const localTime=()=>new Date().toTimeString().slice(0,5);
export const weekday=(d)=>(parse(d).getDay()+6)%7;
export const dateText=(d)=>parse(d).toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric",year:"numeric"});
export const dispatchReminderChange=()=>window.dispatchEvent(new Event("fitsync-reminders-changed"));
export function WeekdayPicker({value,onChange,label="Repeat on"}){
  return <fieldset className="space-y-2"><legend className="text-xs text-muted">{label}</legend><div className="grid grid-cols-7 gap-1">{DAY_NAMES.map((d,i)=><button key={d} type="button" aria-pressed={value.includes(i)} aria-label={d} className={`rounded-lg border px-1 py-2.5 text-xs ${value.includes(i)?"border-purple bg-purple/15 text-purple":"border-line text-muted"}`} onClick={()=>onChange(value.includes(i)?value.filter(v=>v!==i):[...value,i].sort())}>{d}</button>)}</div></fieldset>;
}
export function LifestyleLinks(){
  return <nav className="flex flex-wrap gap-2" aria-label="Lifestyle modules">{[["/calendar","Calendar",CalendarDays],["/habits","Habits",CheckSquare],["/journal","Journal",NotebookPen],["/reminders","Reminders",Bell],["/achievements","Achievements",Award]].map(([to,name,Icon])=><Link key={to} className="btn-ghost !px-3 !py-2" to={to}><Icon size={16}/>{name}</Link>)}</nav>;
}
