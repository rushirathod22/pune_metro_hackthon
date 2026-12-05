import { Users } from "lucide-react";

function categoryStyles(category) {
  if (category === "Low") {
    return {
      badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
      bar: "bg-emerald-400",
    };
  }
  if (category === "Moderate") {
    return {
      badge: "bg-amber-500/15 text-amber-300 border-amber-500/30",
      bar: "bg-amber-400",
    };
  }
  return {
    badge: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    bar: "bg-rose-400",
  };
}

export default function CrowdCard({ insight }) {
  const styles = categoryStyles(insight.category);

  return (
    <div className="bg-navy-800/90 border border-slate-800 rounded-2xl p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-slate-800 flex items-center justify-center text-teal-400">
            <Users className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">{insight.station}</h3>
            <p className="text-xs text-slate-400">
              {insight.time_slot} · {insight.day_type}
            </p>
          </div>
        </div>
        <span className={`text-xs px-2.5 py-0.5 rounded-full border font-medium ${styles.badge}`}>
          {insight.category}
        </span>
      </div>

      <div>
        <div className="flex justify-between text-xs text-slate-300 mb-1">
          <span>Simulated Crowd Score</span>
          <span className="font-semibold">{insight.score}/100</span>
        </div>
        <div className="w-full h-2 rounded-full bg-navy-950 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${styles.bar}`}
            style={{ width: `${insight.score}%` }}
          />
        </div>
      </div>

      <p className="text-xs text-slate-300">{insight.explanation}</p>

      <div className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2.5 py-1 inline-block">
        Simulated data · Not live station telemetry
      </div>
    </div>
  );
}
