import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { TRUST } from "../data/trustData";

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function belowHundred(n) {
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : "");
}

function belowThousand(n) {
  if (n < 100) return belowHundred(n);
  return ONES[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " + belowHundred(n % 100) : "");
}

export function numberToWordsIndian(num) {
  let n = Math.floor(Math.abs(Number(num) || 0));
  if (n === 0) return "Zero";
  const parts = [];
  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  if (crore) parts.push(belowThousand(crore) + " Crore");
  if (lakh) parts.push(belowHundred(lakh) + " Lakh");
  if (thousand) parts.push(belowHundred(thousand) + " Thousand");
  if (n) parts.push(belowThousand(n));
  return parts.join(" ");
}

export function numberToWordsUsd(num) {
  let n = Math.floor(Math.abs(Number(num) || 0));
  if (n === 0) return "Zero";
  const parts = [];
  const million = Math.floor(n / 1000000);
  n %= 1000000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;
  if (million) parts.push(belowThousand(million) + " Million");
  if (thousand) parts.push(belowThousand(thousand) + " Thousand");
  if (n) parts.push(belowThousand(n));
  return parts.join(" ");
}

function normalizeCommonUnicode(raw) {
  return String(raw ?? "")
    .replace(/\u20B9/g, "Rs. ")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/[\u2010\u2011\u2012]/g, "-")
    .replace(/\u2192/g, "->")
    .replace(/\u00A0/g, " ");
}

function canEncodeWinAnsi(text, font) {
  try {
    font.encodeText(text);
    return true;
  } catch {
    return false;
  }
}

function stripNonWinAnsi(text, font) {
  let out = "";
  for (const ch of text) {
    if (canEncodeWinAnsi(ch, font)) out += ch;
  }
  return out.trim() || "-";
}

async function drawUnicodeTextAsPng(doc, page, text, { x, y, size, color, bold = false, maxWidth = 290 }) {
  if (typeof document === "undefined") return false;
  const scale = 3;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const fontSpec = `${bold ? "600" : "400"} ${size * scale}px "Noto Sans Tamil", "Noto Serif Tamil", "DM Sans Variable", "DM Sans", sans-serif`;
  ctx.font = fontSpec;
  const measured = ctx.measureText(text);
  const drawW = Math.min(maxWidth, Math.max(12, Math.ceil(measured.width / scale) + 6));
  const drawH = Math.max(14, Math.ceil(size * 1.55));
  canvas.width = Math.round(drawW * scale);
  canvas.height = Math.round(drawH * scale);
  ctx.font = fontSpec;
  ctx.textBaseline = "middle";
  const r = Math.round((color?.red ?? 0.118) * 255);
  const g = Math.round((color?.green ?? 0.208) * 255);
  const b = Math.round((color?.blue ?? 0.169) * 255);
  ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
  ctx.fillText(text, 0, canvas.height / 2, canvas.width);

  const dataUrl = canvas.toDataURL("image/png");
  const base64 = dataUrl.split(",")[1] || "";
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  const pngImage = await doc.embedPng(bytes);
  page.drawImage(pngImage, {
    x,
    y: y - size * 0.42,
    width: drawW,
    height: drawH,
  });
  return true;
}

async function drawSafeText(doc, page, rawText, options) {
  const cleaned = normalizeCommonUnicode(rawText);
  if (!cleaned) return;
  const { font, size = 10, x, y, color, maxWidth = 295 } = options;
  if (canEncodeWinAnsi(cleaned, font)) {
    page.drawText(cleaned, { x, y, size, font, color });
    return;
  }
  const bold = /bold/i.test(font?.name || "");
  const drew = await drawUnicodeTextAsPng(doc, page, cleaned, {
    x,
    y,
    size,
    color,
    bold,
    maxWidth,
  });
  if (!drew) {
    page.drawText(stripNonWinAnsi(cleaned, font), { x, y, size, font, color });
  }
}

/**
 * Generates and downloads a formal A4 80G Donation Receipt PDF using pdf-lib.
 */
export async function download80GReceiptPdf(donation = {}) {
  const receiptNo = String(donation.receiptNo || "ET-RECEIPT");
  const dateFormatted =
    donation.dateFormatted ||
    new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  const amountNum = Math.max(0, Number(donation.amount) || 0);
  const isUsd = donation.currency === "USD";
  const donorName = String(donation.donorName || "Donor");
  const paymentRef = String(donation.paymentRef || "DIRECT-TXN");
  const fundLabel = String(donation.fundLabel || "Where Needed Most");
  const modeLabel = String(donation.modeLabel || "Direct Contribution");

  const doc = await PDFDocument.create();
  doc.setTitle(normalizeCommonUnicode(`80G Receipt ${receiptNo} — ${TRUST.name}`));
  doc.setAuthor(normalizeCommonUnicode(TRUST.name));

  const page = doc.addPage([595.28, 841.89]); // A4
  const { width, height } = page.getSize();

  const serifBold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const serifItalic = await doc.embedFont(StandardFonts.TimesRomanItalic);
  const sans = await doc.embedFont(StandardFonts.Helvetica);
  const sansBold = await doc.embedFont(StandardFonts.HelveticaBold);

  // Palette matching French green, forest ink, terracotta & ivory
  const frenchGreen = rgb(0.91, 0.937, 0.898);
  const ivory = rgb(0.973, 0.969, 0.949);
  const forest = rgb(0.118, 0.208, 0.169);
  const muted = rgb(0.32, 0.4, 0.36);
  const terracotta = rgb(0.702, 0.325, 0.204);
  const ochre = rgb(0.761, 0.529, 0.145);
  const rule = rgb(0.78, 0.82, 0.77);

  // Full page archival French green border + inner ivory certificate sheet
  page.drawRectangle({ x: 0, y: 0, width, height, color: frenchGreen });
  page.drawRectangle({
    x: 28,
    y: 28,
    width: width - 56,
    height: height - 56,
    color: ivory,
    borderColor: forest,
    borderWidth: 1,
  });

  // Top terracotta accent bar
  page.drawRectangle({ x: 28, y: height - 38, width: width - 56, height: 10, color: terracotta });

  // Header block
  await drawSafeText(doc, page, "EETHAL TRUST", {
    x: 52,
    y: height - 86,
    size: 26,
    font: serifBold,
    color: forest,
  });
  await drawSafeText(doc, page, "Children's Education, Nutrition & Community Welfare", {
    x: 52,
    y: height - 106,
    size: 11,
    font: serifItalic,
    color: muted,
  });
  await drawSafeText(doc, page, TRUST.address, {
    x: 52,
    y: height - 124,
    size: 8.5,
    font: sans,
    color: muted,
  });
  await drawSafeText(doc, page, `Helpline: ${TRUST.helpline}  |  ${TRUST.email}`, {
    x: 52,
    y: height - 137,
    size: 8.5,
    font: sans,
    color: muted,
  });

  // Registration summary on right
  await drawSafeText(doc, page, "TRUST REG. NO.", { x: 405, y: height - 76, size: 7.5, font: sansBold, color: muted });
  await drawSafeText(doc, page, TRUST.regNumber, { x: 405, y: height - 88, size: 8.5, font: sans, color: forest });
  await drawSafeText(doc, page, "PAN / 12A / 80G(5)(vi)", { x: 405, y: height - 106, size: 7.5, font: sansBold, color: muted });
  await drawSafeText(doc, page, TRUST.pan, { x: 405, y: height - 118, size: 8.5, font: sans, color: forest });
  await drawSafeText(doc, page, TRUST.cert80G, { x: 405, y: height - 131, size: 8, font: sans, color: forest });

  page.drawLine({
    start: { x: 52, y: height - 156 },
    end: { x: width - 52, y: height - 156 },
    thickness: 0.8,
    color: rule,
  });

  // Document title
  await drawSafeText(
    doc,
    page,
    isUsd ? "DONATION ACKNOWLEDGMENT (FCRA)" : "DONATION RECEIPT — SECTION 80G CERTIFICATE",
    {
      x: 52,
      y: height - 186,
      size: 13.5,
      font: sansBold,
      color: terracotta,
    }
  );
  await drawSafeText(
    doc,
    page,
    "SAMPLE PROTOTYPE RECEIPT — Not valid for live Income Tax filing until trust credentials are supplied.",
    {
      x: 52,
      y: height - 203,
      size: 8.5,
      font: serifItalic,
      color: muted,
    }
  );

  // Receipt Meta Box
  page.drawRectangle({
    x: 52,
    y: height - 266,
    width: width - 104,
    height: 46,
    color: frenchGreen,
    borderColor: rule,
    borderWidth: 0.6,
  });

  await drawSafeText(doc, page, "RECEIPT NUMBER", { x: 66, y: height - 237, size: 7.5, font: sansBold, color: muted });
  await drawSafeText(doc, page, receiptNo, { x: 66, y: height - 253, size: 11, font: sansBold, color: forest, maxWidth: 165 });

  await drawSafeText(doc, page, "DATE OF RECEIPT", { x: 245, y: height - 237, size: 7.5, font: sansBold, color: muted });
  await drawSafeText(doc, page, dateFormatted, { x: 245, y: height - 253, size: 11, font: sans, color: forest, maxWidth: 145 });

  await drawSafeText(doc, page, "PAYMENT REFERENCE", { x: 405, y: height - 237, size: 7.5, font: sansBold, color: muted });
  await drawSafeText(doc, page, paymentRef, { x: 405, y: height - 253, size: 10.5, font: sans, color: forest, maxWidth: 130 });

  // Donor & Gift Details Table
  const verificationStatus = String(donation.verificationStatus || "Pending UTR");
  const contactLine = [donation.email, donation.phone].filter(Boolean).join("  |  ") || "Not provided";
  const rows = [
    ["Received With Thanks From", donorName],
    ["Donor PAN (for Form 10BD/10BE)", donation.pan ? String(donation.pan).toUpperCase() : "Not provided"],
    ["Email / WhatsApp Contact", contactLine],
    ["Donor Location", donation.city || (isUsd ? "International Donor" : "India")],
    ["Designated Fund Purpose", fundLabel],
    ["Contribution Frequency", donation.frequency === "monthly" ? "Monthly Pledge" : "One-Time Contribution"],
    ["Payment Rail / Mode", modeLabel],
    ["Verification Status", verificationStatus === "Verified" ? "Verified by Trust" : verificationStatus],
  ];

  let y = height - 302;
  for (const [label, value] of rows) {
    await drawSafeText(doc, page, label, { x: 52, y, size: 9.2, font: sansBold, color: muted, maxWidth: 180 });
    await drawSafeText(doc, page, String(value).slice(0, 62), {
      x: 240,
      y,
      size: 9.6,
      font: sans,
      color: forest,
      maxWidth: 300,
    });
    page.drawLine({
      start: { x: 52, y: y - 9 },
      end: { x: width - 52, y: y - 9 },
      thickness: 0.5,
      color: rule,
    });
    y -= 24;
  }

  // Highlighted Amount Box
  const amountWords = isUsd
    ? `US Dollars ${numberToWordsUsd(amountNum)} Only`
    : `Indian Rupees ${numberToWordsIndian(amountNum)} Only`;
  const amountNumeric = isUsd
    ? `USD ${amountNum.toLocaleString("en-US")}`
    : `INR ${amountNum.toLocaleString("en-IN")}/-`;

  page.drawRectangle({
    x: 52,
    y: y - 58,
    width: width - 104,
    height: 62,
    color: rgb(0.953, 0.918, 0.839), // ochre mist
    borderColor: ochre,
    borderWidth: 0.8,
  });
  await drawSafeText(doc, page, "AMOUNT RECEIVED", { x: 66, y: y - 18, size: 8, font: sansBold, color: rgb(0.56, 0.376, 0.07) });
  await drawSafeText(doc, page, amountNumeric, { x: 66, y: y - 41, size: 20, font: serifBold, color: forest, maxWidth: 165 });
  await drawSafeText(doc, page, amountWords.slice(0, 68), { x: 235, y: y - 37, size: 9.5, font: serifItalic, color: forest, maxWidth: 295 });

  // Tax Exemption Statement
  y -= 104;
  await drawSafeText(
    doc,
    page,
    isUsd ? "FCRA Compliance Notice" : "Income Tax Exemption Notice (Section 80G)",
    { x: 52, y, size: 10, font: sansBold, color: forest }
  );
  const taxLines = isUsd
    ? [
        "1. Foreign-source contributions are strictly segregated in the Trust's FCRA Designated Bank Account",
        "   per the Foreign Contribution (Regulation) Act, 2010 (MHA guidelines).",
        "2. US/UK/EU tax deductibility depends on local partner registration; this receipt confirms gross gift value.",
      ]
    : [
        "1. Donations to Eethal Trust are eligible for 50% tax deduction under Section 80G(5)(vi) of the",
        "   Income Tax Act, 1961 (Approval Reference shown above).",
        "2. In accordance with CBDT rules, this gift will be reported annually in Form 10BD and Form 10BE will",
        "   be issued using the donor PAN and contact details recorded above.",
      ];
  let ly = y - 18;
  for (const line of taxLines) {
    await drawSafeText(doc, page, line, { x: 52, y: ly, size: 8.8, font: sans, color: muted, maxWidth: width - 104 });
    ly -= 14;
  }

  // Transparent allocation breakdown
  ly -= 18;
  await drawSafeText(doc, page, "Where This Contribution Goes (Audited FY 2025–26 Split)", {
    x: 52,
    y: ly,
    size: 9.5,
    font: sansBold,
    color: forest,
  });
  const splits = [
    ["Midday Nutrition Kitchen", 0.34],
    ["Education & Classroom Kits", 0.32],
    ["Community Welfare & Gardens", 0.18],
    ["Health, Vision & Hygiene", 0.09],
    ["Audited Operations", 0.07],
  ];
  let sy = ly - 20;
  for (const [label, ratio] of splits) {
    const val = Math.round(amountNum * ratio);
    const valStr = isUsd ? `$${val.toLocaleString("en-US")}` : `INR ${val.toLocaleString("en-IN")}`;
    await drawSafeText(doc, page, `${label} (${Math.round(ratio * 100)}%)`, {
      x: 52,
      y: sy,
      size: 8.5,
      font: sans,
      color: forest,
    });
    page.drawRectangle({ x: 250, y: sy - 1, width: 170, height: 6, color: frenchGreen });
    page.drawRectangle({ x: 250, y: sy - 1, width: 170 * ratio, height: 6, color: terracotta });
    await drawSafeText(doc, page, valStr, { x: 438, y: sy, size: 8.5, font: sansBold, color: forest });
    sy -= 16;
  }

  // Signature area
  const sigY = 92;
  page.drawLine({
    start: { x: 52, y: sigY + 46 },
    end: { x: width - 52, y: sigY + 46 },
    thickness: 0.6,
    color: rule,
  });
  await drawSafeText(doc, page, "Digitally generated official donation receipt.", {
    x: 52,
    y: sigY + 24,
    size: 8.5,
    font: sans,
    color: muted,
  });
  await drawSafeText(doc, page, "Issued by Eethal Trust · Madipakam Bazar, Indian Bank.", {
    x: 52,
    y: sigY + 11,
    size: 8.5,
    font: sans,
    color: muted,
  });

  // Right signatory line
  await drawSafeText(doc, page, "For Eethal Trust", { x: 392, y: sigY + 28, size: 9.5, font: serifBold, color: forest });
  await drawSafeText(doc, page, "Authorized Trustee / Signatory", { x: 392, y: sigY - 4, size: 8.5, font: sans, color: muted });
  page.drawLine({ start: { x: 392, y: sigY + 8 }, end: { x: 530, y: sigY + 8 }, thickness: 0.7, color: forest });

  // Subtle bottom line
  await drawSafeText(
    doc,
    page,
    "This is a computer-generated receipt issued under Section 80G · Form 10BE filed annually with CBDT.",
    { x: 52, y: 42, size: 7.5, font: sans, color: muted }
  );

  const bytes = await doc.save();
  const blob = new Blob([bytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const safeNo = receiptNo.replace(/[^a-zA-Z0-9_-]/g, "-");
  const link = document.createElement("a");
  link.href = url;
  link.download = `Eethal-Trust-80G-Receipt-${safeNo}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 25000);
}

