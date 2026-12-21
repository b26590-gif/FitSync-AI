import { useEffect,useState } from "react";
import { Award, Heart } from "lucide-react";
import api,{errMsg} from "../api";
import { LifestyleLinks } from "../components/LifestyleControls";
export default function Achievements(){
 const [badges,setBadges]=useState(null),[error,setError]=useState("");
 useEffect(()=>{api.get("/lifestyle/achievements").then(r=>setBadges(r.data.badges)).catch(e=>setError(errMsg(e)));},[]);
 return <div className="space-y-5"><div><h1 className="text-2xl font-bold">Achievements</h1><p className="text-sm text-muted">Celebrate exploring your wellness tools at your own pace. No scores, streaks, rankings or body goals.</p></div><LifestyleLinks/>
 <div className="card flex gap-3 items-center"><Heart className="text-mint shrink-0"/><div><h2 className="font-semibold">Every choice is yours</h2><p className="text-sm text-muted">You never need to earn a badge. These simply reflect optional activities you have already recorded.</p></div></div>
 {error&&<p role="alert" className="text-red-400">{error}</p>}
 {badges?<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{badges.map(b=><div className="card space-y-3" key={b.id}><div className="flex justify-between items-center gap-2"><span className={`rounded-xl p-3 ${b.earned?"bg-mint/15 text-mint":"bg-line text-muted"}`}><Award size={24}/></span><span className={`text-xs ${b.earned?"text-mint":"text-muted"}`}>{b.earned?"Recorded":"Optional"}</span></div><h2 className="font-semibold">{b.title}</h2><p className="text-sm text-muted">{b.description}</p></div>)}</div>:!error&&<p className="text-muted">Loading achievements…</p>}</div>;
}
