import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Compass, LocateFixed, Navigation, Play, Square, TrainFront } from "lucide-react";

const PURPLE_LINE = [
  { name: "PCMC", coords: [18.6298, 73.8034] },
  { name: "Sant Tukaram Nagar", coords: [18.6194, 73.8124] },
  { name: "Bhosari (Nashik Phata)", coords: [18.6061, 73.8211] },
  { name: "Kasarwadi", coords: [18.5945, 73.8249] },
  { name: "Phugewadi", coords: [18.5835, 73.8295] },
  { name: "Dapodi", coords: [18.5754, 73.8336] },
  { name: "Bopodi", coords: [18.5661, 73.8373] },
  { name: "Khadki", coords: [18.5567, 73.8414] },
  { name: "Range Hill", coords: [18.5452, 73.8453] },
  { name: "Shivajinagar", coords: [18.5326, 73.8495] },
  { name: "Civil Court Interchange", coords: [18.5236, 73.8548], interchange: true },
  { name: "Kasba Peth", coords: [18.5194, 73.8588] },
  { name: "Mandai", coords: [18.5131, 73.8569] },
  { name: "Swargate", coords: [18.5018, 73.8636], interchange: true },
];

const AQUA_LINE = [
  { name: "Vanaz", coords: [18.5105, 73.8077] },
  { name: "Anand Nagar", coords: [18.5112, 73.8165] },
  { name: "Ideal Colony", coords: [18.5118, 73.8242] },
  { name: "Nal Stop", coords: [18.5125, 73.8323] },
  { name: "Garware College", coords: [18.5142, 73.8396] },
  { name: "Deccan Gymkhana", coords: [18.5166, 73.8442] },
  { name: "Sambhaji Udyan", coords: [18.5195, 73.8488] },
  { name: "PMC", coords: [18.5229, 73.8527] },
  { name: "Civil Court Interchange", coords: [18.5236, 73.8548], interchange: true },
  { name: "Mangalwar Peth", coords: [18.5262, 73.8644] },
  { name: "Pune Railway Station", coords: [18.5289, 73.8744] },
  { name: "Ruby Hall Clinic", coords: [18.5335, 73.8814] },
  { name: "Bund Garden", coords: [18.5403, 73.8856] },
  { name: "Yerawada", coords: [18.5504, 73.8886] },
  { name: "Kalyani Nagar", coords: [18.5535, 73.9022] },
  { name: "Ramwadi", coords: [18.5571, 73.9128] },
];

const PINK_CORRIDOR = [
  { name: "Maan", coords: [18.5842, 73.7115] },
  { name: "Maan Bus Depot", coords: [18.5865, 73.7178] },
  { name: "Maan - MIDC Circle", coords: [18.5882, 73.7235] },
  { name: "Hinjawadi Phase-II C-II", coords: [18.5895, 73.7278] },
  { name: "Hinjawadi Phase-II C-I", coords: [18.5902, 73.7318] },
  { name: "Shivaji Maharaj Chowk", coords: [18.5908, 73.7352] },
  { name: "Padmabhushan Chowk", coords: [18.591, 73.737] },
  { name: "Hinjawadi Phase-I", coords: [18.5913, 73.7389] },
  { name: "Wakad Chowk", coords: [18.5987, 73.7615] },
  { name: "Mahalunge Sports Complex", coords: [18.5742, 73.7796] },
  { name: "Mitcon Balewadi", coords: [18.5675, 73.7825] },
  { name: "R. K. Laxman Museum", coords: [18.559, 73.7868] },
  { name: "Aundh", coords: [18.558, 73.8075] },
  { name: "Sakalnagar", coords: [18.5535, 73.8165] },
  { name: "SPPU (Pune University)", coords: [18.5482, 73.8249] },
  { name: "Agriculture College", coords: [18.5385, 73.8415] },
  { name: "District Court Interchange", coords: [18.5236, 73.8548], interchange: true },
];

const EXTRA_HUBS = [
  { name: "Katraj", coords: [18.4529, 73.8652] },
  { name: "Kothrud", coords: [18.5074, 73.8077] },
  { name: "Wagholi", coords: [18.5808, 73.9787] },
  { name: "Viman Nagar", coords: [18.5679, 73.9143] },
  { name: "Kharadi", coords: [18.5515, 73.9348] },
  { name: "Hadapsar", coords: [18.5089, 73.9259] },
  { name: "Aundh", coords: [18.558, 73.8075] },
];

const ALL_NODES = [...PURPLE_LINE, ...AQUA_LINE, ...PINK_CORRIDOR, ...EXTRA_HUBS];

function findNodeCoords(query, fallback) {
  // Strip ", pune" so "Hinjawadi Phase 1, Pune" never matches "Pune Railway Station"
  const q = (query || "")
    .toLowerCase()
    .replace(/,\s*pune/g, "")
    .trim();
  if (!q) return fallback;

  // 1. Exact or full-name substring match first
  const exact = ALL_NODES.find(
    (n) => q.includes(n.name.toLowerCase()) || n.name.toLowerCase().includes(q)
  );
  if (exact) return exact.coords;

  // 2. Token match ignoring generic words like "pune" or "phase"
  const tokens = q.split(/\s+/).filter((t) => t.length > 2 && !["pune", "phase", "station", "interchange"].includes(t));
  const tokenMatch = ALL_NODES.find((n) => {
    const nl = n.name.toLowerCase();
    return tokens.some((tok) => nl.includes(tok));
  });
  return tokenMatch ? tokenMatch.coords : fallback;
}

export default function PuneMetroMap({ origin, destination }) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const trackerMarkerRef = useRef(null);
  const userGpsMarkerRef = useRef(null);

  const [showPurple, setShowPurple] = useState(true);
  const [showAqua, setShowAqua] = useState(true);
  const [showPink, setShowPink] = useState(true);
  const [tracking, setTracking] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentStopName, setCurrentStopName] = useState("");
  const [gpsStatus, setGpsStatus] = useState("");

  const activeRouteData = useMemo(() => {
    const start = findNodeCoords(origin, [18.4529, 73.8652]);
    const end = findNodeCoords(destination, [18.5913, 73.7389]);

    const origL = (origin || "").toLowerCase();
    const destL = (destination || "").toLowerCase();

    if (origL.includes("vanaz") && destL.includes("hinjawadi")) {
      return [
        { name: "Vanaz (Line 2 Aqua)", coords: [18.5105, 73.8077] },
        { name: "Deccan Gymkhana", coords: [18.5166, 73.8442] },
        { name: "District Court Interchange", coords: [18.5236, 73.8548] },
        { name: "Agriculture College", coords: [18.5385, 73.8415] },
        { name: "SPPU (Pune University)", coords: [18.5482, 73.8249] },
        { name: "Aundh", coords: [18.558, 73.8075] },
        { name: "Wakad Chowk", coords: [18.5987, 73.7615] },
        { name: "Hinjawadi Phase-I (Line 3 Pink)", coords: [18.5913, 73.7389] },
      ];
    }

    if (origL.includes("katraj") && destL.includes("hinjawadi")) {
      return [
        { name: "Katraj", coords: start },
        { name: "Swargate (Line 1 Purple)", coords: [18.5018, 73.8636] },
        { name: "District Court Interchange", coords: [18.5236, 73.8548] },
        { name: "SPPU (Pune University)", coords: [18.5482, 73.8249] },
        { name: "Aundh", coords: [18.558, 73.8075] },
        { name: "Wakad Chowk", coords: [18.5987, 73.7615] },
        { name: "Hinjawadi Phase-I (Line 3 Pink)", coords: [18.5913, 73.7389] },
      ];
    }

    if (origL.includes("vanaz") && (destL.includes("wagholi") || destL.includes("kharadi") || destL.includes("viman"))) {
      return [
        { name: "Vanaz (Aqua Line)", coords: [18.5105, 73.8077] },
        { name: "Deccan Gymkhana", coords: [18.5166, 73.8442] },
        { name: "Civil Court Interchange", coords: [18.5236, 73.8548] },
        { name: "Pune Railway Station", coords: [18.5289, 73.8744] },
        { name: "Kalyani Nagar", coords: [18.5535, 73.9022] },
        { name: "Ramwadi (Aqua Terminus)", coords: [18.5571, 73.9128] },
        { name: destination || "Wagholi", coords: end },
      ];
    }

    return [
      { name: origin || "Origin", coords: start },
      { name: "Civil Court Interchange", coords: [18.5236, 73.8548] },
      { name: destination || "Destination", coords: end },
    ];
  }, [origin, destination]);

  const activeRoutePoints = useMemo(
    () => activeRouteData.map((p) => p.coords),
    [activeRouteData]
  );

  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = L.map(mapContainerRef.current, {
      center: [18.5236, 73.845],
      zoom: 12,
      minZoom: 11,
      zoomControl: true,
    });
    mapRef.current = map;

    // 100% Free OpenStreetMap tiles (zero API-key watermarks) styled in dark-navy via CSS
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);

    if (showPurple) {
      L.polyline(
        PURPLE_LINE.map((s) => s.coords),
        { color: "#A855F7", weight: 4, opacity: 0.8 }
      ).addTo(map);
      PURPLE_LINE.forEach((s) => {
        L.circleMarker(s.coords, {
          radius: s.interchange ? 6 : 4,
          color: "#FFFFFF",
          weight: 1.5,
          fillColor: "#A855F7",
          fillOpacity: 1,
        })
          .bindTooltip(`${s.name} (Purple Line)`)
          .addTo(map);
      });
    }

    if (showAqua) {
      L.polyline(
        AQUA_LINE.map((s) => s.coords),
        { color: "#38BDF8", weight: 4, opacity: 0.8 }
      ).addTo(map);
      AQUA_LINE.forEach((s) => {
        L.circleMarker(s.coords, {
          radius: s.interchange ? 6 : 4,
          color: "#FFFFFF",
          weight: 1.5,
          fillColor: "#38BDF8",
          fillOpacity: 1,
        })
          .bindTooltip(`${s.name} (Aqua Line)`)
          .addTo(map);
      });
    }

    if (showPink) {
      L.polyline(
        PINK_CORRIDOR.map((s) => s.coords),
        { color: "#E83E8C", weight: 4, opacity: 0.9 }
      ).addTo(map);
      PINK_CORRIDOR.forEach((s) => {
        L.circleMarker(s.coords, {
          radius: s.interchange ? 6 : 4,
          color: "#FFFFFF",
          weight: 1.5,
          fillColor: "#E83E8C",
          fillOpacity: 1,
        })
          .bindTooltip(`${s.name} (Line 3 Pink Line · Operational)`)
          .addTo(map);
      });
    }

    // Highlighted Active Journey Path
    const routeLine = L.polyline(activeRoutePoints, {
      color: "#FF65B4",
      weight: 6,
      opacity: 0.95,
    }).addTo(map);

    // Origin, Interchange & Destination Markers with clean labels
    const startPt = activeRoutePoints[0];
    const endPt = activeRoutePoints[activeRoutePoints.length - 1];

    L.circleMarker(startPt, {
      radius: 8,
      color: "#FFFFFF",
      weight: 2.5,
      fillColor: "#38D996",
      fillOpacity: 1,
    })
      .bindTooltip(`Origin: ${origin || "Katraj"}`, { permanent: true, direction: "right", offset: [8, 0] })
      .addTo(map);

    L.circleMarker(endPt, {
      radius: 8,
      color: "#FFFFFF",
      weight: 2.5,
      fillColor: "#E83E8C",
      fillOpacity: 1,
    })
      .bindTooltip(`Destination: ${destination || "Hinjawadi Phase 1"}`, {
        permanent: true,
        direction: "right",
        offset: [8, 0],
      })
      .addTo(map);

    map.fitBounds(routeLine.getBounds(), { padding: [55, 55] });

    return () => {
      map.remove();
      mapRef.current = null;
      trackerMarkerRef.current = null;
    };
  }, [activeRoutePoints, showPurple, showAqua, showPink, origin, destination]);

  // Live Simulated Route Tracker Animation
  useEffect(() => {
    if (!tracking || !mapRef.current) return;
    const map = mapRef.current;

    if (!trackerMarkerRef.current) {
      trackerMarkerRef.current = L.circleMarker(activeRoutePoints[0], {
        radius: 9,
        color: "#FFFBEB",
        weight: 3,
        fillColor: "#FFBF69",
        fillOpacity: 1,
      })
        .bindTooltip("Live Commute Tracker (Simulated)")
        .addTo(map);
    }

    const totalSegs = activeRoutePoints.length - 1;
    let step = 0;
    const timer = setInterval(() => {
      step = (step + 1) % 101;
      setProgress(step);
      const exact = (step / 100) * totalSegs;
      const idx = Math.min(totalSegs - 1, Math.floor(exact));
      const frac = exact - idx;
      const [lat1, lng1] = activeRoutePoints[idx];
      const [lat2, lng2] = activeRoutePoints[idx + 1];
      const lat = lat1 + (lat2 - lat1) * frac;
      const lng = lng1 + (lng2 - lng1) * frac;
      trackerMarkerRef.current?.setLatLng([lat, lng]);
      setCurrentStopName(activeRouteData[Math.min(activeRouteData.length - 1, idx + 1)]?.name || "");
    }, 120);

    return () => clearInterval(timer);
  }, [tracking, activeRoutePoints, activeRouteData]);

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setGpsStatus("Browser GPS not available — use Live Route Tracker.");
      return;
    }
    setGpsStatus("Locating your GPS...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = [pos.coords.latitude, pos.coords.longitude];
        if (mapRef.current) {
          if (userGpsMarkerRef.current) {
            userGpsMarkerRef.current.setLatLng(coords);
          } else {
            userGpsMarkerRef.current = L.circleMarker(coords, {
              radius: 8,
              color: "#FFFFFF",
              weight: 2,
              fillColor: "#38BDF8",
              fillOpacity: 1,
            })
              .bindPopup("Your Live GPS Location")
              .addTo(mapRef.current);
          }
          mapRef.current.setView(coords, 13);
        }
        setGpsStatus("Live GPS pinned on Pune map.");
      },
      () => {
        setGpsStatus("Location permission denied — use Live Route Tracker.");
      }
    );
  };

  return (
    <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[#E83E8C]/15 border border-[#E83E8C]/35 flex items-center justify-center text-[#FF65B4]">
            <Compass className="h-4 w-4" />
          </div>
          <div>
            <h4 className="font-display text-base font-semibold text-[#F8FAFC]">
              Pune Metro Network Map &amp; Live Self-Tracking
            </h4>
            <p className="text-xs text-[#9CA3B8]">
              Purple Line (PCMC–Swargate) · Aqua Line (Vanaz–Ramwadi) · Pink Line Corridor
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTracking(!tracking)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition border ${
              tracking
                ? "bg-[#FFBF69]/20 border-[#FFBF69]/50 text-[#FFBF69]"
                : "bg-gradient-to-r from-[#E83E8C] to-[#B81768] border-transparent text-white"
            }`}
          >
            {tracking ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {tracking ? `Tracking (${progress}%)` : "Start Live Tracker"}
          </button>

          <button
            type="button"
            onClick={handleLocateMe}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B1020]/80 hover:bg-[#1D2640] border border-white/15 text-xs font-semibold text-[#F8FAFC] transition"
          >
            <LocateFixed className="h-3.5 w-3.5 text-[#38BDF8]" />
            Track My GPS
          </button>
        </div>
      </div>

      {/* Metro Line Layer Toggles */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPurple(!showPurple)}
            className={`px-3 py-1 rounded-full border transition inline-flex items-center gap-1.5 ${
              showPurple
                ? "bg-purple-500/20 border-purple-400/50 text-purple-200"
                : "bg-[#0B1020]/60 border-white/10 text-[#9CA3B8]"
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-purple-400" />
            Purple Line
          </button>
          <button
            type="button"
            onClick={() => setShowAqua(!showAqua)}
            className={`px-3 py-1 rounded-full border transition inline-flex items-center gap-1.5 ${
              showAqua
                ? "bg-sky-500/20 border-sky-400/50 text-sky-200"
                : "bg-[#0B1020]/60 border-white/10 text-[#9CA3B8]"
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-sky-400" />
            Aqua Line
          </button>
          <button
            type="button"
            onClick={() => setShowPink(!showPink)}
            className={`px-3 py-1 rounded-full border transition inline-flex items-center gap-1.5 ${
              showPink
                ? "bg-[#E83E8C]/20 border-[#E83E8C]/50 text-[#FF65B4]"
                : "bg-[#0B1020]/60 border-white/10 text-[#9CA3B8]"
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-[#FF65B4]" />
            Pink Line Corridor
          </button>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-[#9CA3B8]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#38D996]" /> Origin
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#E83E8C]" /> Destination
          </span>
          <span className="inline-flex items-center gap-1">
            <TrainFront className="h-3.5 w-3.5 text-[#FFBF69]" /> Live Marker
          </span>
        </div>
      </div>

      {/* Live Tracking Status Bar */}
      {(tracking || gpsStatus) && (
        <div className="p-3 rounded-2xl bg-[#0B1020]/85 border border-[#E83E8C]/25 flex flex-wrap items-center justify-between gap-2 text-xs">
          {tracking ? (
            <div className="flex items-center gap-2 text-[#FFBF69] font-medium">
              <TrainFront className="h-4 w-4" />
              <span>
                En route toward <strong>{currentStopName}</strong> · {progress}% complete
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-[#38BDF8]">
              <Navigation className="h-3.5 w-3.5" />
              <span>{gpsStatus}</span>
            </div>
          )}
          <span className="text-[11px] text-[#9CA3B8]">
            Click any station dot to inspect line details
          </span>
        </div>
      )}

      {/* Map Container (Dark-Styled OpenStreetMap — No Watermarks) */}
      <div
        ref={mapContainerRef}
        className="metromind-dark-map w-full h-[360px] sm:h-[420px] rounded-2xl overflow-hidden border border-white/10 z-10"
      />
    </div>
  );
}
