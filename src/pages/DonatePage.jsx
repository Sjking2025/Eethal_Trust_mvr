import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Mail,
  MessageCircle,
  Phone,
  ShieldCheck,
} from "lucide-react";
import { SPONSORSHIP_TIERS, TRUST, formatInr, formatUsd } from "../data/trustData";
import { generateReceiptNumber, getDonations, saveDonation } from "../lib/storage";
import { fetchDonationsCloud, saveDonationCloud } from "../lib/trustStore";
import { download80GReceiptPdf } from "../lib/receiptPdf";
import { useAuth } from "../lib/authContext";
import { AnimatePresence, motion } from "framer-motion";
import { LanguageToggle, useLang } from "../lib/i18n";
import { UpiQrCode } from "../components/UpiQrCode";
import { useToast } from "../components/Shell";
import { BotanicalArc, EDITORIAL_EASE, RevealBlock } from "../components/MotionPrimitives";
import { EditorialSelect } from "../components/EditorialSelect";
import { DonationReceiptModal } from "../components/DonationReceiptModal";

const FUND_OPTIONS = [
  { id: "general", label: "Where Needed Most (Audited Split)" },
  { id: "nutrition", label: "Midday Nutrition Kitchen (₹32 / meal)" },
  { id: "education", label: "Education & Classroom Kits (₹650 / kit)" },
  { id: "community", label: "Mothers' Gardens & Community Welfare" },
];

const INR_AMOUNTS = [650, 1600, 1850, 3500, 22000];
const USD_AMOUNTS = [10, 20, 25, 100, 265];

export function DonatePage() {
  const [params] = useSearchParams();
  const { user, signInGoogle } = useAuth();
  const { t, lang } = useLang();
  const showToast = useToast();

  const tierParam = params.get("tier");
  const matchedTier = SPONSORSHIP_TIERS.find((x) => x.id === tierParam);

  const initialCurrency = params.get("currency") === "USD" ? "USD" : "INR";
  const initialAmount =
    matchedTier
      ? initialCurrency === "USD"
        ? matchedTier.amountUsd
        : matchedTier.amountInr
      : Number(params.get("amount")) || (initialCurrency === "USD" ? 25 : 1850);
  const initialTab = params.get("tab") === "direct" ? "direct" : "online";
  const initialFund =
    matchedTier?.fundId ||
    (FUND_OPTIONS.some((f) => f.id === params.get("fund")) ? params.get("fund") : "general");

  const [tab, setTab] = useState(initialTab);
  const [currency, setCurrency] = useState(initialCurrency);
  const [selectedTierId, setSelectedTierId] = useState(matchedTier?.id || "tier-child-month");
  const [frequency, setFrequency] = useState(matchedTier?.frequency || "once");
  const [amount, setAmount] = useState(initialAmount);
  const [fundId, setFundId] = useState(initialFund);
  const [donorName, setDonorName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [pan, setPan] = useState("");
  const [city, setCity] = useState("");
  const [errors, setErrors] = useState({});
  const [latestReceipt, setLatestReceipt] = useState(null);
  const [savedToCloud, setSavedToCloud] = useState(false);
  const [busyPdf, setBusyPdf] = useState(false);
  const [history, setHistory] = useState(() => getDonations());
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [receiptModalMode, setReceiptModalMode] = useState("upi");

  function openReceiptModal(mode = "upi") {
    setReceiptModalMode(mode);
    setReceiptModalOpen(true);
  }

  useEffect(() => {
    if (!user) return;
    if (!donorName && user.displayName) setDonorName(user.displayName);
    if (!email && user.email) setEmail(user.email);
    fetchDonationsCloud(user.uid, false)
      .then((cloud) => {
        if (Array.isArray(cloud) && cloud.length > 0) {
          setHistory(
            cloud.map((d) => ({
              ...d,
              dateFormatted: new Date().toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              }),
            }))
          );
        }
      })
      .catch(() => {
        // Keep local history silently
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const fundLabel = useMemo(
    () => FUND_OPTIONS.find((f) => f.id === fundId)?.label || FUND_OPTIONS[0].label,
    [fundId]
  );
  const formatVal = (n) => (currency === "USD" ? formatUsd(n) : formatInr(n));

  function applyTier(tier) {
    setSelectedTierId(tier.id);
    setAmount(currency === "USD" ? tier.amountUsd : tier.amountInr);
    setFrequency(tier.frequency);
    setFundId(tier.fundId);
    setLatestReceipt(null);
    showToast(`${lang === "ta" ? tier.titleTa : tier.titleEn} selected`);
  }

  function switchCurrency(next) {
    if (next === currency) return;
    setCurrency(next);
    const tier = SPONSORSHIP_TIERS.find((x) => x.id === selectedTierId);
    if (tier) {
      setAmount(next === "USD" ? tier.amountUsd : tier.amountInr);
    } else {
      setAmount(next === "USD" ? 25 : 1850);
    }
    setErrors({});
  }

  async function copyText(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label} copied to clipboard`);
    } catch {
      showToast(`Select and copy: ${text}`);
    }
  }

  function validate() {
    const next = {};
    const min = currency === "USD" ? 10 : 100;
    if (!amount || amount < min) next.amount = `Minimum contribution is ${formatVal(min)}.`;
    if (donorName.trim().length < 2) next.donorName = "Please enter the donor's full name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = "Enter a valid email for receipt delivery.";
    if (phone.replace(/\D/g, "").length < 8) next.phone = "Enter a valid phone / WhatsApp number.";
    if (currency === "INR" && pan.trim() && !/^[A-Za-z]{5}\d{4}[A-Za-z]$/.test(pan.trim())) {
      next.pan = "PAN format should look like ABCDE1234F.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!validate()) return;

    const now = new Date();
    const record = {
      receiptNo: generateReceiptNumber(),
      paymentRef: `ANK-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      dateFormatted: now.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
      donorName: donorName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      pan: pan.trim().toUpperCase(),
      city: city.trim(),
      currency,
      amount: Number(amount),
      frequency,
      fundId,
      fundLabel,
      modeLabel:
        currency === "USD"
          ? "FCRA International Transfer (Card / SWIFT)"
          : "Domestic Online Contribution (UPI / Card / Netbanking)",
    };

    const updatedLocal = saveDonation(record);
    setHistory(updatedLocal);
    setSavedToCloud(false);

    if (user && user.emailVerified) {
      try {
        await saveDonationCloud(record, user.uid);
        setSavedToCloud(true);
      } catch {
        // Local receipt remains available even if cloud rule blocks
      }
    }

    setLatestReceipt(record);
    showToast(`Receipt ${record.receiptNo} ready — PDF download available`);
  }

  async function handleDownload(rec) {
    try {
      setBusyPdf(true);
      await download80GReceiptPdf(rec);
      showToast(`Downloaded 80G PDF for ${rec.receiptNo}`);
    } catch (err) {
      console.error("80G PDF generation failed:", err);
      showToast("Unable to generate PDF in this browser context.");
    } finally {
      setBusyPdf(false);
    }
  }

  const presets = currency === "USD" ? USD_AMOUNTS : INR_AMOUNTS;

  return (
    <main id="main" className="page-shell" tabIndex={-1}>
      <section className="container">
        <RevealBlock>
          <div className="flex-between" style={{ alignItems: "center", gap: 12 }}>
            <div className="flex-row" style={{ gap: 12 }}>
              <span className="kicker kicker-accent">{t.donate.kicker}</span>
              <BotanicalArc />
            </div>
            <LanguageToggle compact />
          </div>

          <div className="flex-between mt-3" style={{ alignItems: "flex-end", gap: 20 }}>
            <div>
              <h1 className="h-display" style={{ fontSize: "clamp(2.2rem, 4.2vw, 3.7rem)" }}>
                {t.donate.title}
              </h1>
              <p className="prose-body mt-3">{t.donate.sub}</p>
            </div>
            <div className="surface-soft" style={{ padding: "12px 18px", fontSize: 13.5 }}>
              <div className="flex-row" style={{ gap: 8 }}>
                <Phone size={15} aria-hidden="true" style={{ color: "var(--terracotta)" }} />
                <strong>{t.home.helpline}:</strong>
                <span className="tabular">{TRUST.helpline}</span>
              </div>
              <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>
                {TRUST.hours}
              </div>
            </div>
          </div>
        </RevealBlock>

        {/* ── Sponsor-a-Child & Sponsor-Meals Preset Tiers ── */}
        <div className="mt-6">
          <div className="flex-between" style={{ marginBottom: 14 }}>
            <div>
              <h2 className="h-card">{t.donate.tiersHeading}</h2>
              <p style={{ fontSize: 13.5, color: "var(--muted)", marginTop: 2 }}>{t.donate.tiersSub}</p>
            </div>
            <div className="segmented" role="group" aria-label="Select donor jurisdiction">
              <button type="button" className={`seg-btn${currency === "INR" ? " active" : ""}`} onClick={() => switchCurrency("INR")}>
                {t.donate.indiaBtn}
              </button>
              <button type="button" className={`seg-btn${currency === "USD" ? " active" : ""}`} onClick={() => switchCurrency("USD")}>
                {t.donate.intlBtn}
              </button>
            </div>
          </div>

          <div className="tier-grid">
            {SPONSORSHIP_TIERS.map((tier, idx) => {
              const active = selectedTierId === tier.id;
              const price = currency === "USD" ? tier.amountUsd : tier.amountInr;
              return (
                <motion.button
                  key={tier.id}
                  type="button"
                  className={`tier-card${active ? " selected" : ""}`}
                  onClick={() => applyTier(tier)}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  whileHover={{ y: -4 }}
                  whileTap={{ scale: 0.99 }}
                  transition={{ duration: 0.45, delay: idx * 0.055, ease: EDITORIAL_EASE }}
                >
                  <div className="tier-media">
                    <img src={tier.image} alt={tier.titleEn} referrerPolicy="no-referrer" />
                  </div>
                  <div className="tier-body">
                    <div style={{ fontSize: 11.5, fontWeight: 600, color: "var(--terracotta)" }}>
                      {lang === "ta" ? tier.badgeTa : tier.badgeEn}
                    </div>
                    <div className="font-display" style={{ fontSize: "1.28rem", fontWeight: 700, lineHeight: 1.15 }}>
                      {lang === "ta" ? tier.titleTa : tier.titleEn}
                    </div>
                    <p style={{ fontSize: 12.5, lineHeight: 1.48, color: "var(--ink-soft)" }}>
                      {lang === "ta" ? tier.descTa : tier.descEn}
                    </p>
                    <div className="tier-price">
                      {formatVal(price)}
                      <span style={{ fontSize: 12, fontWeight: 400, color: "var(--muted)", marginLeft: 4 }}>
                        / {tier.frequency === "monthly" ? (lang === "ta" ? "மாதம்" : "month") : (lang === "ta" ? "ஒரு முறை" : "once")}
                      </span>
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="flex-between mt-6" style={{ gap: 16 }}>
          <div className="segmented" role="tablist" aria-label="Payment method tabs">
            <button type="button" role="tab" aria-selected={tab === "online"} className={`seg-btn${tab === "online" ? " active" : ""}`} onClick={() => setTab("online")}>
              {t.donate.onlineTab}
            </button>
            <button type="button" role="tab" aria-selected={tab === "direct"} className={`seg-btn${tab === "direct" ? " active" : ""}`} onClick={() => setTab("direct")}>
              {t.donate.directTab}
            </button>
          </div>

          {!user && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={async () => {
                const res = await signInGoogle();
                if (res?.ok) showToast(lang === "ta" ? "உள்நுழைந்துவிட்டீர்கள்" : "Signed in — receipts will sync");
                else if (res?.status === "blocked") showToast(res.message);
                else if (res?.status === "error") showToast(res.message);
              }}
            >
              {t.donate.signInSave}
            </button>
          )}
        </div>

        <AnimatePresence mode="wait">
          {tab === "online" ? (
            <motion.div
              key="donate-online"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.34, ease: EDITORIAL_EASE }}
              className="grid-2-uneven mt-6"
              style={{ alignItems: "start" }}
            >
            {latestReceipt ? (
              <div className="surface stack-lg">
                <div>
                  <div className="flex-row" style={{ color: "var(--forest-accent)", fontWeight: 600, fontSize: 14 }}>
                    <CheckCircle2 size={18} aria-hidden="true" />
                    {savedToCloud ? t.donate.savedCloud : "Contribution Recorded"}
                  </div>
                  <h2 className="h-section mt-2">Thank you, {latestReceipt.donorName}.</h2>
                  <p className="prose-body mt-2">
                    Your Section 80G tax-exemption receipt PDF (<strong>{latestReceipt.receiptNo}</strong>) is ready
                    to download immediately. Confirmation details for WhatsApp and Email are summarized below.
                  </p>
                </div>

                <div className="flex-row">
                  <button type="button" className="btn btn-primary" disabled={busyPdf} onClick={() => handleDownload(latestReceipt)}>
                    <Download size={16} aria-hidden="true" />
                    {busyPdf ? "Preparing PDF…" : "Download 80G Receipt PDF"}
                  </button>
                  <button type="button" className="btn btn-outline" onClick={() => setLatestReceipt(null)}>
                    Make another contribution
                  </button>
                </div>

                <div className="grid-2" style={{ gap: 16 }}>
                  <div className="surface-soft stack-sm">
                    <div className="flex-row" style={{ fontWeight: 600, fontSize: 13.5 }}>
                      <MessageCircle size={15} aria-hidden="true" style={{ color: "var(--forest-accent)" }} />
                      WhatsApp Receipt Summary
                    </div>
                    <p style={{ fontSize: 13, lineHeight: 1.55, color: "var(--ink-soft)" }}>
                      To <strong>{latestReceipt.phone}</strong>: “Namaste / வணக்கம் {latestReceipt.donorName},
                      thank you for contributing {latestReceipt.currency === "USD" ? formatUsd(latestReceipt.amount) : formatInr(latestReceipt.amount)} to {TRUST.name}.
                      Receipt <strong>{latestReceipt.receiptNo}</strong> (PDF attached) is now ready.”
                    </p>
                  </div>

                  <div className="surface-mist stack-sm">
                    <div className="flex-row" style={{ fontWeight: 600, fontSize: 13.5 }}>
                      <Mail size={15} aria-hidden="true" />
                      Email Receipt Summary
                    </div>
                    <p style={{ fontSize: 13, lineHeight: 1.55, color: "var(--ink-soft)" }}>
                      To <strong>{latestReceipt.email}</strong>: Subject “Your 80G Receipt {latestReceipt.receiptNo} — {TRUST.name}”.
                      Includes signed PDF, audited FY 2025–26 allocation table, and Form 10BE note.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <form className="surface stack-md" onSubmit={handleSubmit} noValidate>
                <div className="flex-between">
                  <span style={{ fontWeight: 600, fontSize: 15 }}>1. Confirm Contribution</span>
                  <div className="segmented" role="group" aria-label="Frequency">
                    <button type="button" className={`seg-btn${frequency === "once" ? " active" : ""}`} onClick={() => setFrequency("once")}>
                      One-Time
                    </button>
                    <button type="button" className={`seg-btn${frequency === "monthly" ? " active" : ""}`} onClick={() => setFrequency("monthly")}>
                      Monthly
                    </button>
                  </div>
                </div>

                <div className="flex-row">
                  {presets.map((p) => (
                    <button
                      key={p}
                      type="button"
                      className={`btn btn-sm ${Number(amount) === p ? "btn-dark" : "btn-outline"}`}
                      onClick={() => {
                        setAmount(p);
                        setSelectedTierId("");
                      }}
                    >
                      {formatVal(p)}
                    </button>
                  ))}
                </div>

                <div className="grid-2" style={{ gap: 16 }}>
                  <div className="field-group">
                    <label htmlFor="donate-amount" className="field-label">Custom Amount ({currency})</label>
                    <input
                      id="donate-amount"
                      type="number"
                      min={currency === "USD" ? 10 : 100}
                      className="input tabular"
                      value={amount}
                      onChange={(e) => {
                        setAmount(Number(e.target.value));
                        setSelectedTierId("");
                      }}
                    />
                    {errors.amount && <span className="field-error">{errors.amount}</span>}
                  </div>
                  <div className="field-group">
                    <label htmlFor="donate-fund" className="field-label">Designate Purpose</label>
                    <EditorialSelect
                      id="donate-fund"
                      value={fundId}
                      onChange={setFundId}
                      options={FUND_OPTIONS.map((opt) => ({ value: opt.id, label: opt.label }))}
                      ariaLabel="Designate Purpose"
                    />
                  </div>
                </div>

                <hr className="divider" />
                <div style={{ fontWeight: 600, fontSize: 15 }}>2. Donor & 80G Receipt Details</div>

                <div className="grid-2" style={{ gap: 16 }}>
                  <div className="field-group">
                    <label htmlFor="donor-name" className="field-label">Full Name *</label>
                    <input id="donor-name" type="text" className="input" placeholder="e.g. Meena Sundaram" value={donorName} onChange={(e) => setDonorName(e.target.value)} />
                    {errors.donorName && <span className="field-error">{errors.donorName}</span>}
                  </div>
                  <div className="field-group">
                    <label htmlFor="donor-phone" className="field-label">WhatsApp / Phone *</label>
                    <input id="donor-phone" type="tel" className="input tabular" placeholder="+91 98200 12345" value={phone} onChange={(e) => setPhone(e.target.value)} />
                    {errors.phone && <span className="field-error">{errors.phone}</span>}
                  </div>
                </div>

                <div className="grid-2" style={{ gap: 16 }}>
                  <div className="field-group">
                    <label htmlFor="donor-email" className="field-label">Email Address *</label>
                    <input id="donor-email" type="email" className="input" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                    {errors.email && <span className="field-error">{errors.email}</span>}
                  </div>
                  <div className="field-group">
                    <label htmlFor="donor-pan" className="field-label">
                      {currency === "USD" ? "Country / City" : "PAN Number (for 80G / Form 10BE)"}
                    </label>
                    {currency === "USD" ? (
                      <input id="donor-pan" type="text" className="input" placeholder="e.g. Singapore" value={city} onChange={(e) => setCity(e.target.value)} />
                    ) : (
                      <input id="donor-pan" type="text" className="input" placeholder="ABCDE1234F (optional)" maxLength={10} style={{ textTransform: "uppercase" }} value={pan} onChange={(e) => setPan(e.target.value.toUpperCase())} />
                    )}
                    {errors.pan && <span className="field-error">{errors.pan}</span>}
                  </div>
                </div>

                <div className="flex-between mt-2" style={{ gap: 16 }}>
                  <span style={{ fontSize: 12.5, color: "var(--muted)" }}>
                    {user ? `Signed in as ${user.email} — receipt syncs to cloud.` : "Generates real downloadable A4 80G PDF immediately."}
                  </span>
                  <button type="submit" className="btn btn-primary">
                    Complete Pledge ({formatVal(amount || 0)})
                  </button>
                </div>
              </form>
            )}

            <aside className="stack-md">
              <div className="surface-ochre stack-sm">
                <div className="kicker">Impact Preview</div>
                <div className="font-display tabular" style={{ fontSize: 36, fontWeight: 700, lineHeight: 1.05 }}>
                  {formatVal(amount || 0)}{" "}
                  <span style={{ fontSize: 16, fontWeight: 400, color: "var(--muted)" }}>
                    / {frequency === "monthly" ? "month" : "once"}
                  </span>
                </div>
                <p style={{ fontSize: 13.5, color: "var(--ink-soft)" }}>
                  {currency === "INR"
                    ? `Approximately ${Math.floor(((amount || 0) * 0.34) / TRUST.costPerMealInr)} hot midday meals plus classroom supplies under our audited split.`
                    : `Approximately ${formatInr((amount || 0) * TRUST.usdToInr)} routed to our FCRA designated program pool.`}
                </p>
                <div className="flex-row" style={{ fontSize: 12.5, color: "var(--ink)", paddingTop: 10, borderTop: "1px solid rgba(143,96,18,0.2)" }}>
                  <ShieldCheck size={15} aria-hidden="true" style={{ color: "var(--forest-accent)" }} />
                  <span>Instant 80G PDF · WhatsApp & Email auto-receipt ready</span>
                </div>
              </div>

              <div className="surface stack-sm">
                <div style={{ fontWeight: 600, fontSize: 14 }}>
                  {user ? "Your Saved Receipts" : "Recent Receipts"}
                </div>
                {history.length === 0 ? (
                  <p style={{ fontSize: 13, color: "var(--muted)" }}>
                    Submit a pledge to generate your first downloadable 80G PDF receipt here.
                  </p>
                ) : (
                  <div className="stack-sm">
                    {history.slice(0, 4).map((rec) => (
                      <div key={rec.receiptNo} className="flex-between" style={{ paddingBottom: 10, borderBottom: "1px solid var(--rule)", gap: 8 }}>
                        <div>
                          <div className="tabular" style={{ fontSize: 13, fontWeight: 600 }}>{rec.receiptNo}</div>
                          <div style={{ fontSize: 12, color: "var(--muted)" }}>
                            {rec.donorName} · {rec.currency === "USD" ? formatUsd(rec.amount) : formatInr(rec.amount)}
                          </div>
                        </div>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => handleDownload(rec)}>
                          <Download size={13} aria-hidden="true" /> PDF
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </aside>
            </motion.div>
          ) : (
            <motion.div
              key="donate-direct"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.34, ease: EDITORIAL_EASE }}
              className="grid-2 mt-6"
              style={{ alignItems: "start" }}
            >
            <div
              className="surface stack-md interactive-pay-card"
              onClick={() => openReceiptModal("bank")}
            >
              <div className="flex-between" style={{ alignItems: "flex-start", gap: 12 }}>
                <div>
                  <div className="kicker">Domestic INR · NEFT / RTGS / IMPS</div>
                  <h2 className="h-card mt-2">Official Domestic Trust Account</h2>
                  <p style={{ fontSize: 13.5, color: "var(--muted)", marginTop: 4 }}>
                    {lang === "ta"
                      ? "நேரடி வங்கிப் பரிமாற்றத்திற்குப் பிறகு 80G ரசீது பெற இதைத் தட்டவும்."
                      : "Click anywhere on these bank details after transferring to record your payment and get an 80G receipt."}
                  </p>
                </div>
              </div>
              {[
                ["Account Name", TRUST.domesticBank.accountName],
                ["Bank & Branch", TRUST.domesticBank.bank],
                ["Account Number", TRUST.domesticBank.accountNumber],
                ["IFSC Code", TRUST.domesticBank.ifsc],
                ["UPI ID", TRUST.domesticBank.upiId],
              ].map(([label, value]) => (
                <div key={label} className="flex-between" style={{ paddingBottom: 12, borderBottom: "1px solid var(--rule)" }}>
                  <div>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>{label}</div>
                    <div className="tabular" style={{ fontWeight: 600, fontSize: 14.5 }}>{value}</div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      copyText(value, label);
                    }}
                  >
                    <Copy size={13} aria-hidden="true" /> Copy
                  </button>
                </div>
              ))}
              <div className="flex-between" style={{ gap: 12, paddingTop: 2 }}>
                <span style={{ fontSize: 12.5, color: "var(--muted)" }}>
                  {lang === "ta" ? "உடனடி A4 80G PDF ரசீது" : "Instant A4 80G PDF receipt"}
                </span>
                <button
                  type="button"
                  className="btn btn-dark btn-sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    openReceiptModal("bank");
                  }}
                >
                  <FileText size={14} aria-hidden="true" />
                  {lang === "ta" ? "பரிமாற்றம் முடிந்தது · ரசீது" : "I've Transferred · Get Receipt"}
                </button>
              </div>
              <div
                className="surface-mist stack-sm mt-2 interactive-pay-subcard"
                onClick={(e) => {
                  e.stopPropagation();
                  openReceiptModal("fcra");
                }}
              >
                <div className="kicker">International Wire · FCRA Designated</div>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{TRUST.fcraBank.bank}</div>
                <div className="tabular" style={{ fontSize: 13 }}>
                  A/C: {TRUST.fcraBank.accountNumber} · IFSC: {TRUST.fcraBank.ifsc} · SWIFT: {TRUST.fcraBank.swift}
                </div>
                <p style={{ fontSize: 12.5, color: "var(--muted)" }}>{TRUST.fcraBank.note}</p>
                <div className="flex-row" style={{ gap: 10 }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      copyText(TRUST.fcraBank.swift, "SWIFT Code");
                    }}
                  >
                    <Copy size={13} aria-hidden="true" /> Copy SWIFT Code
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      openReceiptModal("fcra");
                    }}
                  >
                    <FileText size={13} aria-hidden="true" />
                    {lang === "ta" ? "FCRA ரசீது" : "Get Wire Receipt"}
                  </button>
                </div>
              </div>
            </div>

            <div
              className="surface-ochre stack-md interactive-pay-card"
              style={{ alignItems: "center", textAlign: "center" }}
              onClick={() => openReceiptModal("upi")}
            >
              <div>
                <div className="kicker">Scan & Pay via Any UPI App</div>
                <h2 className="h-card mt-2">Dynamic UPI QR Code</h2>
              </div>
              <div className="flex-row" style={{ justifyContent: "center" }}>
                {INR_AMOUNTS.slice(0, 4).map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={`btn btn-sm ${amount === p ? "btn-dark" : "btn-outline"}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setAmount(p);
                    }}
                  >
                    {formatInr(p)}
                  </button>
                ))}
              </div>
              <UpiQrCode amountInr={currency === "USD" ? amount * TRUST.usdToInr : amount} size={212} />
              <div style={{ fontSize: 13, color: "var(--ink-soft)", maxWidth: "44ch" }}>
                {lang === "ta"
                  ? "UPI மூலம் செலுத்திய பின் கீழேயுள்ள பொத்தானைத் தட்டி 80G ரசீதைப் பதிவிறக்கவும்."
                  : "After paying via UPI, tap below to enter your UTR reference and download your 80G receipt."}
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={(e) => {
                  e.stopPropagation();
                  openReceiptModal("upi");
                }}
              >
                <FileText size={15} aria-hidden="true" />
                {lang === "ta" ? "UPI செலுத்தியாயிற்று · 80G ரசீது" : "I've Paid via UPI · Get 80G Receipt"}
              </button>
            </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      <DonationReceiptModal
        open={receiptModalOpen}
        initialMode={receiptModalMode}
        initialAmount={amount}
        initialCurrency={currency}
        initialFundId={fundId}
        fundOptions={FUND_OPTIONS}
        prefill={{ donorName, email, phone, pan, city }}
        onClose={() => setReceiptModalOpen(false)}
        onReceiptSaved={(updatedLocal, record, synced) => {
          setHistory(updatedLocal);
          setLatestReceipt(record);
          setSavedToCloud(synced);
        }}
      />
    </main>
  );
}
