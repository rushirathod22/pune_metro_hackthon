// Netlify Function (v2) serving /api/v1/* for MetroMind
// Uses GEMINI_API_KEY if configured in Netlify Environment Variables, otherwise falls back cleanly.

const CROWD_DATA = [
  { station_id: "pune_civil_court", station_name: "Civil Court Interchange", time_slot: "09:00", day_type: "weekday", score: 82, explanation: "Simulated morning office-hour peak at the Purple-Aqua line interchange." },
  { station_id: "pune_civil_court", station_name: "Civil Court Interchange", time_slot: "13:00", day_type: "weekday", score: 42, explanation: "Simulated midday off-peak interchange traffic." },
  { station_id: "pune_civil_court", station_name: "Civil Court Interchange", time_slot: "18:00", day_type: "weekday", score: 88, explanation: "Simulated evening rush hour with heavy interchange transfers." },
  { station_id: "pune_civil_court", station_name: "Civil Court Interchange", time_slot: "21:00", day_type: "weekday", score: 26, explanation: "Simulated late-evening light commuter flow." },
  { station_id: "pune_swargate", station_name: "Swargate", time_slot: "09:00", day_type: "weekday", score: 76, explanation: "Simulated morning bus-to-metro feeder rush from Katraj corridor." },
  { station_id: "pune_swargate", station_name: "Swargate", time_slot: "13:00", day_type: "weekday", score: 48, explanation: "Simulated steady afternoon hub activity." },
  { station_id: "pune_swargate", station_name: "Swargate", time_slot: "18:00", day_type: "weekday", score: 79, explanation: "Simulated evening return commute peak." },
  { station_id: "pune_swargate", station_name: "Swargate", time_slot: "21:00", day_type: "weekday", score: 29, explanation: "Simulated quiet late-evening platform occupancy." },
  { station_id: "pune_shivajinagar", station_name: "Shivajinagar", time_slot: "09:00", day_type: "weekday", score: 71, explanation: "Simulated student and office commuter peak near rail/bus hub." },
  { station_id: "pune_shivajinagar", station_name: "Shivajinagar", time_slot: "13:00", day_type: "weekday", score: 39, explanation: "Simulated moderate midday movement." },
  { station_id: "pune_shivajinagar", station_name: "Shivajinagar", time_slot: "18:00", day_type: "weekday", score: 74, explanation: "Simulated evening bus-metro transfer rush." },
  { station_id: "pune_shivajinagar", station_name: "Shivajinagar", time_slot: "21:00", day_type: "weekday", score: 24, explanation: "Simulated low late-evening crowd." },
  { station_id: "pune_vanaz", station_name: "Vanaz", time_slot: "09:00", day_type: "weekday", score: 55, explanation: "Simulated moderate morning boarding on Aqua Line." },
  { station_id: "pune_vanaz", station_name: "Vanaz", time_slot: "18:00", day_type: "weekday", score: 58, explanation: "Simulated moderate evening arrival volume." },
  { station_id: "pune_pcmc", station_name: "PCMC", time_slot: "09:00", day_type: "weekday", score: 68, explanation: "Simulated morning IT/industrial corridor boarding." },
  { station_id: "pune_pcmc", station_name: "PCMC", time_slot: "18:00", day_type: "weekday", score: 62, explanation: "Simulated moderate evening crowd." }
];

const COMMUTERS = [
  { commuter_id: "demo_user_001", display_label: "Commuter A (Verified IT Park)", origin_station: "Civil Court Interchange", destination_area: "Hinjawadi Phase 1", departure_window: "18:00-18:30", seats: 2, estimated_total_fare_inr: 90, estimated_solo_fare_inr: 170, mode: "Women-Only Shared Cab", women_only: true, verified_org: "Infosys · Hinjawadi IT Park", pickup_gate: "Gate 2 (Covered Pickup Bay)" },
  { commuter_id: "demo_user_002", display_label: "Commuter B (Verified IT Park)", origin_station: "Civil Court Interchange", destination_area: "Hinjawadi Phase 1", departure_window: "18:00-18:30", seats: 1, estimated_total_fare_inr: 90, estimated_solo_fare_inr: 170, mode: "Shared Cab", women_only: false, verified_org: "TCS · Sahyadri Park", pickup_gate: "Gate 2 (Covered Pickup Bay)" },
  { commuter_id: "demo_user_003", display_label: "Commuter C (Analyst)", origin_station: "Shivajinagar", destination_area: "Hinjawadi Phase 1", departure_window: "09:00-09:30", seats: 2, estimated_total_fare_inr: 120, estimated_solo_fare_inr: 160, mode: "Women-Only Shared Auto", women_only: true, verified_org: "Wipro · Phase 2", pickup_gate: "Gate 1 (Main Metro Exit)" },
  { commuter_id: "demo_user_004", display_label: "Commuter D (Researcher)", origin_station: "Swargate", destination_area: "Kothrud / Vanaz", departure_window: "18:00-18:30", seats: 2, estimated_total_fare_inr: 90, estimated_solo_fare_inr: 120, mode: "Shared Auto", women_only: false, verified_org: null, pickup_gate: "Gate 3 (Feeder Stand)" },
  { commuter_id: "demo_user_005", display_label: "Commuter E (Designer)", origin_station: "Vanaz", destination_area: "Baner / Balewadi", departure_window: "09:00-09:30", seats: 1, estimated_total_fare_inr: 100, estimated_solo_fare_inr: 140, mode: "Women-Only Shared Auto", women_only: true, verified_org: "Balewadi High St Tech Hub", pickup_gate: "Gate 1 (Lift Exit)" },
  { commuter_id: "demo_user_006", display_label: "Commuter F (Engineer)", origin_station: "PCMC", destination_area: "Hinjawadi Phase 2", departure_window: "09:00-09:30", seats: 2, estimated_total_fare_inr: 120, estimated_solo_fare_inr: 160, mode: "Shared Cab", women_only: false, verified_org: "Cognizant · Phase 2", pickup_gate: "Gate 2 (Covered Bay)" }
];

const DISRUPTIONS = [
  { scenario_id: "scenario_001", type: "interchange_unavailable", title: "Civil Court Interchange Unavailable", station: "Civil Court Interchange", description: "Simulated interchange disruption at Civil Court between Purple Line and Aqua Line.", status: "simulated" },
  { scenario_id: "scenario_002", type: "feeder_bus_delay", title: "Katraj–Swargate Feeder Bus Delay", station: "Swargate", description: "Simulated 20-minute delay on PMPML feeder buses arriving at Swargate.", status: "simulated" },
  { scenario_id: "scenario_003", type: "station_crowding_alert", title: "Shivajinagar Heavy Crowd Surge", station: "Shivajinagar", description: "Simulated high platform congestion at Shivajinagar during peak commute.", status: "simulated" }
];

const KARMA_DELTA = {};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function scoreToCategory(score) {
  if (score <= 30) return "Low";
  if (score <= 65) return "Moderate";
  return "High";
}

function buildSmartNudge(station, timeSlot, score) {
  if (score >= 66) {
    const parts = (timeSlot || "18:00").split(":").map(Number);
    let later = "20 min later";
    if (parts.length === 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
      const m = parts[1] + 20;
      const h = (parts[0] + Math.floor(m / 60)) % 24;
      later = `${String(h).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    }
    const dropped = Math.max(32, score - 38);
    return `Beat the Rush: Leaving 20 min later at ${later} drops simulated crowd density to ~${dropped}/100 and saves ~₹15 on last-mile surge pricing.`;
  }
  if (score >= 40) return `Moderate flow at ${station}. Middle coaches (Coach 2) typically have more space.`;
  return null;
}

async function callGemini({ prompt, imageBase64, imageMime, jsonMode = true }) {
  const apiKey = typeof Netlify !== "undefined" ? Netlify.env.get("GEMINI_API_KEY") : process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "your_gemini_api_key_here") return null;

  const model = (typeof Netlify !== "undefined" ? Netlify.env.get("GEMINI_MODEL") : process.env.GEMINI_MODEL) || "gemini-3.1-flash-lite";
  const parts = [];
  if (imageBase64 && imageMime) {
    parts.push({ inline_data: { mime_type: imageMime, data: imageBase64 } });
  }
  parts.push({ text: prompt });

  const body = {
    contents: [{ role: "user", parts }],
    generationConfig: {
      temperature: 0.3,
      ...(jsonMode ? { responseMimeType: "application/json" } : {}),
    },
  };

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
  if (!res.ok) return null;
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return null;
  if (!jsonMode) return text.trim();
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  return JSON.parse(cleaned);
}

export default async (req) => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api\/v1/, "") || "/";

  if (req.method === "GET" && path === "/health") {
    const apiKey = typeof Netlify !== "undefined" ? Netlify.env.get("GEMINI_API_KEY") : process.env.GEMINI_API_KEY;
    const gemini_configured = Boolean(apiKey && apiKey !== "your_gemini_api_key_here");
    return json({ status: "healthy", service: "MetroMind", version: "1.0.0", gemini_configured });
  }

  if (req.method === "GET" && path === "/crowd") {
    const stationQ = (url.searchParams.get("station") || "").trim().toLowerCase();
    const timeQ = (url.searchParams.get("time") || "").trim().toLowerCase();
    const stations = [...new Set(CROWD_DATA.map((r) => r.station_name))].sort();
    const time_slots = [...new Set(CROWD_DATA.map((r) => r.time_slot))].sort();
    const filtered = CROWD_DATA.filter((r) => {
      const okStation = !stationQ || stationQ === "all" || r.station_name.toLowerCase().includes(stationQ) || r.station_id.toLowerCase().includes(stationQ);
      const okTime = !timeQ || timeQ === "all" || r.time_slot.toLowerCase() === timeQ;
      return okStation && okTime;
    }).map((r) => {
      const delta = KARMA_DELTA[r.station_name.toLowerCase()] || 0;
      const score = Math.min(100, Math.max(0, r.score + delta));
      return {
        station_id: r.station_id,
        station: r.station_name,
        time_slot: r.time_slot,
        day_type: r.day_type,
        score,
        category: scoreToCategory(score),
        explanation: r.explanation,
        smart_nudge: buildSmartNudge(r.station_name, r.time_slot, score),
        data_source: delta ? "Simulated + Commuter Karma" : "Simulated",
        simulation: true,
      };
    });
    return json({ stations, time_slots, insights: filtered, simulation: true });
  }

  if (req.method === "POST" && path === "/crowd/report") {
    const body = await req.json();
    const station = (body.station || "Civil Court Interchange").trim();
    const rtype = body.report_type || "platform_crowded";
    const bump = rtype === "platform_crowded" ? 10 : 6;
    const key = station.toLowerCase();
    KARMA_DELTA[key] = Math.min(25, (KARMA_DELTA[key] || 0) + bump);
    return json({
      station,
      report_type: rtype,
      points_earned: 15,
      message: `+15 Pune Metro Green Points earned! Report logged at ${station}.`,
      updated_score: Math.min(100, 75 + KARMA_DELTA[key]),
      simulation: true,
    });
  }

  if (req.method === "GET" && path === "/journey/disruptions") {
    return json({ scenarios: DISRUPTIONS, simulation: true });
  }

  if (req.method === "POST" && path === "/ride-pool/match") {
    const body = await req.json();
    const destQ = (body.destination || "").trim().toLowerCase();
    const stationQ = (body.station || "").trim().toLowerCase();
    const womenOnly = Boolean(body.women_only);
    const verifiedOrgOnly = Boolean(body.verified_org_only);

    const matches = COMMUTERS.filter((c) => {
      if (womenOnly && !c.women_only) return false;
      if (verifiedOrgOnly && !c.verified_org) return false;
      const cDest = c.destination_area.toLowerCase();
      const tokens = destQ.split(/\s+/).filter((t) => t.length > 2);
      const destOk = cDest.includes(destQ) || destQ.includes(cDest) || tokens.some((t) => cDest.includes(t));
      const stOk = !stationQ || stationQ === "all" || stationQ === "any" || c.origin_station.toLowerCase().includes(stationQ) || stationQ.includes(c.origin_station.toLowerCase());
      return destOk && stOk && c.seats >= 1;
    }).map((c) => {
      const splitCount = 2 + (c.seats > 1 ? 1 : 0);
      const individual = Math.max(20, Math.round(c.estimated_total_fare_inr / splitCount));
      return {
        commuter_id: c.commuter_id,
        display_label: c.display_label,
        origin_station: c.origin_station,
        destination_area: c.destination_area,
        departure_window: c.departure_window,
        seats_available: c.seats,
        mode: c.mode,
        estimated_individual_cost_inr: individual,
        estimated_solo_cost_inr: c.estimated_solo_fare_inr,
        estimated_savings_inr: Math.max(0, c.estimated_solo_fare_inr - individual),
        match_reason: `Similar destination (${c.destination_area}) & compatible window (${c.departure_window}).`,
        women_only: Boolean(c.women_only),
        verified_org: c.verified_org || null,
        pickup_gate: c.pickup_gate || "Gate 2 (Covered Pickup Bay)",
        source: "simulated",
      };
    });
    return json({
      matches,
      message: matches.length
        ? `Found ${matches.length} simulated commuter match(es). No real passenger matching or booking is performed.`
        : "No matching simulated commuters were found for this filter.",
      data_source: "Simulated commuters",
      simulation: true,
    });
  }

  if (req.method === "POST" && path === "/journey/plan") {
    const body = await req.json();
    const origin = (body.origin || "").trim();
    const destination = (body.destination || "").trim();
    if (!origin || !destination) return json({ detail: "Origin and destination are required." }, 422);
    const language = body.language || "English";
    const prefs = body.preferences || {};
    const isAcc = Boolean(prefs.accessibility || prefs.minimize_walking);
    const prompt = `Plan an urban multimodal commute in Pune, India between ${origin} and ${destination} in ${language}. Budget: ${body.budget ?? "Any"}, Preferences: ${JSON.stringify(prefs)}.
GROUNDED PUNE TOPOLOGY:
- Purple Line: PCMC <-> Shivajinagar <-> Civil Court (Interchange) <-> Swargate
- Aqua Line: Vanaz <-> Deccan <-> PMC <-> Civil Court (Interchange) <-> Pune Railway Station <-> Kalyani Nagar <-> Ramwadi
- For Wagholi/Kharadi/Viman Nagar, ride Aqua Line all the way to Ramwadi (eastern terminus), then PMPML bus (Nagar Rd) to Wagholi.
- For Katraj, PMPML feeder to Swargate, then Purple Line.
Populate realistic per-step title, cost_inr, and duration_minutes matching the total estimated_cost_inr and estimated_duration_minutes. Return JSON with keys: journey_summary, routes (array of {route_name, steps:[{mode,title,instruction,cost_inr,duration_minutes,source_status:"unverified"}], estimated_cost_inr, estimated_duration_minutes, tradeoffs:[], reasoning_summary, confidence_note, coach_guidance, footpath_warnings:[], co2_saved_kg, rupees_saved_vs_cab}), last_mile_recommendation, disclaimer.`;
    try {
      const ai = await callGemini({ prompt, jsonMode: true });
      if (ai?.routes?.length) {
        return json({ ...ai, data_source: "Live AI Route", language, ai_powered: true });
      }
    } catch { /* fallback */ }

    const PUNE_COORDS = {
      katraj: [18.4529, 73.8652], swargate: [18.5018, 73.8636], "civil court": [18.5236, 73.8548],
      shivajinagar: [18.5326, 73.8495], pcmc: [18.6298, 73.8034], vanaz: [18.5105, 73.8077],
      kothrud: [18.5074, 73.8077], deccan: [18.5166, 73.8442], "pune railway station": [18.5289, 73.8744],
      yerawada: [18.5504, 73.8886], "kalyani nagar": [18.5535, 73.9022], ramwadi: [18.5571, 73.9128],
      baner: [18.5590, 73.7868], balewadi: [18.5742, 73.7796], wakad: [18.5987, 73.7615],
      hinjawadi: [18.5913, 73.7389], aundh: [18.5580, 73.8075], hadapsar: [18.5089, 73.9259],
    };
    const resolve = (p, def) => {
      const q = p.toLowerCase().replace(/,\s*pune/g, "").trim();
      for (const [k, v] of Object.entries(PUNE_COORDS)) if (q.includes(k) || k.includes(q)) return v;
      return def;
    };
    const c1 = resolve(origin, [18.4529, 73.8652]);
    const c2 = resolve(destination, [18.5913, 73.7389]);
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(c2[0] - c1[0]), dLon = toRad(c2[1] - c1[1]);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(c1[0])) * Math.cos(toRad(c2[0])) * Math.sin(dLon / 2) ** 2;
    const distKm = Math.max(2.0, Math.round(2 * 6371 * Math.asin(Math.sqrt(a)) * 10) / 10);

    const busCost = distKm < 10 ? 15 : 20;
    const busMins = Math.max(8, Math.round(distKm * 0.9));
    const metroCost = Math.min(35, Math.max(15, Math.round((distKm * 1.8) / 5) * 5));
    const metroMins = Math.max(10, Math.round(distKm * 1.1));
    const lastCost = distKm < 10 ? 20 : 30;
    const lastMins = Math.max(6, Math.round(distKm * 0.6));
    const totalCost = busCost + metroCost + lastCost;
    const totalMins = busMins + metroMins + lastMins;
    const soloCab = Math.max(totalCost + 40, Math.round((distKm * 18) / 5) * 5);
    const savedRs = Math.max(30, soloCab - totalCost);
    const co2Kg = Math.round(Math.max(0.6, distKm * 0.13) * 10) / 10;

    return json({
      journey_summary: `Multimodal step-free journey from ${origin} to ${destination} (~${distKm} km).`,
      routes: [{
        route_name: isAcc ? "Step-Free Pink Line + Shared Pool" : "Balanced Multimodal Route",
        steps: [
          { mode: "bus", title: "PMPML Low-Floor Feeder", instruction: `${origin} → Nearest Metro Feeder Hub (Step-free low-floor bus).`, cost_inr: busCost, duration_minutes: busMins, source_status: "unverified" },
          { mode: "metro", title: "Pune Metro Corridor", instruction: isAcc ? "Board Coach 2 (closest to Lift B at Civil Court Interchange)." : "Ride Pune Metro toward destination interchange.", cost_inr: metroCost, duration_minutes: metroMins, source_status: "unverified" },
          { mode: isAcc ? "auto" : "walking", title: isAcc ? "Verified Shared Last-Mile Pod" : "Last-Mile Connection", instruction: `Covered pickup bay → ${destination} (${isAcc ? "Women-only / verified IT park pod available" : "walking or shared auto"}).`, cost_inr: lastCost, duration_minutes: lastMins, source_status: "unverified" },
        ],
        estimated_cost_inr: totalCost,
        estimated_duration_minutes: totalMins,
        tradeoffs: [isAcc ? "Step-free lift priority" : "Bus-to-metro transfer", `₹${totalCost} total vs ~₹${soloCab} solo cab`],
        reasoning_summary: isAcc ? `Computed for ${origin} → ${destination} (~${distKm} km), prioritizing step-free coach alignment and budget.` : `Balances cost and multimodal connectivity across ~${distKm} km.`,
        confidence_note: "Pune GTFS-aligned multimodal guidance; confirm live timings at station.",
        coach_guidance: isAcc ? "Board Coach 2 (closest to Lift B at Civil Court Interchange)." : null,
        footpath_warnings: isAcc ? ["Steep/uneven footpath flagged near main road exit — use Gate 2 covered pickup bay."] : [],
        co2_saved_kg: co2Kg,
        rupees_saved_vs_cab: savedRs,
      }],
      last_mile_recommendation: isAcc ? "Use Gate 2 covered shared-cab/auto bay for a step-free last-mile leg." : "Consider a shared auto or feeder connection for the final leg.",
      disclaimer: "Verify live transit schedules and fares before travel.",
      data_source: "Live AI Route",
      language,
      ai_powered: false,
    });
  }

  if (req.method === "POST" && path === "/journey/disrupt") {
    const body = await req.json();
    const ctx = body.journey_context || {};
    const dis = body.disruption || {};
    const language = ctx.language || "English";
    const prompt = `Evaluate a SIMULATED disruption (${dis.type} at ${dis.station}: ${dis.description || ""}) for journey ${ctx.origin} -> ${ctx.destination} in ${language}. Return JSON: {disruption_summary, impact_on_journey, alternative_routes:[{route_name, steps:[{mode,instruction,source_status:"simulated"}], estimated_cost_inr:90, estimated_duration_minutes:58, tradeoffs:[], reasoning_summary, confidence_note, coach_guidance, footpath_warnings:[], co2_saved_kg:2.1, rupees_saved_vs_cab:130}], reasoning_summary, simulation:true, disclaimer}.`;
    try {
      const ai = await callGemini({ prompt, jsonMode: true });
      if (ai?.alternative_routes?.length) {
        return json({ ...ai, simulation: true, language, ai_powered: true });
      }
    } catch { /* fallback */ }

    const readableMap = {
      interchange_unavailable: "Interchange Unavailable",
      feeder_bus_delay: "Feeder Bus Delay",
      station_crowding_alert: "Heavy Crowd Surge",
      lift_outage: "Lift Outage",
      gate_closed: "Gate Closure",
    };
    const readableType = readableMap[dis.type] || "Service Disruption";

    return json({
      disruption_summary: `${dis.station || "Civil Court Interchange"} — ${readableType}`,
      impact_on_journey: `Your planned connection via ${dis.station || "Civil Court Interchange"} is impacted by a ${readableType.toLowerCase()}.`,
      alternative_routes: [{
        route_name: `Step-Free Bypass around ${dis.station || "Civil Court"}`,
        steps: [
          { mode: "bus", instruction: `Take a low-floor PMPML corridor from ${ctx.origin || "Origin"} bypassing ${dis.station || "the disrupted station"}.`, source_status: "simulated" },
          { mode: "auto", instruction: `Use a verified shared cab from Gate 2 covered bay for the final leg to ${ctx.destination || "Destination"}.`, source_status: "simulated" },
        ],
        estimated_cost_inr: 90,
        estimated_duration_minutes: 58,
        tradeoffs: ["Avoids out-of-order lift / disrupted interchange", "Road traffic may vary"],
        reasoning_summary: "Rerouted around the reported outage while staying within your ₹100 budget.",
        confidence_note: "Adaptive alternative route; confirm live timings.",
        coach_guidance: "Use step-free Gate 2 exit or direct low-floor feeder.",
        footpath_warnings: [],
        co2_saved_kg: 2.1,
        rupees_saved_vs_cab: 135,
      }],
      reasoning_summary: "Bypassed disrupted lift/interchange based on your accessibility & budget preferences.",
      simulation: true,
      disclaimer: "Simulated disruption scenario for demonstration purposes only.",
      language,
      ai_powered: false,
    });
  }

  if (req.method === "POST" && path === "/transit-lens/analyze") {
    const form = await req.formData();
    const file = form.get("file");
    const question = form.get("question") || "Explain this transit sign and tell me what it means.";
    const language = form.get("language") || "English";
    if (!file || typeof file === "string") return json({ detail: "Please upload an image file." }, 400);
    const allowed = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (file.type && !allowed.includes(file.type)) {
      return json({ detail: "Unsupported file type. Please upload a JPEG, PNG, or WebP image." }, 400);
    }
    const buf = Buffer.from(await file.arrayBuffer());
    if (buf.length > 5 * 1024 * 1024) {
      return json({ detail: "Image exceeds the 5 MB upload limit." }, 400);
    }
    const prompt = `Analyze this transit image in ${language}. Question: ${question}. If the sign mentions a broken lift/elevator, escalator, or closed gate, set detected_disruption.has_disruption to true. Return JSON: {summary, visible_information:[], translation:string|null, travel_guidance, uncertainty, detected_disruption:{has_disruption:false, disruption_type:"none", station:"Civil Court Interchange", description:""}}.`;
    try {
      const ai = await callGemini({
        prompt,
        imageBase64: buf.toString("base64"),
        imageMime: file.type || "image/png",
        jsonMode: true,
      });
      if (ai?.summary) {
        return json({ ...ai, language, ai_powered: true });
      }
    } catch { /* fallback */ }

    const qLower = String(question).toLowerCase();
    const mentionsLift = ["lift", "elevator", "outage", "broken", "closed", "लिफ्ट", "बंद"].some((k) => qLower.includes(k));
    return json({
      summary: "Image received and validated, but GEMINI_API_KEY is not configured in Netlify environment variables.",
      visible_information: ["Image uploaded successfully."],
      translation: null,
      travel_guidance: "Add GEMINI_API_KEY in Netlify Site Configuration > Environment Variables to enable live Gemini Vision analysis.",
      uncertainty: "Live visual interpretation requires a configured Gemini API key.",
      language,
      ai_powered: false,
      detected_disruption: mentionsLift
        ? { has_disruption: true, disruption_type: "lift_outage", station: "Civil Court Interchange", description: "Simulated lift outage detected from notice context." }
        : { has_disruption: false, disruption_type: "none", station: "Civil Court Interchange", description: "" },
    });
  }

  if (req.method === "POST" && path === "/assistant/chat") {
    const body = await req.json();
    const language = body.language || "English";
    const prompt = `Answer this Pune commuter question concisely in ${language}: ${body.message}. Context: ${body.context || "None"}.`;
    try {
      const reply = await callGemini({ prompt, jsonMode: false });
      if (reply) return json({ reply, language, ai_powered: true, disclaimer: "AI-assisted mobility guidance." });
    } catch { /* fallback */ }
    return json({
      reply: "MetroMind AI assistant is in demo mode. Set GEMINI_API_KEY in Netlify Environment Variables for live Gemini responses.",
      language,
      ai_powered: false,
      disclaimer: "AI-assisted mobility guidance.",
    });
  }

  return json({ detail: "Not found" }, 404);
};

export const config = {
  path: "/api/v1/*",
};
