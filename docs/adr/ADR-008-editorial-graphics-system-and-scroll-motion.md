# ADR-008: Vector Editorial Graphics System, Scroll-Synced Roadmap Geometry & Motion Invariants

**Status:** Accepted
**Date:** 2026-12-26
**Issue:** N/A (Establishes reusable `donor-editorial-graphics` UI architecture & motion correctness across `ET_prod`)

## Context

To transform `ET_prod` from static cards into an empathetic digital trust experience (`docs/master-srs-v1.0.md`) without sacrificing Lighthouse performance, Tamil script legibility, or WCAG 2.2 AA contrast:
1. Multiple routes needed unified micro-textures (contour halos, dot matrices, foliage silhouettes), geometric structural rings, circular portrait framing with frosted Liquid Glass satellite badges, and dry-brush headline accents without introducing heavy raster PNG assets.
2. Initial implementations of scroll-driven SVG tracks (`ContributionSineWave`), dynamically filtered grids (`SponsorsPage`), horizontal tour panels (`HomeTour`), and `scaleX(0)` entry animations (`AnimatedAllocBar` / `EditorialRuleDraw`) exposed CSS coordinate drift and IntersectionObserver traps.

## Decision

1. **Inline Vector Editorial Primitives & 5-Layer Z-Index Stack (`src/components/EditorialGraphics.jsx`):**
   - Centralize `< 2 KB` inline SVGs (`ContourHaloSvg`, `CornerDotMatrixSvg`, `BotanicalLeafSilhouetteSvg`, `EditorialRingArc`, `CircularPortraitFrame`, `GouacheBrushUnderlineSvg`, `SparkleAccentSvg`, `HighlightPhraseStrip`) under `.ed-frame` Layer `0 → 4` (`pointer-events: none; aria-hidden="true"` on all decorations; `--deep` / `#1B4D46` / `--terracotta-dark` palette harmonized for `>= 4.5:1` contrast and EN/TA typography).
   - Mark `.tour-panel > *:not(.ed-layer-texture):not(.ed-layer-shape):not(.ed-sparkle)` in `src/ankur.css` so decorative children inside horizontal tour panels retain intrinsic bounds instead of inheriting `100%` flex panel height.
2. **Exact-Ratio Scroll-Driven Forward Sine-Wave Roadmap (`src/components/ContributionSineWave.jsx`):**
   - Render a continuous $C^1$ cubic-bezier path (`viewBox="-24 0 1248 168"`) locked to `aspect-ratio: 1248 / 168` aligned directly over a `gap: 0` 4-column desktop grid (`width: calc(100% * 1200 / 1248)`), positioning medallions at `((cx + 24) / 1248) * 100%` so `viewBox` negative origin offsets never misalign nodes.
   - Calibrate desktop `useScroll` to `offset: ["start 86%", "start 14%"]` (`stiffness: 240, damping: 32`) so the full 4-step journey (~`586px` vertical footprint at `100%` zoom) reaches `100% Audited` as the section meets the upper viewport beneath the navbar before the next section scrolls in.
3. **GPU-Composited Stewardship Carousel (`src/components/SponsorStewardshipStrip.jsx`):**
   - Drive infinite horizontal auto-scrolling (`~38 px/s`) on a duplicated flex track via Framer Motion `useMotionValue` + `useAnimationFrame` (`translate3d`) measured with `ResizeObserver`, pausing cleanly on hover, keyboard focus-within, hidden tabs, user Pause toggle, or `prefers-reduced-motion: reduce`, with `aria-hidden="true"` and `tabIndex={-1}` on clone nodes.
4. **IntersectionObserver & Filterable Grid Invariants (`MotionPrimitives.jsx`, `SponsorsPage.jsx`):**
   - Attach `useInView` to full-width non-transformed wrapper/track containers (`alloc-bar-track`, outer rule wrapper) rather than child nodes starting at `initial={{ scaleX: 0 }}`, preventing zero-width bounding-rect stalls in Chromium.
   - Drive filterable directories (`/allies`) via keyed direct `animate` entrances rather than `<StaggerGroup viewport={{ once: true }}>` variant propagation so re-filtered tabs never lock newly mounted items at `opacity: 0`.
   - Use `.page-shell--flush-bottom` on pages ending in full-bleed `.band` / `.child-support-band` sections so sections meet `.site-footer` seamlessly.

## Consequences

**Positive:**
- Consistent archival botanical + Liquid Glass polish across `/`, `/programs`, `/transparency`, `/allies`, `/donate`, `/contact`, and `/gallery` with zero external raster asset overhead.
- Verified `1280×800` and `390×844` responsiveness, English/Tamil font parity, flush footers, and deterministic scroll/filter animations (`52/52` Vitest tests, `tsc`, `eslint`, and `vite build` green).

**Negative / Trade-offs:**
- Any new decorative component placed directly inside a `.tour-panel` must include `.ed-layer-texture`, `.ed-layer-shape`, or `.ed-sparkle` to opt out of tour panel flex sizing.
- Adding new `scaleX(0)` progress bars must observe an unscaled outer wrapper rather than the scaled fill bar.
