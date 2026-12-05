import { useState } from "react";
import { Camera, Mic, MicOff, Send, Sparkles, Volume2 } from "lucide-react";
import TopNav from "./components/navigation/TopNav";
import HeroSection from "./components/hero/HeroSection";
import FloatingJourneySearch from "./components/journey/FloatingJourneySearch";
import RouteVisualization from "./components/routes/RouteVisualization";
import MobilityToolkit from "./components/features/MobilityToolkit";
import RecoverPortal from "./components/recover/RecoverPortal";
import AICallAndVisionPanel from "./components/calling/AICallAndVisionPanel";
import { analyzeTransitImage, askAssistant, planJourney } from "./services/api";

export default function App() {
  const [city, setCity] = useState("Pune");
  const [language, setLanguage] = useState("English");
  const [accessibility, setAccessibility] = useState(false);
  const [activeFeature, setActiveFeature] = useState(null);
  const [pageMode, setPageMode] = useState("main");
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const [journeyForm, setJourneyForm] = useState({
    origin: "Katraj, Pune",
    destination: "Hinjawadi Phase 1, Pune",
    budget: 100,
    preset: "balanced",
    preferences: {
      minimize_walking: true,
      prefer_fewer_transfers: false,
      accessibility: false,
      walking_preference: "low",
      preferred_mode: "any",
    },
  });

  const [journeyLoading, setJourneyLoading] = useState(false);
  const [journeyError, setJourneyError] = useState("");
  const [journeyResult, setJourneyResult] = useState(null);
  const [rerouteNotice, setRerouteNotice] = useState("");

  const handlePriyaDemo = () => {
    setAccessibility(true);
    setJourneyForm({
      origin: "Katraj, Pune",
      destination: "Hinjawadi Phase 1, Pune",
      budget: 100,
      preset: "accessibility",
      preferences: {
        minimize_walking: true,
        prefer_fewer_transfers: true,
        accessibility: true,
        walking_preference: "low",
        preferred_mode: "any",
      },
    });
  };

  const handleApplyReroute = (altRoute, summary) => {
    setJourneyResult((prev) => ({
      ...(prev || {}),
      journey_summary: `Rerouted around disruption (${summary}).`,
      routes: [altRoute],
      ai_powered: true,
    }));
    setRerouteNotice(`Transit Lens / Disruption Agent → Auto-updated Smart Journey Planner (${altRoute.route_name})`);
    scrollTo("planner");
  };

  // Multilingual Voice + Camera Companion
  const [chatInput, setChatInput] = useState("");
  const [chatImage, setChatImage] = useState(null);
  const [chatReply, setChatReply] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [listening, setListening] = useState(false);

  const handleVoiceInput = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setChatReply("Voice recognition is not supported in this browser. Type your question below.");
      return;
    }
    const rec = new SpeechRec();
    rec.lang = language === "Marathi" ? "mr-IN" : language === "Hindi" ? "hi-IN" : "en-IN";
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      setChatInput(transcript);
      setListening(false);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  const handleSpeakReply = () => {
    if (!chatReply || !window.speechSynthesis) return;
    const utter = new SpeechSynthesisUtterance(chatReply);
    utter.lang = language === "Marathi" ? "mr-IN" : language === "Hindi" ? "hi-IN" : "en-IN";
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
  };

  const handlePlanJourney = async () => {
    if (!journeyForm.origin.trim()) {
      setJourneyError("Please enter a starting point.");
      return;
    }
    if (!journeyForm.destination.trim()) {
      setJourneyError("Please enter a destination.");
      return;
    }
    setJourneyLoading(true);
    setJourneyError("");
    setRerouteNotice("");
    try {
      const data = await planJourney({
        origin: journeyForm.origin.trim(),
        destination: journeyForm.destination.trim(),
        budget: journeyForm.budget === "" ? null : Number(journeyForm.budget),
        language,
        preferences: {
          ...journeyForm.preferences,
          accessibility: accessibility || journeyForm.preferences.accessibility,
        },
      });
      setJourneyResult(data);
    } catch (err) {
      setJourneyError(err.message || "We couldn't generate your journey. Please try again.");
    } finally {
      setJourneyLoading(false);
    }
  };

  const handleAsk = async (e) => {
    e.preventDefault();
    if (!chatInput.trim() && !chatImage) return;
    setChatLoading(true);
    try {
      if (chatImage) {
        const res = await analyzeTransitImage({
          file: chatImage,
          question: chatInput || "Which side or gate should I take?",
          language,
        });
        setChatReply(`${res.summary}\n${res.travel_guidance}`);
      } else {
        const res = await askAssistant({
          message: chatInput,
          language,
          context: journeyResult ? journeyResult.journey_summary : undefined,
        });
        setChatReply(res.reply);
      }
    } catch (err) {
      setChatReply(err.message);
    } finally {
      setChatLoading(false);
    }
  };

  const scrollTo = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="min-h-screen bg-[#0B1020] text-[#F8FAFC]">
      <TopNav
        city={city}
        setCity={setCity}
        language={language}
        setLanguage={setLanguage}
        accessibility={accessibility}
        pageMode={pageMode}
        unreadNotifications={unreadNotifications}
        onNavigate={(mode, scrollTarget) => {
          setPageMode(mode);
          if (mode === "main" && scrollTarget) {
            setTimeout(() => {
              const el = document.getElementById(scrollTarget);
              if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
            }, 60);
          }
        }}
        setAccessibility={(val) => {
          setAccessibility(val);
          setJourneyForm((prev) => ({
            ...prev,
            preferences: { ...prev.preferences, accessibility: val },
          }));
        }}
      />

      <main>
        {pageMode === "calling" ? (
          <AICallAndVisionPanel />
        ) : pageMode === "recover" || pageMode === "notifications" ? (
          <RecoverPortal
            initialView={pageMode === "notifications" ? "notifications" : "home"}
            onUnreadCountChange={setUnreadNotifications}
          />
        ) : (
          <>
        <HeroSection
          onPlanClick={() => scrollTo("planner")}
          onExploreClick={() => scrollTo("features")}
        />

        <FloatingJourneySearch
          form={journeyForm}
          onChange={setJourneyForm}
          onSubmit={handlePlanJourney}
          onPriyaDemo={handlePriyaDemo}
          loading={journeyLoading}
          error={journeyError}
        />

        <RouteVisualization
          journeyResult={journeyResult}
          origin={journeyForm.origin}
          destination={journeyForm.destination}
          budget={journeyForm.budget}
          rerouteNotice={rerouteNotice}
          onTriggerDisruption={() => {
            setActiveFeature("disruption");
            scrollTo("features");
          }}
        />

        <MobilityToolkit
          activeFeature={activeFeature}
          setActiveFeature={setActiveFeature}
          language={language}
          journeyForm={journeyForm}
          journeyResult={journeyResult}
          onApplyReroute={handleApplyReroute}
        />

        {/* Section 5 / Footer: Multilingual Companion & About */}
        <section id="about" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-20 space-y-8">
          <div className="glass-card rounded-3xl p-6 sm:p-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[#FF65B4]" />
                <h3 className="font-display text-lg font-semibold text-[#F8FAFC]">
                  Multilingual Travel Companion ({language})
                </h3>
              </div>
              <span className="text-xs text-[#9CA3B8]">
                City: <strong className="text-[#F8FAFC]">{city}</strong>
              </span>
            </div>

            <form onSubmit={handleAsk} className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={handleVoiceInput}
                title="Speak in English, Hindi, or Marathi"
                className={`inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-2xl border text-xs font-semibold transition ${
                  listening
                    ? "bg-[#E83E8C] border-[#FF65B4] text-white animate-pulse"
                    : "bg-[#0B1020]/90 border-white/10 text-[#FF65B4] hover:border-[#E83E8C]/50"
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {listening ? "Listening..." : "Voice"}
              </button>

              <label
                title="Attach platform/sign photo"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-2xl bg-[#0B1020]/90 border border-white/10 text-xs font-semibold text-[#B99AFF] hover:border-[#B99AFF]/50 cursor-pointer"
              >
                <Camera className="h-4 w-4" />
                <span>{chatImage ? "Photo Ready" : "Camera"}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => setChatImage(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>

              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={`Ask in ${language} (e.g., "Nearest covered pickup gate?")...`}
                className="flex-1 px-4 py-3 rounded-2xl bg-[#0B1020]/90 border border-white/10 text-sm text-[#F8FAFC] placeholder-[#9CA3B8]/60 focus:outline-none focus:border-[#E83E8C]"
              />
              <button
                type="submit"
                disabled={chatLoading}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-[#E83E8C] to-[#B81768] text-white font-semibold text-sm disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {chatLoading ? "Thinking..." : "Ask"}
              </button>
            </form>

            {chatReply && (
              <div className="p-4 rounded-2xl bg-[#0B1020]/80 border border-[#E83E8C]/25 text-sm text-[#F8FAFC] whitespace-pre-wrap space-y-2">
                <div>{chatReply}</div>
                <button
                  type="button"
                  onClick={handleSpeakReply}
                  className="inline-flex items-center gap-1.5 text-xs text-[#FF65B4] hover:underline"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Read aloud ({language})
                </button>
              </div>
            )}
          </div>

          <footer className="text-center text-xs text-[#9CA3B8] pt-4 border-t border-white/10">
            <p className="font-display text-sm text-[#F8FAFC] mb-1">
              MetroMind — Think smarter. Travel better.
            </p>
            <p>
              Powered by Google Gemini · Simulated crowd, disruption & ride-pooling datasets are
              explicitly labelled. Verify live transit schedules before travel.
            </p>
          </footer>
        </section>
          </>
        )}
      </main>
    </div>
  );
}
