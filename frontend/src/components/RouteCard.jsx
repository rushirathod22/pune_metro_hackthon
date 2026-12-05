import { Bus, Car, Footprints, Info, Sparkles, TrainFront } from "lucide-react";

function modeIcon(mode = "") {
  const m = mode.toLowerCase();
  if (m.includes("metro")) return <TrainFront className="h-4 w-4 text-teal-400" />;
  if (m.includes("bus")) return <Bus className="h-4 w-4 text-sky-400" />;
  if (m.includes("auto") || m.includes("cab")) return <Car className="h-4 w-4 text-amber-400" />;
  return <Footprints className="h-4 w-4 text-emerald-400" />;
}

function statusBadge(status) {
  if (status === "verified") {
    return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
  }
  if (status === "simulated") {
    return "bg-amber-500/15 text-amber-300 border-amber-500/30";
  }
  return "bg-slate-700/60 text-slate-300 border-slate-600/60";
}

export default function RouteCard({ route, isAlternative = false }) {
  return (
    <div
      className={`rounded-2xl p-5 border space-y-4 ${
        isAlternative
          ? "bg-amber-950/20 border-amber-500/30"
          : "bg-navy-800/90 border-slate-800"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className={`h-4 w-4 ${isAlternative ? "text-amber-400" : "text-teal-400"}`} />
            <h3 className="text-sm font-semibold text-white">{route.route_name}</h3>
          </div>
          <p className="text-xs text-slate-400 mt-1">{route.reasoning_summary}</p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-lg bg-navy-900 border border-slate-700 text-slate-200">
            Cost:{" "}
            {route.estimated_cost_inr != null ? `~₹${route.estimated_cost_inr}` : "Based on data"}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-navy-900 border border-slate-700 text-slate-200">
            Time:{" "}
            {route.estimated_duration_minutes != null
              ? `~${route.estimated_duration_minutes} min`
              : "Based on data"}
          </span>
        </div>
      </div>

      <ol className="space-y-2.5">
        {route.steps.map((step, idx) => (
          <li
            key={idx}
            className="flex items-start gap-3 p-3 rounded-xl bg-navy-900/80 border border-slate-800/80"
          >
            <div className="mt-0.5">{modeIcon(step.mode)}</div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Step {idx + 1} · {step.mode}
                </span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full border ${statusBadge(
                    step.source_status
                  )}`}
                >
                  {step.source_status}
                </span>
              </div>
              <p className="text-sm text-slate-200 mt-1">{step.instruction}</p>
            </div>
          </li>
        ))}
      </ol>

      {route.tradeoffs?.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {route.tradeoffs.map((t, i) => (
            <span
              key={i}
              className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-800/80 text-slate-300 border border-slate-700"
            >
              {t}
            </span>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 text-[11px] text-slate-400 pt-1 border-t border-slate-800/80">
        <Info className="h-3.5 w-3.5 text-sky-400 shrink-0" />
        <span>{route.confidence_note}</span>
      </div>
    </div>
  );
}
