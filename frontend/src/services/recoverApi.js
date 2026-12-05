const TOKEN_KEY = "metromind_recover_token";

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

async function apiFetch(url, options = {}) {
  const token = getStoredToken();
  const headers = { ...(options.headers || {}) };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    let msg = "Request failed.";
    try {
      const data = await res.json();
      if (data?.detail) msg = typeof data.detail === "string" ? data.detail : msg;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return res.json();
}

export function fetchOperationalStations() {
  return apiFetch("/api/v1/stations");
}

export function fetchDemoAccounts() {
  return apiFetch("/api/recover/auth/demo-accounts");
}

export function demoLogin(demoUserId) {
  return apiFetch("/api/recover/auth/demo-login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ demo_user_id: demoUserId }),
  });
}

export function loginRecover(email, password) {
  return apiFetch("/api/recover/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
}

export function registerRecover(payload) {
  return apiFetch("/api/recover/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function fetchCurrentRecoverUser() {
  return apiFetch("/api/recover/auth/me");
}

export function uploadRecoverPhoto(file) {
  const formData = new FormData();
  formData.append("file", file);
  return apiFetch("/api/recover/upload", {
    method: "POST",
    body: formData,
  });
}

export function submitLostReport(payload) {
  return apiFetch("/api/recover/lost", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function submitFoundReport(payload) {
  return apiFetch("/api/recover/found", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function listMyReports() {
  return apiFetch("/api/recover/reports");
}

export function trackReport(reportId) {
  return apiFetch(`/api/recover/reports/${encodeURIComponent(reportId)}`);
}

export function fetchMatches(lostReportId) {
  return apiFetch(`/api/recover/matches/${encodeURIComponent(lostReportId)}`);
}

export function submitOwnershipClaim(payload) {
  return apiFetch("/api/recover/claims", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function uploadClaimEvidence(claimId, file, note = "") {
  const formData = new FormData();
  formData.append("file", file);
  if (note) formData.append("note", note);
  return apiFetch(`/api/recover/claims/${encodeURIComponent(claimId)}/evidence`, {
    method: "POST",
    body: formData,
  });
}

export function fetchNotifications() {
  return apiFetch("/api/recover/notifications");
}

export function markNotificationRead(id) {
  return apiFetch(`/api/recover/notifications/${encodeURIComponent(id)}/read`, {
    method: "POST",
  });
}

// Station Staff & Admin
export function fetchStaffDashboard() {
  return apiFetch("/api/staff/recover/dashboard");
}

export function staffConfirmReceipt(foundId, payload) {
  return apiFetch(`/api/staff/recover/${encodeURIComponent(foundId)}/receipt`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function staffReviewClaim(claimId, payload) {
  return apiFetch(`/api/staff/recover/claims/${encodeURIComponent(claimId)}/review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function staffRecordHandover(foundId, claimantId = null) {
  return apiFetch(`/api/staff/recover/${encodeURIComponent(foundId)}/handover`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ claimant_id: claimantId }),
  });
}

export function staffTransferItem(foundId, payload) {
  return apiFetch(`/api/staff/recover/${encodeURIComponent(foundId)}/transfer`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function fetchAdminAuditLogs() {
  return apiFetch("/api/admin/recover/audit");
}

export function adminProvisionStaff(payload) {
  return apiFetch("/api/admin/recover/staff", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}
