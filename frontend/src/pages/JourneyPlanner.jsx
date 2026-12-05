import { useEffect, useState } from "react";
import { AlertTriangle, Loader2, ShieldAlert } from "lucide-react";
import JourneyForm from "../components/JourneyForm";
import RouteCard from "../components/RouteCard";
import { fetchDisruptionScenarios, planJourney, simulateDisruption } from "../services/api";

export default function JourneyPlanner({
  language,
  accessibility,
  journeyResult,
  setJourneyResult,
}) {
  const [form, setForm] = useState({
    origin: "Katraj, Pune",
    destination: "Hinjawadi Phase 1, Pune",
    budget: 100,
    preferences: {
      minimize_walking: true,
      prefer_fewer_transfers: false,
      accessibility: accessibility,
      walking_preference: "low",
      preferred_mode: "any",
    },
  });

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, accessibility },
    }));
  }, [accessibility]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [scenarios, setScenarios] = useState([]);
  const [selectedScenarioId, setSelectedScenarioId] = useState("scenario_001");
  const [disruptionLoading, setDisruptionLoading] = useState(false);
  const [disruptionError, setDisruptionError] = useState("");
  const [disruptionResult, setDisruptionResult] = useState(null);

  useEffect(() => {
    fetchDisruptionScenarios()
      .then((data) => {
        if (data?.scenarios?.length) {
          setScenarios(data.scenarios);
          setSelectedScenarioId(data.scenarios[0].scenario_id);
        }
      })
      .catch(() => {});
  }, []);

  const handlePlan = async () => {
    if (!form.origin.trim()) {
      setError("Please enter a starting point.");
      return;
    }
    if (!form.destination.trim()) {
      setError("Please enter a destination.");
      return;
    }
    setLoading(true);
    setError("");
    setDisruptionResult(null);
    try {
      const payload = {
        origin: form.origin.trim(),
        destination: form.destination.trim(),
        budget: form.budget === "" ? null : Number(form.budget),
        language,
        preferences: form.preferences,
      };
      const data = await planJourney(payload);
      setJourneyResult(data);
    } catch (err) {
      setError(err.message || "We couldn't generate your journey. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSimulateDisruption = async () => {
    if (!journeyResult) return;
    setDisruptionLoading(true);
    setDisruptionError("");
    const chosen = scenarios.find((s) => s.scenario_id === selectedScenarioId) || {
      type: "interchange_unavailable",
      station: "Civil Court Interchange",
      description: "Simulated interchange disruption",
      status: "simulated",
    };

    try {
      const data = await simulateDisruption({
        journey_context: {
          origin: form.origin,
          destination: form.destination,
          steps: journeyResult.routes?.[0]?.steps || [],
          budget: form.budget === "" ? null : Number(form.budget),
          language,
          preferences: form.preferences,
        },
        disruption: {
          scenario_id: chosen.scenario_id,
          type: chosen.type,
          station: chosen.station,
          description: chosen.description,
          status: "simulated",
        },
      });
      setDisruptionResult(data);
    } catch (err) {
      setDisruptionError(err.message || "We couldn't evaluate this disruption with the available information.");
    } finally {
      setDisruptionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <JourneyForm
        form={form}
        onChange={setForm}
        onSubmit={handlePlan}
        loading={loading}
        error={error}
      />

      {journeyResult && (
        <div className="space-y-4">
          <div className="bg-navy-800/90 border border-slate-800 rounded-2xl p-5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-white">Recommended Journey</h3>
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">
                {journeyResult.data_source} · {journeyResult.language}
              </span>
            </div>
            <p className="text-sm text-slate-200">{journeyResult.journey_summary}</p>
            {journeyResult.last_mile_recommendation && (
              <p className="text-xs text-teal-300">
                Last-mile note: {journeyResult.last_mile_recommendation}
              </p>
            )}
            <p className="text-[11px] text-slate-400">{journeyResult.disclaimer}</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {journeyResult.routes.map((route, idx) => (
              <RouteCard key={idx} route={route} />
            ))}
          </div>

          {/* AI Disruption Agent Panel */}
          <div className="bg-navy-800/90 border border-amber-500/30 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="h-5 w-5 text-amber-400" />
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    AI Disruption Agent (Simulated)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Trigger a simulated transit disruption while keeping your original journey visible.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedScenarioId}
                  onChange={(e) => setSelectedScenarioId(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-navy-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-400"
                >
                  {scenarios.map((s) => (
                    <option key={s.scenario_id} value={s.scenario_id}>
                      {s.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleSimulateDisruption}
                  disabled={disruptionLoading}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-navy-950 font-semibold text-xs transition"
                >
                  {disruptionLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Simulate Disruption
                </button>
              </div>
            </div>

            {disruptionError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                {disruptionError}
              </div>
            )}

            {disruptionResult && (
              <div className="space-y-4 pt-2 border-t border-slate-800">
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                    <AlertTriangle className="h-4 w-4" />
                    <span>SIMULATED DISRUPTION IMPACT</span>
                  </div>
                  <p className="text-sm text-white font-medium">{disruptionResult.disruption_summary}</p>
                  <p className="text-xs text-slate-300">{disruptionResult.impact_on_journey}</p>
                  <p className="text-xs text-teal-300 pt-1">
                    Reasoning: {disruptionResult.reasoning_summary}
                  </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {disruptionResult.alternative_routes.map((alt, i) => (
                    <RouteCard key={i} route={alt} isAlternative />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
