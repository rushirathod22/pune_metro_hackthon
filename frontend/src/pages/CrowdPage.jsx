import { useEffect, useState } from "react";
import { Users } from "lucide-react";
import CrowdCard from "../components/CrowdCard";
import { fetchCrowdInsights } from "../services/api";

export default function CrowdPage() {
  const [station, setStation] = useState("");
  const [timeSlot, setTimeSlot] = useState("");
  const [stations, setStations] = useState([]);
  const [timeSlots, setTimeSlots] = useState([]);
  const [insights, setInsights] = useState([]);
  const [error, setError] = useState("");

  const loadCrowd = async (st = station, tm = timeSlot) => {
    setError("");
    try {
      const data = await fetchCrowdInsights({ station: st, time: tm });
      setStations(data.stations || []);
      setTimeSlots(data.time_slots || []);
      setInsights(data.insights || []);
    } catch (err) {
      setError(err.message || "Simulated crowd data is currently unavailable.");
    }
  };

  useEffect(() => {
    loadCrowd("", "");
  }, []);

  return (
    <div className="space-y-5">
      <div className="bg-navy-800/90 border border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-400">
            <Users className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">Crowd Forecast (Simulated MVP)</h2>
            <p className="text-xs text-slate-400">
              Illustrative station crowd estimates. Not live sensor or authority data.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={station}
            onChange={(e) => {
              setStation(e.target.value);
              loadCrowd(e.target.value, timeSlot);
            }}
            className="px-3 py-2 rounded-xl bg-navy-900 border border-slate-700 text-xs text-white"
          >
            <option value="">All Stations</option>
            {stations.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={timeSlot}
            onChange={(e) => {
              setTimeSlot(e.target.value);
              loadCrowd(station, e.target.value);
            }}
            className="px-3 py-2 rounded-xl bg-navy-900 border border-slate-700 text-xs text-white"
          >
            <option value="">All Time Slots</option>
            {timeSlots.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
          {error}
        </div>
      )}

      {insights.length === 0 ? (
        <div className="p-6 rounded-2xl bg-navy-800/80 border border-slate-800 text-center text-sm text-slate-400">
          No simulated crowd records match this filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {insights.map((ins, i) => (
            <CrowdCard key={`${ins.station_id}-${ins.time_slot}-${i}`} insight={ins} />
          ))}
        </div>
      )}
    </div>
  );
}
