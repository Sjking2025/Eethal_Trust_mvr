import React, { useRef, useState } from "react";
import {
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
} from "framer-motion";
import {
  CheckCircle2,
  FileSpreadsheet,
  HeartHandshake,
  Landmark,
  PieChart,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

const STAGES = {
  en: [
    {
      step: "01",
      title: "Your Gift",
      desc: "Every kindness is logged with an instant receipt.",
      detail: "Instant 80G PDF",
      tone: "warm",
      threshold: 0.14,
      Icon: HeartHandshake,
    },
    {
      step: "02",
      title: "Safe Banking",
      desc: "INR and foreign gifts sit in separate bank accounts.",
      detail: "Zero cross-mixing",
      tone: "cool",
      threshold: 0.39,
      Icon: Landmark,
    },
    {
      step: "03",
      title: "Clear Split",
      desc: "Food 34%, Classes 32%, Care 18%, Health 9%.",
      detail: "86% direct impact",
      tone: "warm",
      threshold: 0.64,
      Icon: PieChart,
    },
    {
      step: "04",
      title: "Open Proof",
      desc: "Payments to farmers, teachers & clinics logged openly.",
      detail: "Public voucher book",
      tone: "cool",
      threshold: 0.88,
      Icon: FileSpreadsheet,
    },
  ],
  ta: [
    {
      step: "01",
      title: "உங்கள் உதவி",
      desc: "அன்போடு அளிக்கும் எந்தத் தொகையும் ரசீதுடன் பதிவாகும்.",
      detail: "உடனடி 80G ரசீது",
      tone: "warm",
      threshold: 0.14,
      Icon: HeartHandshake,
    },
    {
      step: "02",
      title: "வங்கிப் பாதுகாப்பு",
      desc: "உள்நாட்டு & வெளிநாட்டு நிதி தனித்தனி கணக்குகளில் சேரும்.",
      detail: "கலப்பு இல்லை",
      tone: "cool",
      threshold: 0.39,
      Icon: Landmark,
    },
    {
      step: "03",
      title: "நேரடிப் பகிர்வு",
      desc: "உணவு 34%, கல்வி 32%, சமூகம் 18%, நலம் 9%.",
      detail: "86% நேரடிப் பயன்",
      tone: "warm",
      threshold: 0.64,
      Icon: PieChart,
    },
    {
      step: "04",
      title: "திறந்த கணக்கு",
      desc: "விவசாயி, ஆசிரியர், மருத்துவச் செலவு அனைத்தும் இங்கே.",
      detail: "ஒளிவற்ற பதிவேடு",
      tone: "cool",
      threshold: 0.88,
      Icon: FileSpreadsheet,
    },
  ],
};

// Pure C1-continuous sinusoidal SVG curve passing through:
// Origin (0, 84) -> Crest 1 (150, 20) -> Inflect (300, 84) -> Trough 2 (450, 148)
// -> Inflect (600, 84) -> Crest 3 (750, 20) -> Inflect (900, 84) -> Trough 4 (1050, 148) -> End (1200, 84)
const ROADMAP_PATH_D = [
  "M 0 84",
  "C 55 46, 95 20, 150 20",
  "S 245 46, 300 84",
  "S 395 148, 450 148",
  "S 545 122, 600 84",
  "S 695 20, 750 20",
  "S 845 46, 900 84",
  "S 995 148, 1050 148",
  "S 1145 122, 1200 84",
].join(" ");

const CHECKPOINTS = [
  { cx: 150, cy: 20, tone: "warm", threshold: 0.14 },
  { cx: 450, cy: 148, tone: "cool", threshold: 0.39 },
  { cx: 750, cy: 20, tone: "warm", threshold: 0.64 },
  { cx: 1050, cy: 148, tone: "cool", threshold: 0.88 },
];

/**
 * Scroll-driven forward roadmap illustrating how donor contributions flow
 * continuously from initial receipt through segregated banking and clear allocation
 * into verified public field vouchers.
 */
export function ContributionSineWave({ lang = "en" }) {
  const isTa = lang === "ta";
  const reduced = useReducedMotion();
  const stages = isTa ? STAGES.ta : STAGES.en;

  const sectionRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start 86%", "start 14%"],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    mass: 0.4,
    restDelta: 0.002,
  });

  const [progress, setProgress] = useState(() => (reduced ? 1 : 0));

  useMotionValueEvent(smoothProgress, "change", (latest) => {
    if (reduced) return;
    setProgress(Math.min(1, Math.max(0, latest)));
  });

  const effectiveProgress = reduced ? 1 : Math.min(1, Math.max(0, progress));
  const reachedFinish = effectiveProgress >= 0.94;

  function renderStageCard(stage, active) {
    return (
      <div className={`roadmap-card roadmap-card--${stage.tone}${active ? " is-active" : ""}`}>
        <div className="roadmap-card-top">
          <span className="roadmap-step-num font-display tabular">{stage.step}</span>
          <span className={`roadmap-pill roadmap-pill--${stage.tone}`}>{stage.detail}</span>
        </div>
        <h3 className="h-card roadmap-card-title">{stage.title}</h3>
        <p className="roadmap-card-desc">{stage.desc}</p>
      </div>
    );
  }

  return (
    <section
      ref={sectionRef}
      aria-labelledby="how-help-moves-heading"
      className="band band-ivory mt-8 roadmap-band"
    >
      <div className="container">
        <div className="flex-between" style={{ gap: 16 }}>
          <div>
            <div className="kicker kicker-accent">
              {isTa ? "நம்பிக்கையின் பயணம்" : "How Your Help Moves"}
            </div>
            <h2 id="how-help-moves-heading" className="h-section mt-2">
              {isTa ? "நான்கு எளிய படிகள்" : "Four clear steps"}
            </h2>
            <svg className="sine-brush-underline" viewBox="0 0 240 12" fill="none" aria-hidden="true">
              <path
                d="M3 8.5 C 62 3.5, 148 3, 237 7.5"
                stroke="var(--terracotta)"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeOpacity="0.68"
              />
            </svg>
          </div>
          <div className="roadmap-meta-cluster">
            <div className="meta-row">
              <ShieldCheck size={16} aria-hidden="true" style={{ color: "var(--forest-accent)" }} />
              <span>{isTa ? "தனித்தனி உள்நாட்டு & FCRA கணக்கு" : "Segregated INR & FCRA"}</span>
            </div>
            <span className="roadmap-live-pct tabular" aria-hidden="true">
              {isTa ? "பயணம்" : "Roadmap"} · {Math.round(Math.min(1, Math.max(0, effectiveProgress)) * 100)}%
            </span>
          </div>
        </div>

        {/* Desktop Forward Sine-Wave Roadmap */}
        <div className="roadmap-desktop">
          {/* Top Cards: Checkpoints 01 & 03 aligned cleanly over columns 1 & 3 */}
          <div className="roadmap-cards-row roadmap-cards-row--top">
            <div className="roadmap-slot">
              {renderStageCard(stages[0], effectiveProgress >= stages[0].threshold)}
            </div>
            <div className="roadmap-slot" aria-hidden="true" />
            <div className="roadmap-slot">
              {renderStageCard(stages[2], effectiveProgress >= stages[2].threshold)}
            </div>
            <div className="roadmap-slot" aria-hidden="true" />
          </div>

          {/* Synchronized Wave Canvas (exact aspect ratio 1248:168, aligned to 4x 300-unit columns) */}
          <div className="roadmap-wave-wrap">
            <svg
              className="roadmap-wave-svg"
              viewBox="-24 0 1248 168"
              fill="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="et-roadmap-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#B35334" />
                  <stop offset="50%" stopColor="#C28725" />
                  <stop offset="100%" stopColor="#1F6B54" />
                </linearGradient>
              </defs>

              {/* Soft Background Dotted Guide Rail */}
              <path
                d={ROADMAP_PATH_D}
                stroke="var(--ink)"
                strokeOpacity="0.16"
                strokeWidth="3"
                strokeDasharray="6 8"
                strokeLinecap="round"
              />

              {/* Scroll-Driven Animated Forward Path (Start -> Finish) */}
              <motion.path
                d={ROADMAP_PATH_D}
                stroke="url(#et-roadmap-grad)"
                strokeWidth="4.25"
                strokeLinecap="round"
                style={{ pathLength: reduced ? 1 : smoothProgress }}
              />

              {/* Vertical hairline stems linking cards to crest/trough nodes */}
              <line x1="150" y1="0" x2="150" y2="20" stroke="var(--terracotta)" strokeOpacity={effectiveProgress >= 0.14 ? 0.55 : 0.2} strokeWidth="2" />
              <line x1="450" y1="148" x2="450" y2="168" stroke="var(--forest-accent)" strokeOpacity={effectiveProgress >= 0.39 ? 0.55 : 0.2} strokeWidth="2" />
              <line x1="750" y1="0" x2="750" y2="20" stroke="var(--terracotta)" strokeOpacity={effectiveProgress >= 0.64 ? 0.55 : 0.2} strokeWidth="2" />
              <line x1="1050" y1="148" x2="1050" y2="168" stroke="var(--forest-accent)" strokeOpacity={effectiveProgress >= 0.88 ? 0.55 : 0.2} strokeWidth="2" />

              {/* Origin Start Node (x=0, y=84) */}
              <circle cx="0" cy="84" r="9.5" fill="var(--terracotta)" fillOpacity="0.18" />
              <circle cx="0" cy="84" r="5" fill="var(--terracotta)" stroke="var(--ivory)" strokeWidth="2" />

              {/* Crest & Trough Milestone Nodes */}
              {CHECKPOINTS.map((cp) => {
                const lit = effectiveProgress >= cp.threshold;
                const strokeCol = cp.tone === "warm" ? "var(--terracotta)" : "var(--forest-accent)";
                return (
                  <g key={`${cp.cx}-${cp.cy}`}>
                    {lit && (
                      <circle
                        cx={cp.cx}
                        cy={cp.cy}
                        r="13"
                        fill={strokeCol}
                        fillOpacity="0.16"
                      />
                    )}
                    <circle
                      cx={cp.cx}
                      cy={cp.cy}
                      r="6.5"
                      fill={lit ? strokeCol : "var(--ivory)"}
                      stroke={strokeCol}
                      strokeWidth="3"
                    />
                  </g>
                );
              })}

              {/* Finish Checkpoint Node (x=1200, y=84) */}
              <circle
                cx="1200"
                cy="84"
                r="12"
                fill={reachedFinish ? "var(--forest-accent)" : "var(--ivory)"}
                fillOpacity={reachedFinish ? 0.2 : 1}
              />
              <circle
                cx="1200"
                cy="84"
                r="7"
                fill={reachedFinish ? "var(--forest-accent)" : "var(--ivory)"}
                stroke="var(--forest-accent)"
                strokeWidth="3"
              />
            </svg>

            {/* Perfectly Centered Floating Liquid Glass Medallions inside each Wave Pocket */}
            <div className="roadmap-medallions-overlay" aria-hidden="true">
              {stages.map((stage, idx) => {
                const Icon = stage.Icon;
                const lit = effectiveProgress >= stage.threshold;
                const leftPct = ((CHECKPOINTS[idx].cx + 24) / 1248) * 100;
                const isCrest = idx % 2 === 0;
                return (
                  <div
                    key={stage.step}
                    className={`roadmap-medallion roadmap-medallion--${stage.tone}${lit ? " is-reached" : ""}`}
                    style={{
                      left: `${leftPct}%`,
                      top: isCrest ? "58%" : "42%",
                    }}
                  >
                    <Icon size={23} strokeWidth={1.85} />
                  </div>
                );
              })}
            </div>

            {/* Start / Finish Micro-Labels */}
            <span className="roadmap-edge-badge roadmap-edge-badge--start" aria-hidden="true">
              <Sparkles size={11} />
              {isTa ? "தொடக்கம்" : "Start"}
            </span>
            <span
              className={`roadmap-edge-badge roadmap-edge-badge--end${reachedFinish ? " is-reached" : ""}`}
              aria-hidden="true"
            >
              <CheckCircle2 size={12} />
              {isTa ? "முழு வெளிப்படை" : "Audited"}
            </span>
          </div>

          {/* Bottom Cards: Checkpoints 02 & 04 aligned cleanly under columns 2 & 4 */}
          <div className="roadmap-cards-row roadmap-cards-row--bottom">
            <div className="roadmap-slot" aria-hidden="true" />
            <div className="roadmap-slot">
              {renderStageCard(stages[1], effectiveProgress >= stages[1].threshold)}
            </div>
            <div className="roadmap-slot" aria-hidden="true" />
            <div className="roadmap-slot">
              {renderStageCard(stages[3], effectiveProgress >= stages[3].threshold)}
            </div>
          </div>
        </div>

        {/* Mobile & Tablet Vertical Scroll-Animated Roadmap (<= 900px) */}
        <ol className="roadmap-mobile" aria-label={isTa ? "நான்கு எளிய படிகள்" : "Four clear steps"}>
          <div className="roadmap-mobile-rail" aria-hidden="true">
            <motion.span
              className="roadmap-mobile-fill"
              style={{ scaleY: reduced ? 1 : smoothProgress }}
            />
          </div>
          {stages.map((stage) => {
            const Icon = stage.Icon;
            const lit = effectiveProgress >= stage.threshold;
            return (
              <li key={stage.step} className="roadmap-mobile-item">
                <div
                  className={`roadmap-medallion roadmap-medallion--mobile roadmap-medallion--${stage.tone}${lit ? " is-reached" : ""}`}
                  aria-hidden="true"
                >
                  <Icon size={22} strokeWidth={1.85} />
                </div>
                {renderStageCard(stage, lit)}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
