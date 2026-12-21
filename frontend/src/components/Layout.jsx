import { Suspense, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { PanelLeftClose, PanelLeftOpen, Sun, Moon, LogOut, Zap, Menu } from "lucide-react";
import ReminderBell from "./ReminderBell";
import { NAV, MOBILE_NAV } from "../nav";
import { useApp } from "../context/AppContext";

export default function Layout() {
  const [menu, setMenu] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const { theme, toggleTheme, user, logout } = useApp();
  const link = ({ isActive }) =>
    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${isActive ? "bg-purple/15 text-purple font-semibold" : "text-muted hover:bg-purple/10 hover:text-ink"}`;
  return (
    <div className="flex min-h-screen">
      <aside className={`hidden md:flex flex-col border-r border-line bg-card p-3 transition-all ${collapsed ? "w-[68px]" : "w-64"}`}>
        <div className="mb-4 flex items-center gap-2 px-2 py-2">
          <Zap className="shrink-0 text-purple" />
          {!collapsed && <span className="text-lg font-bold">Fit<span className="text-mint">Sync</span> AI</span>}
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto" aria-label="Main">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === "/"} className={link} title={label}>
              <Icon size={18} className="shrink-0" />{!collapsed && label}
            </NavLink>
          ))}
        </nav>
        <button className="btn-ghost mt-2 justify-center" onClick={() => setCollapsed(!collapsed)} aria-label="Toggle sidebar">
          {collapsed ? <PanelLeftOpen size={18} /> : <><PanelLeftClose size={18} /> Collapse</>}
        </button>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-line px-4 py-3 md:px-8">
          <span className="font-bold md:hidden">Fit<span className="text-mint">Sync</span> AI</span>
          <span className="hidden text-sm text-muted md:block">{user?.email}</span>
          <div className="flex items-center gap-2">
            <button className="btn-ghost !px-3 md:hidden" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label="Open navigation"><Menu size={16}/></button>
            <ReminderBell />
            <button className="btn-ghost !px-3" onClick={toggleTheme} aria-label="Toggle theme">{theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}</button>
            <button className="btn-ghost !px-3" onClick={logout} aria-label="Log out"><LogOut size={16} /></button>
          </div>
        </header>
        {menu && <nav aria-label="All mobile modules" className="grid grid-cols-2 gap-1 bg-card border-b border-line p-2 md:hidden">{NAV.map(({to,label,icon:Icon})=><NavLink key={to} to={to} end={to==="/"} onClick={()=>setMenu(false)} className={link}><Icon size={16} className="shrink-0"/>{label}</NavLink>)}</nav>}
        <main className="flex-1 p-4 pb-24 md:p-8 md:pb-8"><Suspense fallback={<div role="status" className="card text-sm text-muted">Loading page…</div>}><Outlet /></Suspense></main>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t border-line bg-card py-2 md:hidden" aria-label="Mobile">
        {NAV.filter((n) => MOBILE_NAV.includes(n.to)).map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => `flex flex-col items-center gap-0.5 px-1 text-[10px] ${isActive ? "text-purple" : "text-muted"}`}>
            <Icon size={20} />{to === "/workouts" ? "Workouts" : to === "/progress" ? "Progress" : to === "/copilot" ? "Copilot" : label.split(" ")[0]}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
