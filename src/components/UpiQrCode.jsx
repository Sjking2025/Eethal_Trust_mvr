import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { TRUST } from "../data/trustData";

export function UpiQrCode({ amountInr = 1500, size = 196 }) {
  const [dataUrl, setDataUrl] = useState("");
  const upiUri = `upi://pay?pa=${encodeURIComponent(TRUST.domesticBank.upiId)}&pn=${encodeURIComponent(
    TRUST.name
  )}&am=${encodeURIComponent(String(Math.max(1, Math.round(amountInr || 0))))}&cu=INR&tn=${encodeURIComponent(
    "Demo Donation Ankur Seva Trust"
  )}`;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(upiUri, {
      width: size * 2,
      margin: 2,
      color: {
        dark: "#1E352B",
        light: "#F8F7F2",
      },
      errorCorrectionLevel: "M",
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [upiUri, size]);

  return (
    <div style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
      <div
        style={{
          width: size,
          height: size,
          padding: 10,
          borderRadius: 12,
          background: "#F8F7F2",
          border: "1px solid var(--rule-strong)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={`Demo UPI QR code for ${TRUST.domesticBank.upiId}`}
            style={{ width: "100%", height: "100%", objectFit: "contain" }}
          />
        ) : (
          <span style={{ fontSize: 12, color: "var(--muted)" }}>Generating QR…</span>
        )}
      </div>
      <span style={{ fontSize: 11.5, color: "var(--muted)", textAlign: "center" }}>
        Demo QR payload — replace with verified merchant QR before launch
      </span>
    </div>
  );
}
