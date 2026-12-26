import React from "react";
import { TRUST } from "../data/trustData";
import { AnimatedQrCode } from "./AnimatedQrCode";

export function UpiQrCode({ amountInr = 1500, size = 196, shown = true }) {
  const safeAmount = Math.max(1, Math.round(amountInr || 0));
  const upiUri = `upi://pay?pa=${encodeURIComponent(TRUST.domesticBank.upiId)}&pn=${encodeURIComponent(
    TRUST.domesticBank.accountName
  )}&am=${encodeURIComponent(String(safeAmount))}&cu=INR&tn=${encodeURIComponent(
    "Contribution to Eethal Arakattalai"
  )}`;

  const framePad = size < 130 ? 8 : 10;
  const canvasSize = Math.max(72, size - framePad * 2);

  return (
    <div style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
      <div
        style={{
          width: size,
          height: size,
          padding: framePad,
          borderRadius: 12,
          background: "#F8F7F2",
          border: "1px solid var(--rule-strong)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.85)",
        }}
      >
        <AnimatedQrCode
          value={upiUri}
          shown={shown}
          size={canvasSize}
          ink="#1E352B"
          paper="#F8F7F2"
          ariaLabel={`UPI QR code for ${TRUST.domesticBank.upiId} (${safeAmount} INR)`}
        />
      </div>
      <span style={{ fontSize: 11.5, color: "var(--muted)", textAlign: "center" }}>
        Scan using any UPI app · {TRUST.domesticBank.upiId}
      </span>
    </div>
  );
}
