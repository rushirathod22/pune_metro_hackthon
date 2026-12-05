const API_BASE = "/api/v1";

async function handleResponse(res, fallbackMessage) {
  if (!res.ok) {
    let message = fallbackMessage;
    try {
      const errData = await res.json();
      if (errData?.detail) {
        message = typeof errData.detail === "string" ? errData.detail : fallbackMessage;
      }
    } catch {
      // keep fallbackMessage
    }
    throw new Error(message);
  }
  return res.json();
}

export async function checkHealth() {
  const res = await fetch(`${API_BASE}/health`);
  return handleResponse(res, "Service health check failed.");
}

export async function planJourney(payload) {
  const res = await fetch(`${API_BASE}/journey/plan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse(res, "We couldn't generate your journey. Please try again.");
}

export async function fetchDisruptionScenarios() {
  const res = await fetch(`${API_BASE}/journey/disruptions`);
  return handleResponse(res, "Could not load simulated disruption scenarios.");
}

export async function simulateDisruption(payload) {
  const res = await fetch(`${API_BASE}/journey/disrupt`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse(res, "We couldn't evaluate this disruption with the available information.");
}

export async function analyzeTransitImage({ file, question, language }) {
  const formData = new FormData();
  formData.append("file", file);
  if (question) formData.append("question", question);
  formData.append("language", language || "English");

  const res = await fetch(`${API_BASE}/transit-lens/analyze`, {
    method: "POST",
    body: formData,
  });
  return handleResponse(res, "This image couldn't be analyzed. Try uploading a clearer image.");
}

export async function fetchCrowdInsights({ station = "", time = "" } = {}) {
  const params = new URLSearchParams();
  if (station) params.set("station", station);
  if (time) params.set("time", time);
  const query = params.toString() ? `?${params.toString()}` : "";
  const res = await fetch(`${API_BASE}/crowd${query}`);
  return handleResponse(res, "Simulated crowd data is currently unavailable.");
}

export async function reportCrowdKarma(payload) {
  const res = await fetch(`${API_BASE}/crowd/report`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse(res, "Could not submit crowd report.");
}

export async function matchRidePool(payload) {
  const res = await fetch(`${API_BASE}/ride-pool/match`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse(res, "No matching simulated commuters were found.");
}

export async function askAssistant(payload) {
  const res = await fetch(`${API_BASE}/assistant/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse(res, "Assistant is temporarily unavailable.");
}

export async function triggerTwilioCall(token, payload) {
  const res = await fetch(`${API_BASE}/sharing/${encodeURIComponent(token)}/call-twilio`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse(res, "Could not dispatch Twilio call and alerts.");
}

export async function analyzeAgentFrame(imageBase64) {
  const res = await fetch(`${API_BASE}/agent/analyze-frame`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image_base64: imageBase64 }),
  });
  return handleResponse(res, "Could not analyze camera frame.");
}
