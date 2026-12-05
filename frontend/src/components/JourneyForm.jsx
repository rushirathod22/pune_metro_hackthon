import { Accessibility, ArrowRightLeft, IndianRupee, Loader2, MapPin, Navigation } from "lucide-react";

export default function JourneyForm({
  form,
  onChange,
  onSubmit,
  loading,
  error,
}) {
  const updateField = (key, value) => {
    onChange({ ...form, [key]: value });
  };

  const updatePref = (key, value) => {
    onChange({
      ...form,
      preferences: { ...form.preferences, [key]: value },
    });
  };

  const applyPreset = () => {
    onChange({
      ...form,
      origin: "Katraj, Pune",
      destination: "Hinjawadi Phase 1, Pune",
      budget: 100,
      preferences: {
        ...form.preferences,
        minimize_walking: true,
        walking_preference: "low",
      },
    });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="bg-navy-800/90 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-white">Plan Your Journey</h2>
          <p className="text-xs text-slate-400">
            Multimodal AI guidance tailored to budget, walking, and accessibility.
          </p>
        </div>
        <button
          type="button"
          onClick={applyPreset}
          className="text-xs px-3 py-1.5 rounded-lg bg-sky-500/10 text-sky-300 border border-sky-500/25 hover:bg-sky-500/20 transition"
        >
          Load Demo: Katraj → Hinjawadi
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            Starting Point *
          </label>
          <div className="relative">
            <MapPin className="h-4 w-4 text-teal-400 absolute left-3 top-3" />
            <input
              type="text"
              value={form.origin}
              onChange={(e) => updateField("origin", e.target.value)}
              placeholder="e.g., Katraj, Pune"
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-navy-900 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-teal-400"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            Destination *
          </label>
          <div className="relative">
            <Navigation className="h-4 w-4 text-sky-400 absolute left-3 top-3" />
            <input
              type="text"
              value={form.destination}
              onChange={(e) => updateField("destination", e.target.value)}
              placeholder="e.g., Hinjawadi Phase 1, Pune"
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-navy-900 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-teal-400"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            Budget (₹ INR)
          </label>
          <div className="relative">
            <IndianRupee className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="number"
              min="0"
              value={form.budget}
              onChange={(e) => updateField("budget", e.target.value)}
              placeholder="100"
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-navy-900 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-teal-400"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            Preferred Mode
          </label>
          <select
            value={form.preferences.preferred_mode}
            onChange={(e) => updatePref("preferred_mode", e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl bg-navy-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-teal-400"
          >
            <option value="any">Any Multimodal</option>
            <option value="metro">Metro Priority</option>
            <option value="bus">Bus Priority</option>
            <option value="auto">Auto / Cab</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">
            Max Walking
          </label>
          <select
            value={form.preferences.walking_preference}
            onChange={(e) => {
              const val = e.target.value;
              onChange({
                ...form,
                preferences: {
                  ...form.preferences,
                  walking_preference: val,
                  minimize_walking: val === "low",
                },
              });
            }}
            className="w-full px-3 py-2.5 rounded-xl bg-navy-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-teal-400"
          >
            <option value="low">Low Walking</option>
            <option value="moderate">Moderate Walking</option>
            <option value="high">Flexible</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 pt-1">
        <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={form.preferences.prefer_fewer_transfers}
            onChange={(e) => updatePref("prefer_fewer_transfers", e.target.checked)}
            className="rounded border-slate-600 bg-navy-900 text-teal-500 focus:ring-teal-500"
          />
          <ArrowRightLeft className="h-3.5 w-3.5 text-sky-400" />
          Prefer fewer transfers
        </label>

        <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={form.preferences.accessibility}
            onChange={(e) => updatePref("accessibility", e.target.checked)}
            className="rounded border-slate-600 bg-navy-900 text-teal-500 focus:ring-teal-500"
          />
          <Accessibility className="h-3.5 w-3.5 text-emerald-400" />
          Accessibility Mode (low walk, simpler transfers)
        </label>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
          {error}
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 disabled:opacity-60 text-navy-950 font-semibold text-sm transition shadow-md shadow-teal-500/20"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading ? "Generating Plan..." : "Generate Journey"}
        </button>
      </div>
    </form>
  );
}
