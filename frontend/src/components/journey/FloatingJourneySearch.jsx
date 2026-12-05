import { motion } from "framer-motion";
import {
  Accessibility,
  ArrowLeftRight,
  Compass,
  IndianRupee,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Sparkles,
  Wallet,
  Zap,
} from "lucide-react";

const PUNE_SUGGESTIONS = [
  "Katraj, Pune",
  "Hinjawadi Phase 1, Pune",
  "Civil Court Interchange",
  "Swargate",
  "Shivajinagar",
  "Vanaz",
  "PCMC",
  "Kothrud",
  "Baner, Pune",
];

const PREF_MODES = [
  { id: "fastest", label: "Fastest", icon: Zap },
  { id: "balanced", label: "Balanced", icon: Compass },
  { id: "lowest_cost", label: "Lowest cost", icon: Wallet },
  { id: "accessibility", label: "Accessibility-focused", icon: Accessibility },
];

export default function FloatingJourneySearch({
  form,
  onChange,
  onSubmit,
  onPriyaDemo,
  loading,
  error,
}) {
  const handleSwap = () => {
    onChange({
      ...form,
      origin: form.destination,
      destination: form.origin,
    });
  };

  const selectPreset = (presetId) => {
    const nextPrefs = { ...form.preferences };
    if (presetId === "fastest") {
      nextPrefs.preferred_mode = "metro";
      nextPrefs.walking_preference = "moderate";
      nextPrefs.minimize_walking = false;
      nextPrefs.accessibility = false;
    } else if (presetId === "balanced") {
      nextPrefs.preferred_mode = "any";
      nextPrefs.walking_preference = "moderate";
      nextPrefs.minimize_walking = false;
    } else if (presetId === "lowest_cost") {
      nextPrefs.preferred_mode = "bus";
      nextPrefs.walking_preference = "high";
      nextPrefs.minimize_walking = false;
    } else if (presetId === "accessibility") {
      nextPrefs.preferred_mode = "any";
      nextPrefs.walking_preference = "low";
      nextPrefs.minimize_walking = true;
      nextPrefs.prefer_fewer_transfers = true;
      nextPrefs.accessibility = true;
    }
    onChange({ ...form, preset: presetId, preferences: nextPrefs });
  };

  const activePreset = form.preset || (form.preferences.accessibility ? "accessibility" : "balanced");

  return (
    <section id="planner" className="relative z-20 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 -mt-14 md:-mt-20">
      <motion.form
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.15 }}
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="glass-panel rounded-3xl p-5 sm:p-7 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#E83E8C]" />
            <h2 className="font-display text-base sm:text-lg font-semibold text-[#F8FAFC]">
              Smart Journey Planner
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (onPriyaDemo) {
                  onPriyaDemo();
                } else {
                  onChange({
                    ...form,
                    origin: "Katraj, Pune",
                    destination: "Hinjawadi Phase 1, Pune",
                    budget: 100,
                    preset: "accessibility",
                    preferences: {
                      ...form.preferences,
                      preferred_mode: "any",
                      walking_preference: "low",
                      minimize_walking: true,
                      prefer_fewer_transfers: true,
                      accessibility: true,
                    },
                  });
                }
              }}
              className="text-xs px-3 py-1.5 rounded-xl bg-[#E83E8C]/15 text-[#FF65B4] border border-[#E83E8C]/30 hover:bg-[#E83E8C]/25 transition inline-flex items-center gap-1.5"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Priya&apos;s Demo: Katraj → Hinjawadi (₹100 + Accessible)
            </button>
          </div>
        </div>

        {/* Origin, Swap, Destination, Budget */}
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr_140px] gap-3 items-end">
          <div>
            <label htmlFor="origin-input" className="block text-xs font-medium text-[#9CA3B8] mb-1.5">
              Origin *
            </label>
            <div className="relative">
              <MapPin className="h-4 w-4 text-[#E83E8C] absolute left-3.5 top-3.5" />
              <input
                id="origin-input"
                list="pune-stations"
                type="text"
                value={form.origin}
                onChange={(e) => onChange({ ...form, origin: e.target.value })}
                placeholder="Search station or area..."
                className="w-full pl-10 pr-3.5 py-3 rounded-2xl bg-[#0B1020]/85 border border-white/10 text-sm text-[#F8FAFC] placeholder-[#9CA3B8]/60 focus:outline-none focus:border-[#E83E8C] transition"
              />
            </div>
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              onClick={handleSwap}
              aria-label="Swap origin and destination"
              title="Swap origin and destination"
              className="p-3 rounded-2xl bg-[#0B1020]/90 border border-white/10 hover:border-[#E83E8C]/50 text-[#9CA3B8] hover:text-[#FF65B4] transition"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </button>
          </div>

          <div>
            <label htmlFor="dest-input" className="block text-xs font-medium text-[#9CA3B8] mb-1.5">
              Destination *
            </label>
            <div className="relative">
              <Navigation className="h-4 w-4 text-[#B99AFF] absolute left-3.5 top-3.5" />
              <input
                id="dest-input"
                list="pune-stations"
                type="text"
                value={form.destination}
                onChange={(e) => onChange({ ...form, destination: e.target.value })}
                placeholder="Search destination..."
                className="w-full pl-10 pr-3.5 py-3 rounded-2xl bg-[#0B1020]/85 border border-white/10 text-sm text-[#F8FAFC] placeholder-[#9CA3B8]/60 focus:outline-none focus:border-[#E83E8C] transition"
              />
            </div>
          </div>

          <div>
            <label htmlFor="budget-input" className="block text-xs font-medium text-[#9CA3B8] mb-1.5">
              Budget (₹)
            </label>
            <div className="relative">
              <IndianRupee className="h-4 w-4 text-[#9CA3B8] absolute left-3 top-3.5" />
              <input
                id="budget-input"
                type="number"
                min="0"
                value={form.budget}
                onChange={(e) => onChange({ ...form, budget: e.target.value })}
                placeholder="100"
                className="w-full pl-9 pr-3 py-3 rounded-2xl bg-[#0B1020]/85 border border-white/10 text-sm text-[#F8FAFC] placeholder-[#9CA3B8]/60 focus:outline-none focus:border-[#E83E8C] transition"
              />
            </div>
          </div>
        </div>

        <datalist id="pune-stations">
          {PUNE_SUGGESTIONS.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>

        {/* Travel Preferences + Primary CTA */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {PREF_MODES.map((m) => {
              const Icon = m.icon;
              const active = activePreset === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => selectPreset(m.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border transition ${
                    active
                      ? "bg-[#E83E8C]/20 border-[#E83E8C]/60 text-[#FF65B4]"
                      : "bg-[#0B1020]/70 border-white/10 text-[#9CA3B8] hover:text-[#F8FAFC] hover:border-white/20"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {m.label}
                </button>
              );
            })}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl bg-gradient-to-r from-[#E83E8C] to-[#B81768] hover:brightness-110 active:scale-[0.99] disabled:opacity-60 text-white font-semibold text-sm transition shadow-lg shadow-[#E83E8C]/30"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Finding Best Route...
              </>
            ) : (
              "Find My Best Route"
            )}
          </button>
        </div>

        {error && (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
            <span>{error}</span>
            <button
              type="button"
              onClick={onSubmit}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-white font-medium"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          </div>
        )}
      </motion.form>
    </section>
  );
}
