import {
  Accessibility,
  AlertTriangle,
  ArrowRight,
  Camera,
  CarFront,
  Compass,
  Languages,
  MessageSquare,
  Send,
  Users,
} from "lucide-react";
import { useState } from "react";
import { askAssistant } from "../services/api";

export default function Dashboard({ onNavigate, journeyResult, language, accessibility }) {
  const [chatInput, setChatInput] = useState("");
  const [chatReply, setChatReply] = useState("");
  const [chatLoading, setChatLoading] = useState(false);

  const handleAsk = async (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    setChatLoading(true);
    try {
      const res = await askAssistant({
        message: chatInput,
        language,
        context: journeyResult ? journeyResult.journey_summary : undefined,
      });
      setChatReply(res.reply);
    } catch (err) {
      setChatReply(err.message);
    } finally {
      setChatLoading(false);
    }
  };

  const modules = [
    {
      id: "journey",
      title: "Smart Journey Planner",
      desc: "Multimodal Pune routes tailored to budget, walking & accessibility.",
      icon: Compass,
      badge: "Core AI",
    },
    {
      id: "journey",
      title: "AI Disruption Agent",
      desc: "Simulate interchange disruptions and compare adaptive alternatives.",
      icon: AlertTriangle,
      badge: "Core AI",
    },
    {
      id: "lens",
      title: "Transit Lens",
      desc: "Upload metro signs, bus boards, or notices for Gemini Vision translation.",
      icon: Camera,
      badge: "Multimodal",
    },
    {
      id: "crowd",
      title: "Crowd Forecast",
      desc: "Explore simulated station crowd scores across peak & off-peak windows.",
      icon: Users,
      badge: "Simulated MVP",
    },
    {
      id: "ridepool",
      title: "Smart Ride Pooling",
      desc: "Discover simulated last-mile shared rides with cost savings.",
      icon: CarFront,
      badge: "Simulated MVP",
    },
    {
      id: "preferences",
      title: "Language & Accessibility",
      desc: `Active: ${language} · ${accessibility ? "Accessibility On" : "Standard"}`,
      icon: Accessibility,
      badge: "Companion",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="rounded-2xl p-6 bg-gradient-to-br from-navy-800 via-navy-800 to-teal-950/50 border border-slate-800 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full bg-teal-500/15 text-teal-300 border border-teal-500/30">
              Pune Urban Mobility · Hackathon MVP
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Think smarter. Travel better.
            </h1>
            <p className="text-sm text-slate-300">
              MetroMind unifies multimodal journey planning, AI disruption adaptation, Gemini Vision
              signage interpretation, simulated crowd insights, and last-mile ride pooling in{" "}
              <span className="text-sky-300 font-medium">English, Hindi, and Marathi</span>.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => onNavigate("journey")}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-teal-500 hover:bg-teal-400 text-navy-950 font-semibold text-sm transition shadow-lg shadow-teal-500/20"
            >
              Plan My Journey
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              onClick={() => onNavigate("lens")}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-navy-900 hover:bg-slate-800 text-slate-200 border border-slate-700 font-medium text-sm transition"
            >
              <Camera className="h-4 w-4 text-sky-400" />
              Open Transit Lens
            </button>
          </div>
        </div>
      </div>

      {/* Connected Modules Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {modules.map((m, idx) => {
          const Icon = m.icon;
          return (
            <button
              key={idx}
              onClick={() => onNavigate(m.id)}
              className="text-left p-5 rounded-2xl bg-navy-800/80 hover:bg-navy-800 border border-slate-800 hover:border-teal-500/40 transition group space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="h-10 w-10 rounded-xl bg-navy-900 border border-slate-700 flex items-center justify-center text-teal-400 group-hover:text-teal-300">
                  <Icon className="h-5 w-5" />
                </div>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-800 text-sky-300 border border-slate-700">
                  {m.badge}
                </span>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">{m.title}</h3>
                <p className="text-xs text-slate-400 mt-1">{m.desc}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Quick Multilingual Assistant */}
      <div className="bg-navy-800/90 border border-slate-800 rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-white">
              Multilingual Travel Companion ({language})
            </h2>
          </div>
          <button
            onClick={() => onNavigate("preferences")}
            className="text-xs text-sky-400 hover:underline flex items-center gap-1"
          >
            <Languages className="h-3.5 w-3.5" />
            Switch Language
          </button>
        </div>

        <form onSubmit={handleAsk} className="flex gap-2">
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder={`Ask MetroMind anything about Pune transit in ${language}...`}
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-navy-900 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-teal-400"
          />
          <button
            type="submit"
            disabled={chatLoading}
            className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-navy-950 font-semibold text-sm inline-flex items-center gap-1.5"
          >
            <Send className="h-4 w-4" />
            Ask
          </button>
        </form>

        {chatReply && (
          <div className="p-3.5 rounded-xl bg-navy-900 border border-slate-800 text-sm text-slate-200 whitespace-pre-wrap">
            {chatReply}
          </div>
        )}
      </div>
    </div>
  );
}
