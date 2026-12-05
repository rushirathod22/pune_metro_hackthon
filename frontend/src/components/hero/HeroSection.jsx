import { Component, Suspense, lazy, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Moon, Sparkles, Sun, TrainFront } from "lucide-react";

const MetroScene3D = lazy(() => import("./MetroScene3D"));

class WebGLErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function StaticHeroFallback({ isDay }) {
  return (
    <div
      className={`w-full h-full relative overflow-hidden ${
        isDay
          ? "bg-gradient-to-b from-[#38BDF8] via-[#BAE6FD] to-[#0B1020]"
          : "bg-gradient-to-b from-[#1A2456] via-[#252B63] to-[#0B1020]"
      }`}
    >
      <div className="absolute inset-x-0 bottom-24 h-1 bg-gradient-to-r from-transparent via-[#E83E8C] to-transparent opacity-80" />
    </div>
  );
}

export default function HeroSection({ onPlanClick, onExploreClick }) {
  const [webglSupported, setWebglSupported] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [sceneMode, setSceneMode] = useState("day");

  const isDay = sceneMode === "day";

  useEffect(() => {
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
      if (!gl) setWebglSupported(false);
    } catch {
      setWebglSupported(false);
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
  }, []);

  return (
    <section
      id="hero"
      className="relative min-h-[560px] md:min-h-[640px] pt-24 pb-24 md:pb-32 overflow-hidden bg-[#0B1020]"
    >
      {/* Interactive Cursor-Moveable 3D Background Canvas */}
      <div className="absolute inset-0 z-0">
        {webglSupported ? (
          <WebGLErrorBoundary fallback={<StaticHeroFallback isDay={isDay} />}>
            <Suspense fallback={<StaticHeroFallback isDay={isDay} />}>
              <MetroScene3D reducedMotion={reducedMotion} mode={sceneMode} />
            </Suspense>
          </WebGLErrorBoundary>
        ) : (
          <StaticHeroFallback isDay={isDay} />
        )}

        {/* Adaptive readability wash + smooth bottom fade into #0B1020 */}
        <div
          className={`absolute inset-y-0 left-0 w-full md:w-1/2 pointer-events-none transition-colors duration-500 ${
            isDay
              ? "bg-gradient-to-r from-[#E0F2FE]/80 via-[#E0F2FE]/35 to-transparent"
              : "bg-gradient-to-r from-[#0B1020]/75 via-[#0B1020]/30 to-transparent"
          }`}
        />
        <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0B1020] via-[#0B1020]/60 to-transparent pointer-events-none" />
      </div>

      {/* Top-Right 3D Day / Night Toggle */}
      <div className="relative z-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex justify-end items-center gap-2">
        <button
          type="button"
          onClick={() => setSceneMode(isDay ? "night" : "day")}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0B1020]/75 hover:bg-[#0B1020] backdrop-blur-md border border-[#E83E8C]/40 text-xs font-semibold text-[#F8FAFC] transition shadow-lg"
        >
          {isDay ? (
            <>
              <Moon className="h-3.5 w-3.5 text-[#B99AFF]" />
              Night Mode
            </>
          ) : (
            <>
              <Sun className="h-3.5 w-3.5 text-[#FFBF69]" />
              Day Mode
            </>
          )}
        </button>
      </div>

      {/* Hero Foreground Copy */}
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-2 md:pt-8 pointer-events-none">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55 }}
          className="max-w-xl space-y-5 pt-2 pointer-events-auto"
        >
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#E83E8C] text-white text-xs font-semibold tracking-widest uppercase shadow-md shadow-[#E83E8C]/30">
            <Sparkles className="h-3.5 w-3.5" />
            URBAN MOBILITY INTELLIGENCE
          </div>

          <h1
            className={`font-display text-4xl sm:text-5xl font-bold tracking-tight leading-[1.08] transition-colors duration-300 ${
              isDay ? "text-[#0B1020]" : "text-[#F8FAFC]"
            }`}
          >
            Pune&apos;s{" "}
            <span className="text-[#E83E8C]">Smartest Way</span>{" "}
            Across Town.
          </h1>

          <p
            className={`text-sm sm:text-base font-medium max-w-lg leading-relaxed transition-colors duration-300 ${
              isDay ? "text-[#1E293B]" : "text-slate-200/90"
            }`}
          >
            Combine PMPML buses, Pune Metro, and verified last-mile pools—with live
            Marathi/Hindi sign scanning, lift-aware routing, and voice guidance.
          </p>

          <div className="flex flex-wrap items-center gap-3.5 pt-2">
            <button
              type="button"
              onClick={onPlanClick}
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#E83E8C] to-[#B81768] hover:brightness-110 active:scale-[0.99] text-white font-semibold text-sm transition shadow-lg shadow-[#E83E8C]/35 focus:outline-none focus:ring-2 focus:ring-[#FF65B4]"
            >
              Plan Your Journey
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onExploreClick}
              className={`inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl backdrop-blur-md font-semibold text-sm transition focus:outline-none focus:ring-2 focus:ring-[#B99AFF]/50 ${
                isDay
                  ? "bg-white/85 hover:bg-white text-[#0B1020] border border-slate-900/15 shadow-md"
                  : "bg-[#151C30]/80 hover:bg-[#1D2640] text-[#F8FAFC] border border-white/15"
              }`}
            >
              <TrainFront className="h-4 w-4 text-[#E83E8C]" />
              Explore MetroMind
            </button>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
