import { useState } from "react";
import { CarFront, Info, Loader2 } from "lucide-react";
import RidePoolCard from "../components/RidePoolCard";
import { matchRidePool } from "../services/api";

export default function RidePoolPage() {
  const [destination, setDestination] = useState("Hinjawadi Phase 1");
  const [departureTime, setDepartureTime] = useState("18:00");
  const [station, setStation] = useState("Civil Court Interchange");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const handleMatch = async (e) => {
    e.preventDefault();
    if (!destination.trim()) {
      setError("Please enter a destination area.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await matchRidePool({
        destination: destination.trim(),
        departure_time: departureTime,
        station: station.trim(),
      });
      setResult(data);
    } catch (err) {
      setError(err.message || "No matching simulated commuters were found.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleMatch}
        className="bg-navy-800/90 border border-slate-800 rounded-2xl p-5 space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-400">
            <CarFront className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">Smart Ride Pooling (Simulated MVP)</h2>
            <p className="text-xs text-slate-400">
              Match with simulated commuters heading to a similar last-mile destination.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Destination Area *
            </label>
            <input
              type="text"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="e.g., Hinjawadi Phase 1"
              className="w-full px-3.5 py-2.5 rounded-xl bg-navy-900 border border-slate-700 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Starting Station
            </label>
            <input
              type="text"
              value={station}
              onChange={(e) => setStation(e.target.value)}
              placeholder="e.g., Civil Court Interchange"
              className="w-full px-3.5 py-2.5 rounded-xl bg-navy-900 border border-slate-700 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Departure Time
            </label>
            <input
              type="time"
              value={departureTime}
              onChange={(e) => setDepartureTime(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-navy-900 border border-slate-700 text-sm text-white"
            />
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-xs text-amber-300">
            <Info className="h-3.5 w-3.5 shrink-0" />
            <span>Simulation only: no real passenger matching or booking is performed.</span>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 disabled:opacity-60 text-navy-950 font-semibold text-sm transition"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Find Simulated Matches
          </button>
        </div>
      </form>

      {result && (
        <div className="space-y-3">
          <p className="text-xs text-slate-300">{result.message}</p>
          {result.matches.length === 0 ? (
            <div className="p-6 rounded-2xl bg-navy-800/80 border border-slate-800 text-center text-sm text-slate-400">
              No matching simulated commuters were found. Try &ldquo;Hinjawadi Phase 1&rdquo; at 18:00.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {result.matches.map((m) => (
                <RidePoolCard key={m.commuter_id} match={m} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
