import { useState, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Zap } from "lucide-react";
import api, { errMsg } from "../api";
import { useApp } from "../context/AppContext";

const AGE_GROUPS = [["13_17", "13–17"], ["18_29", "18–29"], ["30_44", "30–44"], ["45_59", "45–59"], ["60_plus", "60+"]];

function Shell({ title, subtitle, children }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg p-4">
      <div className="card w-full max-w-md space-y-5 !p-7">
        <div className="flex items-center gap-2 text-lg font-bold"><Zap className="text-purple" />Fit<span className="text-mint">Sync</span> AI</div>
        <div><h1 className="text-2xl font-bold">{title}</h1><p className="text-sm text-muted">{subtitle}</p></div>
        {children}
      </div>
    </div>
  );
}
const Field = ({ label, ...p }) => (
  <label className="block space-y-1 text-sm"><span className="text-muted">{label}</span><input className="input" {...p} /></label>
);

export function Login() {
  const { login, toast } = useApp(); const nav = useNavigate();
  const [f, setF] = useState({ email: "", password: "" }); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await login(f.email, f.password); nav("/"); } catch (x) { toast(errMsg(x), "error"); } finally { setBusy(false); }
  };
  return (
    <Shell title="Welcome back" subtitle="Log in to continue your journey.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <Field label="Password" type="password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        <button className="btn w-full" disabled={busy}>{busy ? "Logging in…" : "Log in"}</button>
      </form>
      <div className="flex justify-between text-sm text-muted">
        <Link className="hover:text-purple" to="/forgot">Forgot password?</Link>
        <Link className="hover:text-purple" to="/register">Create account</Link>
      </div>
    </Shell>
  );
}

export function Register() {
  const { toast } = useApp();
  const [f, setF] = useState({ name: "", email: "", password: "", age_group: "18_29" });
  const [busy, setBusy] = useState(false); const [done, setDone] = useState(null);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { const { data } = await api.post("/auth/register", f); setDone(data); } catch (x) { toast(errMsg(x), "error"); } finally { setBusy(false); }
  };
  if (done) return (
    <Shell title="Account created" subtitle="Email delivery is not configured in this local version. You can continue to login.">
      {done.verify_token && <Link className="btn w-full" to={`/verify?token=${done.verify_token}`}>Dev mode: verify now</Link>}
      <Link className="btn-ghost w-full justify-center" to="/login">Go to login</Link>
    </Shell>
  );
  return (
    <Shell title="Create your account" subtitle="Sustainable fitness, at your own pace.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <Field label="Email" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <Field label="Password (8+ characters, letters and numbers)" type="password" required minLength={8} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        <label className="block space-y-1 text-sm"><span className="text-muted">Age group</span>
          <select className="input" value={f.age_group} onChange={(e) => setF({ ...f, age_group: e.target.value })}>
            {AGE_GROUPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <button className="btn w-full" disabled={busy}>{busy ? "Creating…" : "Sign up"}</button>
      </form>
      <p className="text-sm text-muted">Already registered? <Link className="text-purple" to="/login">Log in</Link></p>
    </Shell>
  );
}

export function Verify() {
  const [sp] = useSearchParams(); const [state, setState] = useState("loading");
  useEffect(() => {
    api.post("/auth/verify-email", { token: sp.get("token") }).then(() => setState("ok")).catch(() => setState("bad"));
  }, [sp]);
  return (
    <Shell title="Email verification" subtitle={state === "loading" ? "Verifying…" : state === "ok" ? "Your email is verified." : "This link is invalid or expired."}>
      <Link className="btn w-full" to="/login">Continue to login</Link>
    </Shell>
  );
}

export function Forgot() {
  const { toast } = useApp(); const [email, setEmail] = useState(""); const [res, setRes] = useState(null);
  const submit = async (e) => {
    e.preventDefault();
    try { const { data } = await api.post("/auth/forgot-password", { email }); setRes(data); } catch (x) { toast(errMsg(x), "error"); }
  };
  return (
    <Shell title="Reset password" subtitle="Email delivery is not configured. A test reset link is available only in local developer mode.">
      {res ? (<>
        <p className="text-sm text-mint">{res.message}</p>
        {res.reset_token && <Link className="btn w-full" to={`/reset?token=${res.reset_token}`}>Dev mode: reset now</Link>}
      </>) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="btn w-full">Request reset</button>
        </form>)}
      <Link className="text-sm text-muted hover:text-purple" to="/login">Back to login</Link>
    </Shell>
  );
}

export function Reset() {
  const { toast } = useApp(); const [sp] = useSearchParams(); const nav = useNavigate(); const [password, setPassword] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    try { await api.post("/auth/reset-password", { token: sp.get("token"), password }); toast("Password updated. Please log in.", "success"); nav("/login"); }
    catch (x) { toast(errMsg(x), "error"); }
  };
  return (
    <Shell title="Choose a new password" subtitle="Use 8+ characters with letters and numbers.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="New password" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
        <button className="btn w-full">Update password</button>
      </form>
    </Shell>
  );
}
