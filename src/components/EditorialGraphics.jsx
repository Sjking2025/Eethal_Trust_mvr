import React from "react";

/**
 * Shared editorial vector primitives for the 5-layer donor graphic system
 * (Layer 1 whisper micro-textures, Layer 2 geometric structural arcs,
 * Layer 3 circular portrait frames, Layer 4 dry-brush rules, sparkles & highlights).
 *
 * All decorative SVGs stay ultra-lightweight (< 2 KB combined), non-interactive
 * (`pointer-events: none`), and hidden from assistive technology (`aria-hidden="true"`).
 */

/**
 * Layer 1 — Concentric radial contour arcs for subtle archival topographic depth.
 */
export function ContourHaloSvg({
  className = "",
  rings = 10,
  originX = -16,
  originY = -14,
  startRadius = 52,
  step = 26,
  stroke = "currentColor",
  baseOpacity = 0.22,
  opacityStep = 0.015,
  viewBox = "0 0 360 225",
  preserveAspectRatio = "xMidYMid slice",
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox={viewBox}
      className={`ed-layer-texture ed-contour-halo ${className}`.trim()}
      preserveAspectRatio={preserveAspectRatio}
      fill="none"
    >
      {Array.from({ length: rings }, (_, idx) => {
        const radius = startRadius + idx * step;
        const opacity = Math.max(0.04, Number((baseOpacity - idx * opacityStep).toFixed(3)));
        return (
          <circle
            key={radius}
            cx={originX}
            cy={originY}
            r={radius}
            stroke={stroke}
            strokeOpacity={opacity}
            strokeWidth="1"
          />
        );
      })}
    </svg>
  );
}

/**
 * Layer 1 — Structured dot-grid matrix tucked into open corner negative space.
 */
export function CornerDotMatrixSvg({
  className = "",
  cols = 6,
  rows = 4,
  spacing = 14,
  radius = 2,
  color = "currentColor",
  opacity = 0.16,
}) {
  const width = Math.max(16, (cols - 1) * spacing + radius * 4);
  const height = Math.max(16, (rows - 1) * spacing + radius * 4);
  const pad = radius * 2;

  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className={`ed-layer-texture ed-dot-matrix ${className}`.trim()}
      fill="none"
    >
      {Array.from({ length: rows }, (_, rIdx) =>
        Array.from({ length: cols }, (_, cIdx) => (
          <circle
            key={`${rIdx}-${cIdx}`}
            cx={pad + cIdx * spacing}
            cy={pad + rIdx * spacing}
            r={radius}
            fill={color}
            fillOpacity={opacity}
          />
        ))
      )}
    </svg>
  );
}

/**
 * Layer 1 — Subtle Tamil Nadu courtyard botanical sprig silhouette for warm edge framing.
 */
export function BotanicalLeafSilhouetteSvg({
  className = "",
  color = "currentColor",
  opacity = 0.12,
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 180 220"
      className={`ed-layer-texture ed-leaf-silhouette ${className}`.trim()}
      fill="none"
    >
      <path
        d="M168 212 C136 164, 114 114, 92 22"
        stroke={color}
        strokeOpacity={Math.min(0.28, opacity + 0.06)}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M108 88 C74 82, 52 58, 48 34 C78 38, 102 58, 108 88 Z"
        fill={color}
        fillOpacity={opacity}
      />
      <path
        d="M114 96 C144 82, 166 56, 168 30 C140 40, 120 66, 114 96 Z"
        fill={color}
        fillOpacity={opacity}
      />
      <path
        d="M126 140 C86 134, 62 108, 56 80 C90 88, 116 110, 126 140 Z"
        fill={color}
        fillOpacity={opacity}
      />
      <path
        d="M134 150 C162 134, 176 112, 176 86 C152 96, 138 122, 134 150 Z"
        fill={color}
        fillOpacity={opacity}
      />
    </svg>
  );
}

/**
 * Layer 2 — Bold open geometric ring arc backdrop anchored behind feature compositions.
 */
export function EditorialRingArc({
  className = "",
  tone = "terracotta",
  position = "top-left",
}) {
  return (
    <div
      aria-hidden="true"
      className={`ed-layer-shape ed-ring-arc ed-ring-arc--${tone} ed-ring-arc--${position} ${className}`.trim()}
    />
  );
}

/**
 * Layer 3 — Tactile circular portrait frame with crisp ivory rim and optional satellite orb.
 */
export function CircularPortraitFrame({
  src,
  alt,
  className = "",
  badge = null,
  badgePosition = "top-right",
  featherEdge = false,
}) {
  return (
    <div
      className={`ed-layer-subject ed-portrait-wrap${featherEdge ? " is-feathered" : ""} ${className}`.trim()}
    >
      <div className="ed-portrait-frame">
        <img src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" />
      </div>
      {badge && (
        <div
          aria-hidden="true"
          className={`ed-layer-content ed-satellite-orb ed-satellite-orb--${badgePosition}`}
        >
          {badge}
        </div>
      )}
    </div>
  );
}

/**
 * Layer 4 — Organic dry-brush underline beneath major editorial display headlines.
 */
export function GouacheBrushUnderlineSvg({
  className = "",
  color = "var(--terracotta)",
  opacity = 0.68,
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 240 12"
      fill="none"
      className={`ed-brush-underline ${className}`.trim()}
    >
      <path
        d="M3 8.5 C 62 3.5, 148 3, 237 7.5"
        stroke={color}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeOpacity={opacity}
      />
    </svg>
  );
}

/**
 * Layer 4 — Quiet 4-point hollow cross-sparkle accent for negative space balance.
 */
export function SparkleAccentSvg({
  className = "",
  size = 16,
  color = "currentColor",
  opacity = 0.38,
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`ed-layer-texture ed-sparkle ${className}`.trim()}
    >
      <path
        d="M12 2V8M12 16V22M2 12H8M16 12H22"
        stroke={color}
        strokeOpacity={opacity}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Layer 4 — High-contrast inline highlight strip for emphasizing key donor action phrases.
 */
export function HighlightPhraseStrip({ children, tone = "deep", className = "" }) {
  return (
    <span className={`ed-highlight-strip ed-highlight-strip--${tone} ${className}`.trim()}>
      {children}
    </span>
  );
}
