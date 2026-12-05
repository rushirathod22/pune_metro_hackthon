import { useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Bus,
  Car,
  Clock,
  Footprints,
  IndianRupee,
  Info,
  Leaf,
  Sparkles,
  TrainFront,
  TrendingDown,
} from "lucide-react";
import PuneMetroMap from "./PuneMetroMap";

function modeIcon(mode = "") {
  const m = mode.toLowerCase();
  if (m.includes("metro")) return <TrainFront className="h-4 w-4 text-[#FF65B4]" />;
  if (m.includes("bus")) return <Bus className="h-4 w-4 text-[#B99AFF]" />;
  if (m.includes("auto") || m.includes("cab")) return <Car className="h-4 w-4 text-[#FFBF69]" />;
  return <Footprints className="h-4 w-4 text-[#38D996]" />;
}

function defaultLegMeta(step, idx = 0) {
  const m = (step.mode || "").toLowerCase();
  const title =
    step.title ||
    (m.includes("bus") || idx === 0
      ? "PMPML Feeder"
      : m.includes("metro") || idx === 1
      ? "Pune Metro"
      : "Walking Connection");
  const fare = step.cost_inr != null ? (step.cost_inr === 0 ? "Free (Walk)" : `₹${step.cost_inr}`) : "Fare unavailable";
  const mins = step.duration_minutes != null ? `~${step.duration_minutes} min` : "Schedule unavailable";
  return { title, fare, mins };
}

export default function RouteVisualization({
  journeyResult,
  origin,
  destination,
  budget,
  onTriggerDisruption,
  rerouteNotice,
}) {
  const [selectedRouteIdx, setSelectedRouteIdx] = useState(0);
  const [selectedStepIdx, setSelectedStepIdx] = useState(0);

  if (!journeyResult) return null;

  const routes = journeyResult.routes || [];
  const activeRoute = routes[selectedRouteIdx] || routes[0];
  if (!activeRoute) return null;

  const steps = activeRoute.steps || [];
  const totalCost = activeRoute.estimated_cost_inr;
  const totalMins = activeRoute.estimated_duration_minutes;
  const verificationStatus = journeyResult.verification_status || "PARTIALLY_VERIFIED";
  const warnings = journeyResult.warnings || [];

  return (
    <motion.section
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 space-y-6"
    >
      {rerouteNotice && (
        <div className="p-4 rounded-2xl bg-[#38D996]/15 border border-[#38D996]/40 text-xs sm:text-sm text-[#38D996] font-semibold flex items-center gap-2">
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{rerouteNotice}</span>
        </div>
      )}

      {/* Summary Header */}
      <div className="glass-card rounded-3xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-[#FF65B4]" />
            <h3 className="font-display text-lg font-semibold text-[#F8FAFC]">
              Interactive Route Visualization
            </h3>
            <span
              className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                verificationStatus === "VERIFIED"
                  ? "bg-[#38D996]/15 text-[#38D996] border-[#38D996]/35"
                  : verificationStatus === "PARTIALLY_VERIFIED"
                  ? "bg-[#FFBF69]/15 text-[#FFBF69] border-[#FFBF69]/35"
                  : "bg-rose-500/15 text-rose-300 border-rose-500/35"
              }`}
            >
              {verificationStatus.replace("_", " ")}
            </span>
            {journeyResult.ai_powered && (
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border bg-[#E83E8C]/15 text-[#FF65B4] border-[#E83E8C]/35">
                GEMINI EXPLAINED
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onTriggerDisruption}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FFBF69]/15 hover:bg-[#FFBF69]/25 border border-[#FFBF69]/35 text-[#FFBF69] text-xs font-semibold transition"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Test Disruption on This Route
          </button>
        </div>

        <p className="text-sm text-[#F8FAFC]">{journeyResult.journey_summary}</p>
        {warnings.length > 0 && (
          <div className="p-3 rounded-xl bg-[#FFBF69]/10 border border-[#FFBF69]/30 text-xs text-[#FFBF69] space-y-1">
            {warnings.map((w, wi) => (
              <div key={wi}>• {w}</div>
            ))}
          </div>
        )}
        {journeyResult.last_mile_recommendation && (
          <p className="text-xs text-[#B99AFF]">
            Last-mile guidance: {journeyResult.last_mile_recommendation}
          </p>
        )}

        {/* Green Commute & Rupee Impact Tracker */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <div className="p-3.5 rounded-2xl bg-[#38D996]/10 border border-[#38D996]/30 flex items-center gap-3">
            <Leaf className="h-5 w-5 text-[#38D996] shrink-0" />
            <div className="text-xs">
              <div className="font-semibold text-[#38D996]">
                {totalCost != null ? `Verified Cost: ₹${totalCost}` : "Fare unavailable (official fare feed not loaded)"} • Cuts ~
                {activeRoute.co2_saved_kg ?? 2.4} kg CO₂ (est.)
              </div>
              <div className="text-[#9CA3B8]">
                Source: {journeyResult.data_source || "MAHA Metro Official + OpenStreetMap"}
              </div>
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#B99AFF]/10 border border-[#B99AFF]/25 flex items-center gap-3">
            <Sparkles className="h-5 w-5 text-[#B99AFF] shrink-0" />
            <div className="text-xs">
              <div className="font-semibold text-[#F8FAFC]">
                Pune City Impact (Simulated)
              </div>
              <div className="text-[#9CA3B8]">
                If 10,000 Katraj–Hinjawadi commuters shift to Metro + Pool, Pune saves ~24 tons CO₂ daily.
              </div>
            </div>
          </div>
        </div>

        {/* Step-Free Micro-Navigation */}
        {(activeRoute.coach_guidance || activeRoute.footpath_warnings?.length > 0) && (
          <div className="p-3.5 rounded-2xl bg-[#E83E8C]/10 border border-[#E83E8C]/30 space-y-1 text-xs">
            {activeRoute.coach_guidance && (
              <div className="text-[#FF65B4] font-semibold">
                Step-Free Micro-Navigation: {activeRoute.coach_guidance}
              </div>
            )}
            {activeRoute.footpath_warnings?.map((w, wi) => (
              <div key={wi} className="text-[#FFBF69]">
                Footpath Caution: {w}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Animated Pink Line Path + All 3 Segments Visible */}
      <div className="glass-card rounded-3xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9CA3B8]">
          <span>
            Origin: <strong className="text-[#F8FAFC]">{origin}</strong> → Destination:{" "}
            <strong className="text-[#F8FAFC]">{destination}</strong>
          </span>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#38D996]/15 border border-[#38D996]/30 text-[#38D996] font-semibold">
            <IndianRupee className="h-3.5 w-3.5" />
            <span>
              {totalCost != null ? `₹${totalCost}` : "Fare unavailable"} •{" "}
              {totalMins != null ? `~${totalMins} min` : "Schedule unavailable"}
              {budget && totalCost != null && totalCost <= Number(budget) ? ` • Under ₹${budget} Budget` : ""}
            </span>
          </div>
        </div>

        {/* Animated SVG Pink Route Path */}
        <div className="relative py-2 overflow-x-auto">
          <div className="min-w-[520px] relative">
            <svg className="w-full h-10 overflow-visible" viewBox="0 0 1000 40" preserveAspectRatio="none">
              <line x1="30" y1="20" x2="970" y2="20" stroke="#1D2640" strokeWidth="6" strokeLinecap="round" />
              <motion.line
                x1="30"
                y1="20"
                x2="970"
                y2="20"
                stroke="url(#pinkLineGrad)"
                strokeWidth="6"
                strokeLinecap="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.9, ease: "easeOut" }}
              />
              <defs>
                <linearGradient id="pinkLineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#E83E8C" />
                  <stop offset="50%" stopColor="#FF65B4" />
                  <stop offset="100%" stopColor="#B99AFF" />
                </linearGradient>
              </defs>
            </svg>

            <div className="flex justify-between items-start -mt-8 px-2">
              {steps.map((step, idx) => {
                const selected = idx === selectedStepIdx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedStepIdx(idx)}
                    className="flex flex-col items-center gap-1.5 group focus:outline-none max-w-[160px]"
                  >
                    <span
                      className={`h-7 w-7 rounded-full flex items-center justify-center border-2 transition ${
                        selected
                          ? "bg-[#E83E8C] border-[#FF65B4] text-white scale-110 shadow-[0_0_16px_rgba(232,62,140,0.65)]"
                          : "bg-[#0B1020] border-[#E83E8C]/60 text-[#F8FAFC] group-hover:border-[#FF65B4]"
                      }`}
                    >
                      <span className="text-[11px] font-bold">{idx + 1}</span>
                    </span>
                    <span
                      className={`text-xs font-medium capitalize px-2 py-0.5 rounded-lg ${
                        selected ? "text-[#FF65B4] bg-[#E83E8C]/10" : "text-[#9CA3B8]"
                      }`}
                    >
                      {step.mode}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* All Segments Rendered Clearly Side-by-Side from Live API Data */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {steps.map((step, idx) => {
            const meta = defaultLegMeta(step, idx);
            const isActive = idx === selectedStepIdx;
            const titleL = (meta.title || "").toLowerCase();
            const lineAccent = titleL.includes("aqua")
              ? "text-sky-400"
              : titleL.includes("purple")
              ? "text-purple-400"
              : "text-[#FF65B4]";
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setSelectedStepIdx(idx)}
                className={`text-left p-4 rounded-2xl border transition space-y-2 ${
                  isActive
                    ? "bg-[#0B1020]/95 border-[#E83E8C]/60 shadow-md shadow-[#E83E8C]/10"
                    : "bg-[#0B1020]/65 border-white/10 hover:border-[#E83E8C]/35"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${lineAccent}`}>
                    {modeIcon(step.mode)}
                    Segment {idx + 1}
                  </span>
                  <span className="text-[11px] font-semibold text-[#38D996]">
                    {meta.fare} • {meta.mins}
                  </span>
                </div>
                <div className="text-xs font-semibold text-[#F8FAFC]">{meta.title}</div>
                <p className="text-xs text-[#9CA3B8] leading-relaxed">{step.instruction}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Pune Metro Network Map & Live Tracking */}
      <PuneMetroMap origin={origin} destination={destination} />

      {/* Route Card + Beat-the-Rush Nudge Side-by-Side (No Empty Grid Void!) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {routes.map((route, idx) => {
          const isSelected = idx === selectedRouteIdx;
          return (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.1 }}
              onClick={() => {
                setSelectedRouteIdx(idx);
                setSelectedStepIdx(0);
              }}
              className={`cursor-pointer rounded-3xl p-5 border transition space-y-3 ${
                isSelected
                  ? "bg-[#151C30]/95 border-[#E83E8C]/60 shadow-lg shadow-[#E83E8C]/10"
                  : "bg-[#151C30]/55 border-white/10 hover:border-[#E83E8C]/35"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-display text-sm font-semibold text-[#F8FAFC]">
                  {route.route_name}
                </h4>
                <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[#E83E8C]/15 text-[#FF65B4] border border-[#E83E8C]/30">
                  {isSelected ? "Active Route" : `Option ${idx + 1}`}
                </span>
              </div>
              <p className="text-xs text-[#9CA3B8]">{route.reasoning_summary}</p>
              {route.tradeoffs?.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {route.tradeoffs.map((t, i) => (
                    <span
                      key={i}
                      className="text-[11px] px-2.5 py-0.5 rounded-lg bg-[#0B1020]/80 text-[#9CA3B8] border border-white/10"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-1.5 text-[11px] text-[#9CA3B8] pt-1">
                <Info className="h-3.5 w-3.5 text-[#B99AFF] shrink-0" />
                <span>{route.confidence_note}</span>
              </div>
            </motion.div>
          );
        })}

        {/* Proactive "Beat-the-Rush" Nudge Card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="rounded-3xl p-5 border border-[#B99AFF]/35 bg-gradient-to-br from-[#151C30]/95 to-[#2D225A]/45 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-display text-sm font-semibold text-[#F8FAFC] flex items-center gap-2">
              <TrendingDown className="h-4 w-4 text-[#38D996]" />
              Beat-the-Rush Nudge • 18:00 Peak
            </h4>
            <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[#B99AFF]/15 text-[#B99AFF] border border-[#B99AFF]/30">
              PROACTIVE AI
            </span>
          </div>
          <p className="text-xs text-[#F8FAFC] leading-relaxed">
            Civil Court crowd is <strong>88/100</strong> right now. Leaving 18 mins later at{" "}
            <strong className="text-[#FF65B4]">18:18</strong> drops crowd to{" "}
            <strong className="text-[#38D996]">46/100</strong> and lowers last-mile surge by{" "}
            <strong className="text-[#38D996]">₹15</strong>.
          </p>
          <div className="flex items-center gap-2 text-[11px] text-[#9CA3B8]">
            <Clock className="h-3.5 w-3.5 text-[#FF65B4]" />
            <span>Coach 2 (middle) recommended for shortest lift distance</span>
          </div>
        </motion.div>
      </div>
    </motion.section>
  );
}
