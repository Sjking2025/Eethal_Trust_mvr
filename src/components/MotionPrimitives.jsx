import React, { useEffect, useRef, useState } from "react";
import {
  motion,
  useInView,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";

// Quiet-luxury editorial curve: silk deceleration, zero bounce
export const EDITORIAL_EASE = [0.22, 1, 0.36, 1];
export const SILK_SPRING = { stiffness: 110, damping: 24, mass: 0.75 };

/**
 * Hairline scroll progress bar pinned to the top edge (under the header)
 * for vertical editorial pages and mobile home view.
 */
export function ScrollProgressHairline() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      className="scroll-hairline"
      style={{ scaleX }}
    />
  );
}

/**
 * Gentle editorial entrance triggered once when scrolled into view.
 */
export function RevealBlock({
  children,
  delay = 0,
  y = 22,
  duration = 0.72,
  className,
  style,
  amount = 0.14,
}) {
  return (
    <motion.div
      className={className}
      style={style}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount }}
      transition={{ duration, delay, ease: EDITORIAL_EASE }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Subtle staggered container for editorial card rows and grids.
 */
export function StaggerGroup({
  children,
  className,
  style,
  delayChildren = 0.05,
  stagger = 0.075,
  amount = 0.12,
}) {
  return (
    <motion.div
      className={className}
      style={style}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount }}
      variants={{
        hidden: {},
        visible: {
          transition: { staggerChildren: stagger, delayChildren },
        },
      }}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className, style, y = 18 }) {
  return (
    <motion.div
      className={className}
      style={style}
      variants={{
        hidden: { opacity: 0, y },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.65, ease: EDITORIAL_EASE },
        },
      }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Scroll-linked vertical parallax window for archival photography.
 * Smoothly shifts the image inside an overflow-clipped rounded frame.
 */
export function ParallaxFrame({
  src,
  alt,
  aspectRatio = "4 / 3",
  strength = 28,
  className = "",
  style,
  children,
  fetchPriority,
}) {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 26,
    mass: 0.4,
  });
  const y = useTransform(smoothProgress, [0, 1], [-strength, strength]);

  return (
    <div
      ref={ref}
      className={`tour-photo-frame parallax-frame ${className}`}
      style={{ aspectRatio, ...style }}
    >
      <motion.img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        fetchPriority={fetchPriority}
        style={{ y, scale: 1.09, willChange: "transform" }}
        className="parallax-img"
      />
      {children}
    </div>
  );
}

/**
 * Thin botanical hairline rule that draws itself horizontally on entry.
 */
export function EditorialRuleDraw({ className = "", style, color }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, amount: 0.25 });

  return (
    <div ref={ref} aria-hidden="true" style={{ width: "100%" }}>
      <motion.div
        className={`editorial-rule-draw ${className}`}
        style={{
          backgroundColor: color || "var(--rule-strong)",
          transformOrigin: "left center",
          ...style,
        }}
        initial={{ scaleX: 0, opacity: 0.4 }}
        animate={inView ? { scaleX: 1, opacity: 1 } : { scaleX: 0, opacity: 0.4 }}
        transition={{ duration: 0.9, ease: EDITORIAL_EASE }}
      />
    </div>
  );
}

/**
 * Spring-driven numeric counter triggered once when visible.
 * Preserves commas and suffixes such as "%".
 */
export function CountUpNumber({ value, className = "" }) {
  const ref = useRef(null);
  const animatedForRef = useRef(null);
  const inView = useInView(ref, { once: true, amount: 0.4 });
  const raw = String(value);
  const match = raw.match(/^([^\d]*)([\d,]+(?:\.\d+)?)(.*)$/);
  const hasMatch = Boolean(match);
  const prefix = match ? match[1] : "";
  const numericStr = match ? match[2] : "0";
  const suffix = match ? match[3] : "";
  const target = parseFloat(numericStr.replace(/,/g, "")) || 0;
  const hasComma = numericStr.includes(",");

  const [display, setDisplay] = useState(raw);

  useEffect(() => {
    if (!inView || !hasMatch) return;
    if (animatedForRef.current === raw) return;
    animatedForRef.current = raw;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(raw);
      return;
    }

    let frame = 0;
    const start = performance.now();
    const duration = 1150;

    const tick = (now) => {
      const elapsed = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - elapsed, 3.2);
      const current = Math.round(target * eased);
      const formatted = hasComma
        ? current.toLocaleString("en-IN")
        : String(current);
      setDisplay(`${prefix}${formatted}${suffix}`);
      if (elapsed < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        setDisplay(raw);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [inView, raw, hasMatch, target, hasComma, prefix, suffix]);

  return (
    <span ref={ref} className={`tabular ${className}`}>
      {display}
    </span>
  );
}

/**
 * Delicate SVG botanical arc that draws in via pathLength for editorial headers.
 */
export function BotanicalArc({ color = "var(--terracotta)", width = 64 }) {
  return (
    <svg
      width={width}
      height={14}
      viewBox="0 0 64 14"
      fill="none"
      aria-hidden="true"
      style={{ display: "inline-block", overflow: "visible" }}
    >
      <motion.path
        d="M2 10 Q 18 2, 32 8 T 62 5"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        initial={{ pathLength: 0, opacity: 0 }}
        whileInView={{ pathLength: 1, opacity: 0.85 }}
        viewport={{ once: true, amount: 0.6 }}
        transition={{ duration: 1.05, ease: EDITORIAL_EASE }}
      />
    </svg>
  );
}

/**
 * Buttery route transition wrapper for inner vertical pages.
 */
export function PageFade({ children }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.42, ease: EDITORIAL_EASE }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Horizontal-aware subtle reveal panel for the desktop HomeTour stage.
 * Always keeps opacity crisp and glides smoothly along y as the panel enters.
 */
export function TourPanelReveal({ children, delay = 0, className, style }) {
  return (
    <motion.div
      className={className}
      style={style}
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.16 }}
      transition={{ duration: 0.78, delay, ease: EDITORIAL_EASE }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Animated allocation progress bar that draws cleanly using GPU scaleX.
 */
export function AnimatedAllocBar({ pct, color, delay = 0 }) {
  const trackRef = useRef(null);
  const inView = useInView(trackRef, { once: true, amount: 0.15 });

  return (
    <div ref={trackRef} className="alloc-bar-track">
      <motion.div
        className="alloc-bar-fill"
        style={{
          width: `${pct}%`,
          background: color,
          transformOrigin: "left center",
        }}
        initial={{ scaleX: 0 }}
        animate={inView ? { scaleX: 1 } : { scaleX: 0 }}
        transition={{ duration: 0.85, delay, ease: EDITORIAL_EASE }}
      />
    </div>
  );
}
