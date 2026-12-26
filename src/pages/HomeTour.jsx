import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Phone, ShieldCheck } from "lucide-react";
import { AnimatePresence, motion, useSpring } from "framer-motion";
import {
  ALLOCATION_BUCKETS,
  COMMUNITY_SEVA_HIGHLIGHTS,
  HERO_SLIDES,
  IMPACT_STATS,
  MEDIA,
  TOUR_DOCK,
  TRUST,
  formatInr,
} from "../data/trustData";
import { scrollElementIntoStage, scrollStageBy } from "../scroll";
import { SponsorMarquee } from "../components/SponsorMarquee";
import { TestimonialCarousel } from "../components/TestimonialCarousel";
import { SocialLinks } from "../components/SocialLinks";
import { SevaThread } from "../components/SevaThread";
import { useSwipeGesture } from "../lib/touchEffects";
import { BrandMark } from "../components/Shell";
import { LanguageToggle, useLang } from "../lib/i18n";
import { PWAInstallButton } from "../components/PWAInstall";
import {
  AnimatedAllocBar,
  BotanicalArc,
  CountUpNumber,
  EDITORIAL_EASE,
  EditorialRuleDraw,
  TourPanelReveal,
} from "../components/MotionPrimitives";
import {
  BotanicalLeafSilhouetteSvg,
  ContourHaloSvg,
  CornerDotMatrixSvg,
  GouacheBrushUnderlineSvg,
  SparkleAccentSvg,
} from "../components/EditorialGraphics";

export function HomeTour({ stageRef, rail, onOpenMenu }) {
  const { t, lang } = useLang();
  const [slideIdx, setSlideIdx] = useState(0);
  const [activeStop, setActiveStop] = useState("gate");
  const [simAmount, setSimAmount] = useState(3500);
  const [simDragging, setSimDragging] = useState(false);
  const sevaCtrlRef = useRef(null);
  const smoothRail = useSpring(Math.max(0.02, rail.pct / 100), {
    stiffness: 160,
    damping: 30,
    mass: 0.4,
  });

  useEffect(() => {
    smoothRail.set(Math.max(0.02, rail.pct / 100));
  }, [rail.pct, smoothRail]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const w = window.innerWidth;
      let current = "gate";
      for (const item of TOUR_DOCK) {
        const el = document.getElementById(`tour-${item.id}`);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.left <= w * 0.55) current = item.id;
      }
      setActiveStop(current);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    stage.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      stage.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [stageRef]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (activeStop !== "seva" || window.innerWidth <= 960) return;
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const target = e.target;
      if (target instanceof Element && target.closest("input, textarea, select, [role='tab']")) {
        return;
      }
      if (e.key === "ArrowRight" && sevaCtrlRef.current?.stepNext) {
        e.preventDefault();
        sevaCtrlRef.current.stepNext();
      } else if (e.key === "ArrowLeft" && sevaCtrlRef.current?.stepPrev) {
        e.preventDefault();
        sevaCtrlRef.current.stepPrev();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [activeStop]);

  function jumpTo(id) {
    const el = document.getElementById(`tour-${id}`);
    if (!el) return;
    if (window.innerWidth <= 960) {
      el.scrollIntoView({ behavior: "smooth" });
    } else {
      scrollElementIntoStage(el, 0);
    }
  }

  const mealsFunded = Math.floor((simAmount * 0.34) / TRUST.costPerMealInr);
  const kitsFunded = Math.max(1, Math.floor((simAmount * 0.32) / TRUST.costPerKitInr));

  const heroSwipe = useSwipeGesture({
    onSwipeLeft: () => setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length),
    onSwipeRight: () => setSlideIdx((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length),
    threshold: 44,
  });

  return (
    <>
      <main id="main" className="tour-main" tabIndex={-1}>
        {/* ── 00. HERO ARRIVAL ── */}
        <section className="tour-hero" aria-label={t.brand} {...heroSwipe}>
          <AnimatePresence mode="sync">
            <motion.img
              key={HERO_SLIDES[slideIdx].id}
              src={HERO_SLIDES[slideIdx].image}
              alt={HERO_SLIDES[slideIdx].alt}
              referrerPolicy="no-referrer"
              className="tour-hero-img active"
              style={{ opacity: 1, willChange: "transform, opacity" }}
              initial={{ opacity: 0, scale: 1.07 }}
              animate={{ opacity: 1, scale: 1.0 }}
              exit={{ opacity: 0 }}
              transition={{
                opacity: { duration: 1.05, ease: EDITORIAL_EASE },
                scale: { duration: 7.4, ease: [0.25, 0.46, 0.45, 0.94] },
              }}
              fetchPriority={slideIdx === 0 ? "high" : "auto"}
            />
          </AnimatePresence>
          <div className="tour-hero-scrim" aria-hidden="true" />

          {/* Hero slideshow edge-pinned prev/next buttons */}
          <div className="hero-edge-arrow hero-edge-prev">
            <motion.button
              type="button"
              className="circle-btn hero-carousel-btn"
              aria-label="Previous campus scene"
              whileHover={{ scale: 1.07 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => setSlideIdx((slideIdx - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)}
            >
              <ArrowLeft size={19} />
            </motion.button>
          </div>
          <div className="hero-edge-arrow hero-edge-next">
            <motion.button
              type="button"
              className="circle-btn hero-carousel-btn"
              aria-label="Next campus scene"
              whileHover={{ scale: 1.07 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => setSlideIdx((slideIdx + 1) % HERO_SLIDES.length)}
            >
              <ArrowRight size={19} />
            </motion.button>
          </div>

          <div className="tour-hero-content">
            <div>
              <motion.div
                className="flex-row"
                style={{ gap: 14, flexWrap: "wrap" }}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.72, delay: 0.08, ease: EDITORIAL_EASE }}
              >
                <span className="kicker kicker-light">{t.location}</span>
                <LanguageToggle compact dark />
              </motion.div>
              <motion.h1
                className="tour-hero-title"
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.88, delay: 0.16, ease: EDITORIAL_EASE }}
              >
                {t.home.heroTitle}
              </motion.h1>
              <motion.p
                className="tour-hero-sub"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.82, delay: 0.28, ease: EDITORIAL_EASE }}
              >
                {t.home.heroSub}
              </motion.p>
              <motion.div
                className="tour-hero-actions"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.76, delay: 0.38, ease: EDITORIAL_EASE }}
              >
                <motion.button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => jumpTo("gate")}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.985 }}
                >
                  {t.home.beginTour} <ArrowRight size={16} aria-hidden="true" />
                </motion.button>
                <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.985 }}>
                  <Link to="/donate" className="btn btn-outline-light">
                    {t.home.tierTitle}
                  </Link>
                </motion.div>
              </motion.div>
            </div>

            <motion.div
              className="tour-hero-controls"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, delay: 0.42, ease: EDITORIAL_EASE }}
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={HERO_SLIDES[slideIdx].id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.35, ease: EDITORIAL_EASE }}
                  style={{ textAlign: "right", fontSize: 13, color: "rgba(248,247,242,0.88)" }}
                >
                  <span className="tabular">
                    {String(slideIdx + 1).padStart(2, "0")} / {String(HERO_SLIDES.length).padStart(2, "0")}
                  </span>
                  <span style={{ marginInline: 8, opacity: 0.6 }}>·</span>
                  <span>{HERO_SLIDES[slideIdx].caption}</span>
                </motion.div>
              </AnimatePresence>
            </motion.div>
          </div>
        </section>

        {/* ── 01. 07:00 GATE OPENS ── */}
        <section id="tour-gate" className="tour-panel panel-gate">
          <TourPanelReveal style={{ maxWidth: 840 }}>
            <div className="flex-row" style={{ gap: 12 }}>
              <span className="kicker">{t.home.gateKicker}</span>
              <BotanicalArc />
            </div>
            <h2 className="h-section mt-3">{t.home.gateTitle}</h2>
            <p className="prose-body mt-4">{t.home.gateBody}</p>
            <div className="flex-row mt-5">
              <button type="button" className="btn btn-dark" onClick={() => jumpTo("classroom")}>
                {t.home.stepClass} <ArrowRight size={15} aria-hidden="true" />
              </button>
              <Link to="/programs#campus-map" className="link-underline">
                {lang === "ta" ? "ஊடாடும் வரைபடம்" : "Interactive campus map"}
              </Link>
              <button type="button" className="link-underline" onClick={onOpenMenu}>
                {t.home.openIndex}
              </button>
            </div>

            <EditorialRuleDraw className="mt-6" />

            <div className="impact-strip" style={{ marginTop: 22, paddingTop: 0, borderTop: 0 }}>
              {IMPACT_STATS.map((stat, idx) => (
                <div key={stat.value}>
                  <div className="impact-num">
                    <CountUpNumber value={stat.value} />
                  </div>
                  <div className="impact-label">{t.home.stats[idx]}</div>
                </div>
              ))}
            </div>
          </TourPanelReveal>
        </section>

        {/* ── 02. 09:00 MORNING CLASSROOM ── */}
        <section id="tour-classroom" className="tour-panel panel-classroom">
          <TourPanelReveal className="panel-split">
            <div>
              <div className="tour-photo-frame" style={{ aspectRatio: "4 / 3" }}>
                <img
                  src={MEDIA.classroom}
                  alt="Children learning with a teacher in a sunlit sage-walled classroom"
                  referrerPolicy="no-referrer"
                />
              </div>
              <p className="tour-figure-caption">
                {lang === "ta"
                  ? "படம் 01 — தொடக்கப் பிரிவு, அறை 2. காலை கணிதம் மற்றும் இருமொழி கதை வகுப்பு."
                  : "Fig. 01 — Primary Wing, Room 2. Morning numeracy & bilingual storytelling session."}
              </p>
            </div>

            <div className="stack-md">
              <div className="kicker">{t.home.classKicker}</div>
              <h2 className="h-section">{t.home.classTitle}</h2>
              <p className="prose-body">{t.home.classBody}</p>
              <div className="meta-row" style={{ paddingTop: 8, borderTop: "1px solid var(--rule)" }}>
                <span>{t.home.classMeta[0]}</span>
                <span className="meta-sep">·</span>
                <span className="tabular">{t.home.classMeta[1]}</span>
                <span className="meta-sep">·</span>
                <span>{t.home.classMeta[2]}</span>
              </div>
              <div className="flex-row">
                <Link to="/programs#education" className="btn btn-outline">
                  {t.home.seeClassroom}
                </Link>
                <button type="button" className="link-underline" onClick={() => jumpTo("kitchen")}>
                  {t.home.nextKitchen} <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
          </TourPanelReveal>
        </section>

        {/* ── 03. 12:30 MIDDAY KITCHEN ── */}
        <section id="tour-kitchen" className="tour-panel panel-kitchen">
          <TourPanelReveal className="panel-split panel-split-rev">
            <div className="stack-md">
              <div className="kicker kicker-accent">{t.home.kitchenKicker}</div>
              <h2 className="h-section">{t.home.kitchenTitle}</h2>
              <p className="prose-body">{t.home.kitchenBody}</p>
              <div className="surface" style={{ padding: "16px 20px" }}>
                <div className="flex-between">
                  <span style={{ fontSize: 13, color: "var(--muted)" }}>{t.home.mealCostLabel}</span>
                  <span className="font-display tabular" style={{ fontSize: 28, fontWeight: 700 }}>
                    ₹{TRUST.costPerMealInr}
                  </span>
                </div>
                <p style={{ fontSize: 13, color: "var(--ink-soft)", marginTop: 6 }}>
                  {t.home.mealCostBreak}
                </p>
              </div>
              <div className="flex-row">
                <Link to="/donate?tier=tier-meals-day" className="btn btn-primary">
                  {t.home.sponsorMeals} ({formatInr(50 * TRUST.costPerMealInr)})
                </Link>
                <button type="button" className="link-underline" onClick={() => jumpTo("library")}>
                  {t.home.nextLibrary} <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div>
              <div className="tour-photo-frame" style={{ aspectRatio: "4 / 3" }}>
                <img
                  src={MEDIA.kitchen}
                  alt="Smiling children eating hot midday meals together on veranda floor mats"
                  referrerPolicy="no-referrer"
                />
              </div>
              <p className="tour-figure-caption">
                {lang === "ta"
                  ? "படம் 02 — திண்ணை உணவுக் கூடம், நாளொன்றுக்கு சராசரியாக 338 உணவுகள்."
                  : "Fig. 02 — Veranda dining mat seating, 338 meals served on average per school day."}
              </p>
            </div>
          </TourPanelReveal>
        </section>

        {/* ── 04. 15:00 LIBRARY & ARTS ── */}
        <section id="tour-library" className="tour-panel panel-library">
          <TourPanelReveal className="panel-split">
            <div>
              <div className="tour-photo-frame" style={{ aspectRatio: "4 / 3" }}>
                <img
                  src={MEDIA.arts}
                  alt="Children painting terracotta pots and reading illustrated stories beside sage louvered windows"
                  referrerPolicy="no-referrer"
                />
              </div>
              <p className="tour-figure-caption">
                {lang === "ta"
                  ? "படம் 03 — வாசிப்பு அறை & ஓவிய மூலை, மாலை 4:45 வரை."
                  : "Fig. 03 — Reading Room & Terracotta Arts Table, open until 16:45 weekdays."}
              </p>
            </div>

            <div className="stack-md">
              <div className="kicker">{t.home.libKicker}</div>
              <h2 className="h-section">{t.home.libTitle}</h2>
              <p className="prose-body">{t.home.libBody}</p>
              <div className="meta-row" style={{ paddingTop: 8, borderTop: "1px solid var(--rule)" }}>
                <span className="tabular">{t.home.libMeta[0]}</span>
                <span className="meta-sep">·</span>
                <span>{t.home.libMeta[1]}</span>
              </div>
              <div className="flex-row">
                <Link to="/gallery" className="btn btn-outline">
                  {t.home.browseGallery}
                </Link>
              </div>
            </div>
          </TourPanelReveal>
        </section>

        {/* ── 05. 17:00 MOTHERS' KITCHEN GARDEN ── */}
        <section id="tour-garden" className="tour-panel panel-garden">
          <TourPanelReveal className="panel-split panel-split-rev">
            <div className="stack-md">
              <div className="kicker">{t.home.gardenKicker}</div>
              <h2 className="h-section">{t.home.gardenTitle}</h2>
              <p className="prose-body">{t.home.gardenBody}</p>
              <div className="meta-row" style={{ paddingTop: 8, borderTop: "1px solid var(--rule)" }}>
                <span>{t.home.gardenMeta[0]}</span>
                <span className="meta-sep">·</span>
                <span>{t.home.gardenMeta[1]}</span>
                <span className="meta-sep">·</span>
                <span>{t.home.gardenMeta[2]}</span>
              </div>
              <div className="flex-row">
                <Link to="/programs#community" className="btn btn-outline">
                  {t.home.gardenBtn}
                </Link>
                <button type="button" className="link-underline" onClick={() => jumpTo("funds")}>
                  {t.home.nextFunds} <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div>
              <div className="tour-photo-frame" style={{ aspectRatio: "16 / 10" }}>
                <img
                  src={MEDIA.harvest}
                  alt="Mothers harvesting fresh organic greens and marigolds from raised terrace beds"
                  referrerPolicy="no-referrer"
                />
              </div>
              <p className="tour-figure-caption">
                {lang === "ta"
                  ? "படம் 04 — தெற்கு மொட்டை மாடி இயற்கை காய்கறித் தோட்டம்."
                  : "Fig. 04 — South terrace organic kitchen garden tended daily after afternoon shifts."}
              </p>
            </div>
          </TourPanelReveal>
        </section>

        {/* ── 06. 18:30 WHERE EVERY RUPEE GOES ── */}
        <section id="tour-funds" className="tour-panel panel-funds ed-frame">
          <TourPanelReveal className="panel-split">
            <div className="stack-md">
              <div className="kicker kicker-accent">{t.home.fundsKicker}</div>
              <h2 className="h-section">{t.home.fundsTitle}</h2>
              <GouacheBrushUnderlineSvg className="ph3-brush-tight" opacity={0.56} />
              <p className="prose-body">{t.home.fundsBody}</p>

              <div className="surface-soft">
                <div className="flex-between" style={{ gap: 12, flexWrap: "wrap", alignItems: "baseline" }}>
                  <label htmlFor="home-sim-range" className="field-label">
                    {t.home.simLabel}
                  </label>
                  <span
                    className={`range-value-live${simDragging ? " is-dragging" : ""}`}
                    style={{ fontSize: 30 }}
                  >
                    {formatInr(simAmount)}
                  </span>
                </div>
                <div className="range-control">
                  <input
                    id="home-sim-range"
                    type="range"
                    min="500"
                    max="50000"
                    step="500"
                    value={simAmount}
                    onChange={(e) => setSimAmount(Number(e.target.value))}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSimDragging(true);
                    }}
                    onPointerUp={() => setSimDragging(false)}
                    onPointerCancel={() => setSimDragging(false)}
                    onBlur={() => setSimDragging(false)}
                    className="range-slider"
                    style={{ "--slider-pct": `${((simAmount - 500) / (50000 - 500)) * 100}%` }}
                  />
                  <div className="range-scale" aria-hidden="true">
                    <span>₹500</span>
                    <span>₹25,000</span>
                    <span>₹50,000</span>
                  </div>
                </div>
                <div className="meta-row mt-3">
                  <span className="tabular">~{mealsFunded.toLocaleString("en-IN")} {lang === "ta" ? "சூடான உணவுகள்" : "hot meals funded"}</span>
                  <span className="meta-sep">·</span>
                  <span className="tabular">~{kitsFunded.toLocaleString("en-IN")} {lang === "ta" ? "பள்ளித் தொகுப்பு" : `annual school kit${kitsFunded > 1 ? "s" : ""}`}</span>
                  <span className="meta-sep">·</span>
                  <span>80G</span>
                </div>
              </div>

              <div className="flex-row">
                <Link to="/transparency" className="btn btn-dark">
                  {t.home.openLedger}
                </Link>
                <Link to={`/donate?amount=${simAmount}`} className="btn btn-primary">
                  {t.nav.donate} {formatInr(simAmount)}
                </Link>
              </div>
            </div>

            <div className="surface stack-md ed-frame">
              <ContourHaloSvg
                rings={7}
                originX={340}
                originY={-20}
                startRadius={48}
                step={28}
                stroke="var(--ink)"
                baseOpacity={0.06}
                opacityStep={0.006}
              />
              <div className="flex-between ed-layer-content">
                <span style={{ fontSize: 13, fontWeight: 600 }}>{t.home.auditTitle}</span>
                <span style={{ fontSize: 12.5, color: "var(--muted)" }}>FY 2025–26</span>
              </div>
              {ALLOCATION_BUCKETS.map((bucket, idx) => {
                const value = Math.round((simAmount * bucket.pct) / 100);
                return (
                  <div key={bucket.id}>
                    <div className="flex-between" style={{ fontSize: 13.5, marginBottom: 6 }}>
                      <span>{bucket.name}</span>
                      <span className="tabular" style={{ fontWeight: 600 }}>
                        {bucket.pct}% · {formatInr(value)}
                      </span>
                    </div>
                    <AnimatedAllocBar pct={bucket.pct} color={bucket.color} delay={idx * 0.08} />
                  </div>
                );
              })}
              <div className="flex-row" style={{ fontSize: 12.5, color: "var(--muted)", paddingTop: 6, borderTop: "1px solid var(--rule)" }}>
                <ShieldCheck size={15} aria-hidden="true" style={{ color: "var(--forest-accent)" }} />
                <span>{t.home.fcraNote}</span>
              </div>
            </div>
          </TourPanelReveal>
        </section>

        {/* ── 07. 20:00 SPONSORS & FIELD VOICES ── */}
        <section id="tour-partners" className="tour-panel panel-partners">
          <TourPanelReveal style={{ width: "100%" }}>
            <div className="tour-band-head">
              <div>
                <div className="kicker">{t.home.partnersKicker}</div>
                <h2 className="h-section mt-2">
                  <Link to="/allies" className="panel-heading-link">
                    {t.home.partnersTitle}
                  </Link>
                </h2>
              </div>
              <div className="flex-row" style={{ gap: 18 }}>
                <Link to="/allies" className="link-underline">
                  {t.home.allPartners} <ArrowRight size={14} aria-hidden="true" />
                </Link>
                <Link to="/gallery#social" className="link-underline">
                  {t.home.fullSocial}
                </Link>
              </div>
            </div>

            <SponsorMarquee compact />

            <div className="testimonial-slot">
              <TestimonialCarousel compact />
            </div>
          </TourPanelReveal>
        </section>

        {/* ── 07B. COMMUNITY SEVA HIGHLIGHTS (Eye Camp, Temple Restoration, Tree Planting) ── */}
        <section id="tour-seva" className="tour-panel panel-seva">
          <TourPanelReveal style={{ width: "100%" }}>
            <div className="tour-band-head">
              <div>
                <div className="kicker kicker-accent">
                  {lang === "ta" ? "சமூக சேவைப் பணிகள் · தமிழ்நாடு" : "Community Seva · Tamil Nadu"}
                </div>
                <h2 className="h-section mt-2">
                  {lang === "ta" ? "நமது மூன்று சிறப்புப் பணிகள்" : "Serving sight, heritage & earth."}
                </h2>
              </div>
              <Link to="/programs" className="link-underline">
                {lang === "ta" ? "அனைத்துப் பணிகள்" : "All programs"} <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>

            <SevaThread
              items={COMMUNITY_SEVA_HIGHLIGHTS}
              lang={lang}
              controlRef={sevaCtrlRef}
              onPrevSection={() => jumpTo("partners")}
              onNextSection={() => jumpTo("closing")}
            />
          </TourPanelReveal>
        </section>

        {/* ── 08. 21:30 EVENING CLOSING & CALL TO GIVE ── */}
        <section id="tour-closing" className="tour-panel panel-closing ed-frame">
          <CornerDotMatrixSvg className="ph3-closing-dots" cols={5} rows={4} color="#F8F7F2" opacity={0.14} />
          <BotanicalLeafSilhouetteSvg className="ph3-closing-leaf" color="#F8F7F2" opacity={0.09} />
          <SparkleAccentSvg className="ph3-closing-sparkle" size={14} color="#F8F7F2" opacity={0.32} />
          <TourPanelReveal className="panel-split ed-layer-content">
            <div>
              <div className="tour-photo-frame" style={{ aspectRatio: "4 / 3" }}>
                <img
                  src={MEDIA.evening}
                  alt="Students and mentors studying beneath amber string lights at twilight"
                  referrerPolicy="no-referrer"
                />
              </div>
              <p className="tour-figure-caption" style={{ color: "var(--on-dark-muted)" }}>
                {lang === "ta"
                  ? "படம் 05 — மாலை விளக்கொளி வழிகாட்டல் வட்டம், 10-ஆம் வகுப்பு மாணவர்கள்."
                  : "Fig. 05 — Evening lantern mentorship circle, Grade 10 scholarship cohort."}
              </p>
            </div>

            <div className="stack-md">
              <div className="kicker kicker-light">{t.home.closingKicker}</div>
              <h2 className="h-section" style={{ color: "var(--ivory)" }}>
                {t.home.closingTitle}
              </h2>
              <GouacheBrushUnderlineSvg className="ph3-brush-tight" color="var(--terracotta)" opacity={0.82} />
              <p style={{ fontSize: 15.5, lineHeight: 1.7, color: "var(--on-dark-muted)", maxWidth: "50ch" }}>
                {t.home.closingBody}
              </p>
              <div className="flex-row mt-2">
                <Link to="/donate" className="btn btn-primary">
                  {t.home.donateBtn}
                </Link>
                <Link to="/donate?tab=direct" className="btn btn-outline-light">
                  {t.home.bankBtn}
                </Link>
              </div>
              <div
                className="flex-row mt-2"
                style={{
                  paddingTop: 18,
                  borderTop: "1px solid var(--rule-dark)",
                  fontSize: 14,
                  color: "var(--ivory)",
                }}
              >
                <Phone size={16} aria-hidden="true" style={{ color: "#E6C17A" }} />
                <span>{t.home.helpline}:</span>
                <a href={`tel:${TRUST.whatsapp}`} className="tabular" style={{ textDecoration: "underline", textUnderlineOffset: 4 }}>
                  {TRUST.helpline}
                </a>
              </div>
              <SocialLinks variant="dark" compact className="mt-1" />
            </div>
          </TourPanelReveal>
        </section>

        {/* Closing horizontal footer panel */}
        <footer className="tour-footer-panel">
          <div>
            <div className="flex-row">
              <BrandMark size={26} />
              <span className="font-display" style={{ fontSize: 28, fontWeight: 700, color: "var(--ivory)" }}>
                {t.brand}
              </span>
            </div>
            <p className="mt-3" style={{ fontSize: 14, color: "var(--on-dark-muted)", maxWidth: "40ch" }}>
              {t.tagline}.
            </p>
            <div className="flex-row mt-4" style={{ flexWrap: "wrap", gap: 10 }}>
              <LanguageToggle compact dark />
              <PWAInstallButton dark />
            </div>
            <SocialLinks variant="dark" compact className="mt-4" />
          </div>

          <div className="grid-2" style={{ gap: 28 }}>
            <div>
              <div className="kicker kicker-light">{t.footer.explore}</div>
              <div className="footer-links">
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
                <Link to="/admin">{t.drawer.routes["/admin"][0]}</Link>
                <Link to="/contact">{t.drawer.routes["/contact"][0]}</Link>
              </div>
            </div>
          </div>

          <div className="flex-between" style={{ paddingTop: 20, borderTop: "1px solid var(--rule-dark)", fontSize: 13, color: "var(--on-dark-muted)" }}>
            <span>{t.footer.note}</span>
            <button
              type="button"
              className="flex-row"
              style={{ color: "var(--ivory)", fontSize: 13 }}
              onClick={() => jumpTo("gate")}
            >
              <ArrowLeft size={14} aria-hidden="true" /> {t.home.replay}
            </button>
          </div>
        </footer>
      </main>

      {/* Bottom progress rail & chapter jump dock (desktop only) */}
      <div className="tour-progress-track" aria-hidden="true">
        <motion.div
          className="tour-progress-bar"
          style={{ scaleX: smoothRail }}
        />
      </div>

      <AnimatePresence>
        {rail.pastHero && (
          <motion.nav
            className="tour-dock"
            aria-label="Tour chapters"
            initial={{ opacity: 0, y: 18, x: "-50%" }}
            animate={{ opacity: 1, y: 0, x: "-50%" }}
            exit={{ opacity: 0, y: 14, x: "-50%" }}
            transition={{ duration: 0.36, ease: EDITORIAL_EASE }}
          >
            {TOUR_DOCK.map((item, idx) => {
              const isActive = activeStop === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`tour-dock-btn${isActive ? " active" : ""}`}
                  onClick={() => jumpTo(item.id)}
                >
                  {isActive && (
                    <motion.span
                      layoutId="tour-dock-active-pill"
                      className="tour-dock-pill"
                      transition={{ type: "spring", stiffness: 360, damping: 32 }}
                    />
                  )}
                  {t.home.dock[idx] || item.label}
                </button>
              );
            })}
          </motion.nav>
        )}
      </AnimatePresence>

      <div className="tour-edge-nav" aria-label="Horizontal tour controls">
        <button
          type="button"
          className="circle-btn circle-btn-dark"
          aria-label="Scroll left"
          disabled={!rail.canPrev}
          onClick={() => {
            if (activeStop === "seva" && sevaCtrlRef.current?.stepPrev) {
              sevaCtrlRef.current.stepPrev();
              return;
            }
            scrollStageBy(-Math.min(780, window.innerWidth * 0.72));
          }}
        >
          <ArrowLeft size={18} />
        </button>
        <button
          type="button"
          className="circle-btn circle-btn-dark"
          aria-label="Scroll right"
          disabled={!rail.canNext}
          onClick={() => {
            if (activeStop === "seva" && sevaCtrlRef.current?.stepNext) {
              sevaCtrlRef.current.stepNext();
              return;
            }
            scrollStageBy(Math.min(780, window.innerWidth * 0.72));
          }}
        >
          <ArrowRight size={18} />
        </button>
      </div>
    </>
  );
}
