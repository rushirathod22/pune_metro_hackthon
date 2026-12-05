import { useState } from "react";
import { AlertTriangle, Camera, Languages, Loader2, Upload } from "lucide-react";
import { analyzeTransitImage } from "../services/api";

export default function TransitLens({ language }) {
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [question, setQuestion] = useState("Explain this transit sign and tell me what it means.");
  const [targetLang, setTargetLang] = useState(language || "English");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    setError("");
    setResult(null);
    if (!selected) return;

    const allowed = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (!allowed.includes(selected.type)) {
      setError("Unsupported file type. Please upload a JPEG, PNG, or WebP image.");
      setFile(null);
      setPreviewUrl(null);
      return;
    }
    if (selected.size > 5 * 1024 * 1024) {
      setError("Image exceeds the 5 MB limit. Please choose a smaller image.");
      setFile(null);
      setPreviewUrl(null);
      return;
    }
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
  };

  const handleAnalyze = async (customQuestion) => {
    if (!file) {
      setError("Please select a transit image first.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await analyzeTransitImage({
        file,
        question: customQuestion ?? question,
        language: targetLang,
      });
      setResult(data);
    } catch (err) {
      setError(err.message || "This image couldn't be analyzed. Try uploading a clearer image.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-navy-800/90 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-400">
              <Camera className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Transit Lens (Gemini Vision)</h2>
              <p className="text-xs text-slate-400">
                Upload station signage, route boards, or transit notices for instant explanation & translation.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Languages className="h-4 w-4 text-teal-400" />
            <select
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-navy-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-teal-400"
            >
              <option value="English">English</option>
              <option value="Hindi">Hindi</option>
              <option value="Marathi">Marathi</option>
            </select>
          </div>
        </div>

        <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-700 hover:border-teal-500/60 rounded-2xl p-6 cursor-pointer bg-navy-900/50 transition">
          <Upload className="h-6 w-6 text-teal-400 mb-2" />
          <span className="text-sm font-medium text-slate-200">
            {file ? file.name : "Click to upload transit image (PNG, JPEG, WebP · max 5 MB)"}
          </span>
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleFileChange} className="hidden" />
        </label>

        {previewUrl && (
          <div className="rounded-xl overflow-hidden border border-slate-800 bg-navy-950 max-h-64 flex justify-center">
            <img src={previewUrl} alt="Uploaded transit preview" className="max-h-64 object-contain" />
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question about this sign or notice..."
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-navy-900 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-teal-400"
          />
          <button
            type="button"
            onClick={() => handleAnalyze()}
            disabled={loading || !file}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 disabled:opacity-50 text-navy-950 font-semibold text-sm transition"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {loading ? "Analyzing..." : "Analyze Image"}
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
            {error}
          </div>
        )}
      </div>

      {result && (
        <div className="bg-navy-800/90 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">Visual Interpretation ({result.language})</h3>
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">
              {result.ai_powered ? "Gemini Vision" : "Offline Notice"}
            </span>
          </div>

          <p className="text-sm text-slate-200">{result.summary}</p>

          {result.visible_information?.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Identified Information
              </h4>
              <ul className="list-disc list-inside space-y-1 text-sm text-slate-300">
                {result.visible_information.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {result.translation && (
            <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/25">
              <div className="text-xs font-semibold text-sky-300 mb-1">Translation</div>
              <p className="text-sm text-slate-100">{result.translation}</p>
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-navy-900 border border-slate-800">
            <div className="text-xs font-semibold text-teal-300 mb-1">Travel Guidance</div>
            <p className="text-sm text-slate-200">{result.travel_guidance}</p>
          </div>

          <div className="flex items-start gap-2 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl p-3">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{result.uncertainty}</span>
          </div>
        </div>
      )}
    </div>
  );
}
