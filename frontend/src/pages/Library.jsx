import { useEffect, useState } from "react";
import { Heart, Search, X, ImageOff } from "lucide-react";
import api, { errMsg } from "../api";
import { useApp } from "../context/AppContext";
import { label } from "../lib";

const Section = ({ title, children }) => <div><h3 className="mb-1 text-sm font-semibold text-mint">{title}</h3>{children}</div>;
const List = ({ items }) => <ul className="list-disc space-y-0.5 pl-5 text-sm">{items.map((i) => <li key={i}>{i}</li>)}</ul>;

export default function Library() {
  const { toast } = useApp();
  const [f, setF] = useState({ q: "", muscle: "", difficulty: "", equipment: "", type: "", location: "", favorites: "" });
  const [items, setItems] = useState(null); const [meta, setMeta] = useState(null); const [sel, setSel] = useState(null);
  useEffect(() => { api.get("/exercises/meta").then((r) => setMeta(r.data)); }, []);
  useEffect(() => {
    const t = setTimeout(() => {
      const params = Object.fromEntries(Object.entries(f).filter(([, v]) => v));
      api.get("/exercises", { params }).then((r) => setItems(r.data.exercises)).catch((x) => toast(errMsg(x), "error"));
    }, 250);
    return () => clearTimeout(t);
  }, [f, toast]);
  const fav = async (e, ev) => {
    ev?.stopPropagation();
    try { await (e.favorite ? api.delete(`/exercises/${e.slug}/favorite`) : api.post(`/exercises/${e.slug}/favorite`));
      setItems((l) => l.map((x) => (x.slug === e.slug ? { ...x, favorite: !x.favorite } : x))); setSel((s) => (s?.slug === e.slug ? { ...s, favorite: !s.favorite } : s));
    } catch (x) { toast(errMsg(x), "error"); }
  };
  const open = async (e) => { const { data } = await api.get(`/exercises/${e.slug}`); setSel(data.exercise); };
  const Sel = ({ k, opts, ph }) => (
    <select className="input !w-auto" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} aria-label={ph}>
      <option value="">{ph}</option>{opts?.map((o) => <option key={o} value={o}>{label(o)}</option>)}</select>);
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Exercise Library</h1>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1"><Search size={16} className="absolute left-3 top-3 text-muted" />
          <input className="input !pl-9" placeholder="Search exercises or muscles" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} aria-label="Search" /></div>
        <Sel k="muscle" opts={meta?.muscles} ph="Muscle" /><Sel k="difficulty" opts={meta?.difficulties} ph="Difficulty" />
        <Sel k="equipment" opts={meta?.equipment} ph="Equipment" /><Sel k="type" opts={meta?.types} ph="Type" />
        <Sel k="location" opts={["home", "gym"]} ph="Home or gym" />
        <button className={`btn-ghost ${f.favorites ? "!border-purple !text-purple" : ""}`} onClick={() => setF({ ...f, favorites: f.favorites ? "" : "1" })}><Heart size={16} />Favorites</button>
      </div>
      {items === null ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{[...Array(6)].map((_, i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-line" />)}</div>
        : items.length === 0 ? <div className="card py-12 text-center text-muted">No exercises match. Try clearing a filter.</div> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{items.map((e) => (
          <div key={e.slug} onClick={() => open(e)} className="card cursor-pointer space-y-2 transition hover:border-purple">
            <div className="flex items-start justify-between gap-2"><h2 className="font-semibold">{e.name}</h2>
              <button aria-label="Toggle favorite" onClick={(ev) => fav(e, ev)}><Heart size={18} className={e.favorite ? "fill-purple text-purple" : "text-muted"} /></button></div>
            <p className="text-xs text-muted">{e.muscle_groups.join(", ")}</p>
            <div className="flex flex-wrap gap-1.5 text-[11px]">{[label(e.difficulty), label(e.type), e.equipment === "none" ? "No equipment" : label(e.equipment), e.location === "both" ? "Home or gym" : label(e.location)].map((t) => <span key={t} className="rounded-full bg-lav/15 px-2 py-0.5 text-lav">{t}</span>)}</div>
          </div>))}</div>)}
      {sel && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 md:items-center md:p-6" onClick={() => setSel(null)}>
          <div className="card max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={sel.name}>
            <div className="flex items-start justify-between"><h2 className="text-xl font-bold">{sel.name}</h2>
              <div className="flex gap-2"><button aria-label="Toggle favorite" onClick={() => fav(sel)}><Heart className={sel.favorite ? "fill-purple text-purple" : "text-muted"} /></button>
                <button aria-label="Close" onClick={() => setSel(null)}><X /></button></div></div>
            <div className="flex h-32 flex-col items-center justify-center gap-1 rounded-xl bg-gradient-to-br from-purple/20 to-mint/10 text-muted"><ImageOff size={24} /><span className="text-xs">Demonstration media isn't added yet</span></div>
            <div className="flex flex-wrap gap-1.5 text-xs">{[label(sel.difficulty), label(sel.type), sel.equipment === "none" ? "No equipment" : label(sel.equipment)].map((t) => <span key={t} className="rounded-full bg-lav/15 px-2 py-0.5 text-lav">{t}</span>)}</div>
            <Section title="Target muscles"><p className="text-sm">{sel.muscle_groups.join(", ")}</p></Section>
            <Section title="Proper form"><List items={sel.form} /></Section>
            <Section title="Common mistakes"><List items={sel.mistakes} /></Section>
            <Section title="Warm-up"><p className="text-sm">{sel.warmup}</p></Section>
            <Section title="Beginner-friendly alternative"><p className="text-sm">{sel.alternative}</p></Section>
            <Section title="Safety"><p className="text-sm">{sel.safety}</p></Section>
          </div>
        </div>)}
    </div>
  );
}
