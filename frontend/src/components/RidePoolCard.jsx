import { CarFront, Clock, IndianRupee, MapPin, UserCheck } from "lucide-react";

export default function RidePoolCard({ match }) {
  return (
    <div className="bg-navy-800/90 border border-slate-800 rounded-2xl p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-400">
            <CarFront className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">{match.display_label}</h3>
            <p className="text-xs text-slate-400">{match.mode}</p>
          </div>
        </div>
        <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
          Simulated Match
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs text-slate-300">
        <div className="flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 text-teal-400 shrink-0" />
          <span className="truncate">{match.origin_station} → {match.destination_area}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 text-sky-400 shrink-0" />
          <span>{match.departure_window}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <UserCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span>{match.seats_available} seat(s)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <IndianRupee className="h-3.5 w-3.5 text-amber-400 shrink-0" />
          <span>~₹{match.estimated_individual_cost_inr} (Save ~₹{match.estimated_savings_inr})</span>
        </div>
      </div>

      <p className="text-xs text-slate-400">{match.match_reason}</p>
    </div>
  );
}
