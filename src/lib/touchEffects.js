import { useEffect, useRef } from "react";

const RIPPLE_SELECTOR = [
  ".btn",
  ".seg-btn",
  ".hero-carousel-btn",
  ".testimonial-nav-btn",
  ".drawer-close",
  ".drawer-link",
  ".topbar-menu-btn",
  ".circle-btn",
  ".receipt-modal-close",
  ".receipt-quick-btn",
  ".receipt-inline-copy",
  ".receipt-icon-copy",
  ".tier-card",
  ".giving-folder-icon-btn",
  ".gallery-card",
  ".interactive-pay-card",
  ".social-link-btn",
  ".ally-card",
  ".marquee-item-link",
  ".seva-morph-arrow",
].join(",");

const LIGHT_RIPPLE_SELECTOR = [
  ".btn-dark",
  ".hero-carousel-btn",
  ".seva-morph-arrow:not(.is-forward)",
  ".lightbox-dialog .circle-btn",
  ".drawer-close:hover",
  ".social-links-wrap.is-dark .social-link-btn",
].join(",");

export function triggerHaptic(ms = 8) {
  try {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.vibrate === "function" &&
      window.matchMedia?.("(pointer: coarse)").matches
    ) {
      navigator.vibrate(ms);
    }
  } catch {
    // Silent no-op on unsupported browsers
  }
}

export function prefersReducedMotion() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Installs one delegated pointerdown listener that creates compositor-only
 * expanding ripples from the exact tap point on interactive buttons and cards.
 */
export function useTouchRipple() {
  useEffect(() => {
    const onPointerDown = (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (prefersReducedMotion()) return;

      const rawTarget = e.target;
      if (!(rawTarget instanceof Element)) return;
      const host = rawTarget.closest(RIPPLE_SELECTOR);
      if (!host || !(host instanceof HTMLElement)) return;
      if (host.matches(":disabled, [aria-disabled='true']")) return;

      // Skip outer card ripple when an inner button was pressed directly
      if (host.classList.contains("interactive-pay-card") && rawTarget.closest("button, a")) {
        return;
      }

      const rect = host.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const style = window.getComputedStyle(host);
      if (style.position === "static") {
        host.classList.add("ui-ripple-rel");
      }
      if (style.overflow !== "hidden") {
        host.classList.add("ui-ripple-clip");
      }

      const maxDim = Math.max(rect.width, rect.height);
      const size = Math.ceil(maxDim * 2.15);
      const x = e.clientX - rect.left - size / 2;
      const y = e.clientY - rect.top - size / 2;

      const ripple = document.createElement("span");
      ripple.className = host.matches(LIGHT_RIPPLE_SELECTOR)
        ? "ui-ripple ui-ripple-light"
        : "ui-ripple ui-ripple-dark";
      ripple.style.width = `${size}px`;
      ripple.style.height = `${size}px`;
      ripple.style.left = `${x}px`;
      ripple.style.top = `${y}px`;
      ripple.setAttribute("aria-hidden", "true");

      // Prevent unbounded stacked ripples during rapid taps
      const existing = host.querySelectorAll(":scope > .ui-ripple");
      if (existing.length > 2) existing[0].remove();

      host.appendChild(ripple);

      const cleanup = () => {
        ripple.remove();
      };
      ripple.addEventListener("animationend", cleanup, { once: true });
      window.setTimeout(cleanup, 650);

      if (e.pointerType === "touch") {
        triggerHaptic(6);
      }
    };

    document.addEventListener("pointerdown", onPointerDown, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, []);
}

/**
 * Lightweight directional touch swipe detector that never blocks vertical page scrolling.
 */
export function useSwipeGesture({
  onSwipeLeft,
  onSwipeRight,
  onSwipeDown,
  threshold = 46,
} = {}) {
  const startRef = useRef(null);

  const onTouchStart = (e) => {
    if (!e.touches || e.touches.length !== 1) return;
    const t = e.touches[0];
    startRef.current = { x: t.clientX, y: t.clientY, time: Date.now() };
  };

  const onTouchEnd = (e) => {
    const start = startRef.current;
    startRef.current = null;
    if (!start || !e.changedTouches || e.changedTouches.length !== 1) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    const dt = Math.max(1, Date.now() - start.time);
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    const velocityX = absX / dt;
    const velocityY = absY / dt;

    // Horizontal swipe only when clearly more horizontal than vertical
    if (absX > absY * 1.25 && (absX >= threshold || (absX >= 28 && velocityX > 0.42))) {
      if (dx < 0 && onSwipeLeft) {
        triggerHaptic(7);
        onSwipeLeft();
      } else if (dx > 0 && onSwipeRight) {
        triggerHaptic(7);
        onSwipeRight();
      }
      return;
    }

    // Downward swipe
    if (dy > 0 && absY > absX * 1.35 && (dy >= threshold + 18 || (dy >= 40 && velocityY > 0.45))) {
      if (onSwipeDown) {
        triggerHaptic(8);
        onSwipeDown();
      }
    }
  };

  const onTouchCancel = () => {
    startRef.current = null;
  };

  return { onTouchStart, onTouchEnd, onTouchCancel };
}
