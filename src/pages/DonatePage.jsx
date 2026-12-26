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
import { generateReceiptNumber } from "../lib/storage";
import { fetchDonationsCloud, saveDonationCloud } from "../lib/trustStore";
import { download80GReceiptPdf } from "../lib/receiptPdf";
import { isValidEmail, isValidPan, isValidPhoneDigits } from "../lib/validators";
import { useAuth } from "../lib/authContext";
import { ApiRequestError, apiJson } from "../lib/apiClient";
import { AnimatePresence, motion } from "framer-motion";
import { LanguageToggle, useLang } from "../lib/i18n";
import { UpiQrCode } from "../components/UpiQrCode";
import { useToast } from "../components/Shell";
import { BotanicalArc, EDITORIAL_EASE, RevealBlock } from "../components/MotionPrimitives";
import { EditorialSelect } from "../components/EditorialSelect";
import { DonationAuthGate } from "../components/DonationAuthGate";
import { DonationReceiptModal } from "../components/DonationReceiptModal";
import { DonorAccountBar } from "../components/DonorAccountBar";
import { DonorTransactionsPanel } from "../components/DonorTransactionsPanel";
import { SponsorshipCardFolder } from "../components/SponsorshipCardFolder";
import {
  SponsorshipBenefitsSection,
  SponsorshipHelpsChildBand,
} from "../components/ImpactShowcaseSections";
import { SponsorStewardshipStrip } from "../components/SponsorStewardshipStrip";

const FUND_OPTIONS = [
  {
    id: "general",
    label: "Where Needed Most (Audited Split)",
    labelTa: "மிகவும் தேவையான இடத்திற்கு (தணிக்கை செய்யப்பட்ட பகிர்வு)",
  },
  {
    id: "nutrition",
    label: "Midday Nutrition Kitchen (₹32 / meal)",
    labelTa: "மதிய உணவுச் சமையலறை (₹32 / உணவு)",
  },
  {
    id: "education",
    label: "Education & Classroom Kits (₹650 / kit)",
    labelTa: "கல்வி மற்றும் வகுப்பறைப் பொருட்கள் (₹650 / தொகுப்பு)",
  },
  {
    id: "community",
    label: "Mothers' Gardens & Community Welfare",
    labelTa: "தாய்மார் தோட்டங்கள் & சமூக நலன்",
  },
  {
    id: "health",
    label: "Eye Donation & Vision Care Camps",
    labelTa: "கண் தான முகாம் & பார்வை நலன்",
  },
  {
    id: "temple-restoration",
    label: "Restoring Dilapidated Temples",
    labelTa: "சிதிலமடைந்த கோவில்களை மீட்பது",
  },
  {
    id: "tree-planting",
    label: "Tree Planting & Green Drives",
    labelTa: "மரம் நடும் பணி & பசுமை வளர்ப்பு",
  },
];

const INR_AMOUNTS = [650, 1600, 1850, 3500, 22000];
const USD_AMOUNTS = [10, 20, 25, 100, 265];

export function DonatePage() {
  const [params] = useSearchParams();
  const {
    user,
    authReady,
    sessionEpoch,
    isVerified,
    donationsSyncVersion,
    openAuthModal,
  } = useAuth();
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
  const [openTierId, setOpenTierId] = useState(matchedTier?.id || "tier-child-month");
  const [detailsTierId, setDetailsTierId] = useState(null);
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
  const [submitting, setSubmitting] = useState(false);
  const [busyPdf, setBusyPdf] = useState(false);
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [receiptModalMode, setReceiptModalMode] = useState("upi");

  const canDonate = Boolean(authReady && user && isVerified);

  function openReceiptModal(mode = "upi") {
    if (!canDonate) {
      openAuthModal(!user ? undefined : { tab: "email" });
      showToast(
        isTa
          ? "நன்கொடை அளிக்க முதலில் சரிபார்க்கப்பட்ட கணக்கில் உள்நுழையவும்."
          : "Please sign in with a verified account to submit a donation."
      );
      return;
    }
    setReceiptModalMode(mode);
    setReceiptModalOpen(true);
  }

  useEffect(() => {
    if (!user) {
      // Flush all active session PII & history when signed out
      setHistory([]);
      setLatestReceipt(null);
      setSavedToCloud(false);
      setDonorName("");
      setEmail("");
      setPhone("");
      setPan("");
      setCity("");
      setErrors({});
      setReceiptModalOpen(false);
      setLoadingHistory(false);
      return;
    }

    setDonorName(user.displayName || "");
    setEmail(user.email || "");
    setPhone(user.phoneNumber || "");
    if (!isVerified) {
      setHistory([]);
      setLoadingHistory(false);
      return;
    }

    let active = true;
    setLoadingHistory(true);
    setHistory([]);
    apiJson("/api/v1/donations/mine?limit=25")
      .then((res) => {
        if (!active) return;
        const rows = Array.isArray(res?.data) ? res.data : [];
        setHistory(
          rows.map((d) => ({
            ...d,
            dateFormatted: new Date(d.createdAt || Date.now()).toLocaleDateString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            }),
          }))
        );
      })
      .catch((error) => {
        if (error instanceof ApiRequestError && error.status < 500) {
          throw error;
        }
        return fetchDonationsCloud(user.uid, false).then((cloud) => {
          if (!active || !Array.isArray(cloud)) return;
          setHistory(
            cloud.map((d) => ({
              ...d,
              dateFormatted: new Date(d.createdAt || Date.now()).toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              }),
            }))
          );
        });
      })
      .catch((error) => {
        console.warn("Unable to load donor history:", error?.message || error);
        if (active) setHistory([]);
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, isVerified, donationsSyncVersion, sessionEpoch]);

  const isTa = lang === "ta";

  const localizedFundOptions = useMemo(
    () =>
      FUND_OPTIONS.map((opt) => ({
        id: opt.id,
        label: isTa ? opt.labelTa : opt.label,
      })),
    [isTa]
  );

  const fundLabel = useMemo(
    () => localizedFundOptions.find((f) => f.id === fundId)?.label || localizedFundOptions[0].label,
    [fundId, localizedFundOptions]
  );
  const formatVal = (n) => (currency === "USD" ? formatUsd(n) : formatInr(n));

  function applyTier(tier, { toggleLift = false } = {}) {
    if (toggleLift && selectedTierId === tier.id) {
      setOpenTierId((prev) => {
        const next = prev === tier.id ? null : tier.id;
        if (!next && detailsTierId === tier.id) setDetailsTierId(null);
        return next;
      });
      return;
    }
    setSelectedTierId(tier.id);
    setOpenTierId(tier.id);
    setDetailsTierId((prev) => (prev && prev !== tier.id ? null : prev));
    setAmount(currency === "USD" ? tier.amountUsd : tier.amountInr);
    setFrequency(tier.frequency);
    setFundId(tier.fundId);
    setLatestReceipt(null);
    showToast(
      isTa
        ? `${tier.titleTa} தேர்ந்தெடுக்கப்பட்டது`
        : `${tier.titleEn} selected`
    );
  }

  function proceedWithTier(tier) {
    if (selectedTierId !== tier.id) applyTier(tier);
    else setOpenTierId(tier.id);
    const el = document.getElementById("donate-mode-tabs");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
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
      showToast(
        isTa
          ? `${label} நகலெடுக்கப்பட்டது`
          : `${label} copied to clipboard`
      );
    } catch {
      showToast(
        isTa
          ? `தேர்ந்தெடுத்து நகலெடுக்கவும்: ${text}`
          : `Select and copy: ${text}`
      );
    }
  }

  function validate() {
    const next = {};
    const min = currency === "USD" ? 10 : 100;
    if (!amount || amount < min) {
      next.amount = isTa
        ? `குறைந்தபட்ச நன்கொடை ${formatVal(min)}.`
        : `Minimum contribution is ${formatVal(min)}.`;
    }
    if (donorName.trim().length < 2) {
      next.donorName = isTa
        ? "நன்கொடையாளரின் முழுப் பெயரை உள்ளிடவும்."
        : "Please enter the donor's full name.";
    }
    if (!isValidEmail(email)) {
      next.email = isTa
        ? "ரசீது அனுப்ப சரியான மின்னஞ்சல் முகவரியை உள்ளிடவும்."
        : "Enter a valid email for receipt delivery.";
    }
    if (!isValidPhoneDigits(phone)) {
      next.phone = isTa
        ? "சரியான தொலைபேசி / WhatsApp எண்ணை உள்ளிடவும்."
        : "Enter a valid phone / WhatsApp number.";
    }
    if (currency === "INR" && pan.trim() && !isValidPan(pan)) {
      next.pan = isTa
        ? "PAN வடிவம் ABCDE1234F போல இருக்க வேண்டும்."
        : "PAN format should look like ABCDE1234F.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!canDonate) {
      openAuthModal(!user ? undefined : { tab: "email" });
      return;
    }
    if (!validate() || submitting) return;

    setSubmitting(true);
    setErrors((prev) => ({ ...prev, form: undefined }));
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

    try {
      const saved = await saveDonationCloud(record, user.uid);
      const authoritativeRecord = {
        ...record,
        ...(saved?.id ? { id: saved.id } : {}),
        ...(saved?.receiptNo ? { receiptNo: saved.receiptNo } : {}),
        verificationStatus: saved?.verificationStatus || "Pending UTR",
      };
      setHistory((prev) => [authoritativeRecord, ...prev]);
      setSavedToCloud(true);
      setLatestReceipt(authoritativeRecord);
      showToast(
        isTa
          ? `ரசீது ${authoritativeRecord.receiptNo} தயாராக உள்ளது — PDF பதிவிறக்கலாம்`
          : `Receipt ${authoritativeRecord.receiptNo} ready — PDF download available`
      );
    } catch (error) {
      setSavedToCloud(false);
      const message =
        error instanceof Error && error.message
          ? error.message
          : isTa
            ? "நன்கொடையைப் பதிவு செய்ய முடியவில்லை. மீண்டும் முயற்சிக்கவும்."
            : "Unable to record donation right now. Please try again.";
      setErrors((prev) => ({ ...prev, form: message }));
      showToast(message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDownload(rec) {
    try {
      setBusyPdf(true);
      await download80GReceiptPdf(rec);
      showToast(
        isTa
          ? `${rec.receiptNo} 80G PDF பதிவிறக்கப்பட்டது`
          : `Downloaded 80G PDF for ${rec.receiptNo}`
      );
    } catch (err) {
      console.error("80G PDF generation failed:", err);
      showToast(
        isTa
          ? "இந்த உலாவியில் PDF உருவாக்க முடியவில்லை."
          : "Unable to generate PDF in this browser context."
      );
    } finally {
      setBusyPdf(false);
    }
  }

  const presets = currency === "USD" ? USD_AMOUNTS : INR_AMOUNTS;

  return (
    <main id="main" className="page-shell page-shell--flush-bottom" tabIndex={-1}>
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

          <div className="tier-grid giving-folder-grid">
            {SPONSORSHIP_TIERS.map((tier, idx) => {
              const active = selectedTierId === tier.id;
              const isOpen = openTierId === tier.id;
              const showDetails = detailsTierId === tier.id;
              const price = currency === "USD" ? tier.amountUsd : tier.amountInr;
              return (
                <SponsorshipCardFolder
                  key={tier.id}
                  tier={tier}
                  index={idx}
                  selected={active}
                  open={isOpen}
                  detailsVisible={showDetails}
                  priceLabel={formatVal(price)}
                  frequencyLabel={
                    tier.frequency === "monthly"
                      ? isTa ? "மாதம்" : "month"
                      : isTa ? "ஒரு முறை" : "once"
                  }
                  lang={lang}
                  onPress={() => applyTier(tier, { toggleLift: true })}
                  onToggleDetails={() => {
                    if (selectedTierId !== tier.id) applyTier(tier);
                    setOpenTierId(tier.id);
                    setDetailsTierId((prev) => (prev === tier.id ? null : tier.id));
                  }}
                  onProceed={() => proceedWithTier(tier)}
                />
              );
            })}
          </div>

          <SponsorshipBenefitsSection />
        </div>

        {/* Mode Tabs */}
        <div id="donate-mode-tabs" className="flex-between mt-6" style={{ gap: 16, scrollMarginTop: 92 }}>
          <div className="segmented" role="tablist" aria-label="Payment method tabs">
            <button type="button" role="tab" aria-selected={tab === "online"} className={`seg-btn${tab === "online" ? " active" : ""}`} onClick={() => setTab("online")}>
              {t.donate.onlineTab}
            </button>
            <button type="button" role="tab" aria-selected={tab === "direct"} className={`seg-btn${tab === "direct" ? " active" : ""}`} onClick={() => setTab("direct")}>
              {t.donate.directTab}
            </button>
          </div>

          <DonorAccountBar />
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
                    {savedToCloud
                      ? t.donate.savedCloud
                      : isTa
                        ? "நன்கொடை பதிவு செய்யப்பட்டது"
                        : "Contribution Recorded"}
                  </div>
                  <h2 className="h-section mt-2">
                    {isTa ? `நன்றி, ${latestReceipt.donorName}.` : `Thank you, ${latestReceipt.donorName}.`}
                  </h2>
                  <p className="prose-body mt-2">
                    {isTa ? (
                      <>
                        உங்கள் பிரிவு 80G வரி விலக்கு ரசீது PDF (<strong>{latestReceipt.receiptNo}</strong>)
                        உடனே பதிவிறக்கத் தயாராக உள்ளது. WhatsApp மற்றும் மின்னஞ்சல் உறுதிப்படுத்தல் விவரங்கள் கீழே உள்ளன.
                      </>
                    ) : (
                      <>
                        Your Section 80G tax-exemption receipt PDF (<strong>{latestReceipt.receiptNo}</strong>) is ready
                        to download immediately. Confirmation details for WhatsApp and Email are summarized below.
                      </>
                    )}
                  </p>
                </div>

                <div className="flex-row donate-action-row">
                  <button type="button" className="btn btn-primary" disabled={busyPdf} onClick={() => handleDownload(latestReceipt)}>
                    <Download size={16} aria-hidden="true" />
                    {busyPdf
                      ? isTa ? "PDF தயாராகிறது…" : "Preparing PDF…"
                      : isTa ? "80G ரசீது PDF பதிவிறக்கு" : "Download 80G Receipt PDF"}
                  </button>
                  <button type="button" className="btn btn-outline" onClick={() => setLatestReceipt(null)}>
                    {isTa ? "மற்றொரு நன்கொடை வழங்குக" : "Make another contribution"}
                  </button>
                </div>

                <div className="grid-2" style={{ gap: 16 }}>
                  <div className="surface-soft stack-sm">
                    <div className="flex-row" style={{ fontWeight: 600, fontSize: 13.5 }}>
                      <MessageCircle size={15} aria-hidden="true" style={{ color: "var(--forest-accent)" }} />
                      {isTa ? "WhatsApp ரசீது சுருக்கம்" : "WhatsApp Receipt Summary"}
                    </div>
                    <p style={{ fontSize: 13, lineHeight: 1.55, color: "var(--ink-soft)" }}>
                      {isTa ? (
                        <>
                          <strong>{latestReceipt.phone}</strong> எண்ணிற்கு: “வணக்கம் {latestReceipt.donorName},
                          {TRUST.name} அறக்கட்டளைக்கு {latestReceipt.currency === "USD" ? formatUsd(latestReceipt.amount) : formatInr(latestReceipt.amount)} வழங்கியமைக்கு நன்றி.
                          ரசீது <strong>{latestReceipt.receiptNo}</strong> (PDF) தயாராக உள்ளது.”
                        </>
                      ) : (
                        <>
                          To <strong>{latestReceipt.phone}</strong>: “Namaste / வணக்கம் {latestReceipt.donorName},
                          thank you for contributing {latestReceipt.currency === "USD" ? formatUsd(latestReceipt.amount) : formatInr(latestReceipt.amount)} to {TRUST.name}.
                          Receipt <strong>{latestReceipt.receiptNo}</strong> (PDF attached) is now ready.”
                        </>
                      )}
                    </p>
                  </div>

                  <div className="surface-mist stack-sm">
                    <div className="flex-row" style={{ fontWeight: 600, fontSize: 13.5 }}>
                      <Mail size={15} aria-hidden="true" />
                      {isTa ? "மின்னஞ்சல் ரசீது சுருக்கம்" : "Email Receipt Summary"}
                    </div>
                    <p style={{ fontSize: 13, lineHeight: 1.55, color: "var(--ink-soft)" }}>
                      {isTa ? (
                        <>
                          <strong>{latestReceipt.email}</strong> முகவரிக்கு: தலைப்பு “உங்கள் 80G ரசீது {latestReceipt.receiptNo} — {TRUST.name}”.
                          கையொப்பமிட்ட PDF, தணிக்கை செய்யப்பட்ட FY 2025–26 பகிர்வு மற்றும் Form 10BE குறிப்பு அடங்கும்.
                        </>
                      ) : (
                        <>
                          To <strong>{latestReceipt.email}</strong>: Subject “Your 80G Receipt {latestReceipt.receiptNo} — {TRUST.name}”.
                          Includes signed PDF, audited FY 2025–26 allocation table, and Form 10BE note.
                        </>
                      )}
                    </p>
                  </div>
                </div>
              </div>
            ) : !canDonate ? (
              <div className="surface stack-md">
                <div className="kicker">
                  {isTa ? "படி 1 · சரிபார்க்கப்பட்ட நன்கொடையாளர் கணக்கு" : "Step 1 · Verified Donor Identity"}
                </div>
                <DonationAuthGate />
              </div>
            ) : (
              <form className="surface stack-md" onSubmit={handleSubmit} noValidate>
                <div className="flex-between">
                  <span style={{ fontWeight: 600, fontSize: 15 }}>
                    {isTa ? "1. நன்கொடையை உறுதிசெய்யுங்கள்" : "1. Confirm Contribution"}
                  </span>
                  <div className="segmented" role="group" aria-label={isTa ? "கால அளவு" : "Frequency"}>
                    <button type="button" className={`seg-btn${frequency === "once" ? " active" : ""}`} onClick={() => setFrequency("once")}>
                      {isTa ? "ஒரு முறை" : "One-Time"}
                    </button>
                    <button type="button" className={`seg-btn${frequency === "monthly" ? " active" : ""}`} onClick={() => setFrequency("monthly")}>
                      {isTa ? "மாதாந்திரம்" : "Monthly"}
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
                    <label htmlFor="donate-amount" className="field-label">
                      {isTa ? `தனிப்பயன் தொகை (${currency})` : `Custom Amount (${currency})`}{" "}
                      <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="donate-amount"
                      type="number"
                      required
                      aria-required="true"
                      aria-invalid={!!errors.amount}
                      aria-describedby={errors.amount ? "donate-amount-error" : undefined}
                      min={currency === "USD" ? 10 : 100}
                      className="input tabular"
                      value={amount}
                      onChange={(e) => {
                        setAmount(Number(e.target.value));
                        setSelectedTierId("");
                      }}
                    />
                    {errors.amount && (
                      <span id="donate-amount-error" className="field-error" role="alert">
                        {errors.amount}
                      </span>
                    )}
                  </div>
                  <div className="field-group">
                    <label htmlFor="donate-fund" className="field-label">
                      {isTa ? "நன்கொடை நோக்கம்" : "Designate Purpose"}
                    </label>
                    <EditorialSelect
                      id="donate-fund"
                      value={fundId}
                      onChange={setFundId}
                      options={localizedFundOptions.map((opt) => ({ value: opt.id, label: opt.label }))}
                      ariaLabel={isTa ? "நன்கொடை நோக்கம்" : "Designate Purpose"}
                    />
                  </div>
                </div>

                <hr className="divider" />
                <div style={{ fontWeight: 600, fontSize: 15 }}>
                  {isTa ? "2. நன்கொடையாளர் & 80G ரசீது விவரங்கள்" : "2. Donor & 80G Receipt Details"}
                </div>

                <div className="grid-2" style={{ gap: 16 }}>
                  <div className="field-group">
                    <label htmlFor="donor-name" className="field-label">
                      {isTa ? "முழுப் பெயர்" : "Full Name"} <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="donor-name"
                      type="text"
                      required
                      aria-required="true"
                      aria-invalid={!!errors.donorName}
                      aria-describedby={errors.donorName ? "donor-name-error" : undefined}
                      className="input"
                      autoComplete="name"
                      placeholder={isTa ? "எ.கா. மீனா சுந்தரம்" : "e.g. Meena Sundaram"}
                      value={donorName}
                      onChange={(e) => setDonorName(e.target.value)}
                    />
                    {errors.donorName && (
                      <span id="donor-name-error" className="field-error" role="alert">
                        {errors.donorName}
                      </span>
                    )}
                  </div>
                  <div className="field-group">
                    <label htmlFor="donor-phone" className="field-label">
                      {isTa ? "WhatsApp / தொலைபேசி" : "WhatsApp / Phone"} <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="donor-phone"
                      type="tel"
                      required
                      aria-required="true"
                      aria-invalid={!!errors.phone}
                      aria-describedby={errors.phone ? "donor-phone-error" : undefined}
                      className="input tabular"
                      autoComplete="tel"
                      placeholder="+91 98400 12345"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                    {errors.phone && (
                      <span id="donor-phone-error" className="field-error" role="alert">
                        {errors.phone}
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid-2" style={{ gap: 16 }}>
                  <div className="field-group">
                    <label htmlFor="donor-email" className="field-label">
                      {isTa ? "மின்னஞ்சல் முகவரி" : "Email Address"} <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="donor-email"
                      type="email"
                      required
                      aria-required="true"
                      aria-invalid={!!errors.email}
                      aria-describedby={errors.email ? "donor-email-error" : undefined}
                      className="input"
                      autoComplete="email"
                      placeholder="name@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                    {errors.email && (
                      <span id="donor-email-error" className="field-error" role="alert">
                        {errors.email}
                      </span>
                    )}
                  </div>
                  <div className="field-group">
                    <label htmlFor="donor-pan" className="field-label">
                      {currency === "USD"
                        ? isTa ? "நாடு / நகரம்" : "Country / City"
                        : isTa ? "PAN எண் (80G / Form 10BE)" : "PAN Number (for 80G / Form 10BE)"}
                    </label>
                    {currency === "USD" ? (
                      <input
                        id="donor-pan"
                        type="text"
                        className="input"
                        placeholder={isTa ? "எ.கா. சிங்கப்பூர்" : "e.g. Singapore"}
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                      />
                    ) : (
                      <input
                        id="donor-pan"
                        type="text"
                        className="input"
                        placeholder={isTa ? "ABCDE1234F (விருப்பத்திற்குரியது)" : "ABCDE1234F (optional)"}
                        maxLength={10}
                        aria-invalid={!!errors.pan}
                        aria-describedby={errors.pan ? "donor-pan-error" : undefined}
                        style={{ textTransform: "uppercase" }}
                        value={pan}
                        onChange={(e) => setPan(e.target.value.toUpperCase())}
                      />
                    )}
                    {errors.pan && (
                      <span id="donor-pan-error" className="field-error" role="alert">
                        {errors.pan}
                      </span>
                    )}
                  </div>
                </div>

                {errors.form && (
                  <div className="field-error" role="alert">
                    {errors.form}
                  </div>
                )}

                <div className="flex-between mt-2 donate-submit-row" style={{ gap: 16 }}>
                  <span style={{ fontSize: 12.5, color: "var(--muted)" }}>
                    {isTa
                      ? `${user?.email || user?.phoneNumber} கணக்கில் உள்நுழைந்துள்ளீர்கள் — ரசீது கிளவுடில் சேமிக்கப்படும்.`
                      : `Signed in as ${user?.email || user?.phoneNumber} — receipt syncs to cloud.`}
                  </span>
                  <button type="submit" className="btn btn-primary" disabled={submitting}>
                    {submitting
                      ? isTa ? "பதிவு செய்கிறது…" : "Recording…"
                      : isTa
                        ? `நன்கொடையை உறுதிசெய் (${formatVal(amount || 0)})`
                        : `Complete Pledge (${formatVal(amount || 0)})`}
                  </button>
                </div>
              </form>
            )}

            <aside className="stack-md">
              <div className="surface-ochre stack-sm">
                <div className="kicker">{isTa ? "தாக்க முன்னோட்டம்" : "Impact Preview"}</div>
                <div className="font-display tabular" style={{ fontSize: 36, fontWeight: 700, lineHeight: 1.05 }}>
                  {formatVal(amount || 0)}{" "}
                  <span style={{ fontSize: 16, fontWeight: 400, color: "var(--muted)" }}>
                    / {frequency === "monthly" ? (isTa ? "மாதம்" : "month") : (isTa ? "ஒரு முறை" : "once")}
                  </span>
                </div>
                <p style={{ fontSize: 13.5, color: "var(--ink-soft)" }}>
                  {currency === "INR"
                    ? isTa
                      ? `தணிக்கை செய்யப்பட்ட பகிர்வின்படி சுமார் ${Math.floor(((amount || 0) * 0.34) / TRUST.costPerMealInr)} சூடான மதிய உணவுகள் மற்றும் வகுப்பறைப் பொருட்கள் வழங்கப்படும்.`
                      : `Approximately ${Math.floor(((amount || 0) * 0.34) / TRUST.costPerMealInr)} hot midday meals plus classroom supplies under our audited split.`
                    : isTa
                      ? `சுமார் ${formatInr((amount || 0) * TRUST.usdToInr)} எமது FCRA திட்ட நிதிக்குச் சேர்க்கப்படும்.`
                      : `Approximately ${formatInr((amount || 0) * TRUST.usdToInr)} routed to our FCRA designated program pool.`}
                </p>
                <div className="flex-row" style={{ fontSize: 12.5, color: "var(--ink)", paddingTop: 10, borderTop: "1px solid rgba(143,96,18,0.2)" }}>
                  <ShieldCheck size={15} aria-hidden="true" style={{ color: "var(--forest-accent)" }} />
                  <span>
                    {isTa
                      ? "உடனடி 80G PDF · WhatsApp & மின்னஞ்சல் ரசீது தயார்"
                      : "Instant 80G PDF · WhatsApp & Email auto-receipt ready"}
                  </span>
                </div>
              </div>

              <div className="surface stack-sm">
                <div style={{ fontWeight: 600, fontSize: 14 }}>
                  {user && isVerified
                    ? isTa
                      ? `கணக்குப் பரிவர்த்தனைகள் (${history.length})`
                      : `Account Transactions (${history.length})`
                    : isTa
                      ? "80G ரசீது பதிவு"
                      : "80G Receipt Ledger"}
                </div>
                <p style={{ fontSize: 13, color: "var(--muted)" }}>
                  {user && isVerified
                    ? isTa
                      ? "உங்கள் அனைத்து ரசீதுகள், UTR குறிப்புகள் மற்றும் சரிபார்ப்பு நிலை கீழே பட்டியலிடப்பட்டுள்ளன."
                      : "All saved receipts, UTR references, and verification statuses are listed in the table below."
                    : isTa
                      ? "உங்கள் முந்தைய பரிவர்த்தனைகளைப் பார்க்க உள்நுழையவும் அல்லது கீழே உள்ள அட்டவணையைப் பார்க்கவும்."
                      : "Sign in or scroll to the Receipts & Transaction History section below to view saved donations."}
                </p>
                <a href="#donor-transactions-heading" className="btn btn-outline btn-sm">
                  {isTa ? "பரிவர்த்தனை அட்டவணைக்குச் செல்ல" : "Jump to Transaction History"}
                </a>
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
            <div className="surface stack-md">
              <div className="flex-between" style={{ alignItems: "flex-start", gap: 12 }}>
                <div>
                  <div className="kicker">
                    {isTa ? "உள்நாட்டு INR · NEFT / RTGS / IMPS" : "Domestic INR · NEFT / RTGS / IMPS"}
                  </div>
                  <h2 className="h-card mt-2">
                    {isTa ? "அதிகாரப்பூர்வ அறக்கட்டளை வங்கிக் கணக்கு" : "Official Domestic Trust Account"}
                  </h2>
                  <p style={{ fontSize: 13.5, color: "var(--muted)", marginTop: 4 }}>
                    {isTa
                      ? "நேரடி வங்கிப் பரிமாற்றத்திற்குப் பிறகு கீழேயுள்ள பொத்தானை அழுத்தி UTR விவரத்தைச் சமர்ப்பித்து 80G ரசீதைப் பெறவும்."
                      : "Transfer to the trust account below, then click the button to submit your mandatory UTR reference and generate your 80G receipt."}
                  </p>
                </div>
              </div>
              {[
                [isTa ? "கணக்குப் பெயர்" : "Account Name", TRUST.domesticBank.accountName],
                [isTa ? "வங்கி மற்றும் கிளை" : "Bank & Branch", TRUST.domesticBank.bank],
                [isTa ? "கணக்கு எண்" : "Account Number", TRUST.domesticBank.accountNumber],
                [isTa ? "IFSC குறியீடு" : "IFSC Code", TRUST.domesticBank.ifsc],
                [isTa ? "UPI முகவரி" : "UPI ID", TRUST.domesticBank.upiId],
              ].map(([label, value]) => (
                <div key={label} className="flex-between" style={{ paddingBottom: 12, borderBottom: "1px solid var(--rule)" }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>{label}</div>
                    <div className="tabular" style={{ fontWeight: 600, fontSize: 14.5, wordBreak: "break-word" }}>{value}</div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => copyText(value, label)}
                  >
                    <Copy size={13} aria-hidden="true" /> {isTa ? "நகலெடு" : "Copy"}
                  </button>
                </div>
              ))}
              {canDonate ? (
                <div className="flex-between" style={{ gap: 12, paddingTop: 2 }}>
                  <span style={{ fontSize: 12.5, color: "var(--muted)" }}>
                    {lang === "ta" ? "UTR உடன் உடனடி A4 80G PDF ரசீது" : "Instant A4 80G PDF receipt (UTR required)"}
                  </span>
                  <button
                    type="button"
                    className="btn btn-dark btn-sm"
                    onClick={() => openReceiptModal("bank")}
                  >
                    <FileText size={14} aria-hidden="true" />
                    {lang === "ta" ? "பரிமாற்றம் முடிந்தது · ரசீது" : "I've Transferred · Get Receipt"}
                  </button>
                </div>
              ) : (
                <DonationAuthGate compact />
              )}
              <div className="surface-mist stack-sm mt-2">
                <div className="kicker">
                  {isTa ? "சர்வதேசப் பரிமாற்றம் · FCRA கணக்கு" : "International Wire · FCRA Designated"}
                </div>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{TRUST.fcraBank.bank}</div>
                <div className="tabular" style={{ fontSize: 13, wordBreak: "break-word" }}>
                  A/C: {TRUST.fcraBank.accountNumber} · IFSC: {TRUST.fcraBank.ifsc} · SWIFT: {TRUST.fcraBank.swift}
                </div>
                <p style={{ fontSize: 12.5, color: "var(--muted)" }}>{TRUST.fcraBank.note}</p>
                <div className="flex-row" style={{ gap: 10 }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => copyText(TRUST.fcraBank.swift, isTa ? "SWIFT குறியீடு" : "SWIFT Code")}
                  >
                    <Copy size={13} aria-hidden="true" /> {isTa ? "SWIFT குறியீட்டை நகலெடு" : "Copy SWIFT Code"}
                  </button>
                  {canDonate && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => openReceiptModal("fcra")}
                    >
                      <FileText size={13} aria-hidden="true" />
                      {isTa ? "FCRA ரசீது" : "Get Wire Receipt"}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div
              className="surface-ochre stack-md"
              style={{ alignItems: "center", textAlign: "center" }}
            >
              <div>
                <div className="kicker">
                  {isTa ? "எந்த UPI செயலியிலும் ஸ்கேன் செய்து செலுத்தலாம்" : "Scan & Pay via Any UPI App"}
                </div>
                <h2 className="h-card mt-2">
                  {isTa ? "டைனமிக் UPI QR குறியீடு" : "Dynamic UPI QR Code"}
                </h2>
              </div>
              <div className="flex-row" style={{ justifyContent: "center" }}>
                {INR_AMOUNTS.slice(0, 4).map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={`btn btn-sm ${amount === p ? "btn-dark" : "btn-outline"}`}
                    onClick={() => setAmount(p)}
                  >
                    {formatInr(p)}
                  </button>
                ))}
              </div>
              <UpiQrCode amountInr={currency === "USD" ? amount * TRUST.usdToInr : amount} size={212} />
              <div style={{ fontSize: 13, color: "var(--ink-soft)", maxWidth: "44ch" }}>
                {isTa
                  ? "UPI மூலம் செலுத்திய பின் கீழேயுள்ள பொத்தானைத் தட்டி கட்டாய UTR எண்ணை உள்ளிட்டு 80G ரசீதைப் பதிவிறக்கவும்."
                  : "After paying via UPI, click below to enter your mandatory UTR reference and download your 80G receipt."}
              </div>
              {canDonate ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => openReceiptModal("upi")}
                >
                  <FileText size={15} aria-hidden="true" />
                  {isTa ? "UPI செலுத்தியாயிற்று · 80G ரசீது" : "I've Paid via UPI · Get 80G Receipt"}
                </button>
              ) : (
                <DonationAuthGate compact />
              )}
            </div>
            </motion.div>
          )}
        </AnimatePresence>

        <DonorTransactionsPanel
          history={history}
          loadingHistory={loadingHistory}
          onDownloadPdf={handleDownload}
          busyPdf={busyPdf}
        />
      </section>

      <SponsorStewardshipStrip />

      <SponsorshipHelpsChildBand />

      <DonationReceiptModal
        open={receiptModalOpen}
        initialMode={receiptModalMode}
        initialAmount={amount}
        initialCurrency={currency}
        initialFundId={fundId}
        fundOptions={localizedFundOptions}
        prefill={{ donorName, email, phone, pan, city }}
        onClose={() => setReceiptModalOpen(false)}
        onReceiptSaved={(_unusedLocal, record, synced) => {
          if (user && isVerified) {
            setHistory((prev) => [
              record,
              ...prev.filter((r) => r.receiptNo !== record.receiptNo),
            ]);
          }
          setLatestReceipt(record);
          setSavedToCloud(synced);
        }}
      />
    </main>
  );
}
