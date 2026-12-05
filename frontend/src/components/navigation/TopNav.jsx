import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Accessibility, Globe, MapPin, Menu, TrainFront, X } from "lucide-react";
import { checkHealth } from "../../services/api";

const NAV_LINKS = [
  { id: "hero", label: "Home" },
  { id: "planner", label: "Plan Journey" },
  { id: "features", label: "Explore" },
  { id: "recover", label: "Lost & Found" },
  { id: "calling", label: "AI Calling" },
  { id: "notifications", label: "Notifications" },
];

export default function TopNav({
  city,
  setCity,
  language,
  setLanguage,
  accessibility,
  setAccessibility,
  pageMode = "main",
  onNavigate,
  unreadNotifications = 0,
}) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [geminiActive, setGeminiActive] = useState(null);

  useEffect(() => {
    checkHealth()
      .then((h) => setGeminiActive(Boolean(h?.gemini_configured)))
      .catch(() => setGeminiActive(false));
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const scrollTo = (id) => {
    setMobileOpen(false);
    if (id === "recover" || id === "notifications" || id === "calling") {
      if (onNavigate) onNavigate(id);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (onNavigate && pageMode !== "main") {
      onNavigate("main", id);
      return;
    }
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <header
      className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${
        scrolled
          ? "bg-[#0B1020]/90 backdrop-blur-xl border-b border-[#E83E8C]/20 shadow-lg shadow-[#070B16]/60"
          : "bg-gradient-to-b from-[#0B1020]/70 to-transparent border-b border-transparent"
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Left: Logo + Metro track symbol + Name */}
        <motion.button
          type="button"
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.45 }}
          onClick={() => scrollTo("hero")}
          className="flex items-center gap-3 group focus:outline-none"
        >
          <div className="relative h-9 w-9 rounded-xl bg-gradient-to-br from-[#E83E8C] to-[#B81768] flex items-center justify-center shadow-md shadow-[#E83E8C]/30">
            <TrainFront className="h-5 w-5 text-white" />
            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[#38D996] ring-2 ring-[#0B1020]" />
          </div>
          <div className="text-left">
            <span className="font-display font-bold text-lg tracking-tight text-[#F8FAFC] block leading-none">
              Metro<span className="text-[#FF65B4]">Mind</span>
            </span>
            <span className="text-[10px] tracking-widest uppercase text-[#9CA3B8]">
              Pink Line AI
            </span>
          </div>
        </motion.button>

        {/* Center: Desktop Nav Links + Live Gemini Pill */}
        <nav className="hidden md:flex items-center gap-1">
          {NAV_LINKS.map((link, idx) => (
            <motion.button
              key={link.id}
              type="button"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.06 * idx }}
              onClick={() => scrollTo(link.id)}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-[#E83E8C]/50 inline-flex items-center gap-1.5 ${
                pageMode === link.id
                  ? "bg-[#E83E8C]/20 text-[#FF65B4] border border-[#E83E8C]/40"
                  : "text-[#9CA3B8] hover:text-[#F8FAFC] hover:bg-white/5"
              }`}
            >
              {link.label}
              {link.id === "notifications" && unreadNotifications > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#E83E8C] text-white">
                  {unreadNotifications}
                </span>
              )}
            </motion.button>
          ))}
          <span
            className={`ml-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-semibold ${
              geminiActive
                ? "bg-[#38D996]/15 border-[#38D996]/35 text-[#38D996]"
                : "bg-[#FFBF69]/15 border-[#FFBF69]/35 text-[#FFBF69]"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                geminiActive ? "bg-[#38D996] animate-pulse" : "bg-[#FFBF69]"
              }`}
            />
            {geminiActive ? "Gemini 3.5 Flash Active" : "Demo Mode (No API Key)"}
          </span>
        </nav>

        {/* Right: Pune Selector + Language + Accessibility */}
        <motion.div
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.45 }}
          className="hidden md:flex items-center gap-2.5"
        >
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#151C30]/80 border border-white/10 text-xs text-[#F8FAFC]">
            <MapPin className="h-3.5 w-3.5 text-[#E83E8C]" />
            <select
              aria-label="Select City"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="bg-transparent text-xs font-medium text-[#F8FAFC] focus:outline-none cursor-pointer"
            >
              <option value="Pune" className="bg-[#151C30]">Pune</option>
              <option value="Mumbai" className="bg-[#151C30]">Mumbai (Preview)</option>
              <option value="Nagpur" className="bg-[#151C30]">Nagpur (Preview)</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#151C30]/80 border border-white/10 text-xs text-[#F8FAFC]">
            <Globe className="h-3.5 w-3.5 text-[#B99AFF]" />
            <select
              aria-label="Select Language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="bg-transparent text-xs font-medium text-[#F8FAFC] focus:outline-none cursor-pointer"
            >
              <option value="English" className="bg-[#151C30]">English</option>
              <option value="Hindi" className="bg-[#151C30]">Hindi</option>
              <option value="Marathi" className="bg-[#151C30]">Marathi</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setAccessibility(!accessibility)}
            title="Toggle Accessibility Priority Mode"
            aria-label="Toggle Accessibility Priority Mode"
            className={`p-2 rounded-xl border transition focus:outline-none focus:ring-2 focus:ring-[#E83E8C]/50 ${
              accessibility
                ? "bg-[#38D996]/15 border-[#38D996]/40 text-[#38D996]"
                : "bg-[#151C30]/80 border-white/10 text-[#9CA3B8] hover:text-[#F8FAFC]"
            }`}
          >
            <Accessibility className="h-4 w-4" />
          </button>
        </motion.div>

        {/* Mobile Menu Button */}
        <button
          type="button"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Toggle Menu"
          className="md:hidden p-2 rounded-xl bg-[#151C30]/90 border border-white/10 text-[#F8FAFC]"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Collapsible Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="md:hidden bg-[#0B1020]/95 backdrop-blur-xl border-b border-[#E83E8C]/20 px-4 pb-4 pt-2 space-y-3 overflow-hidden"
          >
            <div className="grid grid-cols-2 gap-2">
              {NAV_LINKS.map((link) => (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => scrollTo(link.id)}
                  className="px-3 py-2.5 rounded-xl bg-[#151C30] text-sm font-medium text-[#F8FAFC] text-left hover:border-[#E83E8C]/40 border border-white/5"
                >
                  {link.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <select
                aria-label="Select City Mobile"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="flex-1 px-3 py-2 rounded-xl bg-[#151C30] border border-white/10 text-xs text-[#F8FAFC]"
              >
                <option value="Pune">Pune</option>
                <option value="Mumbai">Mumbai (Preview)</option>
                <option value="Nagpur">Nagpur (Preview)</option>
              </select>
              <select
                aria-label="Select Language Mobile"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="flex-1 px-3 py-2 rounded-xl bg-[#151C30] border border-white/10 text-xs text-[#F8FAFC]"
              >
                <option value="English">English</option>
                <option value="Hindi">Hindi</option>
                <option value="Marathi">Marathi</option>
              </select>
              <button
                type="button"
                onClick={() => setAccessibility(!accessibility)}
                className={`px-3 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 ${
                  accessibility
                    ? "bg-[#38D996]/15 border-[#38D996]/40 text-[#38D996]"
                    : "bg-[#151C30] border-white/10 text-[#9CA3B8]"
                }`}
              >
                <Accessibility className="h-3.5 w-3.5" />
                {accessibility ? "Accessible On" : "Accessible"}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
