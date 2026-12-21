import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import api from "../api";

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [theme, setTheme] = useState(localStorage.getItem("fs_theme") || "dark");
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!localStorage.getItem("fs_token"));
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("fs_theme", theme);
  }, [theme]);

  const toast = useCallback((msg, type = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  const logout = useCallback(() => { localStorage.removeItem("fs_token"); setUser(null); }, []);

  useEffect(() => {
    if (!localStorage.getItem("fs_token")) return;
    api.get("/auth/me").then((r) => setUser(r.data.user)).catch(logout).finally(() => setLoading(false));
  }, [logout]);

  const login = async (email, password) => {
    const { data } = await api.post("/auth/login", { email, password });
    localStorage.setItem("fs_token", data.token);
    setUser(data.user);
  };

  const value = { theme, toggleTheme: () => setTheme((t) => (t === "dark" ? "light" : "dark")), user, setUser, loading, login, logout, toast };
  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="fixed right-4 top-4 z-50 flex flex-col gap-2" aria-live="polite">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div key={t.id} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
              className={`rounded-xl border px-4 py-3 text-sm shadow-lg bg-card ${t.type === "error" ? "border-red-500/60" : t.type === "success" ? "border-mint/60" : "border-line"}`}>
              {t.msg}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
