import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useMotionValue, useSpring } from "framer-motion";
import { ArrowLeft, RefreshCw, ShieldAlert, WifiOff } from "lucide-react";
import { useLang } from "../lib/i18n";
import { EDITORIAL_EASE } from "./MotionPrimitives";

export function inferStatusCode(error) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return 503;
  }
  if (!error) return 500;

  const numeric =
    Number(error?.status) ||
    Number(error?.statusCode) ||
    Number(error?.response?.status) ||
    0;
  if ([403, 404, 500, 503].includes(numeric)) return numeric;

  const msg = String(error?.message || error || "").toLowerCase();
  if (
    msg.includes("403") ||
    msg.includes("forbidden") ||
    msg.includes("permission-denied") ||
    msg.includes("permission denied") ||
    msg.includes("unauthorized") ||
    msg.includes("access restricted")
  ) {
    return 403;
  }
  if (
    msg.includes("404") ||
    msg.includes("not found") ||
    msg.includes("no route")
  ) {
    return 404;
  }
  if (
    msg.includes("503") ||
    msg.includes("offline") ||
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("network error") ||
    msg.includes("service unavailable")
  ) {
    return 503;
  }
  return 500;
}

const STATUS_COPY = {
  404: {
    kickerEn: "404 · Page Not Found",
    kickerTa: "404 · பக்கம் கிடைக்கவில்லை",
    titleEn: "This courtyard path does not exist.",
    titleTa: "இந்தப் பாதை இங்கே இல்லை.",
    descEn:
      "The link may have moved or been typed incorrectly. Step back to the campus tour or explore our daily care programs.",
    descTa:
      "நீங்கள் தேடும் பக்கம் மாற்றப்பட்டிருக்கலாம் அல்லது முகவரி தவறாக இருக்கலாம். முகப்புப் பக்கத்திற்குத் திரும்பி எங்கள் பணிகளைப் பாருங்கள்.",
    primaryEn: "Return to campus tour",
    primaryTa: "முகப்பிற்குச் செல்ல",
    secondaryEn: "Explore our work",
    secondaryTa: "எங்கள் பணிகள்",
    secondaryTo: "/programs",
  },
  403: {
    kickerEn: "403 · Access Restricted",
    kickerTa: "403 · அனுமதி இல்லை",
    titleEn: "Staff permission required.",
    titleTa: "நிர்வாக அனுமதி தேவை.",
    descEn:
      "This area is reserved for authorized Eethal Trust staff managing vouchers, sponsors, and gallery updates. You can still view your own receipts on the Donate page.",
    descTa:
      "இந்தப் பகுதி ஈதல் அறக்கட்டளையின் அங்கீகரிக்கப்பட்ட நிர்வாகிகளுக்கானது. உங்கள் நன்கொடை ரசீதுகளை நன்கொடைப் பக்கத்தில் பார்க்கலாம்.",
    primaryEn: "Go to Donate & Receipts",
    primaryTa: "நன்கொடைப் பக்கம்",
    primaryTo: "/donate",
    secondaryEn: "Return to campus tour",
    secondaryTa: "முகப்பிற்குச் செல்ல",
    secondaryTo: "/",
  },
  500: {
    kickerEn: "500 · Application Error",
    kickerTa: "500 · தொழில்நுட்பச் சிக்கல்",
    titleEn: "Unable to load this view.",
    titleTa: "இந்தப் பக்கத்தைத் திறக்க முடியவில்லை.",
    descEn:
      "Something unexpected interrupted this screen. Reloading usually restores everything right away—your saved receipts and records remain safe.",
    descTa:
      "எதிர்பாராத சிக்கல் ஏற்பட்டுள்ளது. பக்கத்தை மீண்டும் ஏற்றினால் சரியாகிவிடும்—உங்கள் ரசீதுகளும் பதிவுகளும் பாதுகாப்பாக உள்ளன.",
    primaryEn: "Reload page",
    primaryTa: "மீண்டும் ஏற்றுக",
    secondaryEn: "Return to campus tour",
    secondaryTa: "முகப்பிற்குச் செல்ல",
    secondaryTo: "/",
  },
  503: {
    kickerEn: "503 · Service Unavailable",
    kickerTa: "503 · இணைப்புத் தடை",
    titleEn: "Connection paused or offline.",
    titleTa: "இணைய இணைப்பு தற்காலிகமாக இல்லை.",
    descEn:
      "We could not reach the server right now. Check your internet connection and tap retry—cached pages remain readable offline.",
    descTa:
      "தற்போது சேவையகத்தைத் தொடர்புகொள்ள முடியவில்லை. இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.",
    primaryEn: "Retry connection",
    primaryTa: "மீண்டும் முயற்சி",
    secondaryEn: "Return to campus tour",
    secondaryTa: "முகப்பிற்குச் செல்ல",
    secondaryTo: "/",
  },
};

function MagneticDigit({ digit, index, enabled }) {
  const ref = useRef(null);
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { stiffness: 260, damping: 18, mass: 0.45 });
  const y = useSpring(rawY, { stiffness: 260, damping: 18, mass: 0.45 });

  const handleMove = (e) => {
    if (!enabled || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const pull = 0.28;
    rawX.set(Math.max(-28, Math.min(28, dx * pull)));
    rawY.set(Math.max(-22, Math.min(22, dy * pull)));
  };

  const handleLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  return (
    <motion.span
      ref={ref}
      className="status-magnetic-digit font-display tabular"
      style={{ x, y }}
      initial={{ opacity: 0, y: enabled ? 28 : 0 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.56, delay: index * 0.08, ease: EDITORIAL_EASE }}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
    >
      {digit}
    </motion.span>
  );
}

export function StatusErrorPage({
  code = 404,
  errorMessage,
  signedInEmail,
  onRetry,
  onSignOut,
  standalone = false,
}) {
  const { lang } = useLang();
  const isTa = lang === "ta";
  const resolvedCode = [403, 404, 500, 503].includes(Number(code)) ? Number(code) : 500;
  const copy = STATUS_COPY[resolvedCode];
  const digits = String(resolvedCode).split("");

  const [magneticEnabled, setMagneticEnabled] = useState(false);
  const [backOnline, setBackOnline] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const fine = window.matchMedia?.("(pointer: fine)").matches;
    setMagneticEnabled(!reduced && Boolean(fine));
  }, []);

  useEffect(() => {
    if (resolvedCode !== 503) return;
    const onOnline = () => setBackOnline(true);
    const onOffline = () => setBackOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [resolvedCode]);

  const handlePrimaryAction = () => {
    if (onRetry) {
      onRetry();
      return;
    }
    window.location.reload();
  };

  return (
    <main
      id="main"
      className={standalone ? "status-error-shell is-standalone" : "page-shell status-error-shell"}
      tabIndex={-1}
    >
      <section className="container">
        <div className="status-error-card">
          {/* Subtle archival background contours */}
          <svg
            aria-hidden="true"
            viewBox="0 0 600 320"
            className="status-error-contours"
            preserveAspectRatio="xMidYMid slice"
          >
            {[90, 140, 190, 240, 290, 340].map((r, idx) => (
              <circle
                key={r}
                cx="540"
                cy="40"
                r={r}
                fill="none"
                stroke="currentColor"
                strokeOpacity={Math.max(0.03, 0.1 - idx * 0.012)}
                strokeWidth="1"
              />
            ))}
          </svg>

          <div className="status-error-inner">
            <div className="status-error-kicker kicker kicker-accent">
              {resolvedCode === 403 && <ShieldAlert size={14} aria-hidden="true" />}
              {resolvedCode === 503 && <WifiOff size={14} aria-hidden="true" />}
              <span>{isTa ? copy.kickerTa : copy.kickerEn}</span>
            </div>

            <h1 className="status-magnetic-row" aria-label={`HTTP ${resolvedCode}`}>
              {digits.map((digit, idx) => (
                <MagneticDigit
                  key={`${resolvedCode}-${idx}`}
                  digit={digit}
                  index={idx}
                  enabled={magneticEnabled}
                />
              ))}
            </h1>

            <h2 className="h-section status-error-title">
              {isTa ? copy.titleTa : copy.titleEn}
            </h2>

            <p className="prose-body status-error-desc">
              {isTa ? copy.descTa : copy.descEn}
              {resolvedCode === 403 && signedInEmail && (
                <>
                  {" "}
                  <strong style={{ color: "var(--deep)" }}>({signedInEmail})</strong>
                </>
              )}
            </p>

            {resolvedCode === 503 && backOnline && (
              <p className="status-online-note">
                {isTa
                  ? "இணைய இணைப்பு திரும்பியுள்ளது — மீண்டும் முயற்சிக்கலாம்."
                  : "You appear to be back online — tap retry to continue."}
              </p>
            )}

            {errorMessage && resolvedCode === 500 && (
              <p className="status-error-detail">{errorMessage}</p>
            )}

            <div className="status-error-actions">
              {resolvedCode === 404 ? (
                standalone ? (
                  <a href="/" className="btn btn-primary">
                    <ArrowLeft size={15} aria-hidden="true" />
                    {isTa ? copy.primaryTa : copy.primaryEn}
                  </a>
                ) : (
                  <Link to="/" className="btn btn-primary">
                    <ArrowLeft size={15} aria-hidden="true" />
                    {isTa ? copy.primaryTa : copy.primaryEn}
                  </Link>
                )
              ) : resolvedCode === 403 ? (
                standalone ? (
                  <a href={copy.primaryTo} className="btn btn-primary">
                    {isTa ? copy.primaryTa : copy.primaryEn}
                  </a>
                ) : (
                  <Link to={copy.primaryTo} className="btn btn-primary">
                    {isTa ? copy.primaryTa : copy.primaryEn}
                  </Link>
                )
              ) : (
                <button type="button" className="btn btn-primary" onClick={handlePrimaryAction}>
                  <RefreshCw size={15} aria-hidden="true" />
                  {isTa ? copy.primaryTa : copy.primaryEn}
                </button>
              )}

              {resolvedCode === 403 && onSignOut ? (
                <button type="button" className="btn btn-outline" onClick={onSignOut}>
                  {isTa ? "வெளியேறு" : "Sign out"}
                </button>
              ) : standalone ? (
                <a href={copy.secondaryTo} className="btn btn-outline">
                  {isTa ? copy.secondaryTa : copy.secondaryEn}
                </a>
              ) : (
                <Link to={copy.secondaryTo} className="btn btn-outline">
                  {isTa ? copy.secondaryTa : copy.secondaryEn}
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
