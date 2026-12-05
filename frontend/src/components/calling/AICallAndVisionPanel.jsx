import { useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  MapPin,
  MessageSquare,
  PhoneCall,
  PhoneOff,
  Radio,
  ShieldAlert,
  Sparkles,
  Volume2,
} from "lucide-react";
import { analyzeAgentFrame, triggerTwilioCall } from "../../services/api";

export default function AICallAndVisionPanel() {
  const [sessionToken] = useState(() => `sathi-${Math.random().toString(36).slice(2, 10)}`);
  const [userName, setUserName] = useState("Aarav (Pune Commuter)");
  const [contactName, setContactName] = useState("Emergency Contact");
  const [contactPhone, setContactPhone] = useState("+919545696585");
  const [latitude, setLatitude] = useState(18.5089);
  const [longitude, setLongitude] = useState(73.8075);
  const [address, setAddress] = useState("Vanaz Metro Station, Kothrud, Pune");
  const [customScript, setCustomScript] = useState("");
  const [cameraContext, setCameraContext] = useState("");

  const [calling, setCalling] = useState(false);
  const [twilioLoading, setTwilioLoading] = useState(false);
  const [dispatchResult, setDispatchResult] = useState(null);
  const [error, setError] = useState("");
  const [visionLoading, setVisionLoading] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);

  const videoRef = useRef(null);
  const streamRef = useRef(null);

  useEffect(() => {
    return () => {
      if (window.speechSynthesis) window.speechSynthesis.cancel();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const buildSpokenScript = () => {
    if (customScript.trim()) return customScript.trim();
    let base = `Hello ${contactName}. This is Sathi AI calling on behalf of ${userName}. ${userName} may be in danger and triggered an emergency alert. Their latest verified location is near ${address} (latitude ${Number(latitude).toFixed(4)}, longitude ${Number(longitude).toFixed(4)}). Please check your MetroMind dashboard immediately.`;
    if (cameraContext.trim()) {
      base += ` Visual context from their camera: ${cameraContext.trim()}`;
    }
    return base;
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported in this browser.");
      return;
    }
    setError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(Number(pos.coords.latitude.toFixed(5)));
        setLongitude(Number(pos.coords.longitude.toFixed(5)));
        setAddress(`Live GPS (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`);
      },
      () => setError("Could not read live GPS. Using Vanaz Metro Station coordinates.")
    );
  };

  const handleBrowserVoice = () => {
    if (!window.speechSynthesis) {
      setError("Web Speech API is not supported in this browser.");
      return;
    }
    if (calling) {
      window.speechSynthesis.cancel();
      setCalling(false);
      return;
    }
    setError("");
    const utter = new SpeechSynthesisUtterance(buildSpokenScript());
    utter.lang = "en-IN";
    utter.rate = 0.96;
    utter.onstart = () => setCalling(true);
    utter.onend = () => setCalling(false);
    utter.onerror = () => setCalling(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
  };

  const handleTwilioDispatch = async () => {
    setError("");
    setTwilioLoading(true);
    try {
      const res = await triggerTwilioCall(sessionToken, {
        to_phone: contactPhone,
        spoken_message: customScript.trim() || undefined,
        user_name: userName,
        contact_name: contactName,
        latitude: Number(latitude),
        longitude: Number(longitude),
        address,
        camera_context: cameraContext.trim() || undefined,
      });
      setDispatchResult(res);
    } catch (err) {
      setError(err.message || "Failed to dispatch Twilio call.");
    } finally {
      setTwilioLoading(false);
    }
  };

  const handleToggleCamera = async () => {
    if (cameraOpen) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setCameraOpen(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 50);
    } catch {
      setError("Camera access unavailable. You can still upload a frame below.");
    }
  };

  const handleAnalyzeWebcamFrame = async () => {
    if (!videoRef.current) return;
    const canvas = document.createElement("canvas");
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
    await analyzeBase64(dataUrl);
  };

  const handleFileFrame = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") analyzeBase64(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const analyzeBase64 = async (dataUrl) => {
    setVisionLoading(true);
    setError("");
    try {
      const res = await analyzeAgentFrame(dataUrl);
      if (res?.observation) setCameraContext(res.observation);
    } catch (err) {
      setError(err.message || "Vision analysis failed.");
    } finally {
      setVisionLoading(false);
    }
  };

  const isWaveActive = calling || twilioLoading;

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-20 space-y-6">
      {/* Cosmic Calling Screen Card */}
      <div
        className="p-6 sm:p-10 text-center space-y-6 border border-[#A855F7]/35 shadow-2xl shadow-[#231955]/60"
        style={{
          background: "radial-gradient(circle at 50% 25%, #231955 0%, #0d0f28 70%, #090b1d 100%)",
          borderRadius: "24px",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#A855F7]/20 border border-[#A855F7]/40 text-[#E9D5FF] font-semibold">
            <Radio className="h-3.5 w-3.5 text-[#38BDF8]" />
            Calling {contactName} ({contactPhone})
          </span>
          <span className="font-mono text-[11px] text-[#9CA3B8]">Session: {sessionToken}</span>
        </div>

        {/* Centered 148x148 Circular Avatar + Flanking Neon Waveforms */}
        <div className="flex items-center justify-center gap-4 sm:gap-7 py-2">
          <div className="flex items-center gap-1.5">
            {[0, 1, 2, 3].map((i) => (
              <span key={`l-${i}`} className={`sathi-wave-bar ${isWaveActive ? "active" : ""}`} />
            ))}
          </div>

          <div className="p-1.5 rounded-full bg-gradient-to-tr from-[#A855F7] via-[#E83E8C] to-[#38BDF8] shadow-xl shadow-[#A855F7]/40">
            <div className="w-[148px] h-[148px] rounded-full bg-[#090b1d] flex flex-col items-center justify-center overflow-hidden border-2 border-[#090b1d]">
              <Sparkles className="h-10 w-10 text-[#38BDF8] mb-1" />
              <span className="font-display text-sm font-bold text-white tracking-wide">SATHI AI</span>
              <span className="text-[10px] text-[#E9D5FF]/80 uppercase tracking-widest">
                {twilioLoading ? "Dispatching..." : calling ? "Speaking" : "Ready"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {[0, 1, 2, 3].map((i) => (
              <span key={`r-${i}`} className={`sathi-wave-bar ${isWaveActive ? "active" : ""}`} />
            ))}
          </div>
        </div>

        <div className="inline-block px-5 py-2 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs sm:text-sm text-[#F8FAFC]">
          &ldquo;I&apos;m Sathi. Your AI Safety Companion — speaking live location on your behalf.&rdquo;
        </div>

        {/* Primary Action Controls */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            disabled={twilioLoading}
            onClick={handleTwilioDispatch}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#38D996] hover:bg-[#2ec486] text-[#07131B] text-sm font-bold shadow-lg shadow-[#38D996]/30 transition disabled:opacity-60"
          >
            <PhoneCall className="h-4 w-4" />
            {twilioLoading ? "Dispatching Call + SMS + WhatsApp..." : "Call + Auto Location"}
          </button>

          <button
            type="button"
            onClick={handleBrowserVoice}
            className={`inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-bold transition shadow-lg ${
              calling
                ? "bg-rose-500 hover:bg-rose-600 text-white shadow-rose-500/30"
                : "bg-[#A855F7] hover:bg-[#9333EA] text-white shadow-[#A855F7]/30"
            }`}
          >
            {calling ? <PhoneOff className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            {calling ? "End Voice" : "Speak AI Script"}
          </button>
        </div>

        {/* Honest Multi-Channel Status Feedback Box */}
        {dispatchResult && (
          <div className="text-left rounded-2xl p-4 bg-[#070B16]/85 border border-white/15 space-y-2 text-xs">
            <div className="flex items-start gap-2">
              {dispatchResult.success ? (
                <CheckCircle2 className="h-4 w-4 text-[#38D996] shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="h-4 w-4 text-[#FFBF69] shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-semibold text-[#F8FAFC]">
                  {dispatchResult.success
                    ? `Twilio Call Dispatched! (SID: ${dispatchResult.call_sid})`
                    : `Twilio Status (${dispatchResult.mode}): ${dispatchResult.error || "Failed"}`}
                </p>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-2 pt-1">
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <p className="font-semibold text-[#F8FAFC] flex items-center gap-1.5">
                  <MessageSquare className="h-3.5 w-3.5 text-[#38BDF8]" />
                  Auto SMS Live Location
                </p>
                <p className="text-[#9CA3B8] mt-0.5">
                  {dispatchResult.sms?.success
                    ? `Sent (SID: ${dispatchResult.sms.sid})`
                    : `Failed (${dispatchResult.sms?.error || "Unavailable"})`}
                </p>
              </div>

              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                <p className="font-semibold text-[#F8FAFC] flex items-center gap-1.5">
                  <MessageSquare className="h-3.5 w-3.5 text-[#38D996]" />
                  Auto WhatsApp Live Location
                </p>
                <p className="text-[#9CA3B8] mt-0.5">
                  {dispatchResult.whatsapp?.success
                    ? `Sent (SID: ${dispatchResult.whatsapp.sid})`
                    : `Failed (${dispatchResult.whatsapp?.error || "Unavailable"})`}
                </p>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-2xl p-3 bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200">
            {error}
          </div>
        )}
      </div>

      {/* Contact, Location & Optional Camera Vision Context */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="glass-card rounded-3xl p-6 border border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#F8FAFC]">
              Recipient & Live Location Details
            </h3>
            <button
              type="button"
              onClick={handleLocateMe}
              className="inline-flex items-center gap-1 text-xs text-[#38BDF8] hover:underline"
            >
              <MapPin className="h-3.5 w-3.5" />
              Use Live GPS
            </button>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Your name"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-xs text-white"
            />
            <input
              type="text"
              placeholder="Contact name"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-xs text-white"
            />
            <input
              type="text"
              placeholder="Recipient phone (+91...)"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-xs text-white font-mono"
            />
            <input
              type="text"
              placeholder="Location / Station"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-xs text-white"
            />
          </div>
          <textarea
            rows={2}
            placeholder="Optional custom spoken script override (leave blank for automatic location-aware script)"
            value={customScript}
            onChange={(e) => setCustomScript(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1020] border border-white/15 text-xs text-white"
          />
        </div>

        <div className="glass-card rounded-3xl p-6 border border-[#A855F7]/25 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#F8FAFC] flex items-center gap-2">
              <Camera className="h-4 w-4 text-[#A855F7]" />
              Camera Vision Context (Gemini)
            </h3>
            <button
              type="button"
              onClick={handleToggleCamera}
              className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs text-[#E9D5FF]"
            >
              {cameraOpen ? "Stop Camera" : "Open Camera"}
            </button>
          </div>
          {cameraOpen && (
            <div className="space-y-2">
              <video ref={videoRef} autoPlay playsInline className="w-full h-40 object-cover rounded-xl bg-black" />
              <button
                type="button"
                disabled={visionLoading}
                onClick={handleAnalyzeWebcamFrame}
                className="px-4 py-2 rounded-xl bg-[#A855F7] text-white text-xs font-bold"
              >
                {visionLoading ? "Analyzing Frame..." : "Analyze Live Frame into Call Script"}
              </button>
            </div>
          )}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileFrame}
            className="text-xs text-[#9CA3B8]"
          />
          {cameraContext && (
            <div className="p-3 rounded-xl bg-[#0B1020]/80 border border-[#A855F7]/30 text-xs text-[#E9D5FF]">
              <strong>Appended to Call Script:</strong> {cameraContext}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
