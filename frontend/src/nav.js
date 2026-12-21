import { LayoutDashboard, Dumbbell, BookOpen, CalendarDays, TrendingUp, Apple, Flower2, Droplets, Moon, CheckSquare, NotebookPen, Bot, FileBarChart, Settings, Bell, Award } from "lucide-react";
export const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, phase: 2 },
  { to: "/workouts", label: "My Workouts", icon: Dumbbell, phase: 4 },
  { to: "/library", label: "Exercise Library", icon: BookOpen, phase: 4 },
  { to: "/calendar", label: "Fitness Calendar", icon: CalendarDays, phase: 8 },
  { to: "/progress", label: "My Progress", icon: TrendingUp, phase: 5 },
  { to: "/nutrition", label: "Nutrition", icon: Apple, phase: 6 },
  { to: "/period", label: "Period Tracker", icon: Flower2, phase: 5 },
  { to: "/hydration", label: "Hydration", icon: Droplets, phase: 6 },
  { to: "/sleep", label: "Sleep and Recovery", icon: Moon, phase: 6 },
  { to: "/habits", label: "Habit Tracker", icon: CheckSquare, phase: 8 },
  { to: "/journal", label: "Wellness Journal", icon: NotebookPen, phase: 8 },
  { to: "/reminders", label: "Reminders", icon: Bell, phase: 8 },
  { to: "/achievements", label: "Achievements", icon: Award, phase: 8 },
  { to: "/copilot", label: "AI Copilot", icon: Bot, phase: 7 },
  { to: "/reports", label: "Reports", icon: FileBarChart, phase: 9 },
  { to: "/settings", label: "Settings", icon: Settings, phase: 2 },
];
export const MOBILE_NAV = ["/", "/workouts", "/progress", "/period", "/copilot", "/settings"];
