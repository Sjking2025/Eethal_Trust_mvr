import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { ArrowUp, Check, LogIn, Phone, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { MEDIA, TRUST } from "../data/trustData";
import { LanguageToggle, useLang } from "../lib/i18n";
import { useAuth } from "../lib/authContext";
import { PWAInstallButton } from "./PWAInstall";
import { SocialLinks } from "./SocialLinks";
import { prefersReducedMotion, triggerHaptic, useTouchRipple } from "../lib/touchEffects";

const ToastContext = createContext(() => {});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }) {
  useTouchRipple();
  const [toast, setToast] = useState(null);
  const timerRef = useRef(null);

  const showToast = useCallback((message) => {
    setToast(message);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <Check size={16} aria-hidden="true" style={{ color: "#E6C17A", flexShrink: 0 }} />
          <span>{toast}</span>
        </div>
      )}
    </ToastContext.Provider>
  );
}

const DRAWER_KEYS = [
  "/",
  "/programs",
  "/transparency",
  "/donate",
  "/gallery",
  "/sponsors",
  "/contact",
  "/admin",
];

export function BrandMark({ size = 20 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0, marginRight: 8 }}
    >
      <path d="M16 25V13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M16 17C10.5 17 8 12.8 8 9C12 9 15.2 11.8 16 17Z" fill="#C28725" />
      <path d="M16 15C21.5 15 24 10.8 24 7C20 7 16.8 9.8 16 15Z" fill="currentColor" />
      <path d="M10.5 25H21.5" stroke="#B35334" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Resolves a concise display label for an authenticated donor without leaking full PII
 * into limited navbar space.
 */
function formatTopBarDonorLabel(user) {
  const name = typeof user?.displayName === "string" ? user.displayName.trim() : "";
  if (name) return name.split(/\s+/)[0];
  const email = typeof user?.email === "string" ? user.email.trim() : "";
  if (email.includes("@")) return email.split("@")[0];
  return typeof user?.phoneNumber === "string" ? user.phoneNumber : "Account";
}

/**
 * State-aware TopBar authentication button placed immediately before the Donate CTA.
 * @nist ia-2 "Identification and authentication"
 */
function TopBarAuthButton({ heroOverlay }) {
  const { user, authReady, isVerified, openAuthModal } = useAuth();
  const { t, lang } = useLang();
  const isTa = lang === "ta";
  const baseClass = heroOverlay ? "btn btn-outline-light btn-sm topbar-auth-btn" : "btn btn-outline btn-sm topbar-auth-btn";

  if (!authReady) {
    return (
      <button type="button" className={baseClass} disabled aria-busy="true" aria-label={t.nav.signIn}>
        <LogIn size={14} aria-hidden="true" />
        <span className="topbar-auth-label">{t.nav.signIn}</span>
      </button>
    );
  }

  if (!user) {
    return (
      <button
        type="button"
        className={baseClass}
        aria-haspopup="dialog"
        aria-label={isTa ? "நன்கொடை அளிக்க உள்நுழைக" : "Sign in to donate"}
        onClick={() => openAuthModal()}
      >
        <LogIn size={14} aria-hidden="true" />
        <span className="topbar-auth-label">{t.nav.signIn}</span>
      </button>
    );
  }

  if (!isVerified) {
    return (
      <button
        type="button"
        className={`${baseClass} is-warning`}
        aria-haspopup="dialog"
        aria-label={isTa ? "மின்னஞ்சலைச் சரிபார்க்கவும்" : "Verify email to continue"}
        onClick={() => openAuthModal({ tab: "email" })}
      >
        <ShieldAlert size={14} aria-hidden="true" />
        <span className="topbar-auth-label">{t.nav.verifyEmail}</span>
      </button>
    );
  }

  const donorLabel = formatTopBarDonorLabel(user);
  return (
    <button
      type="button"
      className={baseClass}
      aria-haspopup="dialog"
      aria-label={isTa ? `கணக்கு: ${donorLabel}` : `Donor account: ${donorLabel}`}
      onClick={() => openAuthModal()}
    >
      <ShieldCheck size={14} aria-hidden="true" />
      <span className="topbar-auth-label">{donorLabel}</span>
    </button>
  );
}

export function TopBar({ heroOverlay = false, menuOpen = false, onOpenMenu }) {
  const { t } = useLang();
  return (
    <header className={`topbar${heroOverlay ? " topbar-hero" : ""}`}>
      {/* Zone 1: Single-line brand wordmark */}
      <Link to="/" className="topbar-brand" aria-label={t.brand}>
        <BrandMark size={22} />
        {t.brand}
      </Link>

      {/* Zone 2: 5 concise single-line nav links */}
      <nav className="topbar-nav" aria-label="Primary navigation">
        <NavLink to="/" end className={({ isActive }) => `topbar-link${isActive ? " active" : ""}`}>
          {t.nav.tour}
        </NavLink>
        <NavLink to="/transparency" className={({ isActive }) => `topbar-link${isActive ? " active" : ""}`}>
          {t.nav.transparency}
        </NavLink>
        <NavLink to="/gallery" className={({ isActive }) => `topbar-link${isActive ? " active" : ""}`}>
          {t.nav.gallery}
        </NavLink>
        <NavLink to="/contact" className={({ isActive }) => `topbar-link${isActive ? " active" : ""}`}>
          {t.nav.contact}
        </NavLink>
        <NavLink to="/admin" className={({ isActive }) => `topbar-link${isActive ? " active" : ""}`}>
          {t.nav.admin}
        </NavLink>
      </nav>

      {/* Zone 3: Mobile menu + Login before Donate CTA */}
      <div className="topbar-actions">
        <button
          type="button"
          className={`topbar-menu-btn${menuOpen ? " is-open" : ""}`}
          aria-expanded={menuOpen}
          aria-label={menuOpen ? "Close site menu" : "Open site menu"}
          onClick={onOpenMenu}
        >
          <svg className="hamburger-svg" viewBox="0 0 32 32" aria-hidden="true">
            <path
              className="hamburger-line hamburger-line-top-bottom"
              d="M27 10 13 10C10.8 10 9 8.2 9 6 9 3.5 10.8 2 13 2 15.2 2 17 3.8 17 6L17 26C17 28.2 18.8 30 21 30 23.2 30 25 28.2 25 26 25 23.8 23.2 22 21 22L7 22"
            />
            <path className="hamburger-line" d="M7 16 27 16" />
          </svg>
        </button>
        <TopBarAuthButton heroOverlay={heroOverlay} />
        <Link to="/donate" className="btn btn-primary btn-sm">
          {t.nav.donate}
        </Link>
      </div>
    </header>
  );
}

export function IndexDrawer({ open, onClose }) {
  const { t, lang } = useLang();
  const { user, isVerified, unclaimedCount, openAuthModal } = useAuth();
  const ref = useRef(null);
  const innerRef = useRef(null);
  const dragRef = useRef({ active: false, axis: null, startX: 0, startY: 0, startTime: 0, dx: 0, dy: 0 });
  const closeTimerRef = useRef(null);
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);
  const [dragStyle, setDragStyle] = useState(null);
  const { pathname } = useLocation();

  useEffect(() => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (open) {
      setRendered(true);
      setClosing(false);
      setDragStyle(null);
    } else if (rendered) {
      if (prefersReducedMotion()) {
        setRendered(false);
        setClosing(false);
        setDragStyle(null);
      } else {
        setClosing(true);
        closeTimerRef.current = window.setTimeout(() => {
          setRendered(false);
          setClosing(false);
          setDragStyle(null);
        }, 260);
      }
    }
  }, [open, rendered]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (rendered && !dialog.open) dialog.showModal();
    if (!rendered && dialog.open) dialog.close();
  }, [rendered]);

  useEffect(() => {
    if (open) onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const handleTouchStart = (e) => {
    if (!e.touches || e.touches.length !== 1) return;
    const t0 = e.touches[0];
    const bodyEl = innerRef.current?.querySelector(".drawer-body");
    dragRef.current = {
      active: true,
      axis: null,
      startX: t0.clientX,
      startY: t0.clientY,
      startTime: Date.now(),
      dx: 0,
      dy: 0,
      atTop: !bodyEl || bodyEl.scrollTop <= 2,
      startedOnHead: Boolean(e.target?.closest?.(".drawer-head, .drawer-grip")),
    };
  };

  const handleTouchMove = (e) => {
    const d = dragRef.current;
    if (!d.active || !e.touches || e.touches.length !== 1) return;
    const t0 = e.touches[0];
    const rawDx = t0.clientX - d.startX;
    const rawDy = t0.clientY - d.startY;

    if (!d.axis) {
      if (Math.abs(rawDx) < 8 && Math.abs(rawDy) < 8) return;
      if (Math.abs(rawDx) > Math.abs(rawDy) * 1.15 && rawDx > 0) {
        d.axis = "x";
      } else if (rawDy > 0 && Math.abs(rawDy) > Math.abs(rawDx) && (d.startedOnHead || d.atTop)) {
        d.axis = "y";
      } else {
        d.active = false;
        return;
      }
    }

    if (d.axis === "x") {
      d.dx = Math.max(0, rawDx);
      const opacity = Math.max(0.45, 1 - d.dx / 380);
      setDragStyle({
        transform: `translate3d(${d.dx}px, 0, 0)`,
        opacity,
        transition: "none",
      });
    } else if (d.axis === "y") {
      d.dy = Math.max(0, rawDy);
      const opacity = Math.max(0.45, 1 - d.dy / 420);
      setDragStyle({
        transform: `translate3d(0, ${d.dy}px, 0)`,
        opacity,
        transition: "none",
      });
    }
  };

  const handleTouchEnd = () => {
    const d = dragRef.current;
    if (!d.active || !d.axis) {
      dragRef.current.active = false;
      return;
    }
    const dt = Math.max(1, Date.now() - d.startTime);
    const velX = d.dx / dt;
    const velY = d.dy / dt;
    const shouldClose =
      (d.axis === "x" && (d.dx > 92 || (d.dx > 40 && velX > 0.42))) ||
      (d.axis === "y" && (d.dy > 110 || (d.dy > 48 && velY > 0.45)));

    dragRef.current = { active: false, axis: null, startX: 0, startY: 0, startTime: 0, dx: 0, dy: 0 };

    if (shouldClose) {
      triggerHaptic(10);
      setDragStyle(null);
      onClose();
    } else {
      setDragStyle({
        transform: "translate3d(0, 0, 0)",
        opacity: 1,
        transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease",
      });
      window.setTimeout(() => setDragStyle(null), 230);
    }
  };

  if (!rendered) return null;

  return (
    <dialog
      ref={ref}
      className={`drawer-dialog${closing ? " is-closing" : ""}`}
      aria-label="Site directory"
      style={dragStyle || undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      <div ref={innerRef} className="drawer-inner">
        <div className="drawer-photo">
          <img
            src={MEDIA.hero}
            alt="Sunlit courtyard of Eethal Trust campus"
            referrerPolicy="no-referrer"
          />
          <div className="drawer-photo-caption">
            <div className="kicker kicker-light">{t.drawer.campusOpen}</div>
            <p className="font-display mt-2" style={{ fontSize: "1.9rem", lineHeight: 1.15 }}>
              {t.drawer.campusQuote}
            </p>
            <div className="flex-row mt-4" style={{ fontSize: 14 }}>
              <Phone size={15} aria-hidden="true" />
              <span className="tabular">{TRUST.helpline}</span>
              <span style={{ opacity: 0.6 }}>·</span>
              <span>{TRUST.hours}</span>
            </div>
          </div>
        </div>

        <div className="drawer-body">
          <div className="drawer-grip" aria-hidden="true">
            <span />
          </div>
          <div className="drawer-head">
            <span className="font-display" style={{ fontSize: 22, fontWeight: 700 }}>
              {t.brand}
            </span>
            <div className="flex-row">
              <LanguageToggle compact />
              <button
                type="button"
                className="drawer-close"
                aria-label={t.drawer.close}
                onClick={onClose}
              >
                <X size={20} />
              </button>
            </div>
          </div>

          <div className="drawer-links">
            {DRAWER_KEYS.map((to) => {
              const [title, desc] = t.drawer.routes[to];
              return (
                <Link key={to} to={to} className="drawer-link" onClick={onClose}>
                  <span className="drawer-link-title">{title}</span>
                  <span className="drawer-link-desc">{desc}</span>
                </Link>
              );
            })}
          </div>

          <div className="flex-between" style={{ paddingTop: 16, borderTop: "1px solid var(--rule)", gap: 12, flexWrap: "wrap" }}>
            <div className="stack-sm" style={{ gap: 8 }}>
              <span style={{ fontSize: 13, color: "var(--muted)" }}>{t.drawer.demoNote}</span>
              <SocialLinks variant="light" compact showLabel={false} />
            </div>
            <div className="flex-row">
              <PWAInstallButton />
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  onClose();
                  openAuthModal();
                }}
              >
                {user
                  ? lang === "ta"
                    ? `கணக்கு${unclaimedCount > 0 && isVerified ? ` (${unclaimedCount})` : ""}`
                    : `Account${unclaimedCount > 0 && isVerified ? ` (${unclaimedCount})` : ""}`
                  : lang === "ta"
                    ? "உள்நுழைக"
                    : "Sign in"}
              </button>
              <Link to="/donate" className="btn btn-primary" onClick={onClose}>
                {t.drawer.supportChild}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}

export function SiteFooter() {
  const { t } = useLang();
  return (
    <footer className="site-footer">
      <div className="container-wide">
        <div className="footer-grid">
          <div>
            <div className="flex-row">
              <BrandMark size={24} />
              <span className="font-display" style={{ fontSize: 24, fontWeight: 700, color: "var(--ivory)" }}>
                {t.brand}
              </span>
            </div>
            <p className="mt-3" style={{ fontSize: 14, color: "var(--on-dark-muted)", maxWidth: "42ch", lineHeight: 1.65 }}>
              {t.tagline}
            </p>
            <div className="flex-row mt-4" style={{ flexWrap: "wrap", gap: 10 }}>
              <LanguageToggle compact dark />
              <PWAInstallButton dark />
            </div>
            <SocialLinks variant="dark" className="mt-4" />
            <p className="mt-4" style={{ fontSize: 13.5, color: "var(--ivory)" }}>
              {t.home.helpline}: <span className="tabular">{TRUST.helpline}</span>
            </p>
          </div>

          <div>
            <div className="kicker kicker-light">{t.footer.explore}</div>
            <div className="footer-links">
              <Link to="/">{t.drawer.routes["/"][0]}</Link>
              <Link to="/programs">{t.drawer.routes["/programs"][0]}</Link>
              <Link to="/transparency">{t.drawer.routes["/transparency"][0]}</Link>
              <Link to="/gallery">{t.drawer.routes["/gallery"][0]}</Link>
              <Link to="/allies">{t.drawer.routes["/sponsors"][0]}</Link>
            </div>
          </div>

          <div>
            <div className="kicker kicker-light">{t.footer.governance}</div>
            <div className="footer-links">
              <Link to="/donate">{t.drawer.routes["/donate"][0]}</Link>
              <Link to="/donate?tab=direct">{t.donate.directTab}</Link>
              <Link to="/contact">{t.drawer.routes["/contact"][0]}</Link>
              <Link to="/admin">{t.drawer.routes["/admin"][0]}</Link>
            </div>
          </div>
        </div>

        <div className="footer-bottom">
          <span>{t.footer.note}</span>
          <button
            type="button"
            className="flex-row"
            style={{ fontSize: 13, color: "var(--on-dark-muted)" }}
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          >
            {t.footer.backTop} <ArrowUp size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
    </footer>
  );
}
