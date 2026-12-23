import React, { useCallback, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, Eye, Landmark, Trees } from "lucide-react";
import { PROGRAMS } from "../data/trustData";
import { triggerHaptic, useSwipeGesture } from "../lib/touchEffects";

const MORPH_EASE = [0.22, 1, 0.36, 1];
const TAB_SPRING = { type: "spring", stiffness: 360, damping: 32, mass: 0.9 };

const SEVA_META = {
  "eye-camp": {
    icon: Eye,
    shortEn: "Eye Camps",
    shortTa: "கண் தானம்",
    programId: "health",
    fundId: "health",
    accent: "#B35334",
  },
  "temple-restoration": {
    icon: Landmark,
    shortEn: "Temples",
    shortTa: "கோவில்கள்",
    programId: "temple-restoration",
    fundId: "community",
    accent: "#EE8137",
  },
  "tree-planting": {
    icon: Trees,
    shortEn: "Tree Planting",
    shortTa: "மரம் நடவு",
    programId: "tree-planting",
    fundId: "community",
    accent: "#2D5A45",
  },
};

export function SevaThread({
  items = [],
  lang = "en",
  controlRef,
  onNextSection,
  onPrevSection,
}) {
  const isTa = lang === "ta";
  const reduceMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const tabRefs = useRef([]);

  const count = items.length;
  const activeItem = items[activeIndex] || items[0];
  const meta = activeItem ? SEVA_META[activeItem.id] || {} : {};
  const program = useMemo(
    () => PROGRAMS.find((p) => p.id === meta.programId) || null,
    [meta.programId]
  );

  const selectIndex = useCallback(
    (nextIdx) => {
      if (nextIdx === activeIndex || nextIdx < 0 || nextIdx >= count) return;
      setDirection(nextIdx > activeIndex ? 1 : -1);
      setActiveIndex(nextIdx);
      triggerHaptic(6);
    },
    [activeIndex, count]
  );

  const stepNext = useCallback(() => {
    if (activeIndex < count - 1) {
      setDirection(1);
      setActiveIndex((prev) => Math.min(count - 1, prev + 1));
      triggerHaptic(7);
      return true;
    }
    if (onNextSection) {
      triggerHaptic(9);
      onNextSection();
      return true;
    }
    return false;
  }, [activeIndex, count, onNextSection]);

  const stepPrev = useCallback(() => {
    if (activeIndex > 0) {
      setDirection(-1);
      setActiveIndex((prev) => Math.max(0, prev - 1));
      triggerHaptic(7);
      return true;
    }
    if (onPrevSection) {
      triggerHaptic(9);
      onPrevSection();
      return true;
    }
    return false;
  }, [activeIndex, onPrevSection]);

  useImperativeHandle(
    controlRef,
    () => ({
      stepNext,
      stepPrev,
      activeIndex,
      count,
    }),
    [stepNext, stepPrev, activeIndex, count]
  );

  const surfaceSwipe = useSwipeGesture({
    onSwipeLeft: () => stepNext(),
    onSwipeRight: () => stepPrev(),
    threshold: 42,
  });

  function handleKeyDown(e, idx) {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      if (idx < count - 1) {
        selectIndex(idx + 1);
        requestAnimationFrame(() => tabRefs.current[idx + 1]?.focus());
      } else {
        stepNext();
      }
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (idx > 0) {
        selectIndex(idx - 1);
        requestAnimationFrame(() => tabRefs.current[idx - 1]?.focus());
      } else {
        stepPrev();
      }
    } else if (e.key === "Home") {
      e.preventDefault();
      selectIndex(0);
      tabRefs.current[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      selectIndex(count - 1);
      tabRefs.current[count - 1]?.focus();
    }
  }

  if (!activeItem) return null;

  const progressPct = count > 1 ? ((activeIndex + 1) / count) * 100 : 100;
  const isLast = activeIndex === count - 1;
  const isFirst = activeIndex === 0;

  return (
    <div className="seva-morph-root">
      {/* Warm linen tab rail fused smoothly into the ivory frame below */}
      <div className="seva-morph-rail-wrap">
        <div
          className="seva-morph-rail"
          role="tablist"
          aria-label={isTa ? "சமூக சேவைப் பிரிவுகள்" : "Community Seva initiatives"}
        >
          {items.map((item, idx) => {
            const isActive = idx === activeIndex;
            const itemMeta = SEVA_META[item.id] || {};
            const Icon = itemMeta.icon || Eye;
            const shortLabel = isTa
              ? itemMeta.shortTa || item.titleTa
              : itemMeta.shortEn || item.titleEn;
            const fullLabel = isTa ? item.titleTa : item.titleEn;

            return (
              <button
                key={item.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                id={`seva-tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`seva-panel-${item.id}`}
                tabIndex={isActive ? 0 : -1}
                className={`seva-morph-tab${isActive ? " is-active" : ""}`}
                onClick={() => selectIndex(idx)}
                onKeyDown={(e) => handleKeyDown(e, idx)}
              >
                {isActive && (
                  <motion.span
                    layoutId="seva-morph-active-shape"
                    className="seva-morph-active-bg"
                    transition={reduceMotion ? { duration: 0 } : TAB_SPRING}
                    aria-hidden="true"
                  />
                )}
                <span className="seva-morph-tab-inner">
                  <span
                    className="seva-morph-tab-dot"
                    style={{
                      backgroundColor: isActive
                        ? itemMeta.accent || "#EE8137"
                        : "rgba(25, 46, 37, 0.25)",
                    }}
                    aria-hidden="true"
                  />
                  <Icon size={15} aria-hidden="true" className="seva-morph-tab-icon" />
                  <span className="seva-morph-tab-label-full">{fullLabel}</span>
                  <span className="seva-morph-tab-label-short">{shortLabel}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Fine silk connecting thread */}
        <div className="seva-morph-thread-track" aria-hidden="true">
          <motion.span
            className="seva-morph-thread-fill"
            initial={false}
            animate={{ width: `${progressPct}%` }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.48, ease: MORPH_EASE }}
          />
        </div>
      </div>

      {/* Unified ivory frame holding full-bleed photographic canvas with text layered cleanly over bottom */}
      <div
        id={`seva-panel-${activeItem.id}`}
        role="tabpanel"
        aria-labelledby={`seva-tab-${activeItem.id}`}
        className="seva-morph-surface"
        {...surfaceSwipe}
      >
        <div className="seva-morph-canvas">
          <AnimatePresence mode="sync" initial={false}>
            <motion.img
              key={activeItem.id}
              src={activeItem.image}
              alt={isTa ? activeItem.titleTa : activeItem.titleEn}
              referrerPolicy="no-referrer"
              className="seva-morph-photo"
              initial={
                reduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 1.055, x: direction * 24 }
              }
              animate={{ opacity: 1, scale: 1, x: 0 }}
              exit={
                reduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 1.02, x: direction * -18 }
              }
              transition={{ duration: reduceMotion ? 0.16 : 0.48, ease: MORPH_EASE }}
            />
          </AnimatePresence>

          {/* Gentle bottom-only botanical scrim leaving upper photo clear & unobstructed */}
          <div className="seva-morph-scrim" aria-hidden="true" />

          {/* Quiet counter badge */}
          <div className="seva-morph-counter tabular" aria-hidden="true">
            {String(activeIndex + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
          </div>

          {/* Overlay content anchored cleanly at the bottom edge */}
          <div className="seva-morph-overlay-bar">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeItem.id}
                className="seva-morph-overlay-copy"
                initial={
                  reduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: direction * 20, filter: "blur(3px)" }
                }
                animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
                exit={
                  reduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: direction * -16, filter: "blur(2px)" }
                }
                transition={{ duration: reduceMotion ? 0.14 : 0.34, ease: MORPH_EASE }}
              >
                <div className="seva-morph-overlay-tag">
                  <span
                    className="seva-morph-accent-dot"
                    style={{ backgroundColor: meta.accent === "#2D5A45" ? "#8FD1A9" : "#EE8137" }}
                    aria-hidden="true"
                  />
                  <span>{isTa ? activeItem.tagTa : activeItem.tagEn}</span>
                </div>

                <h3 className="seva-morph-overlay-title font-display">
                  {isTa ? activeItem.titleTa : activeItem.titleEn}
                </h3>

                <p className="seva-morph-overlay-desc">
                  {isTa
                    ? program?.summaryTa || activeItem.descTa
                    : activeItem.descEn}
                </p>

                <div className="seva-morph-overlay-actions">
                  <Link
                    to={`/donate?fund=${meta.fundId || "community"}`}
                    className="btn btn-primary btn-sm"
                  >
                    {isTa ? "உதவுங்கள்" : "Support seva"}
                  </Link>
                  <Link to={activeItem.href} className="btn btn-outline-light btn-sm">
                    {isTa ? "விவரம்" : "Explore"} <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Forward / Backward arrow controls — steps tabs, then moves to next/prev Home section */}
          <div className="seva-morph-nav" aria-label={isTa ? "சேவை வழிசெலுத்தல்" : "Seva slide controls"}>
            <button
              type="button"
              className="seva-morph-arrow"
              aria-label={
                isFirst
                  ? isTa ? "முந்தைய பிரிவு: நண்பர்கள்" : "Previous section: Allies"
                  : isTa ? "முந்தைய சேவை" : "Previous seva"
              }
              onClick={stepPrev}
            >
              <ArrowLeft size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="seva-morph-arrow is-forward"
              aria-label={
                isLast
                  ? isTa ? "அடுத்த பிரிவு: உதவுங்கள்" : "Next section: Donate"
                  : isTa ? "அடுத்த சேவை" : "Next seva"
              }
              title={
                isLast
                  ? isTa ? "உதவப் பிரிவுக்குச் செல்" : "Continue to Donate"
                  : isTa ? "அடுத்த சேவை" : "Next seva"
              }
              onClick={stepNext}
            >
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
