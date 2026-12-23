import React, { useEffect, useState } from "react";
import { Download, Smartphone, WifiOff, X } from "lucide-react";

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  async function install() {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  }

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export function PWAInstallButton({ dark = false }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || (!isInstallable && !isIOS)) return null;

  const btnClass = dark ? "btn btn-outline-light btn-sm" : "btn btn-outline btn-sm";

  if (isInstallable) {
    return (
      <button type="button" className={btnClass} onClick={install}>
        <Download size={14} aria-hidden="true" />
        Install App
      </button>
    );
  }

  return (
    <>
      <button type="button" className={btnClass} onClick={() => setShowIOSGuide(true)}>
        <Smartphone size={14} aria-hidden="true" />
        Install on iOS
      </button>

      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install Ankur Seva Trust on iPhone or iPad"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 80,
            background: "rgba(25, 46, 37, 0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
          }}
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="surface stack-sm"
            style={{ maxWidth: 380, width: "100%" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex-between">
              <strong style={{ fontSize: 16 }}>Install on iPhone / iPad</strong>
              <button
                type="button"
                aria-label="Close guide"
                onClick={() => setShowIOSGuide(false)}
                style={{ padding: 4, color: "var(--muted)" }}
              >
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.6 }}>
              1. Tap the <strong>Share</strong> icon in Safari.<br />
              2. Scroll down and select <strong>Add to Home Screen</strong>.<br />
              3. Tap <strong>Add</strong> for instant offline campus tour access.
            </p>
            <button type="button" className="btn btn-primary btn-sm mt-2" onClick={() => setShowIOSGuide(false)}>
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineBanner() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: "fixed",
        bottom: 16,
        left: 16,
        zIndex: 70,
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "8px 14px",
        borderRadius: 6,
        background: "#8F6012",
        color: "#F8F7F2",
        fontSize: 13,
        fontWeight: 500,
        border: "1px solid rgba(248, 247, 242, 0.25)",
      }}
    >
      <WifiOff size={15} aria-hidden="true" />
      <span>Offline mode — showing cached campus tour</span>
    </div>
  );
}
