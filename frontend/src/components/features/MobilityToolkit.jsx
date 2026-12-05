import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  Award,
  Camera,
  CarFront,
  ChevronRight,
  Clock,
  IndianRupee,
  Loader2,
  MapPin,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  X,
} from "lucide-react";
import {
  analyzeTransitImage,
  fetchCrowdInsights,
  fetchDisruptionScenarios,
  matchRidePool,
  reportCrowdKarma,
  simulateDisruption,
} from "../../services/api";

export default function MobilityToolkit({
  activeFeature,
  setActiveFeature,
  language,
  journeyForm,
  journeyResult,
  onApplyReroute,
}) {
  // Disruption state
  const [scenarios, setScenarios] = useState([]);
  const [selectedScenarioId, setSelectedScenarioId] = useState("scenario_001");
  const [disruptionLoading, setDisruptionLoading] = useState(false);
  const [disruptionError, setDisruptionError] = useState("");
  const [disruptionResult, setDisruptionResult] = useState(null);

  // Transit Lens state
  const [lensFile, setLensFile] = useState(null);
  const [lensPreview, setLensPreview] = useState(null);
  const [lensQuestion, setLensQuestion] = useState("Explain this transit sign and tell me what it means.");
  const [lensLang, setLensLang] = useState(language || "English");
  const [lensLoading, setLensLoading] = useState(false);
  const [lensError, setLensError] = useState("");
  const [lensResult, setLensResult] = useState(null);

  // Crowd + Commuter Karma state
  const [crowdStation, setCrowdStation] = useState("");
  const [crowdTime, setCrowdTime] = useState("");
  const [crowdData, setCrowdData] = useState({ stations: [], time_slots: [], insights: [] });
  const [crowdLoading, setCrowdLoading] = useState(false);
  const [crowdError, setCrowdError] = useState("");
  const [greenPoints, setGreenPoints] = useState(30);
  const [karmaToast, setKarmaToast] = useState("");

  // Ride Pool state
  const [poolDest, setPoolDest] = useState("Hinjawadi Phase 1");
  const [poolStation, setPoolStation] = useState("Civil Court Interchange");
  const [poolTime, setPoolTime] = useState("18:00");
  const [womenOnly, setWomenOnly] = useState(false);
  const [verifiedOrgOnly, setVerifiedOrgOnly] = useState(false);
  const [poolLoading, setPoolLoading] = useState(false);
  const [poolError, setPoolError] = useState("");
  const [poolResult, setPoolResult] = useState(null);

  useEffect(() => {
    setLensLang(language);
  }, [language]);

  useEffect(() => {
    fetchDisruptionScenarios()
      .then((d) => {
        if (d?.scenarios?.length) {
          setScenarios(d.scenarios);
          setSelectedScenarioId(d.scenarios[0].scenario_id);
        }
      })
      .catch(() => {});
  }, []);

  const loadCrowd = async (st = crowdStation, tm = crowdTime) => {
    setCrowdLoading(true);
    setCrowdError("");
    try {
      const data = await fetchCrowdInsights({ station: st, time: tm });
      setCrowdData(data);
    } catch (err) {
      setCrowdError(err.message || "Simulated crowd data is currently unavailable.");
    } finally {
      setCrowdLoading(false);
    }
  };

  useEffect(() => {
    loadCrowd("", "");
  }, []);

  const handleDisrupt = async (overrideDisruption = null) => {
    setDisruptionLoading(true);
    setDisruptionError("");
    const chosen = overrideDisruption || scenarios.find((s) => s.scenario_id === selectedScenarioId) || {
      type: "interchange_unavailable",
      station: "Civil Court Interchange",
      description: "Simulated interchange disruption",
      status: "simulated",
    };
    try {
      const data = await simulateDisruption({
        journey_context: {
          origin: journeyForm.origin || "Katraj, Pune",
          destination: journeyForm.destination || "Hinjawadi Phase 1, Pune",
          steps: journeyResult?.routes?.[0]?.steps || [],
          budget: journeyForm.budget ? Number(journeyForm.budget) : null,
          language,
          preferences: journeyForm.preferences,
        },
        disruption: {
          scenario_id: chosen.scenario_id || null,
          type: chosen.type || chosen.disruption_type || "lift_outage",
          station: chosen.station || "Civil Court Interchange",
          description: chosen.description || "Disruption detected via Transit Lens",
          status: "simulated",
        },
      });
      setDisruptionResult(data);
    } catch (err) {
      setDisruptionError(err.message || "We couldn't evaluate this disruption.");
    } finally {
      setDisruptionLoading(false);
    }
  };

  const handleLensFile = (e) => {
    const f = e.target.files?.[0];
    setLensError("");
    setLensResult(null);
    if (!f) return;
    if (!["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(f.type)) {
      setLensError("Unsupported file type. Please upload a JPEG, PNG, or WebP image.");
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      setLensError("Image exceeds the 5 MB upload limit.");
      return;
    }
    setLensFile(f);
    setLensPreview(URL.createObjectURL(f));
  };

  const handleLensAnalyze = async () => {
    if (!lensFile) {
      setLensError("Please select a transit image first.");
      return;
    }
    setLensLoading(true);
    setLensError("");
    try {
      const data = await analyzeTransitImage({
        file: lensFile,
        question: lensQuestion,
        language: lensLang,
      });
      setLensResult(data);
    } catch (err) {
      setLensError(err.message || "This image couldn't be analyzed.");
    } finally {
      setLensLoading(false);
    }
  };

  const handleAutoRerouteFromLens = async (signal) => {
    setActiveFeature("disruption");
    await handleDisrupt({
      type: signal.disruption_type || "lift_outage",
      station: signal.station || "Civil Court Interchange",
      description: signal.description || "Lift/gate outage detected by Transit Lens",
      status: "simulated",
    });
  };

  const handleKarmaReport = async (reportType) => {
    const station = crowdStation || "Civil Court Interchange";
    try {
      const res = await reportCrowdKarma({ station, report_type: reportType });
      setGreenPoints((p) => p + (res.points_earned || 15));
      setKarmaToast(res.message);
      loadCrowd(crowdStation, crowdTime);
    } catch (err) {
      setKarmaToast(err.message);
    }
  };

  const handlePoolMatch = async (e) => {
    e.preventDefault();
    if (!poolDest.trim()) {
      setPoolError("Please enter a destination area.");
      return;
    }
    setPoolLoading(true);
    setPoolError("");
    try {
      const data = await matchRidePool({
        destination: poolDest.trim(),
        departure_time: poolTime,
        station: poolStation.trim(),
        women_only: womenOnly,
        verified_org_only: verifiedOrgOnly,
      });
      setPoolResult(data);
    } catch (err) {
      setPoolError(err.message || "No matching simulated commuters were found.");
    } finally {
      setPoolLoading(false);
    }
  };

  const cards = [
    {
      id: "disruption",
      title: "AI Disruption Agent",
      desc: "Detects outages & automatically re-syncs your active journey.",
      badge: "LIVE HANDOFF",
      icon: ShieldAlert,
      accent: "from-[#E83E8C]/25 to-[#B81768]/10",
      preview: (
        <div className="mt-3 p-3 rounded-2xl bg-[#0B1020]/70 border border-[#E83E8C]/25 flex items-center justify-between text-xs">
          <span className="text-[#FFBF69] inline-flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5" />
            Swargate / Civil Court rerouting
          </span>
          <span className="text-[#FF65B4] font-medium">Compare routes →</span>
        </div>
      ),
    },
    {
      id: "lens",
      title: "Transit Lens",
      desc: "Reads Marathi/Hindi notices & lifts → triggers instant reroute.",
      badge: "GEMINI VISION",
      icon: Camera,
      accent: "from-[#B99AFF]/20 to-[#E83E8C]/10",
      preview: (
        <div className="mt-3 relative h-12 rounded-2xl bg-[#0B1020]/70 border border-white/10 overflow-hidden flex items-center px-3 text-xs text-[#9CA3B8]">
          <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-[#FF65B4] to-transparent animate-scan" />
          <span>Scan notice → translate in {language} &amp; auto-reroute</span>
        </div>
      ),
    },
    {
      id: "crowd",
      title: "Crowd Insights & Karma",
      desc: `18:00 Peak (88/100) • Earn ${greenPoints} Green Pts for live reports.`,
      badge: `${greenPoints} GREEN PTS`,
      icon: Users,
      accent: "from-[#E83E8C]/15 to-[#151C30]/60",
      preview: (
        <div className="mt-3 grid grid-cols-3 gap-2">
          {["09:00", "13:00", "18:00"].map((slot, i) => (
            <div key={slot} className="p-2 rounded-xl bg-[#0B1020]/70 border border-white/10 text-center">
              <div className="text-[10px] text-[#9CA3B8]">{slot}</div>
              <div className={`text-xs font-semibold ${i === 1 ? "text-[#38D996]" : "text-[#FF65B4]"}`}>
                {i === 1 ? "Moderate" : "Peak"}
              </div>
            </div>
          ))}
        </div>
      ),
    },
    {
      id: "ridepool",
      title: "Safe Last-Mile Ride Pods",
      desc: "Verified IT-park & women-only pools + 1-tap WhatsApp live share.",
      badge: "VERIFIED PODS",
      icon: CarFront,
      accent: "from-[#B99AFF]/15 to-[#B81768]/10",
      preview: (
        <div className="mt-3 p-3 rounded-2xl bg-[#0B1020]/70 border border-white/10 flex items-center justify-between text-xs text-[#9CA3B8]">
          <span>Civil Court ↔ Hinjawadi IT Park</span>
          <span className="text-[#38D996] font-semibold">₹30 shared pod</span>
        </div>
      ),
    },
  ];

  return (
    <section id="features" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-8">
      <div className="text-center max-w-2xl mx-auto space-y-2">
        <span className="text-xs font-semibold tracking-widest uppercase text-[#FF65B4]">
          Connected Mobility Suite
        </span>
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F8FAFC]">
          Your AI-powered mobility toolkit
        </h2>
        <p className="text-sm sm:text-base text-[#9CA3B8]">
          Everything you need to make your journey smarter, in one place.
        </p>
      </div>

      {/* 4 Feature Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {cards.map((c, idx) => {
          const Icon = c.icon;
          const isOpen = activeFeature === c.id;
          return (
            <motion.button
              key={c.id}
              type="button"
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.4, delay: idx * 0.06 }}
              whileHover={{ y: -4 }}
              onClick={() => setActiveFeature(isOpen ? null : c.id)}
              className={`text-left glass-card rounded-3xl p-6 bg-gradient-to-br ${c.accent} ${
                isOpen ? "ring-2 ring-[#E83E8C]/70 border-[#E83E8C]/60" : ""
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="h-11 w-11 rounded-2xl bg-[#0B1020]/90 border border-[#E83E8C]/30 flex items-center justify-center text-[#FF65B4]">
                  <Icon className="h-5 w-5" />
                </div>
                <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-[#0B1020]/80 text-[#B99AFF] border border-white/10">
                  {c.badge}
                </span>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2">
                <h3 className="font-display text-lg font-semibold text-[#F8FAFC]">{c.title}</h3>
                <ChevronRight
                  className={`h-4 w-4 text-[#9CA3B8] transition-transform ${
                    isOpen ? "rotate-90 text-[#FF65B4]" : ""
                  }`}
                />
              </div>
              <p className="text-sm text-[#9CA3B8] mt-1">{c.desc}</p>
              {c.preview}
            </motion.button>
          );
        })}
      </div>

      {/* Interactive Feature Workspace Panel */}
      <AnimatePresence mode="wait">
        {activeFeature && (
          <motion.div
            key={activeFeature}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.28 }}
            className="glass-panel rounded-3xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-4">
              <h3 className="font-display text-lg font-semibold text-[#F8FAFC]">
                {cards.find((c) => c.id === activeFeature)?.title}
              </h3>
              <button
                type="button"
                onClick={() => setActiveFeature(null)}
                aria-label="Close feature panel"
                className="p-2 rounded-xl bg-[#0B1020]/80 border border-white/10 text-[#9CA3B8] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* A. DISRUPTION AGENT */}
            {activeFeature === "disruption" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={selectedScenarioId}
                    onChange={(e) => setSelectedScenarioId(e.target.value)}
                    className="flex-1 min-w-[240px] px-4 py-2.5 rounded-2xl bg-[#0B1020] border border-white/15 text-sm text-[#F8FAFC]"
                  >
                    {scenarios.map((s) => (
                      <option key={s.scenario_id} value={s.scenario_id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleDisrupt(null)}
                    disabled={disruptionLoading}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#E83E8C] to-[#B81768] text-white font-semibold text-sm disabled:opacity-60"
                  >
                    {disruptionLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                    Simulate Disruption
                  </button>
                </div>

                {disruptionError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
                    {disruptionError}
                  </div>
                )}

                {disruptionResult && (
                  <div className="space-y-4">
                    {/* 3-Step Handoff Bar */}
                    <div className="p-3 rounded-2xl bg-[#0B1020]/90 border border-[#E83E8C]/30 flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold">
                      <span className="px-2.5 py-1 rounded-lg bg-[#E83E8C]/15 text-[#FF65B4]">
                        1. Notice / Alert Read
                      </span>
                      <span className="text-[#9CA3B8]">──▶</span>
                      <span className="px-2.5 py-1 rounded-lg bg-[#B99AFF]/15 text-[#B99AFF]">
                        2. Step-Free Impact Checked
                      </span>
                      <span className="text-[#9CA3B8]">──▶</span>
                      <span className="px-2.5 py-1 rounded-lg bg-[#38D996]/15 text-[#38D996]">
                        3. Route Updated Automatically
                      </span>
                    </div>

                    <div className="p-4 rounded-2xl bg-[#FFBF69]/10 border border-[#FFBF69]/30 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#FFBF69]">ACTIVE DISRUPTION ALERT</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#0B1020] text-[#FF65B4] border border-[#E83E8C]/30">
                          LIVE GEMINI REASONING
                        </span>
                      </div>
                      <p className="text-sm font-medium text-[#F8FAFC]">{disruptionResult.disruption_summary}</p>
                      <p className="text-xs text-[#9CA3B8]">{disruptionResult.impact_on_journey}</p>
                      <p className="text-xs text-[#B99AFF] pt-1">{disruptionResult.reasoning_summary}</p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {disruptionResult.alternative_routes?.map((alt, i) => (
                        <div key={i} className="p-4 rounded-2xl bg-[#0B1020]/80 border border-[#E83E8C]/25 space-y-3">
                          <div className="font-display text-sm font-semibold text-[#FF65B4]">{alt.route_name}</div>
                          <ul className="space-y-2 text-xs text-[#F8FAFC]">
                            {alt.steps.map((st, si) => {
                              const label =
                                st.mode?.toLowerCase() === "bus"
                                  ? "Direct Feeder Bus"
                                  : st.mode?.toLowerCase() === "auto"
                                  ? "Verified Shared Cab (Gate 2)"
                                  : st.mode;
                              return (
                                <li key={si} className="flex items-start gap-2">
                                  <span className="shrink-0 px-2 py-0.5 rounded-md bg-[#B99AFF]/15 text-[#B99AFF] text-[10px] font-semibold">
                                    {label}
                                  </span>
                                  <span>{st.instruction}</span>
                                </li>
                              );
                            })}
                          </ul>
                          {onApplyReroute && (
                            <button
                              type="button"
                              onClick={() => onApplyReroute(alt, disruptionResult.disruption_summary)}
                              className="w-full py-2 px-4 rounded-xl bg-gradient-to-r from-[#E83E8C] to-[#B81768] text-white text-xs font-semibold hover:brightness-110 transition"
                            >
                              Apply Reroute to My Journey →
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* B. TRANSIT LENS + MULTIMODAL REROUTING */}
            {activeFeature === "lens" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex-1 min-w-[240px] flex items-center justify-center gap-2 border-2 border-dashed border-[#E83E8C]/40 hover:border-[#FF65B4] rounded-2xl p-4 cursor-pointer bg-[#0B1020]/60 transition text-sm text-[#F8FAFC]">
                    <Upload className="h-4 w-4 text-[#FF65B4]" />
                    <span>{lensFile ? lensFile.name : "Upload transit sign / Marathi lift notice (PNG, JPG, WebP)"}</span>
                    <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLensFile} className="hidden" />
                  </label>
                  <select
                    value={lensLang}
                    onChange={(e) => setLensLang(e.target.value)}
                    className="px-4 py-3 rounded-2xl bg-[#0B1020] border border-white/15 text-sm text-[#F8FAFC]"
                  >
                    <option value="English">English</option>
                    <option value="Hindi">Hindi</option>
                    <option value="Marathi">Marathi</option>
                  </select>
                </div>

                {lensPreview && (
                  <div className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#070B16] max-h-56 flex justify-center">
                    <img src={lensPreview} alt="Transit preview" className="max-h-56 object-contain" />
                    {lensLoading && (
                      <div className="absolute inset-x-0 top-0 h-1 bg-[#FF65B4] shadow-[0_0_20px_#E83E8C] animate-scan" />
                    )}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    value={lensQuestion}
                    onChange={(e) => setLensQuestion(e.target.value)}
                    className="flex-1 px-4 py-2.5 rounded-2xl bg-[#0B1020] border border-white/15 text-sm text-[#F8FAFC]"
                  />
                  <button
                    type="button"
                    onClick={handleLensAnalyze}
                    disabled={lensLoading || !lensFile}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#E83E8C] to-[#B81768] text-white font-semibold text-sm disabled:opacity-50"
                  >
                    {lensLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                    Analyze Sign
                  </button>
                </div>

                {lensError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
                    {lensError}
                  </div>
                )}

                {lensResult && (
                  <div className="p-4 rounded-2xl bg-[#0B1020]/85 border border-[#B99AFF]/30 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#B99AFF]">
                        INTERPRETATION ({lensResult.language})
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#E83E8C]/15 text-[#FF65B4] border border-[#E83E8C]/30">
                        {lensResult.ai_powered ? "AI-GENERATED" : "OFFLINE NOTICE"}
                      </span>
                    </div>
                    <p className="text-sm text-[#F8FAFC]">{lensResult.summary}</p>
                    {lensResult.translation && (
                      <div className="p-3 rounded-xl bg-[#151C30] text-xs text-[#F8FAFC]">
                        <strong className="text-[#FF65B4]">Translation:</strong> {lensResult.translation}
                      </div>
                    )}
                    <p className="text-xs text-[#38D996]">{lensResult.travel_guidance}</p>
                    <p className="text-[11px] text-[#FFBF69]">{lensResult.uncertainty}</p>

                    {lensResult.detected_disruption?.has_disruption && (
                      <div className="p-3.5 rounded-2xl bg-[#E83E8C]/15 border border-[#E83E8C]/40 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs">
                          <div className="font-semibold text-[#FF65B4]">
                            Disruption Detected: {lensResult.detected_disruption.station}
                          </div>
                          <div className="text-[#F8FAFC]">
                            {lensResult.detected_disruption.description || "Outage detected in uploaded notice."}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAutoRerouteFromLens(lensResult.detected_disruption)}
                          className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#E83E8C] to-[#B81768] text-white text-xs font-semibold"
                        >
                          Auto-Reroute via Disruption Agent →
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* C. CROWD INSIGHTS + BEAT THE RUSH + COMMUTER KARMA */}
            {activeFeature === "crowd" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={crowdStation}
                      onChange={(e) => {
                        setCrowdStation(e.target.value);
                        loadCrowd(e.target.value, crowdTime);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#0B1020] border border-white/15 text-xs text-[#F8FAFC]"
                    >
                      <option value="">All Stations</option>
                      {crowdData.stations.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <select
                      value={crowdTime}
                      onChange={(e) => {
                        setCrowdTime(e.target.value);
                        loadCrowd(crowdStation, e.target.value);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#0B1020] border border-white/15 text-xs text-[#F8FAFC]"
                    >
                      <option value="">All Time Windows</option>
                      {crowdData.time_slots.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>

                  {/* Commuter Karma Green Points Bar */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl bg-[#38D996]/15 text-[#38D996] border border-[#38D996]/30">
                      <Award className="h-3.5 w-3.5" />
                      {greenPoints} Green Points
                    </span>
                    <button
                      type="button"
                      onClick={() => handleKarmaReport("platform_crowded")}
                      className="text-[11px] px-3 py-1.5 rounded-xl bg-[#0B1020] border border-[#E83E8C]/35 text-[#FF65B4] hover:bg-[#E83E8C]/15"
                    >
                      + Report Platform Crowded
                    </button>
                    <button
                      type="button"
                      onClick={() => handleKarmaReport("lift_out_of_order")}
                      className="text-[11px] px-3 py-1.5 rounded-xl bg-[#0B1020] border border-[#FFBF69]/35 text-[#FFBF69] hover:bg-[#FFBF69]/15"
                    >
                      + Report Lift Outage
                    </button>
                  </div>
                </div>

                {karmaToast && (
                  <div className="p-2.5 rounded-xl bg-[#38D996]/15 border border-[#38D996]/30 text-xs text-[#38D996]">
                    {karmaToast}
                  </div>
                )}

                {crowdError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
                    {crowdError}
                  </div>
                )}

                {crowdLoading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[1, 2, 3].map((n) => (
                      <div key={n} className="h-28 rounded-2xl bg-[#0B1020]/70 animate-pulse" />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {crowdData.insights.map((ins, i) => (
                      <div key={i} className="p-4 rounded-2xl bg-[#0B1020]/80 border border-white/10 space-y-2">
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <div className="text-sm font-semibold text-[#F8FAFC]">{ins.station}</div>
                            <div className="text-[11px] text-[#9CA3B8]">{ins.time_slot} · {ins.day_type}</div>
                          </div>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#E83E8C]/15 text-[#FF65B4] border border-[#E83E8C]/30">
                            {ins.category} ({ins.score}/100)
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[#151C30] overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[#B99AFF] to-[#E83E8C]"
                            style={{ width: `${ins.score}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-[#9CA3B8]">{ins.explanation}</p>
                        {ins.smart_nudge && (
                          <div className="p-2 rounded-xl bg-[#B99AFF]/10 border border-[#B99AFF]/25 text-[11px] text-[#F8FAFC] flex items-start gap-1.5">
                            <Sparkles className="h-3.5 w-3.5 text-[#FF65B4] shrink-0 mt-0.5" />
                            <span>{ins.smart_nudge}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* D. SAFE RIDE POOLING + WHATSAPP SHARE */}
            {activeFeature === "ridepool" && (
              <form onSubmit={handlePoolMatch} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={poolDest}
                    onChange={(e) => setPoolDest(e.target.value)}
                    placeholder="Destination area"
                    className="px-3.5 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-sm text-[#F8FAFC]"
                  />
                  <input
                    type="text"
                    value={poolStation}
                    onChange={(e) => setPoolStation(e.target.value)}
                    placeholder="Starting station"
                    className="px-3.5 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-sm text-[#F8FAFC]"
                  />
                  <div className="flex gap-2">
                    <input
                      type="time"
                      value={poolTime}
                      onChange={(e) => setPoolTime(e.target.value)}
                      className="flex-1 px-3 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-sm text-[#F8FAFC]"
                    />
                    <button
                      type="submit"
                      disabled={poolLoading}
                      className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#E83E8C] to-[#B81768] text-white font-semibold text-xs"
                    >
                      {poolLoading ? "Matching..." : "Match"}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs text-[#F8FAFC]">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={womenOnly}
                      onChange={(e) => setWomenOnly(e.target.checked)}
                      className="rounded border-white/20 bg-[#0B1020] text-[#E83E8C]"
                    />
                    <ShieldCheck className="h-3.5 w-3.5 text-[#FF65B4]" />
                    Women-Only Pod
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={verifiedOrgOnly}
                      onChange={(e) => setVerifiedOrgOnly(e.target.checked)}
                      className="rounded border-white/20 bg-[#0B1020] text-[#E83E8C]"
                    />
                    Verified IT Park / Company Domain Only
                  </label>
                </div>

                {poolError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
                    {poolError}
                  </div>
                )}

                {poolResult && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs text-[#9CA3B8]">
                      <span>{poolResult.message}</span>
                      <span className="px-2 py-0.5 rounded-full bg-[#FFBF69]/15 text-[#FFBF69] border border-[#FFBF69]/30">
                        SIMULATED
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {poolResult.matches.map((m) => {
                        const waText = encodeURIComponent(
                          `MetroMind Live Trip Share (Simulated Demo): ${m.mode} from ${m.origin_station} (${m.pickup_gate}) to ${m.destination_area} at ${m.departure_window}.`
                        );
                        return (
                          <div key={m.commuter_id} className="p-4 rounded-2xl bg-[#0B1020]/80 border border-white/10 space-y-2.5">
                            <div className="flex justify-between items-start gap-2">
                              <div>
                                <div className="text-sm font-semibold text-[#F8FAFC]">{m.display_label}</div>
                                <div className="text-[11px] text-[#B99AFF]">
                                  {m.verified_org || m.mode} {m.women_only ? "· Women-Only" : ""}
                                </div>
                              </div>
                              <span className="text-xs text-[#38D996] font-semibold">
                                ~₹{m.estimated_individual_cost_inr} (Save ₹{m.estimated_savings_inr})
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-3 text-xs text-[#9CA3B8]">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5 text-[#FF65B4]" />
                                {m.origin_station} → {m.destination_area}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3.5 w-3.5 text-[#B99AFF]" />
                                {m.departure_window}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <IndianRupee className="h-3.5 w-3.5 text-[#FFBF69]" />
                                {m.pickup_gate}
                              </span>
                            </div>
                            <a
                              href={`https://wa.me/?text=${waText}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 text-[11px] px-3 py-1.5 rounded-xl bg-[#38D996]/15 hover:bg-[#38D996]/25 text-[#38D996] border border-[#38D996]/30 font-semibold"
                            >
                              <Share2 className="h-3 w-3" />
                              Share Live Trip via WhatsApp
                            </a>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </form>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
