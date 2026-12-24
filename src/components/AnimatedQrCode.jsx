import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import QRCode from "qrcode";

const SPREAD_MS = 600;
const PIECE_IN_MS = 500;
const TOTAL_MS = SPREAD_MS + PIECE_IN_MS;
const EXIT_RATE = 1.6;
const TURN_MS = 90;
const REDUCED_MS = 200;
const OMEGA = 7;
const SETTLE_END = 1 - (1 + OMEGA) * Math.exp(-OMEGA);

function settle(t) {
  return (1 - (1 + OMEGA * t) * Math.exp(-OMEGA * t)) / SETTLE_END;
}

function isFinderEye(x, y, n) {
  return (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
}

function addRoundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, w, h, radius);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function buildQrLayout(value, size, origin) {
  const qr = QRCode.create(value || " ", { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const quiet = size < 130 ? 1 : 2;
  const cell = Math.max(2, Math.floor(size / (n + quiet * 2)));
  const gap = cell >= 4 ? Math.max(1, Math.round(cell * 0.14)) : 0;
  const dot = cell - gap;
  const start = Math.round((size - n * cell) / 2);
  const ox = origin.x * size;
  const oy = origin.y * size;

  const pieces = [];
  const pushPiece = (eye, x, y, side) => {
    const d = Math.hypot(x + side / 2 - ox, y + side / 2 - oy);
    pieces.push({ eye, x, y, side, d });
  };

  const eyeSide = cell * 7 - gap;
  const far = start + (n - 7) * cell;
  pushPiece(true, start, start, eyeSide);
  pushPiece(true, far, start, eyeSide);
  pushPiece(true, start, far, eyeSide);

  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      if (qr.modules.get(y, x) && !isFinderEye(x, y, n)) {
        pushPiece(false, start + x * cell, start + y * cell, dot);
      }
    }
  }

  const reach = Math.max(1, ...pieces.map((p) => p.d));
  for (const p of pieces) {
    p.d /= reach;
  }

  return {
    cell,
    dot,
    radius: dot * 0.32,
    pieces,
    reach,
    ox,
    oy,
    size,
  };
}

function drawEye(ctx, x, y, side, cell, radius) {
  const outerR = Math.min(cell * 2, side / 2);
  const innerInset = cell;
  const innerSide = side - cell * 2;
  const coreInset = cell * 2;
  const coreSide = side - cell * 4;

  ctx.beginPath();
  addRoundedRectPath(ctx, x, y, side, side, outerR);
  addRoundedRectPath(
    ctx,
    x + innerInset,
    y + innerInset,
    innerSide,
    innerSide,
    Math.max(0, outerR - cell)
  );
  ctx.fill("evenodd");

  ctx.beginPath();
  addRoundedRectPath(
    ctx,
    x + coreInset,
    y + coreInset,
    coreSide,
    coreSide,
    Math.max(radius, outerR - cell * 2)
  );
  ctx.fill();
}

function drawRippleFrame(ctx, layout, clock, reduce, ink, paper) {
  const { cell, dot, radius, pieces, reach, ox, oy, size } = layout;
  ctx.globalAlpha = 1;
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = ink;

  if (reduce) {
    ctx.globalAlpha = Math.max(0, Math.min(1, clock / TOTAL_MS));
    ctx.beginPath();
    for (const p of pieces) {
      if (!p.eye) addRoundedRectPath(ctx, p.x, p.y, dot, dot, radius);
    }
    ctx.fill();
    for (const p of pieces) {
      if (p.eye) drawEye(ctx, p.x, p.y, p.side, cell, radius);
    }
    ctx.globalAlpha = 1;
    return;
  }

  // Batch settled dots in one fill path
  ctx.beginPath();
  for (const p of pieces) {
    if (!p.eye && clock - p.d * SPREAD_MS >= PIECE_IN_MS) {
      addRoundedRectPath(ctx, p.x, p.y, dot, dot, radius);
    }
  }
  ctx.fill();

  for (const p of pieces) {
    if (p.eye && clock - p.d * SPREAD_MS >= PIECE_IN_MS) {
      drawEye(ctx, p.x, p.y, p.side, cell, radius);
    }
  }

  // Expanding ripple ring leading the pop-in wavefront
  const q = clock / SPREAD_MS;
  if (q > 0 && q < 1) {
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.22 * Math.sin(Math.PI * q);
    ctx.beginPath();
    ctx.arc(ox, oy, q * reach, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // In-flight pieces popping cleanly from a round seed
  for (const p of pieces) {
    const t = (clock - p.d * SPREAD_MS) / PIECE_IN_MS;
    if (t <= 0 || t >= 1) continue;
    const k = settle(t);
    const half = p.side / 2;
    ctx.save();
    ctx.globalAlpha = Math.min(1, t * 4);
    ctx.translate(p.x + half, p.y + half);
    if (p.eye) {
      ctx.scale(k, k);
      drawEye(ctx, -half, -half, p.side, cell, radius);
    } else {
      const s = dot * k;
      ctx.beginPath();
      addRoundedRectPath(ctx, -s / 2, -s / 2, s, s, s / 2 + (radius - s / 2) * k);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.globalAlpha = 1;
}

/**
 * Rounded-dot canvas QR code that animates piece by piece behind a spreading
 * center-outward ripple ring. Replays smoothly when `value` changes.
 */
export function AnimatedQrCode({
  value,
  shown = true,
  size = 200,
  origin = { x: 0.5, y: 0.5 },
  ink = "#1E352B",
  paper = "#F8F7F2",
  ariaLabel,
  onSettled,
  className = "",
}) {
  const reduce = useReducedMotion() ?? false;
  const canvasRef = useRef(null);
  const ctxRef = useRef(null);
  const clockRef = useRef(0);
  const rateRef = useRef(0);
  const prevValueRef = useRef(value);

  const ox = origin?.x ?? 0.5;
  const oy = origin?.y ?? 0.5;
  const layout = useMemo(() => buildQrLayout(value, size, { x: ox, y: oy }), [value, size, ox, oy]);

  const liveRef = useRef({ layout, reduce, ink, paper, onSettled });
  useLayoutEffect(() => {
    liveRef.current = { layout, reduce, ink, paper, onSettled };
  });

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctxRef.current = ctx;
  }, [size]);

  useLayoutEffect(() => {
    if (prevValueRef.current !== value) {
      prevValueRef.current = value;
      clockRef.current = 0;
    }
    const ctx = ctxRef.current;
    if (ctx) {
      drawRippleFrame(ctx, layout, clockRef.current, reduce, ink, paper);
    }
  }, [value, layout, reduce, ink, paper]);

  useEffect(() => {
    const target = shown ? TOTAL_MS : 0;
    if (clockRef.current === target) return;

    if (clockRef.current === 0 || clockRef.current === TOTAL_MS) {
      rateRef.current = shown ? 1 : -EXIT_RATE;
    }

    let frame = 0;
    let last = performance.now();

    const tick = (now) => {
      const dt = Math.min(250, now - last);
      last = now;
      const cur = liveRef.current;
      const goal = shown ? 1 : -EXIT_RATE;
      rateRef.current += (goal - rateRef.current) * (1 - Math.exp(-dt / TURN_MS));
      const scale = cur.reduce ? TOTAL_MS / REDUCED_MS : 1;
      const next = Math.min(TOTAL_MS, Math.max(0, clockRef.current + dt * rateRef.current * scale));
      clockRef.current = next;

      const ctx = ctxRef.current;
      if (ctx) {
        drawRippleFrame(ctx, cur.layout, next, cur.reduce, cur.ink, cur.paper);
      }
      if (next === target) {
        cur.onSettled?.(shown);
        return;
      }
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [shown, value]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={shown ? ariaLabel || `QR code for ${value}` : undefined}
      aria-hidden={shown ? undefined : true}
      width={size}
      height={size}
      className={className}
      style={{
        width: size,
        height: size,
        maxWidth: "100%",
        aspectRatio: "1 / 1",
        display: "block",
        borderRadius: 8,
        backgroundColor: paper,
      }}
    />
  );
}
