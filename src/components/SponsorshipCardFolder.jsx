import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowDownRight, Eye, EyeOff } from "lucide-react";
import { ALLOCATION_BUCKETS, TRUST } from "../data/trustData";
import { EDITORIAL_EASE } from "./MotionPrimitives";
import { triggerHaptic } from "../lib/touchEffects";

const CONTOUR_RADII = Array.from({ length: 12 }, (_, idx) => 54 + idx * 26);

const FOLDER_SPRING = {
  type: "spring",
  stiffness: 340,
  damping: 29,
  mass: 0.9,
};

function getImpactSummary(tier, price, currency, isTa) {
  const inrApprox = currency === "USD" ? price * TRUST.usdToInr : price;
  const meals = Math.max(1, Math.floor((inrApprox * 0.34) / TRUST.costPerMealInr));
  if (tier.id === "tier-meals-day") {
    return isTa ? "50 சூடான மதிய உணவுகள்" : "50 warm midday meals";
  }
  if (tier.id === "tier-kit") {
    return isTa ? "1 முழு ஆண்டு பள்ளித் தொகுப்பு" : "1 full-year school kit";
  }
  if (tier.id === "tier-child-year") {
    return isTa ? "12 மாத கல்வி, உணவு, பராமரிப்பு" : "12 months of school, food & care";
  }
  return isTa
    ? `சுமார் ${meals} உணவுகள் + வகுப்பறைப் பொருட்கள்`
    : `~${meals} meals + classroom care`;
}

function getFocusedBuckets(fundId) {
  if (fundId === "nutrition") {
    return [
      { id: "nutrition", name: "Midday Nutrition", nameTa: "மதிய உணவு", pct: 86, color: "#EE8137" },
      { id: "operations", name: "Audit & Care", nameTa: "தணிக்கை", pct: 14, color: "#2D5A45" },
    ];
  }
  if (fundId === "education") {
    return [
      { id: "education", name: "Books & Uniforms", nameTa: "புத்தகம் & சீருடை", pct: 86, color: "#2D5A45" },
      { id: "operations", name: "Audit & Care", nameTa: "தணிக்கை", pct: 14, color: "#C28725" },
    ];
  }
  return ALLOCATION_BUCKETS.slice(0, 4).map((b) => ({
    id: b.id,
    name: b.name.split(" ")[0],
    nameTa:
      b.id === "nutrition"
        ? "மதிய உணவு"
        : b.id === "education"
          ? "கல்வி"
          : b.id === "community"
            ? "சமூகம்"
            : "நலன்",
    pct: b.pct,
    color: b.color,
  }));
}

export function SponsorshipCardFolder({
  tier,
  index = 0,
  selected = false,
  open = false,
  detailsVisible = false,
  priceLabel,
  frequencyLabel,
  lang = "en",
  onPress,
  onToggleDetails,
  onProceed,
}) {
  const isTa = lang === "ta";
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return;
    setReducedMotion(mq.matches);
    const handler = (e) => setReducedMotion(e.matches);
    mq.addEventListener?.("change", handler);
    return () => mq.removeEventListener?.("change", handler);
  }, []);

  const title = isTa ? tier.titleTa : tier.titleEn;
  const badge = isTa ? tier.badgeTa : tier.badgeEn;
  const desc = isTa ? tier.descTa : tier.descEn;
  const buckets = getFocusedBuckets(tier.fundId);
  const priceNumber = priceLabel.replace(/[^\d.,]/g, "");
  const impactLine = getImpactSummary(
    tier,
    Number(priceNumber.replace(/,/g, "")) || 0,
    priceLabel.includes("$") ? "USD" : "INR",
    isTa
  );

  return (
    <motion.div
      className={`giving-folder${selected ? " is-selected" : ""}${open ? " is-open" : ""}`}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.45, delay: index * 0.055, ease: EDITORIAL_EASE }}
    >
      {/* Back liner of the stitched linen folder */}
      <div className="giving-folder-liner" aria-hidden="true" />

      {/* Main interactive card face that lifts forward out of the pocket */}
      <motion.div
        className="giving-folder-card-layer"
        animate={
          reducedMotion
            ? { y: 0, scale: 1 }
            : open
              ? { y: -20, scale: 1.018 }
              : { y: 0, scale: 1 }
        }
        whileHover={reducedMotion ? undefined : open ? { y: -23, scale: 1.022 } : { y: -6 }}
        transition={reducedMotion ? { duration: 0.15 } : FOLDER_SPRING}
      >
        <button
          type="button"
          className="giving-folder-card-btn"
          aria-expanded={open}
          aria-label={
            isTa
              ? `${title}, ${priceLabel} / ${frequencyLabel} ${open ? "தேர்ந்தெடுக்கப்பட்டது" : "தேர்ந்தெடுக்கவும்"}`
              : `${open ? "Tuck back" : "Select and lift"} ${title}, ${priceLabel} per ${frequencyLabel}`
          }
          onClick={() => {
            triggerHaptic(8);
            onPress?.();
          }}
        >
          <img
            src={tier.image}
            alt={title}
            className="giving-folder-photo"
            referrerPolicy="no-referrer"
          />

          {/* Subtle archival topographic contour lines */}
          <svg
            aria-hidden="true"
            viewBox="0 0 360 225"
            className="giving-folder-contours"
            preserveAspectRatio="xMidYMid slice"
          >
            {CONTOUR_RADII.map((r, i) => (
              <circle
                key={r}
                cx="-16"
                cy="-14"
                r={r}
                fill="none"
                stroke="#f8f7f2"
                strokeOpacity={Math.max(0.05, 0.24 - i * 0.015)}
                strokeWidth="1"
              />
            ))}
          </svg>

          {/* Measured contrast scrim */}
          <div className="giving-folder-scrim" aria-hidden="true" />

          {/* Top metadata line directly on lifted card face */}
          <div className="giving-folder-card-top">
            <span className="giving-folder-card-eyebrow">{badge}</span>
            <span className="giving-folder-card-amount tabular">{priceLabel}</span>
          </div>

          {/* Rolling / crossfade Impact Breakdown overlay toggled by eye button */}
          <AnimatePresence>
            {detailsVisible && (
              <motion.div
                key="impact-breakdown"
                className="giving-folder-breakdown"
                initial={{ opacity: 0, y: reducedMotion ? 0 : 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: reducedMotion ? 0 : 8 }}
                transition={{ duration: reducedMotion ? 0.12 : 0.24, ease: EDITORIAL_EASE }}
              >
                <div className="giving-folder-breakdown-title">
                  {isTa ? "தணிக்கை செய்யப்பட்ட பயன்பாடு" : "Audited Gift Breakdown"}
                </div>
                <div className="giving-folder-breakdown-impact">{impactLine}</div>
                <div className="giving-folder-bars">
                  {buckets.map((b) => (
                    <div key={b.id} className="giving-folder-bar-row">
                      <span className="giving-folder-bar-label">{isTa ? b.nameTa : b.name}</span>
                      <span className="giving-folder-bar-track">
                        <span
                          className="giving-folder-bar-fill"
                          style={{ width: `${b.pct}%`, backgroundColor: b.color }}
                        />
                      </span>
                      <span className="giving-folder-bar-pct tabular">{b.pct}%</span>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </button>
      </motion.div>

      {/* Stitched linen purse pocket that compresses into its bottom seam on lift */}
      <motion.div
        className="giving-folder-pocket"
        animate={
          reducedMotion
            ? { opacity: open ? 0.94 : 1, scaleY: 1, y: 0 }
            : open
              ? { y: 8, scaleY: 0.935, opacity: 0.98 }
              : { y: 0, scaleY: 1, opacity: 1 }
        }
        transition={reducedMotion ? { duration: 0.15 } : FOLDER_SPRING}
        style={{ transformOrigin: "bottom center" }}
      >
        {/* Curved arched thumb-notch seam */}
        <svg
          aria-hidden="true"
          viewBox="0 0 360 22"
          className="giving-folder-seam-svg"
          preserveAspectRatio="none"
        >
          <path
            d="M0,22 L0,10 C118,10 132,20 180,20 C228,20 242,10 360,10 L360,22 Z"
            fill="currentColor"
          />
          <path
            d="M12,13.5 C120,13.5 135,21.5 180,21.5 C225,21.5 240,13.5 348,13.5"
            fill="none"
            stroke="var(--folder-stitch)"
            strokeWidth="1.2"
            strokeDasharray="4 4"
            strokeLinecap="round"
          />
        </svg>

        <div className="giving-folder-pocket-body">
          <div
            className="giving-folder-text-area"
            onClick={() => {
              triggerHaptic(8);
              onPress?.();
            }}
          >
            <div className="giving-folder-title-row">
              <span className="giving-folder-title font-display">{title}</span>
              {selected && (
                <span className="giving-folder-status">
                  {isTa ? "தேர்வு" : "Selected"}
                </span>
              )}
            </div>
            <p className="giving-folder-desc">{desc}</p>
          </div>

          <div className="giving-folder-footer">
            <div className="giving-folder-price tabular">
              <span>{priceLabel}</span>
              <span className="giving-folder-freq">/ {frequencyLabel}</span>
            </div>

            <div className="giving-folder-actions">
              <button
                type="button"
                className={`giving-folder-icon-btn${detailsVisible ? " is-active" : ""}`}
                aria-pressed={detailsVisible}
                aria-label={
                  detailsVisible
                    ? isTa ? `${title} விவரத்தை மறை` : `Hide impact split for ${title}`
                    : isTa ? `${title} பயன்பாடு காண்க` : `Show impact split for ${title}`
                }
                title={isTa ? "பயன்பாடு விவரம்" : "Impact breakdown"}
                onClick={(e) => {
                  e.stopPropagation();
                  triggerHaptic(6);
                  onToggleDetails?.();
                }}
              >
                {detailsVisible ? (
                  <EyeOff size={15} aria-hidden="true" />
                ) : (
                  <Eye size={15} aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                className="giving-folder-icon-btn giving-folder-go-btn"
                aria-label={
                  isTa ? `${title} நன்கொடைக்குச் செல்லவும்` : `Continue to donate with ${title}`
                }
                title={isTa ? "நன்கொடை படிவத்திற்கு" : "Continue to form"}
                onClick={(e) => {
                  e.stopPropagation();
                  triggerHaptic(8);
                  onProceed?.();
                }}
              >
                <ArrowDownRight size={15} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
