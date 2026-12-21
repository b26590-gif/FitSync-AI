import { useState } from "react";
import { Replace } from "lucide-react";
import api from "../api";

export default function Swap({ type, current, onPick }) {
  const [opts, setOpts] = useState(null);
  const open = async () => { const { data } = await api.get("/exercises", { params: { type } }); setOpts(data.exercises.filter((e) => e.name !== current)); };
  if (!opts) return <button className="text-xs text-muted hover:text-purple" onClick={open}><Replace size={12} className="mr-1 inline" />Swap</button>;
  return (
    <select className="input !w-auto !py-1 text-xs" defaultValue="" aria-label="Swap exercise"
      onChange={(e) => { if (e.target.value) onPick(e.target.value); setOpts(null); }}>
      <option value="" disabled>Choose a replacement…</option>
      {opts.map((o) => <option key={o.slug} value={o.name}>{o.name}</option>)}
    </select>
  );
}
