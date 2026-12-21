import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Apple, CalendarDays, ChevronLeft, ChevronRight, Heart, Plus, ShoppingBasket, Soup, Trash2, Utensils, X } from "lucide-react";
import api, { errMsg } from "../api";
import { useApp } from "../context/AppContext";
import { fmt, parse, monday, addDays, label } from "../lib";
import { WellnessLinks } from "../components/WellnessJournal";

const SLOTS = ["breakfast", "lunch", "dinner", "snack"];
const STYLES = ["all", "vegetarian", "vegan", "eggetarian", "non_vegetarian"];
const styleLabel = (s) => s === "non_vegetarian" ? "Non-vegetarian" : label(s);
const dateText = (d) => parse(d).toLocaleDateString(undefined,{weekday:"short", day:"numeric", month:"short"});

export default function Nutrition() {
  const { toast } = useApp();
  const [params] = useSearchParams();
  const [week, setWeek] = useState(() => monday(new Date()));
  const [selected, setSelected] = useState(fmt(new Date()));
  const [tab, setTab] = useState(params.get("view")==="recipes"?"recipes":"plan");
  const [catalog, setCatalog] = useState(null);
  const [plan, setPlan] = useState(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [editor, setEditor] = useState(null);
  const editorRef = useRef(null);
  useEffect(()=>{if (tab === "plan" && editor) editorRef.current?.scrollIntoView({block:"nearest",behavior:"smooth"});},[tab,editor?.slot]);
  const [filter, setFilter] = useState(STYLES.includes(params.get("style"))?params.get("style"):"all");
  const [search, setSearch] = useState("");
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [slotFilter, setSlotFilter] = useState("all");
  const [shopping, setShopping] = useState([]);
  const [busy, setBusy] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const start = fmt(week), end = fmt(addDays(week, 6));
  const days = Array.from({length:7},(_,i)=>fmt(addDays(week,i)));

  useEffect(() => {
    let active = true;
    api.get("/nutrition/recipes").then(r => { if(active) setCatalog(r.data); }).catch(e => { if(active) setError(errMsg(e)); });
    return () => { active = false; };
  }, [reload]);
  useEffect(() => {
    let active = true; setPlan(null); setError("");
    api.get("/nutrition/plan", {params:{start,end}}).then(r=>{ if(active) setPlan(r.data); }).catch(e=>{if(active) setError(errMsg(e));});
    return ()=>{active=false;};
  }, [start,end,reload]);

  const filtered = useMemo(()=>(catalog?.recipes || []).filter(r =>
    (filter === "all" || r.style === filter || (filter === "vegetarian" && r.style === "vegan")) &&
    (slotFilter === "all" || r.slots.includes(slotFilter)) &&
    (!favoriteOnly || catalog.favorites.includes(r.id)) &&
    (r.title+" "+r.ingredients.join(" ")).toLowerCase().includes(search.toLowerCase())
  ), [catalog,filter,slotFilter,favoriteOnly,search]);
  const act = async (fn, message) => {
    setBusy(true);
    try { await fn(); setReload(n=>n+1); toast(message,"success"); return true; }
    catch(e){toast(errMsg(e),"error");return false;} finally{setBusy(false);}
  };
  const shift = (n) => { const w=addDays(week,n*7); setWeek(w); setSelected(fmt(w)); setEditor(null); setShopping([]); };
  const openEditor = (slot, meal, recipe) => {
    setEditor({slot, recipe_id: recipe?.id || meal?.recipe_id || "", title: meal?.recipe_id ? "" : meal?.title || "", ingredients: !meal?.recipe_id ? (meal?.ingredients || []).join(", ") : ""});
    setTab("plan");
  };
  const saveMeal = async e => {
    e.preventDefault();
    const payload = editor.recipe_id ? {recipe_id:editor.recipe_id} : {recipe_id:null,title:editor.title,ingredients:editor.ingredients.split(",").map(v=>v.trim()).filter(Boolean)};
    if(await act(()=>api.put(`/nutrition/plan/${selected}/${editor.slot}`,payload),"Meal plan saved."))setEditor(null);
  };
  const toggleFavorite = r => {
    const on = catalog.favorites.includes(r.id);
    act(()=>on ? api.delete(`/nutrition/recipes/${r.id}/favorite`) : api.put(`/nutrition/recipes/${r.id}/favorite`), on ? "Removed from favorites." : "Recipe saved to favorites.");
  };
  return <div className="mx-auto max-w-6xl space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-bold md:text-3xl">Nutrition & Meal Planner</h1><p className="text-sm text-muted">Plan meals that work for your day, explore recipes, and prepare a grocery list.</p></div><div className="grid h-12 w-12 place-items-center rounded-2xl bg-mint/10"><Apple size={25} className="text-mint"/></div></div>
    <WellnessLinks/>
    <div className="flex flex-wrap gap-2 border-b border-line pb-3">
      {[["plan","Meal plan",CalendarDays],["recipes","Recipe library",Soup],["grocery","Grocery list",ShoppingBasket]].map(([id,title,Icon])=><button key={id} aria-pressed={tab===id} className={tab===id?"btn":"btn-ghost"} onClick={()=>setTab(id)}><Icon size={16}/>{title}</button>)}
    </div>
    {error && <div className="card text-sm" role="alert">{error} <button className="text-purple" onClick={()=>setReload(n=>n+1)}>Retry</button></div>}
    {tab !== "recipes" && <section className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Week of {dateText(start)}</h2><div className="flex gap-2"><button aria-label="Previous week" className="btn-ghost !p-2.5" onClick={()=>shift(-1)}><ChevronLeft size={18}/></button><button className="btn-ghost" onClick={()=>{setWeek(monday(new Date()));setSelected(fmt(new Date()));setEditor(null);setShopping([]);}}>This week</button><button aria-label="Next week" className="btn-ghost !p-2.5" onClick={()=>shift(1)}><ChevronRight size={18}/></button></div></div>
      {tab==="plan" && <div className="grid grid-cols-7 gap-1 sm:gap-2">{days.map(d=><button key={d} aria-pressed={selected===d} onClick={()=>{setSelected(d);setEditor(null);}} className={`rounded-xl border px-1 py-3 text-center ${selected===d?"border-purple bg-purple/15 text-purple":"border-line bg-line/20"}`}><span className="block text-xs">{parse(d).toLocaleDateString(undefined,{weekday:"short"})}</span><span className="block text-lg font-semibold">{parse(d).getDate()}</span>{d===fmt(new Date())&&<span className="text-[10px]">Today</span>}</button>)}</div>}
    </section>}
    {tab==="plan" && <section className="space-y-3">
      <div className="flex items-center gap-2"><Utensils className="text-mint" size={18}/><h2 className="font-semibold">{dateText(selected)} meal ideas</h2></div>
      <p className="text-xs text-muted">This is a flexible plan, not a food log or prescription. Add or change meals whenever you like, and have more food or snacks when you need them.</p>
      {!plan ? <div className="card text-sm text-muted">Loading plan…</div> : <div className="grid gap-3 sm:grid-cols-2">
        {SLOTS.map(slot=>{
          const meal=plan.meals.find(m=>m.date===selected&&m.slot===slot);
          return <div key={slot} className="card space-y-3">
            <div className="flex items-center justify-between"><h3 className="font-semibold">{label(slot)}</h3>{meal&&<button aria-label={`Remove ${slot}`} className="btn-ghost !p-2 text-red-400" disabled={busy} onClick={()=>act(()=>api.delete(`/nutrition/plan/${selected}/${slot}`),"Meal removed.")}><Trash2 size={15}/></button>}</div>
            <p className={meal?"font-medium":"text-sm text-muted"}>{meal?.title || "No meal selected"}</p>
            {meal&&<p className="text-xs text-muted">{meal.ingredients.join(" · ")}</p>}
            <button className="btn-ghost" disabled={!catalog||busy} onClick={()=>openEditor(slot,meal)}><Plus size={16}/>{meal?"Change meal":"Add meal"}</button>
          </div>;
        })}
      </div>}
      {editor&&<form ref={editorRef} className="card space-y-4 border-purple/40" onSubmit={saveMeal}>
        <div className="flex items-center justify-between"><h3 className="font-semibold">Plan {label(editor.slot).toLowerCase()}</h3><button type="button" aria-label="Close meal editor" onClick={()=>setEditor(null)}><X size={19}/></button></div>
        <label className="block space-y-1 text-sm"><span className="text-muted">Meal idea</span><select className="input" value={editor.recipe_id} onChange={e=>setEditor({...editor,recipe_id:e.target.value})}><option value="">Add my own meal</option>{catalog.recipes.filter(r=>r.slots.includes(editor.slot)).map(r=><option key={r.id} value={r.id}>{r.title}</option>)}</select></label>
        {!editor.recipe_id&&<><label className="block space-y-1 text-sm"><span className="text-muted">Meal name</span><input className="input" required maxLength={100} value={editor.title} onChange={e=>setEditor({...editor,title:e.target.value})}/></label><label className="block space-y-1 text-sm"><span className="text-muted">Grocery ingredients (optional, separated by commas)</span><textarea className="input" rows={2} value={editor.ingredients} onChange={e=>setEditor({...editor,ingredients:e.target.value})} placeholder="Rice, tomatoes, dal"/></label></>}
        <div className="flex gap-2"><button className="btn" disabled={busy}>Save meal</button><button type="button" className="btn-ghost" onClick={()=>setEditor(null)}>Cancel</button></div>
      </form>}
    </section>}
    {tab==="recipes" && <section className="space-y-4">
      <div className="card grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><input className="input" aria-label="Search recipes" placeholder="Search recipes or ingredients" value={search} onChange={e=>setSearch(e.target.value)}/><select aria-label="Food preference" className="input" value={filter} onChange={e=>setFilter(e.target.value)}>{STYLES.map(s=><option key={s} value={s}>{s==="all"?"All foods":styleLabel(s)}</option>)}</select><select aria-label="Meal category" className="input" value={slotFilter} onChange={e=>setSlotFilter(e.target.value)}><option value="all">Any meal</option>{SLOTS.map(s=><option key={s}>{s}</option>)}</select><button className={favoriteOnly?"btn":"btn-ghost"} aria-pressed={favoriteOnly} onClick={()=>setFavoriteOnly(!favoriteOnly)}><Heart size={16}/>Favorites</button></div>
      <p className="text-xs text-muted">Check ingredient labels and preparation for your own allergies or dietary needs. Recipes are general ideas, not a personalized dietary prescription.</p>
      {!catalog?<div className="card text-sm text-muted">Loading recipes…</div>:filtered.length===0?<div className="card text-sm text-muted">No recipes match your filters.</div>:<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.map(r=><article key={r.id} className="card space-y-3">
          <div className="flex justify-between gap-2"><div className="grid h-11 w-11 place-items-center rounded-xl bg-mint/10"><Soup className="text-mint" size={21}/></div><button aria-label={catalog.favorites.includes(r.id)?"Remove favorite "+r.title:"Favorite "+r.title} className="btn-ghost !p-2" disabled={busy} onClick={()=>toggleFavorite(r)}><Heart size={18} fill={catalog.favorites.includes(r.id)?"currentColor":"none"} className={catalog.favorites.includes(r.id)?"text-pink-400":""}/></button></div>
          <h3 className="font-semibold">{r.title}</h3><p className="text-xs text-muted">{styleLabel(r.style)} · {r.slots.map(label).join(", ")}</p>
          <details className="text-sm"><summary className="cursor-pointer text-purple">Ingredients & preparation</summary><p className="mt-2 text-muted">{r.ingredients.join(", ")}</p><ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">{r.steps.map(s=><li key={s}>{s}</li>)}</ol></details>
          <button className="btn-ghost" onClick={()=>openEditor(r.slots[0],null,r)}><Plus size={16}/>Plan this meal</button>
        </article>)}
      </div>}
    </section>}
    {tab==="grocery" && <section className="card space-y-4"><div className="flex items-center gap-2"><ShoppingBasket size={21} className="text-mint"/><h2 className="font-semibold">Grocery checklist</h2></div><p className="text-sm text-muted">Ingredients combined from the selected week's saved meal ideas. Checkboxes are temporary for this shopping session.</p>
      {!plan ? <p className="text-muted text-sm">Loading grocery list…</p> : !plan.grocery.length ? <p className="text-sm text-muted">Add meals to your plan to generate a grocery list.</p> : <div className="grid gap-2 sm:grid-cols-2">{plan.grocery.map(item=><label key={item} className="flex items-center gap-2 rounded-xl border border-line p-3 text-sm"><input className="h-4 w-4 accent-purple" type="checkbox" checked={shopping.includes(item)} onChange={e=>setShopping(old=>e.target.checked?[...old,item]:old.filter(x=>x!==item))}/><span className={shopping.includes(item)?"line-through text-muted":""}>{item}</span></label>)}</div>}
    </section>}
    <section className="card space-y-2"><h2 className="font-semibold">Your meal data</h2><p className="text-sm text-muted">Saved plans and favorites are linked to your account. You can remove them at any time.</p>{!deleteConfirm?<button className="btn-ghost text-red-400" onClick={()=>setDeleteConfirm(true)}><Trash2 size={16}/>Delete all meal plans and favorites</button>:<div className="flex gap-2"><button className="btn !bg-red-600" disabled={busy} onClick={async()=>{if(await act(()=>api.delete("/nutrition/data"),"Meal data deleted.")){setDeleteConfirm(false);setShopping([]);setEditor(null);}}}>Confirm deletion</button><button className="btn-ghost" onClick={()=>setDeleteConfirm(false)}>Cancel</button></div>}</section>
  </div>;
}
