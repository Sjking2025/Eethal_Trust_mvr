import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Pause, Play } from "lucide-react";
import { TESTIMONIALS } from "../data/trustData";
import { useLang } from "../lib/i18n";
import { EDITORIAL_EASE } from "./MotionPrimitives";
import { triggerHaptic } from "../lib/touchEffects";

const AUTO_INTERVAL_MS = 7500;
const SWIPE_THRESHOLD = 55;

export function TestimonialCarousel({ compact = false, items = TESTIMONIALS }) {
  const { lang } = useLang();
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const [itemsState, setItemsState] = useState(items);
  const count = itemsState.length;

  useEffect(() => {
    setItemsState(items);
  }, [items]);

  useEffect(() => {
    if (items !== TESTIMONIALS) return;
    let active = true;
    fetch("/api/public/testimonials")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.items?.length) return;
        setItemsState(
          data.items.map((r) => ({
            id: r.externalKey || `sql-t-${r.id}`,
            name: r.name,
            nameTa: r.nameTa,
            initials: r.initials,
            accent: r.accent,
            role: r.role,
            roleTa: r.roleTa,
            location: r.location,
            locationTa: r.locationTa,
            since: r.since,
            sinceTa: r.sinceTa,
            quote: r.quote,
            quoteTa: r.quoteTa,
          }))
        );
      })
      .catch(() => {
        // Keep bundled TESTIMONIALS smoothly
      });
    return () => {
      active = false;
    };
  }, [items]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const handler = (e) => setReducedMotion(e.matches);
    mq.addEventListener?.("change", handler);
    return () => mq.removeEventListener?.("change", handler);
  }, []);

  const step = useCallback(
    (delta) => {
      if (count <= 1) return;
      setDirection(delta >= 0 ? 1 : -1);
      setIndex((prev) => (prev + delta + count) % count);
    },
    [count]
  );

  const goTo = useCallback(
    (nextIdx) => {
      if (nextIdx === index || count <= 1) return;
      setDirection(nextIdx > index ? 1 : -1);
      setIndex(nextIdx);
    },
    [index, count]
  );

  const autoPlaying = !paused && !hovered && !reducedMotion && count > 1;

  useEffect(() => {
    if (!autoPlaying) return;
    const timer = window.setTimeout(() => {
      step(1);
    }, AUTO_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [autoPlaying, index, step]);

  if (count === 0) return null;

  const current = itemsState[index] || itemsState[0];
  const quoteText = lang === "ta" && current.quoteTa ? current.quoteTa : current.quote;
  const authorName = lang === "ta" && current.nameTa ? current.nameTa : current.name;
  const authorRole = lang === "ta" && current.roleTa ? current.roleTa : current.role;
  const authorLocation = lang === "ta" && current.locationTa ? current.locationTa : current.location;
  const authorSince = lang === "ta" && current.sinceTa ? current.sinceTa : current.since;

  return (
    <div
      className={`testimonial-shell${compact ? " testimonial-compact" : ""}`}
      role="region"
      aria-roledescription="carousel"
      aria-label={lang === "ta" ? "ஆதரவாளர்களின் அன்பு வார்த்தைகள்" : "Supporter stories and messages"}
      tabIndex={0}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setHovered(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setHovered(false);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          step(-1);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          step(1);
        }
      }}
    >
      <div className="testimonial-card">
        <span className="testimonial-quote-mark" aria-hidden="true">
          “
        </span>

        <div className="testimonial-stage" aria-live="polite" aria-atomic="true">
          <AnimatePresence mode="wait" custom={direction}>
            <motion.figure
              key={current.id}
              custom={direction}
              className="testimonial-figure"
              initial={{ opacity: 0, x: reducedMotion ? 0 : direction * 26 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: reducedMotion ? 0 : direction * -26 }}
              transition={{ duration: reducedMotion ? 0.15 : 0.42, ease: EDITORIAL_EASE }}
              drag={reducedMotion || count <= 1 ? false : "x"}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.18}
              onDragEnd={(_, info) => {
                if (info.offset.x < -SWIPE_THRESHOLD || info.velocity.x < -380) {
                  triggerHaptic(7);
                  step(1);
                } else if (info.offset.x > SWIPE_THRESHOLD || info.velocity.x > 380) {
                  triggerHaptic(7);
                  step(-1);
                }
              }}
            >
              <blockquote className="testimonial-quote">
                {quoteText}
              </blockquote>

              <figcaption className="testimonial-author">
                <div
                  className="testimonial-avatar"
                  style={{ backgroundColor: current.accent || "#2D5A45" }}
                  aria-hidden="true"
                >
                  {current.initials}
                </div>
                <div className="testimonial-author-meta">
                  <div className="testimonial-name">{authorName}</div>
                  <div className="testimonial-role">
                    <span>{authorRole}</span>
                    <span className="meta-sep" aria-hidden="true">·</span>
                    <span>{authorLocation}</span>
                    <span className="meta-sep" aria-hidden="true">·</span>
                    <span>{authorSince}</span>
                  </div>
                </div>
              </figcaption>
            </motion.figure>
          </AnimatePresence>
        </div>

        {/* Hairline auto-advance bar */}
        <div className="testimonial-progress-track" aria-hidden="true">
          {autoPlaying ? (
            <motion.div
              key={`${current.id}-${index}-playing`}
              className="testimonial-progress-fill"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: AUTO_INTERVAL_MS / 1000, ease: "linear" }}
            />
          ) : (
            <div
              className="testimonial-progress-fill is-static"
              style={{ transform: `scaleX(${(index + 1) / count})` }}
            />
          )}
        </div>
      </div>

      {/* Controls row */}
      <div className="testimonial-controls">
        <div className="testimonial-indicators" role="tablist" aria-label={lang === "ta" ? "கதைகளைத் தேர்ந்தெடுக்கவும்" : "Select supporter story"}>
          {itemsState.map((item, idx) => {
            const isActive = idx === index;
            const label = lang === "ta" ? `${item.nameTa || item.name}` : item.name;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`${idx + 1}. ${label}`}
                className={`testimonial-bar${isActive ? " is-active" : ""}`}
                onClick={() => goTo(idx)}
              />
            );
          })}
          <span className="testimonial-counter tabular">
            {String(index + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
          </span>
        </div>

        <div className="testimonial-btns">
          <button
            type="button"
            className="testimonial-nav-btn"
            aria-label={paused ? (lang === "ta" ? "தொடரவும்" : "Resume stories") : (lang === "ta" ? "நிறுத்தவும்" : "Pause stories")}
            aria-pressed={paused}
            onClick={() => setPaused((p) => !p)}
          >
            {paused ? <Play size={14} fill="currentColor" aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="testimonial-nav-btn"
            aria-label={lang === "ta" ? "முந்தைய கருத்து" : "Previous supporter story"}
            onClick={() => step(-1)}
          >
            <ArrowLeft size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="testimonial-nav-btn"
            aria-label={lang === "ta" ? "அடுத்த கருத்து" : "Next supporter story"}
            onClick={() => step(1)}
          >
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
