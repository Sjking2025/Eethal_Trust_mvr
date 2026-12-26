import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  Cake,
  FileCheck2,
  Pause,
  Play,
  ReceiptText,
  Sparkles,
} from "lucide-react";
import {
  motion,
  useAnimationFrame,
  useMotionValue,
  useReducedMotion,
} from "framer-motion";
import { MEDIA } from "../data/trustData";
import { useAuth } from "../lib/authContext";
import { useLang } from "../lib/i18n";
import { triggerHaptic, useSwipeGesture } from "../lib/touchEffects";
import {
  BotanicalLeafSilhouetteSvg,
  CircularPortraitFrame,
  ContourHaloSvg,
  CornerDotMatrixSvg,
  EditorialRingArc,
  GouacheBrushUnderlineSvg,
  HighlightPhraseStrip,
  SparkleAccentSvg,
} from "./EditorialGraphics";

const AUTO_SCROLL_PX_PER_SEC = 38;

const CARDS = [
  {
    id: "never-miss-birthday",
    theme: "teal",
    image: MEDIA.arts,
    altEn: "Children smiling during an afternoon storytelling and art session",
    altTa: "மாலைக் கதை மற்றும் ஓவிய வகுப்பில் மகிழும் குழந்தைகள்",
    badgePosition: "top-right",
    BadgeIcon: Cake,
    kickerEn: "Annual Milestone",
    kickerTa: "ஆண்டு நினைவு",
    titleTopEn: "Never Miss their",
    titleTopTa: "பிறந்தநாள் வாழ்த்து",
    titleMainEn: "Birthday Milestones — we've got you!",
    titleMainTa: "நினைவூட்டல் — நாங்கள் இருக்கிறோம்!",
    ctaEn: "Explore campus stories",
    ctaTa: "வளாகக் கதைகள் காண்க",
    to: "/gallery",
    underlineColor: "#F4C95D",
    texture: "dots",
  },
  {
    id: "instant-updates",
    theme: "deep",
    image: MEDIA.evening,
    altEn: "Child smiling inside the warm courtyard classroom",
    altTa: "வளாக வகுப்பறையில் சிரிக்கும் குழந்தை",
    badgePosition: "top-right",
    BadgeIcon: BellRing,
    kickerEn: "WhatsApp & Email",
    kickerTa: "உடனடித் தகவல்",
    titleTopEn: "Get Instant Updates",
    titleTopTa: "உடனடிப் பருவத்",
    titleMainEn: "— straight from our courtyard.",
    titleMainTa: "தகவல்கள் — எங்கள் வளாகத்திலிருந்து.",
    ctaEn: "Manage alert consent",
    ctaTa: "தகவல் விருப்பம்",
    action: "account",
    underlineColor: "#EE8137",
    texture: "contours",
  },
  {
    id: "track-journey",
    theme: "terracotta",
    image: MEDIA.classroom,
    altEn: "Morning classroom students studying together",
    altTa: "காலை வகுப்பறையில் இணைந்து படிக்கும் மாணவர்கள்",
    featherEdge: true,
    kickerEn: "Donor Stewardship",
    kickerTa: "நன்கொடைப் பயணம்",
    titleTopEn: "Track your Sponsorship",
    titleTopTa: "உங்கள் உதவிப் பயணம்",
    highlightEn: "Journey Anytime.",
    highlightTa: "எப்போதும் காணலாம்.",
    highlightTone: "deep",
    ctaEn: "Open my receipts",
    ctaTa: "என் ரசீதுகளைப் பார்",
    action: "receipts",
    underlineColor: "#F8F7F2",
    texture: "ring",
  },
  {
    id: "tax-receipts",
    theme: "forest-teal",
    image: MEDIA.harvest,
    altEn: "Mothers and community harvest supporting midday meals",
    altTa: "மதிய உணவுக்கான தோட்ட அறுவடையில் தாய்மார்கள்",
    badgePosition: "top-left",
    BadgeIcon: ReceiptText,
    TopIcon: FileCheck2,
    highlightEn: "Easily access your",
    highlightTa: "எளிதாகப் பெறுங்கள்",
    highlightTone: "terracotta",
    titleMainEn: "Donations & 80G Tax Receipts.",
    titleMainTa: "நன்கொடை & 80G வரி ரசீதுகள்.",
    ctaEn: "Download 80G PDFs",
    ctaTa: "80G PDF பதிவிறக்கு",
    action: "receipts",
    underlineColor: "#F8F7F2",
    texture: "contours",
  },
  {
    id: "child-world",
    theme: "ochre-warm",
    image: MEDIA.garden,
    altEn: "Students tending the courtyard kitchen garden",
    altTa: "வளாகத் தோட்டத்தில் பணிபுரியும் மாணவர்கள்",
    badgePosition: "top-left",
    BadgeIcon: Sparkles,
    kickerEn: "Campus Gallery",
    kickerTa: "வளாக உலகம்",
    titleTopEn: "Peek into your",
    titleTopTa: "எட்டிப் பாருங்கள்",
    titleMainEn: "Sponsored Cohort's World!",
    titleMainTa: "குழந்தைகளின் அன்றாட உலகம்!",
    ctaEn: "Visit photo & video gallery",
    ctaTa: "புகைப்படக் காட்சிக்கூடம்",
    to: "/gallery",
    underlineColor: "#F4C95D",
    texture: "leaf",
  },
];

const LOOP_CARDS = [...CARDS, ...CARDS];

function StewardshipCard({ card, isTa, isClone = false, onReceiptJump, onAccountJump }) {
  const BadgeIcon = card.BadgeIcon;
  const TopIcon = card.TopIcon;
  const titleTop = isTa ? card.titleTopTa : card.titleTopEn;
  const titleMain = isTa ? card.titleMainTa : card.titleMainEn;
  const highlight = isTa ? card.highlightTa : card.highlightEn;
  const kicker = isTa ? card.kickerTa : card.kickerEn;
  const ctaLabel = isTa ? card.ctaTa : card.ctaEn;

  return (
    <article className={`ed-frame steward-card steward-card--${card.theme}`}>
      {/* Layer 1 — Whisper Micro-Textures */}
      {card.texture === "dots" && (
        <CornerDotMatrixSvg className="steward-dots" cols={6} rows={4} color="#F8F7F2" opacity={0.18} />
      )}
      {card.texture === "contours" && (
        <ContourHaloSvg
          className="steward-contours"
          rings={9}
          stroke="#F8F7F2"
          baseOpacity={0.15}
          opacityStep={0.013}
        />
      )}
      {card.texture === "leaf" && (
        <BotanicalLeafSilhouetteSvg className="steward-leaf" color="#F8F7F2" opacity={0.15} />
      )}
      {card.texture === "ring" && (
        <EditorialRingArc tone="celadon" position="bottom-right" className="steward-ring-corner" />
      )}
      <SparkleAccentSvg className="steward-sparkle steward-sparkle--a" size={14} color="#F8F7F2" opacity={0.44} />
      <SparkleAccentSvg className="steward-sparkle steward-sparkle--b" size={12} color="#F8F7F2" opacity={0.34} />

      {/* Layer 2 — Sweeping geometric cutout backing behind portrait */}
      <div className="ed-layer-shape steward-geo-curve" aria-hidden="true" />

      {/* Layer 3 & 4 — Split editorial grid: Visual portrait + Typography & CTA */}
      <div className="ed-layer-content steward-card-inner">
        <div className="steward-visual-col">
          <CircularPortraitFrame
            src={card.image}
            alt={isTa ? card.altTa : card.altEn}
            featherEdge={Boolean(card.featherEdge)}
            badgePosition={card.badgePosition || "top-right"}
            badge={BadgeIcon ? <BadgeIcon size={19} strokeWidth={2} /> : null}
          />
        </div>

        <div className="steward-copy-col">
          {TopIcon ? (
            <div className="steward-top-icon" aria-hidden="true">
              <TopIcon size={24} strokeWidth={1.85} />
            </div>
          ) : (
            kicker && <span className="steward-kicker">{kicker}</span>
          )}

          <h3 className="steward-card-heading">
            {highlight && card.highlightTone === "terracotta" ? (
              <>
                <HighlightPhraseStrip tone="terracotta" className="steward-hl-block">
                  {highlight}
                </HighlightPhraseStrip>
                <span className="steward-main-line">{titleMain}</span>
              </>
            ) : (
              <>
                {titleTop && <span className="steward-top-line">{titleTop}</span>}
                {highlight ? (
                  <HighlightPhraseStrip tone={card.highlightTone || "deep"} className="steward-hl-block">
                    {highlight}
                  </HighlightPhraseStrip>
                ) : (
                  <span className="steward-main-line">{titleMain}</span>
                )}
              </>
            )}
          </h3>

          <GouacheBrushUnderlineSvg className="steward-brush" color={card.underlineColor} opacity={0.84} />

          <div className="steward-card-foot">
            {card.to ? (
              <Link
                to={card.to}
                className="steward-cta-link"
                tabIndex={isClone ? -1 : undefined}
              >
                <span>{ctaLabel}</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            ) : (
              <button
                type="button"
                className="steward-cta-link"
                tabIndex={isClone ? -1 : undefined}
                onClick={card.action === "account" ? onAccountJump : onReceiptJump}
              >
                <span>{ctaLabel}</span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

/**
 * Smoothly auto-scrolling horizontal Sponsor Stewardship Carousel.
 * Glides continuously on GPU composited transforms and pauses cleanly
 * when hovered, focused, manually paused, or when reduced motion is preferred.
 */
export function SponsorStewardshipStrip() {
  const { lang } = useLang();
  const { user, isVerified, openAuthModal } = useAuth();
  const reduced = useReducedMotion();
  const isTa = lang === "ta";
  const total = CARDS.length;

  const trackRef = useRef(null);
  const cloneStartRef = useRef(null);
  const halfWidthRef = useRef(0);
  const animTargetRef = useRef(null);
  const activeIdxRef = useRef(0);

  const [activeIdx, setActiveIdx] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [tabHidden, setTabHidden] = useState(
    typeof document !== "undefined" ? document.hidden : false
  );

  const x = useMotionValue(0);

  useEffect(() => {
    const onVis = () => setTabHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const measure = () => {
      const first = track.firstElementChild;
      const cloneFirst = cloneStartRef.current;
      if (!first || !cloneFirst) return;
      const measured = cloneFirst.offsetLeft - first.offsetLeft;
      if (measured > 0) {
        halfWidthRef.current = measured;
        const cur = x.get();
        if (cur <= -measured || cur > 0) {
          x.set(0);
        }
      }
    };

    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(track);
    window.addEventListener("resize", measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [x]);

  const syncActiveIdx = useCallback(
    (currentX) => {
      const half = halfWidthRef.current;
      if (half <= 0) return;
      const stepWidth = half / total;
      const positive = ((-currentX % half) + half) % half;
      const next = Math.round(positive / stepWidth) % total;
      if (next !== activeIdxRef.current) {
        activeIdxRef.current = next;
        setActiveIdx(next);
      }
    },
    [total]
  );

  useAnimationFrame((_, delta) => {
    const half = halfWidthRef.current;
    if (half <= 0) return;
    const dt = Math.min(delta, 50) / 1000;

    if (animTargetRef.current !== null) {
      const cur = x.get();
      const target = animTargetRef.current;
      const diff = target - cur;
      if (Math.abs(diff) <= 0.6) {
        let wrapped = target;
        while (wrapped <= -half) wrapped += half;
        while (wrapped > 0) wrapped -= half;
        x.set(wrapped);
        animTargetRef.current = null;
        syncActiveIdx(wrapped);
      } else {
        const factor = 1 - Math.exp(-9 * dt);
        const next = cur + diff * factor;
        x.set(next);
        syncActiveIdx(next);
      }
      return;
    }

    if (reduced || userPaused || hovered || focused || tabHidden) {
      return;
    }

    let next = x.get() - AUTO_SCROLL_PX_PER_SEC * dt;
    if (next <= -half) {
      next += half;
    }
    x.set(next);
    syncActiveIdx(next);
  });

  function slideToCard(targetIdx) {
    const normalized = ((targetIdx % total) + total) % total;
    const half = halfWidthRef.current;
    if (half <= 0) {
      activeIdxRef.current = normalized;
      setActiveIdx(normalized);
      return;
    }
    const stepWidth = half / total;
    if (reduced) {
      const nextX = -normalized * stepWidth;
      animTargetRef.current = null;
      x.set(nextX);
      activeIdxRef.current = normalized;
      setActiveIdx(normalized);
      return;
    }
    const cur = x.get();
    let candidate = -normalized * stepWidth;
    // Choose nearest directional offset so looping forward/backward glides seamlessly
    if (candidate - cur > half / 2) candidate -= half;
    if (cur - candidate > half / 2) {
      // Shift current invisibly by -half so leftward wrap is continuous
      if (candidate > 0) candidate -= half;
    }
    if (cur > -stepWidth * 0.5 && normalized === total - 1) {
      x.set(cur - half);
      candidate = -half + stepWidth;
    }
    animTargetRef.current = candidate;
  }

  function step(delta) {
    triggerHaptic(6);
    const base = activeIdxRef.current;
    if (delta > 0 && base === total - 1 && halfWidthRef.current > 0 && !reduced) {
      // Glide cleanly into clone 0 (-half), then wrap smoothly
      animTargetRef.current = -halfWidthRef.current;
      return;
    }
    slideToCard(base + delta);
  }

  function handleReceiptJump() {
    if (!user || !isVerified) {
      openAuthModal();
      return;
    }
    const target = document.getElementById("donor-transactions-panel");
    if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleAccountJump() {
    if (!user || !isVerified) {
      openAuthModal();
      return;
    }
    const target = document.getElementById("donate-mode-tabs");
    if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const swipeHandlers = useSwipeGesture({
    onSwipeLeft: () => step(1),
    onSwipeRight: () => step(-1),
  });

  const isAutoPaused = reduced || userPaused || hovered || focused;

  return (
    <section
      aria-roledescription="carousel"
      aria-labelledby="stewardship-strip-heading"
      className="band band-ivory stewardship-band"
    >
      <div className="container">
        <div className="flex-between steward-header" style={{ gap: 16 }}>
          <div>
            <div className="kicker kicker-accent">
              {isTa ? "உங்கள் நன்கொடையாளர் கணக்கு" : "Your Sponsor Portal"}
            </div>
            <h2 id="stewardship-strip-heading" className="h-section mt-2">
              {isTa
                ? "ஒவ்வொரு பங்களிப்பிலும் உடனிருக்கும் அக்கறை"
                : "Stay close to every step your kindness funds"}
            </h2>
          </div>

          <div className="steward-controls" aria-label={isTa ? "கதை நகர்த்திகள்" : "Carousel controls"}>
            <span className="steward-counter tabular">
              {String(activeIdx + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
            </span>
            <button
              type="button"
              className="testimonial-nav-btn"
              aria-pressed={userPaused}
              onClick={() => {
                triggerHaptic(5);
                setUserPaused((p) => !p);
              }}
              aria-label={
                userPaused
                  ? isTa
                    ? "சுழற்சியைத் தொடரவும்"
                    : "Resume auto-scroll"
                  : isTa
                    ? "சுழற்சியை நிறுத்தவும்"
                    : "Pause auto-scroll"
              }
              title={
                isAutoPaused && hovered && !userPaused
                  ? isTa
                    ? "இடைநிறுத்தப்பட்டது"
                    : "Paused on hover"
                  : undefined
              }
            >
              {userPaused ? (
                <Play size={14} fill="currentColor" aria-hidden="true" />
              ) : (
                <Pause size={14} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              className="testimonial-nav-btn"
              onClick={() => step(-1)}
              aria-label={isTa ? "முந்தைய அட்டை" : "Previous stewardship highlight"}
            >
              <ArrowLeft size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="testimonial-nav-btn"
              onClick={() => step(1)}
              aria-label={isTa ? "அடுத்த அட்டை" : "Next stewardship highlight"}
            >
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          className={`steward-viewport mt-6${hovered ? " is-hovered" : ""}`}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onFocusCapture={() => setFocused(true)}
          onBlurCapture={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) {
              setFocused(false);
            }
          }}
          {...swipeHandlers}
        >
          <motion.div
            ref={trackRef}
            className="steward-track"
            style={{ x }}
          >
            {LOOP_CARDS.map((card, idx) => {
              const isClone = idx >= total;
              return (
                <div
                  key={`${card.id}-${idx}`}
                  ref={idx === total ? cloneStartRef : undefined}
                  aria-hidden={isClone || undefined}
                  className="steward-slide-slot"
                >
                  <StewardshipCard
                    card={card}
                    isTa={isTa}
                    isClone={isClone}
                    onReceiptJump={handleReceiptJump}
                    onAccountJump={handleAccountJump}
                  />
                </div>
              );
            })}
          </motion.div>
        </div>

        <div className="steward-dots-nav" role="tablist" aria-label={isTa ? "படவில்லை தேர்வு" : "Select highlight"}>
          {CARDS.map((card, idx) => (
            <button
              key={card.id}
              type="button"
              role="tab"
              aria-selected={idx === activeIdx}
              aria-label={isTa ? `அட்டை ${idx + 1}` : `Highlight ${idx + 1}: ${card.titleTopEn || card.titleMainEn}`}
              className={`steward-dot-pill${idx === activeIdx ? " is-active" : ""}`}
              onClick={() => {
                triggerHaptic(5);
                slideToCard(idx);
              }}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
