import { useEffect, useState } from "react";
import {
  ArrowRightLeft,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  Lock,
  PackageCheck,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  XCircle,
} from "lucide-react";
import {
  adminProvisionStaff,
  fetchStaffDashboard,
  staffConfirmReceipt,
  staffRecordHandover,
  staffReviewClaim,
  staffTransferItem,
} from "../../services/recoverApi";

export default function StaffRecoverDashboard({ user, stations }) {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [activeModule, setActiveModule] = useState("pending_receipt");
  const [storageInput, setStorageInput] = useState({});
  const [transferTarget, setTransferTarget] = useState({});
  const [reviewNotes, setReviewNotes] = useState({});

  const [newStaff, setNewStaff] = useState({
    email: "",
    full_name: "",
    password: "",
    station_id: "PM_L2_01",
    role: "staff",
  });

  const loadDashboard = async () => {
    if (!user || (user.role !== "staff" && user.role !== "admin")) return;
    setLoading(true);
    setError("");
    try {
      const data = await fetchStaffDashboard();
      setDashboard(data);
    } catch (err) {
      setError(err.message || "Could not load station staff dashboard.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [user?.id, user?.role]);

  if (!user || (user.role !== "staff" && user.role !== "admin")) {
    return (
      <div className="glass-card rounded-3xl p-8 text-center space-y-3 border border-[#E83E8C]/25">
        <Lock className="h-8 w-8 text-[#FF65B4] mx-auto" />
        <h3 className="font-display text-xl font-bold text-[#F8FAFC]">
          Station Staff & Admin Portal Restricted
        </h3>
        <p className="text-sm text-[#9CA3B8] max-w-md mx-auto">
          This portal is restricted to authorised Pune Metro station employees and administrators.
          Sign in with a staff or admin account (or select a Demo Staff account above) to manage custody,
          verify ownership claims, and record handovers.
        </p>
      </div>
    );
  }

  const runAction = async (fn, successMsg) => {
    setError("");
    setNotice("");
    try {
      await fn();
      setNotice(successMsg);
      await loadDashboard();
    } catch (err) {
      setError(err.message || "Action failed.");
    }
  };

  const handleProvisionStaff = async (e) => {
    e.preventDefault();
    await runAction(
      () => adminProvisionStaff(newStaff),
      `Provisioned ${newStaff.role} account for ${newStaff.email}.`
    );
    setNewStaff({ email: "", full_name: "", password: "", station_id: "PUNE_L2_01", role: "staff" });
  };

  const overview = dashboard?.overview || {};
  const modules = [
    { id: "pending_receipt", label: `Pending Receipt (${overview.pending_receipt_confirmations || 0})` },
    { id: "received", label: `Custody Inventory (${overview.received_items || 0})` },
    { id: "matches", label: `AI Matches (${overview.potential_matches || 0})` },
    { id: "claims", label: `Ownership Claims (${overview.pending_claims || 0})` },
    { id: "collection", label: `Ready for Collection (${overview.ready_for_collection || 0})` },
    { id: "handovers", label: `Handovers (${overview.completed_handovers || 0})` },
    { id: "transfers", label: "Transfers" },
    { id: "audit", label: "Audit Logs" },
    ...(user.role === "admin" ? [{ id: "admin", label: "Provision Staff" }] : []),
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-card rounded-3xl p-6 border border-[#E83E8C]/30 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#38D996]" />
            <span className="text-xs font-semibold uppercase tracking-wider text-[#38D996]">
              Authorised Station Portal · {user.role.toUpperCase()}
            </span>
            {user.is_demo && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFBF69]/20 text-[#FFBF69] border border-[#FFBF69]/40">
                DEMO ACCOUNT
              </span>
            )}
          </div>
          <h2 className="font-display text-2xl font-bold text-[#F8FAFC]">
            MetroMind Recover — Station Custody & Verification
          </h2>
          <p className="text-xs text-[#9CA3B8]">
            Scope: <strong className="text-[#F8FAFC]">{dashboard?.staff_station_id || user.station_id || "ALL"}</strong> · Signed in as{" "}
            <strong className="text-[#F8FAFC]">{user.full_name}</strong>
          </p>
        </div>

        <button
          type="button"
          onClick={loadDashboard}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-[#F8FAFC] transition"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Queue
        </button>
      </div>

      {/* Overview KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: "Pending Receipt", val: overview.pending_receipt_confirmations ?? 0, color: "text-[#FFBF69]" },
          { label: "In Custody", val: overview.received_items ?? 0, color: "text-[#63B3ED]" },
          { label: "AI Matches", val: overview.potential_matches ?? 0, color: "text-[#B99AFF]" },
          { label: "Pending Claims", val: overview.pending_claims ?? 0, color: "text-[#FF65B4]" },
          { label: "Ready Collection", val: overview.ready_for_collection ?? 0, color: "text-[#38D996]" },
          { label: "Handed Over", val: overview.completed_handovers ?? 0, color: "text-[#F8FAFC]" },
        ].map((kpi) => (
          <div key={kpi.label} className="glass-card rounded-2xl p-4 border border-white/10">
            <p className="text-[11px] text-[#9CA3B8]">{kpi.label}</p>
            <p className={`text-2xl font-display font-bold mt-1 ${kpi.color}`}>{kpi.val}</p>
          </div>
        ))}
      </div>

      {error && (
        <div className="rounded-2xl p-3 bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-2xl p-3 bg-[#38D996]/15 border border-[#38D996]/35 text-xs text-[#38D996] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice}
        </div>
      )}

      {/* Module Tabs */}
      <div className="flex flex-wrap gap-2">
        {modules.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setActiveModule(m.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
              activeModule === m.id
                ? "bg-[#E83E8C] border-[#FF65B4] text-white"
                : "bg-white/5 border-white/10 text-[#9CA3B8] hover:text-white"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Pending Physical Receipt */}
      {activeModule === "pending_receipt" && (
        <div className="space-y-3">
          {(dashboard?.new_found_submissions || []).length === 0 ? (
            <div className="glass-card rounded-2xl p-6 text-sm text-[#9CA3B8]">
              No found-item reports awaiting physical custody confirmation at your station.
            </div>
          ) : (
            dashboard.new_found_submissions.map((item) => (
              <div key={item.id} className="glass-card rounded-2xl p-5 border border-white/10 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-[#E83E8C]/20 text-[#FF65B4]">
                      {item.id}
                    </span>
                    <span className="text-xs uppercase font-semibold text-[#F8FAFC]">{item.item_category}</span>
                    {item.is_simulated && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#FFBF69]/20 text-[#FFBF69]">
                        SIMULATED DEMO RECORD
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-[#FFBF69] font-semibold">{item.staff_receipt_status}</span>
                </div>
                <p className="text-sm text-[#F8FAFC]">{item.description}</p>
                <p className="text-xs text-[#9CA3B8]">
                  Station: {item.station_name} · Area: {item.station_area} · Found at: {item.found_at}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <input
                    type="text"
                    placeholder="Storage location (e.g. Vanaz Locker A1)"
                    value={storageInput[item.id] ?? "Station Lost Property Locker A1"}
                    onChange={(e) => setStorageInput((p) => ({ ...p, [item.id]: e.target.value }))}
                    className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-[#0B1020] border border-white/15 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      runAction(
                        () =>
                          staffConfirmReceipt(item.id, {
                            action: "CONFIRM",
                            storage_location: storageInput[item.id] || "Station Lost Property Locker A1",
                          }),
                        `Confirmed physical custody for ${item.id} and ran matching engine.`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#38D996] text-[#07131B] text-xs font-bold hover:opacity-90"
                  >
                    <PackageCheck className="h-4 w-4" />
                    Confirm Physical Receipt
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      runAction(
                        () => staffConfirmReceipt(item.id, { action: "REJECT", notes: "Duplicate or invalid report" }),
                        `Marked ${item.id} as REJECTED.`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-500/35 text-rose-200 text-xs font-semibold"
                  >
                    <XCircle className="h-4 w-4" />
                    Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Custody Inventory + Transfer */}
      {activeModule === "received" && (
        <div className="space-y-3">
          {(dashboard?.received_items || []).map((item) => (
            <div key={item.id} className="glass-card rounded-2xl p-5 border border-white/10 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#FF65B4]">{item.id}</span>
                  <span className="text-xs font-semibold text-[#F8FAFC] uppercase">{item.item_category}</span>
                </div>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-white/10 text-[#F8FAFC] font-semibold">
                  {item.status}
                </span>
              </div>
              <p className="text-sm text-[#F8FAFC]">{item.description}</p>
              <p className="text-xs text-[#9CA3B8]">
                {item.station_name} · {item.station_area} · Custody: {item.staff_receipt_status}
              </p>
              {item.status !== "COLLECTED" && (
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <select
                    value={transferTarget[item.id] || ""}
                    onChange={(e) => setTransferTarget((p) => ({ ...p, [item.id]: e.target.value }))}
                    className="px-3 py-2 rounded-xl bg-[#0B1020] border border-white/15 text-xs text-white"
                  >
                    <option value="">Select destination station to transfer...</option>
                    {stations
                      .filter((s) => s.station_id !== item.station_id)
                      .map((s) => (
                        <option key={s.station_id} value={s.station_id}>
                          {s.station_name} ({s.corridor_name})
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    disabled={!transferTarget[item.id]}
                    onClick={() =>
                      runAction(
                        () =>
                          staffTransferItem(item.id, {
                            to_station_id: transferTarget[item.id],
                            notes: "Inter-station custody transfer",
                          }),
                        `Transferred ${item.id} to ${transferTarget[item.id]}.`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#B99AFF]/20 border border-[#B99AFF]/40 text-[#B99AFF] text-xs font-semibold disabled:opacity-40"
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" />
                    Transfer Custody
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Potential AI Matches */}
      {activeModule === "matches" && (
        <div className="space-y-3">
          {(dashboard?.potential_matches || []).length === 0 ? (
            <div className="glass-card rounded-2xl p-6 text-sm text-[#9CA3B8]">No candidate matches yet.</div>
          ) : (
            dashboard.potential_matches.map((m) => (
              <div key={m.id} className="glass-card rounded-2xl p-5 border border-[#B99AFF]/25 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#B99AFF]">
                    {m.id} · Lost {m.lost_report_id} ↔ Found {m.found_report_id}
                  </span>
                  <span className="text-xs font-bold text-[#38D996]">Score: {Math.round(m.match_score * 100)}%</span>
                </div>
                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[#0B1020]/70 border border-white/10">
                    <p className="text-[#9CA3B8] font-semibold">Lost Report Description</p>
                    <p className="text-[#F8FAFC] mt-1">{m.lost_description}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0B1020]/70 border border-white/10">
                    <p className="text-[#9CA3B8] font-semibold">Found Report Description</p>
                    <p className="text-[#F8FAFC] mt-1">{m.found_description}</p>
                  </div>
                </div>
                <p className="text-xs text-[#9CA3B8]">Signals: {(m.match_reasons || []).join(" · ")}</p>
                {m.gemini_analysis && (
                  <p className="text-xs text-[#B99AFF]">
                    Gemini Semantic Assessment: {m.gemini_analysis.summary}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Pending & Reviewed Ownership Claims */}
      {activeModule === "claims" && (
        <div className="space-y-3">
          {(dashboard?.pending_claims || []).length === 0 ? (
            <div className="glass-card rounded-2xl p-6 text-sm text-[#9CA3B8]">No ownership claims submitted yet.</div>
          ) : (
            dashboard.pending_claims.map((c) => (
              <div key={c.id} className="glass-card rounded-2xl p-5 border border-[#E83E8C]/30 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#FF65B4]">
                    {c.id} · Claimant: {c.claimant_name}
                  </span>
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-white/10 text-[#F8FAFC]">
                    {c.review_status}
                  </span>
                </div>
                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[#0B1020]/80 border border-white/10 space-y-1">
                    <p className="text-[#9CA3B8] font-semibold">Private Evidence on Original Lost Report</p>
                    <p className="text-[#F8FAFC]">{c.lost_report_private_evidence || "—"}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0B1020]/80 border border-white/10 space-y-1">
                    <p className="text-[#9CA3B8] font-semibold">Claimant Verification Submission</p>
                    <p className="text-[#F8FAFC]">{c.submitted_evidence?.statement}</p>
                    {(c.submitted_evidence?.files || []).length > 0 && (
                      <p className="text-[#38D996]">
                        Attached private files: {c.submitted_evidence.files.join(", ")}
                      </p>
                    )}
                  </div>
                </div>
                {c.review_status === "PENDING" && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Verification notes (optional)"
                      value={reviewNotes[c.id] || ""}
                      onChange={(e) => setReviewNotes((p) => ({ ...p, [c.id]: e.target.value }))}
                      className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-[#0B1020] border border-white/15 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          () =>
                            staffReviewClaim(c.id, {
                              decision: "APPROVE",
                              notes: reviewNotes[c.id] || "Ownership evidence verified by station staff.",
                            }),
                          `Approved claim ${c.id}. Item is now READY FOR COLLECTION.`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#38D996] text-[#07131B] text-xs font-bold"
                    >
                      <ClipboardCheck className="h-4 w-4" />
                      Approve & Mark Ready
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          () =>
                            staffReviewClaim(c.id, {
                              decision: "REJECT",
                              notes: reviewNotes[c.id] || "Insufficient ownership proof.",
                            }),
                          `Rejected claim ${c.id}.`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-500/35 text-rose-200 text-xs font-semibold"
                    >
                      Reject Claim
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Ready for Collection -> Handover */}
      {activeModule === "collection" && (
        <div className="space-y-3">
          {(dashboard?.ready_for_collection || []).length === 0 ? (
            <div className="glass-card rounded-2xl p-6 text-sm text-[#9CA3B8]">
              No items currently awaiting passenger collection.
            </div>
          ) : (
            dashboard.ready_for_collection.map((item) => (
              <div key={item.id} className="glass-card rounded-2xl p-5 border border-[#38D996]/35 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <span className="font-mono text-xs font-bold text-[#38D996]">{item.id}</span>
                  <p className="text-sm font-semibold text-[#F8FAFC]">{item.description}</p>
                  <p className="text-xs text-[#9CA3B8]">
                    {item.station_name} · Status: {item.status}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    runAction(
                      () => staffRecordHandover(item.id),
                      `Recorded final handover for ${item.id}. Status is now COLLECTED.`
                    )
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#E83E8C] text-white text-xs font-bold hover:bg-[#d62e7d]"
                >
                  <FileCheck2 className="h-4 w-4" />
                  Record Handover (Collected)
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Completed Handovers */}
      {activeModule === "handovers" && (
        <div className="space-y-3">
          {(dashboard?.completed_handovers || []).length === 0 ? (
            <div className="glass-card rounded-2xl p-6 text-sm text-[#9CA3B8]">No completed handovers yet.</div>
          ) : (
            dashboard.completed_handovers.map((h) => (
              <div key={h.id} className="glass-card rounded-2xl p-4 border border-white/10 text-xs space-y-1">
                <p className="font-mono font-bold text-[#38D996]">
                  {h.id} · Found {h.found_report_id} · {h.handover_status}
                </p>
                <p className="text-[#9CA3B8]">
                  Claimant: {h.claimant_id} · Verified by Staff: {h.verified_by} · Station: {h.handover_station_id} · Collected: {h.collected_at}
                </p>
              </div>
            ))
          )}
        </div>
      )}

      {/* Transfers */}
      {activeModule === "transfers" && (
        <div className="space-y-3">
          {(dashboard?.transferred_items || []).length === 0 ? (
            <div className="glass-card rounded-2xl p-6 text-sm text-[#9CA3B8]">No inter-station custody transfers recorded.</div>
          ) : (
            dashboard.transferred_items.map((t) => (
              <div key={t.id} className="glass-card rounded-2xl p-4 border border-white/10 text-xs space-y-1">
                <p className="font-mono font-bold text-[#B99AFF]">
                  {t.id} · {t.found_report_id}: {t.from_station_id} → {t.to_station_id}
                </p>
                <p className="text-[#9CA3B8]">
                  By {t.transferred_by} at {t.transferred_at} {t.transfer_notes ? `· ${t.transfer_notes}` : ""}
                </p>
              </div>
            ))
          )}
        </div>
      )}

      {/* Audit Logs */}
      {activeModule === "audit" && (
        <div className="glass-card rounded-2xl p-5 border border-white/10 space-y-2 max-h-[420px] overflow-y-auto">
          {(dashboard?.audit_logs || []).map((a) => (
            <div key={a.id} className="py-2 border-b border-white/5 text-xs flex flex-wrap justify-between gap-2">
              <div>
                <span className="font-mono text-[#FF65B4] font-semibold">{a.action}</span>{" "}
                <span className="text-[#F8FAFC]">({a.entity_type}: {a.entity_id})</span>
                <span className="text-[#9CA3B8]"> · Actor: {a.actor_id} [{a.actor_role}]</span>
              </div>
              <span className="text-[#9CA3B8] font-mono">{a.timestamp}</span>
            </div>
          ))}
        </div>
      )}

      {/* Admin Staff Provisioning */}
      {activeModule === "admin" && user.role === "admin" && (
        <form onSubmit={handleProvisionStaff} className="glass-card rounded-2xl p-5 border border-[#E83E8C]/25 space-y-3">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-[#FF65B4]" />
            <h4 className="font-display font-semibold text-sm text-[#F8FAFC]">
              Provision Station Staff Account
            </h4>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Staff full name"
              value={newStaff.full_name}
              onChange={(e) => setNewStaff((p) => ({ ...p, full_name: e.target.value }))}
              className="px-3 py-2 rounded-xl bg-[#0B1020] border border-white/15 text-xs text-white"
            />
            <input
              type="email"
              required
              placeholder="Staff email"
              value={newStaff.email}
              onChange={(e) => setNewStaff((p) => ({ ...p, email: e.target.value }))}
              className="px-3 py-2 rounded-xl bg-[#0B1020] border border-white/15 text-xs text-white"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="Temporary password (min 6 chars)"
              value={newStaff.password}
              onChange={(e) => setNewStaff((p) => ({ ...p, password: e.target.value }))}
              className="px-3 py-2 rounded-xl bg-[#0B1020] border border-white/15 text-xs text-white"
            />
            <select
              value={newStaff.station_id}
              onChange={(e) => setNewStaff((p) => ({ ...p, station_id: e.target.value }))}
              className="px-3 py-2 rounded-xl bg-[#0B1020] border border-white/15 text-xs text-white"
            >
              {stations.map((s) => (
                <option key={s.station_id} value={s.station_id}>
                  {s.station_name} ({s.corridor_name})
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#E83E8C] text-white text-xs font-bold hover:bg-[#d62e7d]"
          >
            Create Authorised Staff Account
          </button>
        </form>
      )}
    </div>
  );
}
