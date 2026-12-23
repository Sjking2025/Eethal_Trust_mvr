import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { ALLOCATION_BUCKETS, IMPACT_STATS, SPONSORS, TRUST } from "../data/trustData";

function escapeCsvCell(val) {
  const s = String(val ?? "");
  if (/[",\n\r]/.test(s)) {
    return `"${s.replaceAll('"', '""')}"`;
  }
  return s;
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}

/**
 * Exports ledger vouchers as UTF-8 BOM CSV so Tamil & INR symbols open cleanly in Excel.
 */
export function exportLedgerCsv(rows, filename = "ankur-seva-transparency-ledger.csv") {
  const headers = [
    "Voucher ID",
    "Date",
    "Category",
    "Particulars",
    "Recipient",
    "Payment Mode",
    "Status",
    "Amount (INR)",
  ];
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((r) =>
      [
        r.voucherCode || r.id,
        r.date,
        r.categoryLabel || r.category,
        r.particulars,
        r.recipient,
        r.mode,
        r.status,
        r.amountInr,
      ]
        .map(escapeCsvCell)
        .join(",")
    ),
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\n")], {
    type: "text/csv;charset=utf-8;",
  });
  triggerDownload(blob, filename);
}

/**
 * Exports cloud donations in Indian Income Tax Form 10BD Statement of Donations CSV format.
 * Compatible with CA review & e-Filing Utility mapping (Section 80G).
 */
export function exportForm10BDCsv(donations, fyLabel = "2025-26") {
  const headers = [
    "Sl No",
    "Pre Acknowledgement Number",
    "ID Code",
    "Unique Identification Number (PAN)",
    "Section Code",
    "Unique Registration Number (URN)",
    "Date of Issuance of Registration",
    "Name of Donor",
    "Address / City of Donor",
    "Donation Type",
    "Mode of Receipt",
    "Currency",
    "Amount of Donation",
    "Amount (INR Equivalent)",
    "Donor Email",
    "Donor Phone",
  ];

  const mapMode = (raw = "") => {
    const lower = String(raw).toLowerCase();
    if (lower.includes("upi") || lower.includes("bank") || lower.includes("neft") || lower.includes("rtgs") || lower.includes("wire") || lower.includes("online")) {
      return "Electronic modes including account payee cheque/draft";
    }
    if (lower.includes("cheque")) return "Account payee cheque";
    if (lower.includes("cash")) return "Cash";
    return "Others";
  };

  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...donations.map((d, idx) => {
      const hasPan = Boolean(d.pan && String(d.pan).trim().length >= 10);
      const amt = Number(d.amount) || 0;
      const inrEq = d.currency === "USD" ? Math.round(amt * TRUST.usdToInr) : amt;
      return [
        idx + 1,
        d.receiptNo || d.paymentRef || `AST-${idx + 1}`,
        hasPan ? "1 (Permanent Account Number)" : "Not Provided (Verify before filing)",
        hasPan ? String(d.pan).trim().toUpperCase() : "",
        "Section 80G",
        TRUST.cert80G,
        "2024-04-01",
        d.donorName || "",
        d.city || "India",
        "Others (Voluntary Contribution)",
        mapMode(d.modeLabel),
        d.currency || "INR",
        amt,
        inrEq,
        d.email || "",
        d.phone || "",
      ]
        .map(escapeCsvCell)
        .join(",");
    }),
  ];

  const blob = new Blob(["\uFEFF" + lines.join("\n")], {
    type: "text/csv;charset=utf-8;",
  });
  triggerDownload(blob, `Form-10BD-Ankur-Seva-FY${fyLabel}.csv`);
}

/**
 * Generates an A4 PDF Transparency Ledger Report using pdf-lib.
 */
export async function exportLedgerPdf(rows, filterLabel = "All Entries") {
  const doc = await PDFDocument.create();
  doc.setTitle(`${TRUST.name} — Transparency Ledger Report`);
  doc.setAuthor(TRUST.name);

  const serifBold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const sans = await doc.embedFont(StandardFonts.Helvetica);
  const sansBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const frenchGreen = rgb(0.91, 0.937, 0.898);
  const ivory = rgb(0.973, 0.969, 0.949);
  const forest = rgb(0.118, 0.208, 0.169);
  const muted = rgb(0.32, 0.4, 0.36);
  const terracotta = rgb(0.702, 0.325, 0.204);
  const rule = rgb(0.78, 0.82, 0.77);

  const total = rows.reduce((sum, r) => sum + (Number(r.amountInr) || 0), 0);
  const pageSize = [595.28, 841.89];
  const perPage = 14;
  const pageCount = Math.max(1, Math.ceil(rows.length / perPage));

  for (let p = 0; p < pageCount; p++) {
    const page = doc.addPage(pageSize);
    const { width, height } = page.getSize();

    page.drawRectangle({ x: 0, y: 0, width, height, color: frenchGreen });
    page.drawRectangle({
      x: 24,
      y: 24,
      width: width - 48,
      height: height - 48,
      color: ivory,
      borderColor: forest,
      borderWidth: 0.8,
    });
    page.drawRectangle({ x: 24, y: height - 32, width: width - 48, height: 8, color: terracotta });

    page.drawText("ANKUR SEVA TRUST — TRANSPARENCY LEDGER REPORT", {
      x: 42,
      y: height - 62,
      size: 14,
      font: serifBold,
      color: forest,
    });
    page.drawText(
      `Filter: ${filterLabel}  |  Generated: ${new Date().toLocaleDateString("en-IN")}  |  Page ${p + 1} / ${pageCount}`,
      { x: 42, y: height - 78, size: 8.5, font: sans, color: muted }
    );
    page.drawText(`Total Listed: INR ${total.toLocaleString("en-IN")}`, {
      x: 410,
      y: height - 62,
      size: 10,
      font: sansBold,
      color: terracotta,
    });

    let y = height - 106;
    if (p === 0) {
      page.drawText("Audited Allocation Split (FY 2025-26 Reference):", {
        x: 42,
        y,
        size: 8.5,
        font: sansBold,
        color: forest,
      });
      y -= 14;
      const summaryLine = ALLOCATION_BUCKETS.map((b) => `${b.name.split(" ")[0]} ${b.pct}%`).join("   ·   ");
      page.drawText(summaryLine, { x: 42, y, size: 8, font: sans, color: muted });
      y -= 20;
    }

    page.drawRectangle({ x: 42, y: y - 4, width: width - 84, height: 18, color: frenchGreen });
    page.drawText("VOUCHER / DATE", { x: 48, y: y + 2, size: 7.5, font: sansBold, color: forest });
    page.drawText("CATEGORY", { x: 145, y: y + 2, size: 7.5, font: sansBold, color: forest });
    page.drawText("PARTICULARS & PAYEE", { x: 215, y: y + 2, size: 7.5, font: sansBold, color: forest });
    page.drawText("STATUS", { x: 430, y: y + 2, size: 7.5, font: sansBold, color: forest });
    page.drawText("INR", { x: 505, y: y + 2, size: 7.5, font: sansBold, color: forest });
    y -= 22;

    const slice = rows.slice(p * perPage, (p + 1) * perPage);
    for (const row of slice) {
      const code = String(row.voucherCode || row.id || "").slice(0, 16);
      const cat = String(row.categoryLabel || row.category || "").slice(0, 12);
      const desc = String(row.particulars || "").slice(0, 44);
      const payee = String(row.recipient || "").slice(0, 40);
      const status = String(row.status || "Settled");
      const amt = Number(row.amountInr || 0).toLocaleString("en-IN");

      page.drawText(code, { x: 48, y, size: 8, font: sansBold, color: forest });
      page.drawText(String(row.date || ""), { x: 48, y: y - 10, size: 7.2, font: sans, color: muted });
      page.drawText(cat, { x: 145, y, size: 7.8, font: sans, color: forest });
      page.drawText(desc, { x: 215, y, size: 7.8, font: sans, color: forest });
      page.drawText(`Payee: ${payee}`, { x: 215, y: y - 10, size: 7, font: sans, color: muted });
      page.drawText(status, { x: 430, y, size: 7.8, font: sans, color: forest });
      page.drawText(amt, { x: 495, y, size: 8.2, font: sansBold, color: forest });

      page.drawLine({
        start: { x: 42, y: y - 18 },
        end: { x: width - 42, y: y - 18 },
        thickness: 0.4,
        color: rule,
      });
      y -= 34;
    }

    page.drawText(
      "Ankur Seva Trust · Open Voucher Book Official Export · Wardha, Maharashtra",
      { x: 42, y: 36, size: 7.2, font: sans, color: muted }
    );
  }

  const bytes = await doc.save();
  triggerDownload(
    new Blob([bytes], { type: "application/pdf" }),
    `Ankur-Seva-Ledger-${new Date().toISOString().slice(0, 10)}.pdf`
  );
}

/**
 * Generates a 2-page editorial CSR Partner & Annual Impact Report PDF using live data.
 */
export async function exportCsrAnnualReportPdf({ vouchers = [], sponsors = [] } = {}) {
  const doc = await PDFDocument.create();
  doc.setTitle(`${TRUST.name} — CSR Partner & Annual Report (FY 2025-26)`);
  doc.setAuthor(TRUST.name);

  const serifBold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const serif = await doc.embedFont(StandardFonts.TimesRoman);
  const sans = await doc.embedFont(StandardFonts.Helvetica);
  const sansBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const frenchGreen = rgb(0.91, 0.937, 0.898);
  const ivory = rgb(0.973, 0.969, 0.949);
  const forest = rgb(0.118, 0.208, 0.169);
  const sage = rgb(0.176, 0.353, 0.271);
  const muted = rgb(0.32, 0.4, 0.36);
  const terracotta = rgb(0.702, 0.325, 0.204);
  const ochre = rgb(0.76, 0.53, 0.145);
  const rule = rgb(0.78, 0.82, 0.77);

  const pageSize = [595.28, 841.89];

  // ── Page 1: Executive Cover, Impact KPIs & Audited Allocation ──
  const p1 = doc.addPage(pageSize);
  const { width, height } = p1.getSize();

  p1.drawRectangle({ x: 0, y: 0, width, height, color: frenchGreen });
  p1.drawRectangle({
    x: 24,
    y: 24,
    width: width - 48,
    height: height - 48,
    color: ivory,
    borderColor: forest,
    borderWidth: 0.9,
  });
  p1.drawRectangle({ x: 24, y: height - 150, width: width - 48, height: 126, color: forest });
  p1.drawRectangle({ x: 24, y: height - 156, width: width - 48, height: 6, color: terracotta });

  p1.drawText("CSR PARTNER & ANNUAL IMPACT REPORT · FY 2025-26", {
    x: 46,
    y: height - 62,
    size: 8.5,
    font: sansBold,
    color: ochre,
  });
  p1.drawText(TRUST.name.toUpperCase(), {
    x: 46,
    y: height - 96,
    size: 26,
    font: serifBold,
    color: ivory,
  });
  p1.drawText(
    "Children's Education, Midday Nutrition & Community Welfare · Rural Vidarbha, India",
    { x: 46, y: height - 118, size: 10, font: sans, color: frenchGreen }
  );
  p1.drawText(`Published: ${new Date().toLocaleDateString("en-IN")}  |  Helpline: ${TRUST.helpline}`, {
    x: 46,
    y: height - 136,
    size: 8,
    font: sans,
    color: rgb(0.76, 0.82, 0.78),
  });

  // Impact KPIs row
  let y = height - 196;
  p1.drawText("Key Campus Outcomes", { x: 46, y, size: 14, font: serifBold, color: forest });
  y -= 66;
  const colW = (width - 108) / 3;
  IMPACT_STATS.slice(0, 3).forEach((st, idx) => {
    const bx = 46 + idx * (colW + 8);
    p1.drawRectangle({
      x: bx,
      y,
      width: colW,
      height: 54,
      color: frenchGreen,
      borderColor: rule,
      borderWidth: 0.6,
    });
    p1.drawText(String(st.value), { x: bx + 12, y: y + 29, size: 18, font: serifBold, color: forest });
    p1.drawText(String(st.label).slice(0, 36), { x: bx + 12, y: y + 12, size: 7.5, font: sans, color: muted });
  });

  // Narrative Summary
  y -= 32;
  p1.drawText("Governance & Program Model", { x: 46, y, size: 14, font: serifBold, color: forest });
  y -= 18;
  const narrative = [
    "Ankur Seva Trust operates as an open-courtyard charitable trust across ten neighbouring hamlets.",
    "Every weekday, 342 children attend small classrooms (18:1 ratio), receive a hot weighed midday",
    "meal cooked from cooperative grain and terrace greens, borrow bilingual books from our reading room,",
    "and benefit from mothers' organic kitchen gardens earning supplemental household income.",
  ];
  narrative.forEach((line) => {
    p1.drawText(line, { x: 46, y, size: 9.8, font: serif, color: forest });
    y -= 14;
  });

  // Audited Allocation Bars
  y -= 18;
  p1.drawText("Audited Rupee Allocation Breakdown (FY 2025-26)", {
    x: 46,
    y,
    size: 14,
    font: serifBold,
    color: forest,
  });
  y -= 20;
  const barMax = width - 190;
  const bucketColors = [ochre, sage, terracotta, rgb(0.29, 0.48, 0.49), muted];
  ALLOCATION_BUCKETS.forEach((b, i) => {
    p1.drawText(b.name, { x: 46, y, size: 8.8, font: sansBold, color: forest });
    p1.drawText(`${b.pct}%`, { x: width - 82, y, size: 9, font: sansBold, color: terracotta });
    p1.drawRectangle({ x: 46, y: y - 10, width: barMax + 58, height: 6, color: frenchGreen });
    p1.drawRectangle({
      x: 46,
      y: y - 10,
      width: ((barMax + 58) * b.pct) / 100,
      height: 6,
      color: bucketColors[i % bucketColors.length],
    });
    p1.drawText(String(b.summary).slice(0, 92), { x: 46, y: y - 21, size: 7.5, font: sans, color: muted });
    y -= 38;
  });

  // Statutory & Bank Compliance Block
  y -= 12;
  p1.drawRectangle({
    x: 46,
    y: y - 82,
    width: width - 92,
    height: 92,
    color: rgb(0.95, 0.94, 0.9),
    borderColor: ochre,
    borderWidth: 0.7,
  });
  p1.drawText("Statutory Registrations & CSR Readiness", {
    x: 58,
    y: y - 6,
    size: 9.5,
    font: sansBold,
    color: forest,
  });
  const regLines = [
    `PAN: ${TRUST.pan}     |     12A: ${TRUST.cert12A}     |     80G: ${TRUST.cert80G}`,
    `FCRA: ${TRUST.fcraNumber}     |     CSR-1 Ready: Quarterly Voucher Reconciliation & Audit Packs`,
    `Domestic Bank: ${TRUST.domesticBank.bank}  ·  A/C ${TRUST.domesticBank.accountNumber}  ·  IFSC ${TRUST.domesticBank.ifsc}`,
    `FCRA Account: ${TRUST.fcraBank.bank}  ·  SWIFT ${TRUST.fcraBank.swift}`,
    `UPI ID: ${TRUST.domesticBank.upiId}  ·  Campus Visits: ${TRUST.hours}`,
  ];
  let ry = y - 24;
  regLines.forEach((line) => {
    p1.drawText(line, { x: 58, y: ry, size: 8, font: sans, color: muted });
    ry -= 13;
  });

  p1.drawText(
    "Ankur Seva Trust · Page 1 of 2 · CSR Partner & Annual Impact Report",
    { x: 46, y: 36, size: 7.2, font: sans, color: muted }
  );

  // ── Page 2: Institutional Partners & Recent Settlement Ledger ──
  const p2 = doc.addPage(pageSize);
  p2.drawRectangle({ x: 0, y: 0, width, height, color: frenchGreen });
  p2.drawRectangle({
    x: 24,
    y: 24,
    width: width - 48,
    height: height - 48,
    color: ivory,
    borderColor: forest,
    borderWidth: 0.9,
  });
  p2.drawRectangle({ x: 24, y: height - 32, width: width - 48, height: 8, color: terracotta });

  let y2 = height - 64;
  p2.drawText("Institutional Allies & CSR Partners", {
    x: 46,
    y: y2,
    size: 15,
    font: serifBold,
    color: forest,
  });
  y2 -= 20;
  const partnerList = sponsors.length > 0 ? sponsors.slice(0, 8) : SPONSORS.slice(0, 8);
  partnerList.forEach((s, idx) => {
    p2.drawText(`${String(idx + 1).padStart(2, "0")}. ${s.name}`, {
      x: 46,
      y: y2,
      size: 9.2,
      font: sansBold,
      color: forest,
    });
    p2.drawText(`${s.sector || "Partner"} — ${String(s.note || "").slice(0, 62)}`, {
      x: 230,
      y: y2,
      size: 8.2,
      font: sans,
      color: muted,
    });
    p2.drawLine({
      start: { x: 46, y: y2 - 7 },
      end: { x: width - 46, y: y2 - 7 },
      thickness: 0.4,
      color: rule,
    });
    y2 -= 22;
  });

  y2 -= 20;
  p2.drawText("Recent Settled Ledger Vouchers", {
    x: 46,
    y: y2,
    size: 15,
    font: serifBold,
    color: forest,
  });
  y2 -= 18;
  const totalVouchers = vouchers.reduce((s, v) => s + (Number(v.amountInr) || 0), 0);
  p2.drawText(
    `Showing ${Math.min(10, vouchers.length)} vouchers  |  Combined Value: INR ${totalVouchers.toLocaleString("en-IN")}`,
    { x: 46, y: y2, size: 8.4, font: sans, color: terracotta }
  );
  y2 -= 20;

  p2.drawRectangle({ x: 46, y: y2 - 4, width: width - 92, height: 18, color: frenchGreen });
  p2.drawText("VOUCHER / DATE", { x: 52, y: y2 + 2, size: 7.5, font: sansBold, color: forest });
  p2.drawText("PARTICULARS & RECIPIENT", { x: 165, y: y2 + 2, size: 7.5, font: sansBold, color: forest });
  p2.drawText("INR", { x: 492, y: y2 + 2, size: 7.5, font: sansBold, color: forest });
  y2 -= 22;

  vouchers.slice(0, 10).forEach((v) => {
    p2.drawText(String(v.voucherCode || v.id || "").slice(0, 16), {
      x: 52,
      y: y2,
      size: 8,
      font: sansBold,
      color: forest,
    });
    p2.drawText(String(v.date || ""), { x: 52, y: y2 - 10, size: 7.2, font: sans, color: muted });
    p2.drawText(String(v.particulars || "").slice(0, 56), {
      x: 165,
      y: y2,
      size: 7.8,
      font: sans,
      color: forest,
    });
    p2.drawText(`Payee: ${String(v.recipient || "").slice(0, 48)} · ${v.status || "Settled"}`, {
      x: 165,
      y: y2 - 10,
      size: 7,
      font: sans,
      color: muted,
    });
    p2.drawText(Number(v.amountInr || 0).toLocaleString("en-IN"), {
      x: 490,
      y: y2,
      size: 8.2,
      font: sansBold,
      color: forest,
    });
    p2.drawLine({
      start: { x: 46, y: y2 - 17 },
      end: { x: width - 46, y: y2 - 17 },
      thickness: 0.4,
      color: rule,
    });
    y2 -= 31;
  });

  // Closing CTA band
  p2.drawRectangle({
    x: 46,
    y: 70,
    width: width - 92,
    height: 62,
    color: forest,
  });
  p2.drawText("Schedule an in-person CSR campus audit visit", {
    x: 62,
    y: 108,
    size: 12,
    font: serifBold,
    color: ivory,
  });
  p2.drawText(
    `Call ${TRUST.helpline}  ·  ${TRUST.address}  ·  ${TRUST.hours}`,
    { x: 62, y: 88, size: 8.2, font: sans, color: frenchGreen }
  );

  p2.drawText("Ankur Seva Trust · Page 2 of 2 · CSR Partner & Annual Impact Report", {
    x: 46,
    y: 36,
    size: 7.2,
    font: sans,
    color: muted,
  });

  const bytes = await doc.save();
  triggerDownload(
    new Blob([bytes], { type: "application/pdf" }),
    `Ankur-Seva-CSR-Annual-Report-FY2025-26.pdf`
  );
}
