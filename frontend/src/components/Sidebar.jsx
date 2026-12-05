import {
  Activity,
  Camera,
  CarFront,
  Compass,
  LayoutDashboard,
  SlidersHorizontal,
  TrainFront,
  Users,
} from "lucide-react";

const NAV_ITEMS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "journey", label: "Plan Journey", icon: Compass },
  { id: "lens", label: "Transit Lens", icon: Camera },
  { id: "crowd", label: "Crowd Insights", icon: Users },
  { id: "ridepool", label: "Ride Pool", icon: CarFront },
  { id: "preferences", label: "Preferences", icon: SlidersHorizontal },
];

export default function Sidebar({ activeTab, onSelectTab, language, accessibility }) {
  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col bg-navy-900 border-r border-slate-800/80 min-h-screen sticky top-0">
        <div className="p-5 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-teal-500/15 border border-teal-400/30 flex items-center justify-center text-teal-400">
              <TrainFront className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">MetroMind</h1>
              <p className="text-[11px] text-sky-400 font-medium">Adaptive Transit AI</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? "bg-teal-500/15 text-teal-300 border border-teal-500/30 shadow-sm"
                    : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent"
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? "text-teal-400" : "text-slate-400"}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 m-3 rounded-xl bg-navy-800/90 border border-slate-800 space-y-2 text-xs">
          <div className="flex items-center justify-between text-slate-400">
            <span className="flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-teal-400" />
              City Focus
            </span>
            <span className="text-slate-200 font-medium">Pune, IN</span>
          </div>
          <div className="flex items-center justify-between text-slate-400">
            <span>Language</span>
            <span className="text-sky-400 font-medium">{language}</span>
          </div>
          <div className="flex items-center justify-between text-slate-400">
            <span>Accessibility</span>
            <span className={accessibility ? "text-emerald-400 font-medium" : "text-slate-400"}>
              {accessibility ? "Priority On" : "Standard"}
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-navy-900/95 backdrop-blur border-t border-slate-800 flex justify-around py-2 px-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`flex flex-col items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-medium ${
                active ? "text-teal-400" : "text-slate-400"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate max-w-[54px]">{item.label.split(" ")[0]}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
