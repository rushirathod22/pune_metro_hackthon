import { Accessibility, Languages } from "lucide-react";

export default function PreferencesPage({
  language,
  setLanguage,
  accessibility,
  setAccessibility,
}) {
  return (
    <div className="max-w-2xl space-y-5">
      <div className="bg-navy-800/90 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <Languages className="h-5 w-5 text-sky-400" />
          <div>
            <h2 className="text-base font-semibold text-white">Multilingual Travel Companion</h2>
            <p className="text-xs text-slate-400">
              Choose your preferred language for journey plans, disruption advice, and Transit Lens.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {["English", "Hindi", "Marathi"].map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => setLanguage(lang)}
              className={`py-3 px-4 rounded-xl text-sm font-medium border transition ${
                language === lang
                  ? "bg-teal-500/15 border-teal-400 text-teal-300"
                  : "bg-navy-900 border-slate-700 text-slate-300 hover:border-slate-500"
              }`}
            >
              {lang}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-navy-800/90 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Accessibility className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-base font-semibold text-white">Accessibility Mode</h2>
              <p className="text-xs text-slate-400">
                Prioritize low walking, fewer transfers, and simpler instructions when planning journeys.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setAccessibility(!accessibility)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border transition ${
              accessibility
                ? "bg-emerald-500/20 border-emerald-400 text-emerald-300"
                : "bg-navy-900 border-slate-700 text-slate-300"
            }`}
          >
            {accessibility ? "Enabled" : "Disabled"}
          </button>
        </div>
      </div>
    </div>
  );
}
