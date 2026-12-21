import { useState } from "react";
import { Link } from "react-router-dom";
import api, { errMsg } from "../api";
import { useApp } from "../context/AppContext";

export default function Settings() {
  const { user, setUser, logout, toast } = useApp();
  const [name, setName] = useState(user?.name || ""); const [pw, setPw] = useState(""); const [confirm, setConfirm] = useState(false);
  const save = async (body, msg) => {
    try { const { data } = await api.put("/auth/me", body); setUser(data.user); toast(msg, "success"); } catch (x) { toast(errMsg(x), "error"); }
  };
  const exportData = async () => {
    try {
      const { data } = await api.get("/auth/me/export");
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      Object.assign(document.createElement("a"), { href: url, download: "fitsync-data.json" }).click();
    } catch (x) { toast(errMsg(x), "error"); }
  };
  const del = async () => {
    try { await api.delete("/auth/me", { data: { password: pw } }); toast("Account deleted.", "success"); logout(); } catch (x) { toast(errMsg(x), "error"); }
  };
  const Toggle = ({ k, label, desc }) => (
    <label className="flex items-start justify-between gap-4 py-2">
      <span><span className="block text-sm font-medium">{label}</span><span className="text-xs text-muted">{desc}</span></span>
      <input type="checkbox" className="mt-1 h-5 w-5 accent-purple" checked={!!user?.consents?.[k]}
        onChange={(e) => save({ consents: { [k]: e.target.checked } }, "Preference saved.")} />
    </label>
  );
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Settings</h1>
      <section className="card space-y-3"><h2 className="font-semibold">Profile</h2>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label="Name" />
        <button className="btn" onClick={() => save({ name }, "Profile updated.")}>Save</button>
        <Link to="/onboarding" className="btn-ghost ml-2">Update my fitness profile</Link>
        <p className="text-xs text-muted">{user?.email} · {user?.email_verified ? "verified" : "not verified"}</p></section>
      <section className="card space-y-1"><h2 className="font-semibold">Privacy & consent</h2>
        <Toggle k="ai_sensitive_data" label="Allow local copilot to read sleep & recovery records" desc="Off by default. Also requires wellness journaling. Only recorded summary fields are read; no health data is sent to an external service." />
        <Toggle k="menstrual_tracking" label="Enable period tracker" desc="Optional and private. Disabling tracking keeps records until you delete them." />
        <Link to="/period" className="btn-ghost">Manage period journal and delete records</Link>
        <Toggle k="copilot_memory" label="Enable copilot memory" desc="Optional selected preferences and explicitly saved supported replies. You can delete them on the Copilot page." />
        <Link to="/copilot" className="btn-ghost">Manage copilot memory</Link>
        <Toggle k="journal_tracking" label="Enable wellness journal" desc="Optional mood, energy, stress and reflection entries. Disabling hides them until re-enabled; delete records on the Journal page." />
        <div className="flex flex-wrap gap-2"><Link to="/journal" className="btn-ghost">Manage wellness journal</Link><Link to="/reminders" className="btn-ghost">Reminder preferences</Link></div>
        <Toggle k="wellness_tracking" label="Enable wellness journals" desc="Optional hydration, sleep and recovery records. Disable to stop tracking, or delete saved records within each journal." />
        <div className="flex flex-wrap gap-2"><Link to="/hydration" className="btn-ghost">Manage hydration journal</Link><Link to="/sleep" className="btn-ghost">Manage sleep & recovery</Link></div></section>
      <section className="card space-y-3"><h2 className="font-semibold">Private health record</h2>
        <p className="text-sm text-muted">Optional body-weight measurement from an existing health visit. Not used for exercise or nutrition recommendations.</p>
        <Link to="/health-record" className="btn-ghost">Manage private health record</Link>
      </section>
      <section className="card space-y-3"><h2 className="font-semibold">Your data</h2>
        <button className="btn-ghost" onClick={exportData}>Download my data (JSON)</button>
        {!confirm ? <button className="btn-ghost !border-red-500/60 text-red-400" onClick={() => setConfirm(true)}>Delete account…</button> : (
          <div className="space-y-2"><p className="text-sm text-muted">This permanently deletes your account and all data. Enter your password to confirm.</p>
            <input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} aria-label="Password" />
            <div className="flex gap-2"><button className="btn !bg-red-600" onClick={del}>Delete permanently</button>
              <button className="btn-ghost" onClick={() => setConfirm(false)}>Cancel</button></div></div>)}
      </section>
    </div>
  );
}
