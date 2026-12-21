import { lazy } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useApp } from "./context/AppContext";
import Layout from "./components/Layout";
import { Login, Register, Verify, Forgot, Reset } from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import Settings from "./pages/Settings";
import Onboarding from "./pages/Onboarding";
const Library = lazy(() => import("./pages/Library"));
const Workouts = lazy(() => import("./pages/Workouts"));
const LiveWorkout = lazy(() => import("./pages/LiveWorkout"));
const Period = lazy(() => import("./pages/Period"));
const Progress = lazy(() => import("./pages/Progress"));
const Nutrition = lazy(() => import("./pages/Nutrition"));
const Hydration = lazy(() => import("./pages/Hydration"));
const Sleep = lazy(() => import("./pages/Sleep"));
const Copilot = lazy(() => import("./pages/Copilot"));
const Calendar = lazy(() => import("./pages/Calendar"));
const Habits = lazy(() => import("./pages/Habits"));
const Journal = lazy(() => import("./pages/Journal"));
const Reminders = lazy(() => import("./pages/Reminders"));
const Achievements = lazy(() => import("./pages/Achievements"));
const HealthRecord = lazy(() => import("./pages/HealthRecord"));
const Reports = lazy(() => import("./pages/Reports"));

function Protected({ children }) {
  const { user, loading } = useApp();
  const { pathname } = useLocation();
  if (loading) return <div className="grid min-h-screen place-items-center"><div className="h-10 w-10 animate-spin rounded-full border-4 border-purple border-t-transparent" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.onboarded && pathname !== "/onboarding") return <Navigate to="/onboarding" replace />;
  return children;
}
function Public({ children }) {
  const { user } = useApp();
  return user ? <Navigate to="/" replace /> : children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Public><Login /></Public>} />
      <Route path="/register" element={<Public><Register /></Public>} />
      <Route path="/forgot" element={<Forgot />} />
      <Route path="/reset" element={<Reset />} />
      <Route path="/verify" element={<Verify />} />
      <Route path="/onboarding" element={<Protected><Onboarding /></Protected>} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route index element={<Dashboard />} />
        <Route path="settings" element={<Settings />} />
        <Route path="workouts" element={<Workouts />} />
        <Route path="workouts/:id/live" element={<LiveWorkout />} />
        <Route path="library" element={<Library />} />
        <Route path="period" element={<Period />} />
        <Route path="progress" element={<Progress />} />
        <Route path="nutrition" element={<Nutrition />} />
        <Route path="hydration" element={<Hydration />} />
        <Route path="sleep" element={<Sleep />} />
        <Route path="copilot" element={<Copilot />} />
        <Route path="calendar" element={<Calendar />} />
        <Route path="habits" element={<Habits />} />
        <Route path="journal" element={<Journal />} />
        <Route path="reminders" element={<Reminders />} />
        <Route path="achievements" element={<Achievements />} />
        <Route path="health-record" element={<HealthRecord />} />
        <Route path="reports" element={<Reports />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
