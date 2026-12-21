import { Construction } from "lucide-react";
export default function Placeholder({ label, phase }) {
  return (
    <div className="space-y-6"><h1 className="text-2xl font-bold">{label}</h1>
      <div className="card flex flex-col items-center gap-3 py-16 text-center">
        <Construction className="text-lav" size={36} /><p className="font-semibold">Coming in Phase {phase}</p>
        <p className="max-w-sm text-sm text-muted">This module is on the build plan and will connect to the backend when its phase is complete.</p>
      </div></div>
  );
}
