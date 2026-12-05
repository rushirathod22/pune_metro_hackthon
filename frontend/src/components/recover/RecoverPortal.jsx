import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  FileSearch,
  Lock,
  LogOut,
  PackagePlus,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import {
  demoLogin,
  fetchCurrentRecoverUser,
  fetchDemoAccounts,
  fetchMatches,
  fetchNotifications,
  fetchOperationalStations,
  getStoredToken,
  listMyReports,
  loginRecover,
  markNotificationRead,
  registerRecover,
  setStoredToken,
  submitFoundReport,
  submitLostReport,
  submitOwnershipClaim,
  trackReport,
  uploadClaimEvidence,
  uploadRecoverPhoto,
} from "../../services/recoverApi";
import StaffRecoverDashboard from "./StaffRecoverDashboard";

const CATEGORIES = [
  { value: "phone", label: "Phone" },
  { value: "wallet", label: "Wallet" },
  { value: "bag", label: "Bag" },
  { value: "keys", label: "Keys" },
  { value: "documents", label: "Documents" },
  { value: "electronics", label: "Electronics" },
  { value: "other", label: "Other" },
];

const AREAS = ["Ticket counter", "Platform", "Entrance", "Train", "Other"];

export default function RecoverPortal({ initialView = "home", onUnreadCountChange }) {
  const [screen, setScreen] = useState(initialView); // home | lost | found | track | notifications | staff
  const [stations, setStations] = useState([]);
  const [demoAccounts, setDemoAccounts] = useState([]);
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState("login"); // login | register
  const [authForm, setAuthForm] = useState({ email: "", password: "", full_name: "", notification_consent: true });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [myReports, setMyReports] = useState({ lost_reports: [], found_reports: [] });
  const [notifications, setNotifications] = useState([]);
  const [trackId, setTrackId] = useState("");
  const [trackedReport, setTrackedReport] = useState(null);
  const [matches, setMatches] = useState([]);
  const [claimForm, setClaimForm] = useState({ found_report_id: "", ownership_evidence: "", file: null });

  const [lostForm, setLostForm] = useState({
    item_category: "phone",
    description: "",
    station_id: "PM_L2_01",
    station_area: "Ticket counter",
    date: new Date().toISOString().slice(0, 10),
    time: "09:30",
    private_evidence: "",
    contact_preference: "in_app",
    photo: null,
  });

  const [foundForm, setFoundForm] = useState({
    item_category: "phone",
    description: "",
    station_id: "PM_L2_01",
    station_area: "Ticket counter",
    date: new Date().toISOString().slice(0, 10),
    time: "09:40",
    photo: null,
  });

  useEffect(() => {
    setScreen(initialView);
  }, [initialView]);

  useEffect(() => {
    fetchOperationalStations()
      .then((res) => setStations(res.stations || []))
      .catch(() => {});
    fetchDemoAccounts()
      .then((res) => setDemoAccounts(res.accounts || []))
      .catch(() => {});

    if (getStoredToken()) {
      fetchCurrentRecoverUser()
        .then((res) => setUser(res.user))
        .catch(() => setStoredToken(""));
    }
  }, []);

  const refreshUserContext = async (activeUser) => {
    if (!activeUser) return;
    try {
      const [rep, ntf] = await Promise.all([listMyReports(), fetchNotifications()]);
      setMyReports(rep);
      setNotifications(ntf.notifications || []);
      if (onUnreadCountChange) onUnreadCountChange(ntf.unread_count || 0);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (user) {
      refreshUserContext(user);
    } else if (onUnreadCountChange) {
      onUnreadCountChange(0);
    }
  }, [user?.id]);

  const handleDemoLogin = async (demoId) => {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const res = await demoLogin(demoId);
      setStoredToken(res.access_token);
      setUser(res.user);
      setNotice(`Signed in as ${res.user.full_name} (Demo Account).`);
      if (res.user.role === "staff" || res.user.role === "admin") {
        setScreen("staff");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res =
        authMode === "login"
          ? await loginRecover(authForm.email, authForm.password)
          : await registerRecover(authForm);
      setStoredToken(res.access_token);
      setUser(res.user);
      setNotice(`Welcome, ${res.user.full_name}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = () => {
    setStoredToken("");
    setUser(null);
    setMyReports({ lost_reports: [], found_reports: [] });
    setNotifications([]);
    setTrackedReport(null);
    setMatches([]);
    setScreen("home");
  };

  const handleLostSubmit = async (e) => {
    e.preventDefault();
    if (!user) return setError("Please sign in or choose a demo account first.");
    setError("");
    setNotice("");
    setBusy(true);
    try {
      let photo_reference = null;
      if (lostForm.photo) {
        const up = await uploadRecoverPhoto(lostForm.photo);
        photo_reference = up.photo_reference;
      }
      const res = await submitLostReport({
        item_category: lostForm.item_category,
        description: lostForm.description,
        station_id: lostForm.station_id,
        station_area: lostForm.station_area,
        last_seen_at: `${lostForm.date}T${lostForm.time}:00`,
        private_evidence: lostForm.private_evidence,
        contact_preference: lostForm.contact_preference,
        photo_reference,
      });
      setNotice(`Lost report ${res.report_id} submitted (${res.potential_matches_found} candidate match(es) found).`);
      setTrackId(res.report_id);
      await refreshUserContext(user);
      await handleTrack(res.report_id);
      setScreen("track");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleFoundSubmit = async (e) => {
    e.preventDefault();
    if (!user) return setError("Please sign in or choose a demo account first.");
    setError("");
    setNotice("");
    setBusy(true);
    try {
      let photo_reference = null;
      if (foundForm.photo) {
        const up = await uploadRecoverPhoto(foundForm.photo);
        photo_reference = up.photo_reference;
      }
      const res = await submitFoundReport({
        item_category: foundForm.item_category,
        description: foundForm.description,
        station_id: foundForm.station_id,
        station_area: foundForm.station_area,
        found_at: `${foundForm.date}T${foundForm.time}:00`,
        photo_reference,
      });
      setNotice(`Found report ${res.report_id} registered (${res.staff_receipt_status}). Please hand the item to station staff.`);
      setTrackId(res.report_id);
      await refreshUserContext(user);
      await handleTrack(res.report_id);
      setScreen("track");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleTrack = async (idOverride) => {
    const targetId = (idOverride || trackId).trim();
    if (!targetId) return;
    setError("");
    try {
      const rep = await trackReport(targetId);
      setTrackedReport(rep);
      if (rep.report_type === "lost") {
        const m = await fetchMatches(targetId);
        setMatches(m.matches || []);
      } else {
        setMatches([]);
      }
    } catch (err) {
      setError(err.message);
      setTrackedReport(null);
      setMatches([]);
    }
  };

  const handleClaimSubmit = async (e) => {
    e.preventDefault();
    if (!trackedReport) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const claim = await submitOwnershipClaim({
        lost_report_id: trackedReport.id,
        found_report_id: claimForm.found_report_id,
        ownership_evidence: claimForm.ownership_evidence,
      });
      if (claimForm.file) {
        await uploadClaimEvidence(claim.claim_id, claimForm.file, "Supporting photo evidence");
      }
      setNotice(`Ownership claim ${claim.claim_id} submitted for station staff verification.`);
      setClaimForm({ found_report_id: "", ownership_evidence: "", file: null });
      await handleTrack(trackedReport.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-20 space-y-8">
      {/* Top Recover Header & Account Switcher */}
      <div className="glass-card rounded-3xl p-6 border border-[#E83E8C]/25 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#E83E8C]/20 text-[#FF65B4] border border-[#E83E8C]/40">
                MetroMind Recover
              </span>
              <span className="text-xs text-[#38D996] font-medium">Connected Service</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F8FAFC] mt-1">
              Lost something? Let&apos;s help you find it.
            </h1>
            <p className="text-xs text-[#9CA3B8] mt-1">
              Every journey matters. Every belonging deserves a way back. Station custody is confirmed only by authorised staff.
            </p>
          </div>

          {user && (
            <div className="flex items-center gap-3 bg-[#0B1020]/80 border border-white/10 rounded-2xl px-4 py-2.5">
              <div>
                <p className="text-xs font-semibold text-[#F8FAFC]">
                  {user.full_name}{" "}
                  {user.is_demo && (
                    <span className="text-[10px] text-[#FFBF69] font-bold ml-1">[DEMO]</span>
                  )}
                </p>
                <p className="text-[11px] text-[#9CA3B8]">
                  Role: {user.role.toUpperCase()} {user.station_id ? `· ${user.station_id}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-[#9CA3B8] hover:text-white"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Sub-navigation */}
        <div className="flex flex-wrap gap-2 pt-1">
          {[
            { id: "home", label: "Lost & Found Home" },
            { id: "lost", label: "I Lost Something" },
            { id: "found", label: "I Found Something" },
            { id: "track", label: "Track My Report" },
            { id: "notifications", label: `Notifications (${notifications.filter((n) => !n.is_read).length})` },
            { id: "staff", label: "Staff & Admin Portal" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setScreen(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
                screen === tab.id
                  ? "bg-[#E83E8C] border-[#FF65B4] text-white shadow-md shadow-[#E83E8C]/30"
                  : "bg-white/5 border-white/10 text-[#9CA3B8] hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Authentication / Demo Switcher when not signed in */}
      {!user && (
        <div className="grid lg:grid-cols-2 gap-6">
          <form onSubmit={handleAuthSubmit} className="glass-card rounded-3xl p-6 border border-white/10 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#F8FAFC]">
                {authMode === "login" ? "Commuter / Staff Sign In" : "Create Passenger Account"}
              </h3>
              <button
                type="button"
                onClick={() => setAuthMode(authMode === "login" ? "register" : "login")}
                className="text-xs text-[#FF65B4] hover:underline"
              >
                {authMode === "login" ? "Need an account? Register" : "Already registered? Sign in"}
              </button>
            </div>
            {authMode === "register" && (
              <input
                type="text"
                required
                placeholder="Full name"
                value={authForm.full_name}
                onChange={(e) => setAuthForm((p) => ({ ...p, full_name: e.target.value }))}
                className="w-full px-4 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-sm text-white"
              />
            )}
            <input
              type="email"
              required
              placeholder="Email address"
              value={authForm.email}
              onChange={(e) => setAuthForm((p) => ({ ...p, email: e.target.value }))}
              className="w-full px-4 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-sm text-white"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="Password"
              value={authForm.password}
              onChange={(e) => setAuthForm((p) => ({ ...p, password: e.target.value }))}
              className="w-full px-4 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-sm text-white"
            />
            {authMode === "register" && (
              <label className="flex items-center gap-2 text-xs text-[#9CA3B8]">
                <input
                  type="checkbox"
                  checked={authForm.notification_consent}
                  onChange={(e) => setAuthForm((p) => ({ ...p, notification_consent: e.target.checked }))}
                />
                I consent to receive private match & recovery notifications.
              </label>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-[#E83E8C] text-white text-sm font-bold hover:bg-[#d62e7d]"
            >
              {authMode === "login" ? "Sign In" : "Register Passenger"}
            </button>
          </form>

          <div className="glass-card rounded-3xl p-6 border border-[#FFBF69]/25 space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#FFBF69]" />
              <h3 className="font-display text-lg font-bold text-[#F8FAFC]">
                Interactive Demo Accounts (Clearly Labeled)
              </h3>
            </div>
            <p className="text-xs text-[#9CA3B8]">
              Use these separate demo accounts to test the full Lost Phone Recovery workflow across Passenger A, Passenger B, and Vanaz Station Staff.
            </p>
            <div className="space-y-2">
              {demoAccounts.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  disabled={busy}
                  onClick={() => handleDemoLogin(acc.id)}
                  className="w-full text-left px-4 py-2.5 rounded-xl bg-[#0B1020]/80 hover:bg-[#E83E8C]/15 border border-white/10 hover:border-[#E83E8C]/40 flex items-center justify-between transition"
                >
                  <div>
                    <p className="text-xs font-semibold text-[#F8FAFC]">{acc.full_name}</p>
                    <p className="text-[11px] text-[#9CA3B8]">
                      {acc.role.toUpperCase()} {acc.station_id ? `· ${acc.station_id}` : ""}
                    </p>
                  </div>
                  <span className="text-[11px] font-bold text-[#FF65B4]">Use Demo →</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-2xl p-3.5 bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-2xl p-3.5 bg-[#38D996]/15 border border-[#38D996]/35 text-xs text-[#38D996] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice}
        </div>
      )}

      {/* SCREEN 1: Lost & Found Home */}
      {screen === "home" && (
        <div className="space-y-6">
          <div className="grid md:grid-cols-3 gap-5">
            <button
              type="button"
              onClick={() => setScreen("lost")}
              className="glass-card rounded-3xl p-6 text-left border border-[#E83E8C]/30 hover:border-[#FF65B4] transition space-y-3"
            >
              <div className="h-11 w-11 rounded-2xl bg-[#E83E8C]/20 flex items-center justify-center text-[#FF65B4]">
                <Search className="h-5 w-5" />
              </div>
              <h3 className="font-display text-lg font-bold text-[#F8FAFC]">I Lost Something</h3>
              <p className="text-xs text-[#9CA3B8]">
                Submit a lost-item report in under 2 minutes with private ownership verification evidence.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setScreen("found")}
              className="glass-card rounded-3xl p-6 text-left border border-[#38D996]/30 hover:border-[#38D996] transition space-y-3"
            >
              <div className="h-11 w-11 rounded-2xl bg-[#38D996]/20 flex items-center justify-center text-[#38D996]">
                <PackagePlus className="h-5 w-5" />
              </div>
              <h3 className="font-display text-lg font-bold text-[#F8FAFC]">I Found Something</h3>
              <p className="text-xs text-[#9CA3B8]">
                Log a found item and hand it over to authorised station staff for secure custody.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setScreen("track")}
              className="glass-card rounded-3xl p-6 text-left border border-[#B99AFF]/30 hover:border-[#B99AFF] transition space-y-3"
            >
              <div className="h-11 w-11 rounded-2xl bg-[#B99AFF]/20 flex items-center justify-center text-[#B99AFF]">
                <FileSearch className="h-5 w-5" />
              </div>
              <h3 className="font-display text-lg font-bold text-[#F8FAFC]">Track my report</h3>
              <p className="text-xs text-[#9CA3B8]">
                Check AI candidate matches, submit ownership proof, and track collection status.
              </p>
            </button>
          </div>

          <div className="rounded-2xl p-4 bg-white/5 border border-white/10 text-xs text-[#9CA3B8] flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#FF65B4] shrink-0" />
            <span>
              Illustrative product design. Station integration must be activated by authorised operators. A found-item report alone is not proof that the station physically possesses the item.
            </span>
          </div>
        </div>
      )}

      {/* SCREEN 2: Report a Lost Item */}
      {screen === "lost" && (
        <form onSubmit={handleLostSubmit} className="glass-card rounded-3xl p-6 sm:p-8 border border-[#E83E8C]/30 space-y-4">
          <h2 className="font-display text-xl font-bold text-[#F8FAFC]">Report a Lost Item</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#9CA3B8] mb-1">Item category</label>
              <select
                value={lostForm.item_category}
                onChange={(e) => setLostForm((p) => ({ ...p, item_category: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-sm text-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#9CA3B8] mb-1">Last seen station</label>
              <select
                value={lostForm.station_id}
                onChange={(e) => setLostForm((p) => ({ ...p, station_id: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-sm text-white"
              >
                {stations.map((s) => (
                  <option key={s.station_id} value={s.station_id}>
                    {s.station_name} ({s.corridor_name})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#9CA3B8] mb-1">Last seen location</label>
              <select
                value={lostForm.station_area}
                onChange={(e) => setLostForm((p) => ({ ...p, station_area: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-sm text-white"
              >
                {AREAS.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-[#9CA3B8] mb-1">Approximate date</label>
                <input
                  type="date"
                  required
                  value={lostForm.date}
                  onChange={(e) => setLostForm((p) => ({ ...p, date: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9CA3B8] mb-1">Approximate time</label>
                <input
                  type="time"
                  required
                  value={lostForm.time}
                  onChange={(e) => setLostForm((p) => ({ ...p, time: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-sm text-white"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#9CA3B8] mb-1">Item description</label>
            <textarea
              required
              rows={2}
              placeholder="e.g. Black smartphone with matte cover"
              value={lostForm.description}
              onChange={(e) => setLostForm((p) => ({ ...p, description: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-sm text-white"
            />
          </div>

          <div className="p-4 rounded-2xl bg-[#0B1020]/90 border border-[#E83E8C]/30 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#FF65B4]">
              <Lock className="h-3.5 w-3.5" />
              Private Ownership Evidence (Encrypted & Never Public)
            </div>
            <textarea
              required
              rows={2}
              placeholder="Unique case sticker, lockscreen wallpaper, wallet card name, or device proof"
              value={lostForm.private_evidence}
              onChange={(e) => setLostForm((p) => ({ ...p, private_evidence: e.target.value }))}
              className="w-full px-3.5 py-2 rounded-xl bg-[#070B16] border border-white/10 text-sm text-white"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4 items-center">
            <div>
              <label className="block text-xs text-[#9CA3B8] mb-1">Contact preference</label>
              <select
                value={lostForm.contact_preference}
                onChange={(e) => setLostForm((p) => ({ ...p, contact_preference: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-sm text-white"
              >
                <option value="in_app">In-app notification</option>
                <option value="email">Email</option>
                <option value="sms">Supported SMS</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#9CA3B8] mb-1">Item photograph (optional)</label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setLostForm((p) => ({ ...p, photo: e.target.files?.[0] || null }))}
                className="text-xs text-[#9CA3B8]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="px-6 py-3 rounded-xl bg-[#E83E8C] text-white text-sm font-bold hover:bg-[#d62e7d]"
          >
            Submit Lost Report
          </button>
        </form>
      )}

      {/* SCREEN 3: Report a Found Item */}
      {screen === "found" && (
        <form onSubmit={handleFoundSubmit} className="glass-card rounded-3xl p-6 sm:p-8 border border-[#38D996]/30 space-y-4">
          <h2 className="font-display text-xl font-bold text-[#F8FAFC]">Report a Found Item</h2>
          <div className="rounded-xl p-3 bg-[#FFBF69]/15 border border-[#FFBF69]/35 text-xs text-[#FFBF69]">
            Important: Please hand found items directly to authorised station staff. The report remains Awaiting Staff Confirmation until custody is physically verified.
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#9CA3B8] mb-1">Item category</label>
              <select
                value={foundForm.item_category}
                onChange={(e) => setFoundForm((p) => ({ ...p, item_category: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-sm text-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#9CA3B8] mb-1">Station</label>
              <select
                value={foundForm.station_id}
                onChange={(e) => setFoundForm((p) => ({ ...p, station_id: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-sm text-white"
              >
                {stations.map((s) => (
                  <option key={s.station_id} value={s.station_id}>
                    {s.station_name} ({s.corridor_name})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#9CA3B8] mb-1">Approximate location</label>
              <select
                value={foundForm.station_area}
                onChange={(e) => setFoundForm((p) => ({ ...p, station_area: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-sm text-white"
              >
                {AREAS.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-[#9CA3B8] mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={foundForm.date}
                  onChange={(e) => setFoundForm((p) => ({ ...p, date: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9CA3B8] mb-1">Approximate time</label>
                <input
                  type="time"
                  required
                  value={foundForm.time}
                  onChange={(e) => setFoundForm((p) => ({ ...p, time: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-sm text-white"
                />
              </div>
            </div>
          </div>
          <div>
            <label className="block text-xs text-[#9CA3B8] mb-1">Description (generic attributes only)</label>
            <textarea
              required
              rows={2}
              placeholder="e.g. Electronic item / black smartphone found near ticket counter"
              value={foundForm.description}
              onChange={(e) => setFoundForm((p) => ({ ...p, description: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-[#9CA3B8] mb-1">Optional photograph (stored privately for staff)</label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setFoundForm((p) => ({ ...p, photo: e.target.files?.[0] || null }))}
              className="text-xs text-[#9CA3B8]"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="px-6 py-3 rounded-xl bg-[#38D996] text-[#07131B] text-sm font-bold hover:opacity-90"
          >
            Submit Found Report
          </button>
        </form>
      )}

      {/* SCREEN 4: Track Report & AI Matches & Claim */}
      {screen === "track" && (
        <div className="space-y-6">
          <div className="glass-card rounded-3xl p-6 border border-white/10 space-y-4">
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                placeholder="Enter Report ID (e.g. LF-VAN-1A2B)"
                value={trackId}
                onChange={(e) => setTrackId(e.target.value)}
                className="flex-1 min-w-[220px] px-4 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-sm text-white"
              />
              <button
                type="button"
                onClick={() => handleTrack()}
                className="px-5 py-2.5 rounded-xl bg-[#E83E8C] text-white text-sm font-bold"
              >
                Track Report
              </button>
            </div>

            {/* Quick pick from user's reports */}
            {(myReports.lost_reports.length > 0 || myReports.found_reports.length > 0) && (
              <div className="flex flex-wrap gap-2">
                {myReports.lost_reports.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setTrackId(r.id);
                      handleTrack(r.id);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#E83E8C]/15 border border-[#E83E8C]/35 text-xs text-[#FF65B4] font-mono"
                  >
                    {r.id} ({r.status})
                  </button>
                ))}
                {myReports.found_reports.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setTrackId(r.id);
                      handleTrack(r.id);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#38D996]/15 border border-[#38D996]/35 text-xs text-[#38D996] font-mono"
                  >
                    {r.id} ({r.status})
                  </button>
                ))}
              </div>
            )}
          </div>

          {trackedReport && (
            <div className="glass-card rounded-3xl p-6 border border-[#B99AFF]/30 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-lg font-bold text-[#F8FAFC]">
                  {trackedReport.id} · {trackedReport.item_category.toUpperCase()}
                </h3>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#B99AFF]/20 text-[#B99AFF]">
                  {trackedReport.status}
                </span>
              </div>
              <p className="text-sm text-[#F8FAFC]">{trackedReport.description}</p>
              <p className="text-xs text-[#9CA3B8]">
                Station: {trackedReport.station_name} · Area: {trackedReport.station_area}
              </p>

              {matches.length > 0 && (
                <div className="space-y-3 pt-2">
                  <h4 className="text-sm font-bold text-[#FF65B4]">AI Potential Matches (Ownership Verification Required)</h4>
                  {matches.map((m) => (
                    <div key={m.match_id} className="p-4 rounded-2xl bg-[#0B1020]/85 border border-[#E83E8C]/30 space-y-2">
                      <div className="flex flex-wrap justify-between gap-2 text-xs">
                        <span className="font-mono font-bold text-[#F8FAFC]">
                          {m.station_name} · {m.station_area} ({m.item_category})
                        </span>
                        <span className="text-[#38D996] font-bold">
                          Match Score: {Math.round(m.match_score * 100)}% · {m.staff_receipt_status}
                        </span>
                      </div>
                      <p className="text-xs text-[#9CA3B8]">
                        Signals: {m.match_reasons.join(" · ")}. Found item private details are withheld until station staff verify ownership.
                      </p>
                      {!m.ownership_verified && m.staff_receipt_status === "CONFIRMED_CUSTODY" && (
                        <button
                          type="button"
                          onClick={() => setClaimForm((p) => ({ ...p, found_report_id: m.found_report_id }))}
                          className="px-4 py-2 rounded-xl bg-[#E83E8C] text-white text-xs font-bold"
                        >
                          Verify Ownership & Claim
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {claimForm.found_report_id && (
                <form onSubmit={handleClaimSubmit} className="p-4 rounded-2xl bg-[#070B16] border border-[#FF65B4]/40 space-y-3">
                  <h4 className="text-sm font-bold text-[#F8FAFC]">
                    Submit Private Ownership Evidence (Match: {claimForm.found_report_id})
                  </h4>
                  <textarea
                    required
                    rows={2}
                    placeholder="Provide unique identifying details (case color/sticker, IMEI last 4 digits, contents, etc.)"
                    value={claimForm.ownership_evidence}
                    onChange={(e) => setClaimForm((p) => ({ ...p, ownership_evidence: e.target.value }))}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#0B1020] border border-white/15 text-sm text-white"
                  />
                  <label className="inline-flex items-center gap-2 text-xs text-[#B99AFF] cursor-pointer">
                    <Upload className="h-4 w-4" />
                    <span>{claimForm.file ? claimForm.file.name : "Attach supporting proof photo (optional)"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => setClaimForm((p) => ({ ...p, file: e.target.files?.[0] || null }))}
                      className="hidden"
                    />
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-2 rounded-xl bg-[#38D996] text-[#07131B] text-xs font-bold"
                    >
                      Submit Claim for Staff Review
                    </button>
                    <button
                      type="button"
                      onClick={() => setClaimForm({ found_report_id: "", ownership_evidence: "", file: null })}
                      className="px-4 py-2 rounded-xl bg-white/5 text-xs text-[#9CA3B8]"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      )}

      {/* Notifications */}
      {screen === "notifications" && (
        <div className="space-y-3">
          {notifications.length === 0 ? (
            <div className="glass-card rounded-2xl p-6 text-sm text-[#9CA3B8]">
              No private notifications yet.
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`glass-card rounded-2xl p-5 border ${
                  n.is_read ? "border-white/10" : "border-[#E83E8C]/45"
                } flex flex-wrap items-center justify-between gap-4`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Bell className="h-4 w-4 text-[#FF65B4]" />
                    <span className="text-sm font-bold text-[#F8FAFC]">{n.title}</span>
                    <span className="font-mono text-[11px] text-[#B99AFF]">{n.report_id}</span>
                  </div>
                  <p className="text-xs text-[#9CA3B8]">{n.message}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTrackId(n.report_id);
                      handleTrack(n.report_id);
                      setScreen("track");
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#E83E8C] text-white text-xs font-bold"
                  >
                    View Recovery Details
                  </button>
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={async () => {
                        await markNotificationRead(n.id);
                        refreshUserContext(user);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white/5 text-xs text-[#9CA3B8]"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Separate Staff & Admin Portal */}
      {screen === "staff" && <StaffRecoverDashboard user={user} stations={stations} />}
    </section>
  );
}
