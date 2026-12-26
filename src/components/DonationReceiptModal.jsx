import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Globe,
  Landmark,
  MessageCircle,
  QrCode,
  ShieldCheck,
  X,
} from "lucide-react";
import { ALLOCATION_BUCKETS, TRUST, formatInr, formatUsd } from "../data/trustData";
import {
  extractLocalPhoneAndCountry,
  findCountryByCode,
  formatE164Phone,
  INDIA_COUNTRY,
} from "../data/countryDialCodes.ts";
import { generateReceiptNumber } from "../lib/storage";
import { saveDonationCloud } from "../lib/trustStore";
import { download80GReceiptPdf } from "../lib/receiptPdf";
import { useAuth } from "../lib/authContext";
import { useLang } from "../lib/i18n";
import {
  isSyntheticPaymentRef,
  isValidCountryPhone,
  isValidEmail,
  isValidPan,
  UTR_FORMAT_REGEX,
} from "../lib/validators";
import { UpiQrCode } from "./UpiQrCode";
import { DonationAuthGate } from "./DonationAuthGate";
import { DonorPhoneField } from "./DonorPhoneField";
import { EditorialSelect } from "./EditorialSelect";
import { EDITORIAL_EASE } from "./MotionPrimitives";
import { useToast } from "./Shell";
import { triggerHaptic } from "../lib/touchEffects";

const INR_QUICK = [650, 1600, 1850, 3500];
const USD_QUICK = [10, 25, 50, 100];

const MODE_META = {
  upi: {
    id: "upi",
    labelEn: "UPI QR / App",
    labelTa: "UPI QR",
    modeLabel: "Direct UPI Transfer (QR / VPA)",
    refLabelEn: "UPI UTR / Reference No.",
    refLabelTa: "UPI UTR / குறிப்பு எண்",
    refPlaceholder: "e.g. 435812349876",
    currency: "INR",
    Icon: QrCode,
  },
  bank: {
    id: "bank",
    labelEn: "Bank Transfer",
    labelTa: "வங்கிப் பரிமாற்றம்",
    modeLabel: "Direct Bank Transfer (NEFT / RTGS / IMPS)",
    refLabelEn: "NEFT / IMPS / UTR Reference",
    refLabelTa: "NEFT / IMPS குறிப்பு எண்",
    refPlaceholder: "e.g. IDIBN26356412345",
    currency: "INR",
    Icon: Landmark,
  },
  fcra: {
    id: "fcra",
    labelEn: "FCRA Wire",
    labelTa: "FCRA வெளிநாடு",
    modeLabel: "FCRA International Wire (SWIFT)",
    refLabelEn: "SWIFT / Wire Reference",
    refLabelTa: "SWIFT குறிப்பு எண்",
    refPlaceholder: "e.g. SBININBB2612098",
    currency: "USD",
    Icon: Globe,
  },
};

export function DonationReceiptModal({
  open,
  initialMode = "upi",
  initialAmount,
  initialCurrency = "INR",
  initialFundId = "general",
  fundOptions = [],
  prefill = {},
  onClose,
  onReceiptSaved,
}) {
  const { user, authReady, sessionEpoch, isVerified, openAuthModal } = useAuth();
  const canSubmit = Boolean(authReady && user && isVerified);
  const { lang } = useLang();
  const showToast = useToast();
  const isTa = lang === "ta";

  const dialogRef = useRef(null);
  const closeBtnRef = useRef(null);
  const sheetDragRef = useRef({ active: false, startY: 0, startTime: 0, dy: 0 });
  const [sheetDragY, setSheetDragY] = useState(0);
  const [sheetDragging, setSheetDragging] = useState(false);

  const [mode, setMode] = useState(initialMode);
  const [amount, setAmount] = useState(initialAmount || 1850);
  const [fundId, setFundId] = useState(initialFundId || "general");
  const [utrRef, setUtrRef] = useState("");
  const [donorName, setDonorName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneCountry, setPhoneCountry] = useState("IN");
  const [phone, setPhone] = useState("");
  const [pan, setPan] = useState("");
  const [city, setCity] = useState("");
  const [errors, setErrors] = useState({});
  const [receipt, setReceipt] = useState(null);
  const [savedToCloud, setSavedToCloud] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [busyPdf, setBusyPdf] = useState(false);
  const [copiedKey, setCopiedKey] = useState("");
  const [reducedMotion, setReducedMotion] = useState(false);

  const modeMeta = MODE_META[mode] || MODE_META.upi;
  const currency = modeMeta.currency;
  const formatVal = (val) => (currency === "USD" ? formatUsd(val) : formatInr(val));

  const fundLabel = useMemo(
    () => fundOptions.find((f) => f.id === fundId)?.label || fundOptions[0]?.label || "Where Needed Most",
    [fundId, fundOptions]
  );

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const handler = (e) => setReducedMotion(e.matches);
    mq.addEventListener?.("change", handler);
    return () => mq.removeEventListener?.("change", handler);
  }, []);

  // Flush modal fields immediately on sign-out or account switch
  useEffect(() => {
    if (sessionEpoch === 0) return;
    setReceipt(null);
    setSavedToCloud(false);
    setErrors({});
    setUtrRef("");
    setDonorName("");
    setEmail("");
    setPhoneCountry("IN");
    setPhone("");
    setPan("");
    setCity("");
  }, [sessionEpoch]);

  // Sync defaults each time modal opens
  useEffect(() => {
    if (!open) return;
    const targetMode = MODE_META[initialMode] ? initialMode : "upi";
    setMode(targetMode);
    setReceipt(null);
    setSavedToCloud(false);
    setErrors({});
    setUtrRef("");
    setFundId(initialFundId || "general");

    const targetCurrency = MODE_META[targetMode].currency;
    if (targetCurrency === "USD") {
      const converted =
        initialCurrency === "USD"
          ? Number(initialAmount) || 25
          : Math.max(10, Math.round((Number(initialAmount) || 1850) / TRUST.usdToInr));
      setAmount(converted);
    } else {
      const inr =
        initialCurrency === "INR"
          ? Number(initialAmount) || 1850
          : Math.max(100, Math.round((Number(initialAmount) || 25) * TRUST.usdToInr));
      setAmount(inr);
    }

    setDonorName(prefill.donorName || user?.displayName || "");
    setEmail(prefill.email || user?.email || "");
    const rawPhone = prefill.phone || user?.phoneNumber || "";
    const parsedPhone = extractLocalPhoneAndCountry(rawPhone, targetCurrency);
    setPhoneCountry(parsedPhone.countryCode);
    setPhone(parsedPhone.localNumber);
    setPan(prefill.pan || "");
    setCity(prefill.city || "");
  }, [open, initialMode, initialAmount, initialCurrency, initialFundId, prefill.donorName, prefill.email, prefill.phone, prefill.countryCode, prefill.pan, prefill.city, user]);

  // Body scroll lock, focus management, Escape to close
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    const prevActive = document.activeElement;
    document.body.style.overflow = "hidden";
    const raf = requestAnimationFrame(() => closeBtnRef.current?.focus());

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      if (prevActive && typeof prevActive.focus === "function") {
        prevActive.focus();
      }
    };
  }, [open, onClose]);

  function handleModeSwitch(nextMode) {
    if (nextMode === mode) return;
    const prevCurrency = MODE_META[mode].currency;
    const nextCurrency = MODE_META[nextMode].currency;
    setMode(nextMode);
    setErrors({});
    if (prevCurrency !== nextCurrency) {
      if (nextCurrency === "USD") {
        setAmount(Math.max(10, Math.round((Number(amount) || 1850) / TRUST.usdToInr)));
        const nextParsed = extractLocalPhoneAndCountry(
          phoneCountry === "IN" ? "" : formatE164Phone(findCountryByCode(phoneCountry).dialCode, phone),
          "USD"
        );
        setPhoneCountry(nextParsed.countryCode);
      } else {
        setAmount(Math.max(100, Math.round((Number(amount) || 25) * TRUST.usdToInr)));
        setPhoneCountry(INDIA_COUNTRY.code);
      }
    }
  }

  async function copyValue(key, text, label) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast(`${label} copied`);
      window.setTimeout(() => setCopiedKey((curr) => (curr === key ? "" : curr)), 1800);
    } catch {
      showToast(`Select and copy: ${text}`);
    }
  }

  const activeCountry = currency === "USD" ? findCountryByCode(phoneCountry) : INDIA_COUNTRY;

  function validate() {
    const next = {};
    const min = currency === "USD" ? 10 : 100;
    const cleanRef = utrRef.trim().toUpperCase();
    if (!amount || Number(amount) < min) {
      next.amount = isTa
        ? `குறைந்தபட்ச தொகை ${formatVal(min)}.`
        : `Minimum contribution is ${formatVal(min)}.`;
    }
    if (donorName.trim().length < 2) {
      next.donorName = isTa ? "உங்கள் முழுப் பெயரை உள்ளிடவும்." : "Please enter your full name.";
    }
    if (!isValidEmail(email)) {
      next.email = isTa ? "சரியான மின்னஞ்சல் முகவரியை உள்ளிடவும்." : "Enter a valid email address.";
    }
    if (!isValidCountryPhone(activeCountry.code, phone)) {
      next.phone =
        currency === "INR"
          ? isTa
            ? "6–9 இல் தொடங்கும் 10 இலக்க இந்திய மொபைல் எண்ணை உள்ளிடவும்."
            : "Enter a valid 10-digit Indian mobile number (starts with 6–9)."
          : isTa
            ? `${activeCountry.nameTa} (${activeCountry.dialCode}) நாட்டிற்கான சரியான எண்ணை உள்ளிடவும்.`
            : `Enter a valid ${activeCountry.nameEn} phone number (${activeCountry.minDigits}–${activeCountry.maxDigits} digits).`;
    }
    if (cleanRef.length < 6) {
      next.utrRef = isTa
        ? "சரிபார்ப்பிற்கு குறைந்தது 6 எழுத்துகள் கொண்ட UTR / பரிமாற்றக் குறிப்பு எண் கட்டாயமாகும்."
        : "UTR / Bank / Wire reference number is required (minimum 6 characters).";
    } else if (!UTR_FORMAT_REGEX.test(cleanRef)) {
      next.utrRef = isTa
        ? "செல்லுபடியாகும் எழுத்து மற்றும் எண் UTR குறிப்பை உள்ளிடவும்."
        : "Enter a valid alphanumeric UTR / NEFT / SWIFT reference.";
    } else if (isSyntheticPaymentRef(cleanRef)) {
      next.utrRef = isTa
        ? "உங்கள் வங்கி அல்லது UPI செயலியில் உள்ள உண்மையான UTR எண்ணை உள்ளிடவும்."
        : "Please enter the actual UTR reference from your UPI app or bank statement.";
    }
    if (currency === "USD" && city.trim().length < 2) {
      next.city = isTa
        ? "FCRA வெளிநாட்டுப் பரிமாற்றத்திற்கு நகரம் & நாடு கட்டாயமாகும்."
        : "City & Country is required for FCRA international wire transfers.";
    }
    if (currency === "INR" && pan.trim() && !isValidPan(pan)) {
      next.pan = isTa ? "PAN வடிவம்: ABCDE1234F." : "PAN format should look like ABCDE1234F.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleGenerate(e) {
    e.preventDefault();
    if (!canSubmit || !user?.uid) {
      openAuthModal(!user ? undefined : { tab: "email" });
      return;
    }
    if (!validate() || submitting) return;

    setSubmitting(true);
    setErrors((prev) => ({ ...prev, form: undefined }));
    const now = new Date();
    const formattedPhone = formatE164Phone(activeCountry.dialCode, phone);
    const locationLabel =
      currency === "USD"
        ? city.trim().toLowerCase().includes(activeCountry.nameEn.toLowerCase()) ||
          activeCountry.code === "OTHER"
          ? city.trim()
          : `${city.trim()}, ${activeCountry.nameEn}`
        : city.trim();

    const record = {
      receiptNo: generateReceiptNumber(),
      paymentRef: utrRef.trim().toUpperCase(),
      dateFormatted: now.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
      donorName: donorName.trim(),
      email: email.trim().toLowerCase(),
      phone: formattedPhone,
      countryCode: activeCountry.code,
      pan: currency === "INR" ? pan.trim().toUpperCase() : "",
      city: locationLabel,
      currency,
      amount: Number(amount),
      frequency: "once",
      fundId,
      fundLabel,
      modeLabel: modeMeta.modeLabel,
      verificationStatus: "Pending UTR",
    };

    try {
      const savedCloud = await saveDonationCloud(record, user.uid);
      const authoritativeRecord = {
        ...record,
        ...(savedCloud?.id ? { id: savedCloud.id } : {}),
        ...(savedCloud?.receiptNo ? { receiptNo: savedCloud.receiptNo } : {}),
        ...(savedCloud?.paymentRef ? { paymentRef: savedCloud.paymentRef } : {}),
        verificationStatus: savedCloud?.verificationStatus || "Pending UTR",
      };
      setSavedToCloud(true);
      setReceipt(authoritativeRecord);
      onReceiptSaved?.([], authoritativeRecord, true);
      showToast(
        isTa
          ? `ரசீது ${authoritativeRecord.receiptNo} தயாரானது`
          : `Receipt ${authoritativeRecord.receiptNo} recorded`
      );
    } catch (error) {
      setSavedToCloud(false);
      const msg =
        error instanceof Error && error.message
          ? error.message
          : isTa
            ? "பரிமாற்றத்தைப் பதிவு செய்ய முடியவில்லை. விவரங்களைச் சரிபார்க்கவும்."
            : "Unable to record transfer right now. Please check your UTR and details.";
      setErrors((prev) => ({ ...prev, form: msg }));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDownloadPdf(rec) {
    try {
      setBusyPdf(true);
      await download80GReceiptPdf(rec);
      showToast(isTa ? `${rec.receiptNo} PDF பதிவிறக்கப்பட்டது` : `Downloaded 80G PDF for ${rec.receiptNo}`);
    } catch (err) {
      console.error("80G PDF generation failed:", err);
      showToast(isTa ? "PDF உருவாக்க முடியவில்லை." : "Unable to generate PDF in this browser context.");
    } finally {
      setBusyPdf(false);
    }
  }

  function buildReceiptSummary(rec) {
    const amt = rec.currency === "USD" ? formatUsd(rec.amount) : formatInr(rec.amount);
    return [
      `${TRUST.name} (${TRUST.nameTa}) — Donation Receipt`,
      `Receipt No: ${rec.receiptNo}`,
      `Date: ${rec.dateFormatted}`,
      `Donor: ${rec.donorName}`,
      `Amount: ${amt} (${rec.fundLabel})`,
      `Payment Mode: ${rec.modeLabel}`,
      `Ref / UTR: ${rec.paymentRef}`,
      rec.pan ? `PAN: ${rec.pan}` : null,
      `80G Reg: ${TRUST.cert80G} | Trust PAN: ${TRUST.pan}`,
      `Helpline: ${TRUST.helpline}`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  const quickAmounts = currency === "USD" ? USD_QUICK : INR_QUICK;

  const handleSheetTouchStart = (e) => {
    if (e.target?.closest?.("button")) return;
    if (!e.touches || e.touches.length !== 1) return;
    sheetDragRef.current = {
      active: true,
      startY: e.touches[0].clientY,
      startTime: Date.now(),
      dy: 0,
    };
    setSheetDragging(true);
  };

  const handleSheetTouchMove = (e) => {
    const d = sheetDragRef.current;
    if (!d.active || !e.touches || e.touches.length !== 1) return;
    const dy = Math.max(0, e.touches[0].clientY - d.startY);
    d.dy = dy;
    setSheetDragY(dy);
  };

  const handleSheetTouchEnd = () => {
    const d = sheetDragRef.current;
    if (!d.active) return;
    const dt = Math.max(1, Date.now() - d.startTime);
    const velY = d.dy / dt;
    const shouldClose = d.dy > 96 || (d.dy > 42 && velY > 0.45);
    sheetDragRef.current = { active: false, startY: 0, startTime: 0, dy: 0 };
    setSheetDragging(false);
    setSheetDragY(0);
    if (shouldClose) {
      triggerHaptic(10);
      onClose?.();
    }
  };

  const backdropFade = sheetDragY > 0 ? Math.max(0.35, 1 - sheetDragY / 420) : 1;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="receipt-modal-backdrop"
          style={sheetDragY > 0 ? { opacity: backdropFade, transition: "none" } : undefined}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0.1 : 0.2 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose?.();
          }}
        >
          <motion.div
            ref={dialogRef}
            className="receipt-modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="receipt-modal-title"
            initial={{ opacity: 0, y: reducedMotion ? 0 : 28, scale: reducedMotion ? 1 : 0.985 }}
            animate={{ opacity: 1, y: sheetDragY, scale: 1 }}
            exit={{ opacity: 0, y: reducedMotion ? 0 : 24, scale: reducedMotion ? 1 : 0.985 }}
            transition={
              sheetDragging
                ? { duration: 0 }
                : { duration: reducedMotion ? 0.12 : 0.26, ease: EDITORIAL_EASE }
            }
          >
            {/* Header / Swipe-to-dismiss handle */}
            <div
              className="receipt-modal-head"
              onTouchStart={handleSheetTouchStart}
              onTouchMove={handleSheetTouchMove}
              onTouchEnd={handleSheetTouchEnd}
              onTouchCancel={handleSheetTouchEnd}
            >
              <div className="receipt-sheet-grip" aria-hidden="true">
                <span />
              </div>
              <div>
                <div className="kicker">
                  {receipt
                    ? isTa
                      ? "80G நன்கொடை ரசீது"
                      : "Section 80G Receipt Preview"
                    : isTa
                    ? "நேரடிப் பரிமாற்றம் & ரசீது"
                    : "Direct Transfer & Receipt"}
                </div>
                <h2 id="receipt-modal-title" className="receipt-modal-title">
                  {receipt
                    ? isTa
                      ? `நன்றி, ${receipt.donorName}`
                      : `Thank you, ${receipt.donorName}`
                    : isTa
                    ? "பரிமாற்ற விவரமும் 80G ரசீதும்"
                    : "Record Transfer & Generate Receipt"}
                </h2>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                className="receipt-modal-close"
                aria-label={isTa ? "மூடவும்" : "Close receipt dialog"}
                onClick={onClose}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {/* Body */}
            <div className="receipt-modal-body">
              <AnimatePresence mode="wait">
                {!receipt && !canSubmit ? (
                  <DonationAuthGate />
                ) : !receipt ? (
                  <motion.form
                    key="receipt-form"
                    className="stack-md"
                    onSubmit={handleGenerate}
                    noValidate
                    initial={{ opacity: 0, y: reducedMotion ? 0 : 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: reducedMotion ? 0 : -6 }}
                    transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
                  >
                    {/* Payment method switch */}
                    <div className="segmented receipt-mode-tabs" role="tablist" aria-label="Payment channel">
                      {Object.values(MODE_META).map((item) => {
                        const Icon = item.Icon;
                        const active = mode === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            className={`seg-btn receipt-mode-btn${active ? " active" : ""}`}
                            onClick={() => handleModeSwitch(item.id)}
                          >
                            <Icon size={14} aria-hidden="true" />
                            <span>{isTa ? item.labelTa : item.labelEn}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Selected account / UPI quick-reference panel */}
                    <div className="receipt-pay-strip">
                      {mode === "upi" ? (
                        <div className="receipt-upi-row">
                          <div className="receipt-upi-qr">
                            <UpiQrCode amountInr={amount} size={108} />
                          </div>
                          <div className="receipt-upi-info">
                            <div className="receipt-strip-label">
                              {isTa ? "அதிகாரப்பூர்வ UPI முகவரி" : "Official Trust UPI ID"}
                            </div>
                            <div className="receipt-copy-line">
                              <span className="tabular receipt-copy-val">{TRUST.domesticBank.upiId}</span>
                              <button
                                type="button"
                                className="receipt-inline-copy"
                                onClick={() => copyValue("upi", TRUST.domesticBank.upiId, "UPI ID")}
                              >
                                {copiedKey === "upi" ? (
                                  <>
                                    <Check size={13} aria-hidden="true" />
                                    {isTa ? "நகலானது" : "Copied"}
                                  </>
                                ) : (
                                  <>
                                    <Copy size={13} aria-hidden="true" />
                                    {isTa ? "நகல்" : "Copy"}
                                  </>
                                )}
                              </button>
                            </div>
                            <div className="receipt-strip-meta">
                              <span>{TRUST.domesticBank.accountName}</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular">{formatInr(amount || 0)}</span>
                            </div>
                          </div>
                        </div>
                      ) : mode === "bank" ? (
                        <div className="receipt-bank-grid">
                          {[
                            { key: "acctName", label: isTa ? "கணக்குப் பெயர்" : "Account Name", value: TRUST.domesticBank.accountName },
                            { key: "bank", label: isTa ? "வங்கி" : "Bank & Branch", value: TRUST.domesticBank.bank },
                            { key: "acctNo", label: isTa ? "கணக்கு எண்" : "Account Number", value: TRUST.domesticBank.accountNumber },
                            { key: "ifsc", label: "IFSC Code", value: TRUST.domesticBank.ifsc },
                          ].map((row) => (
                            <div key={row.key} className="receipt-bank-cell">
                              <div className="receipt-strip-label">{row.label}</div>
                              <div className="receipt-copy-line">
                                <span className="tabular receipt-copy-val">{row.value}</span>
                                <button
                                  type="button"
                                  className="receipt-icon-copy"
                                  aria-label={`Copy ${row.label}`}
                                  onClick={() => copyValue(row.key, row.value, row.label)}
                                >
                                  {copiedKey === row.key ? (
                                    <Check size={13} aria-hidden="true" />
                                  ) : (
                                    <Copy size={13} aria-hidden="true" />
                                  )}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="receipt-bank-grid">
                          {[
                            { key: "fBank", label: isTa ? "FCRA வங்கி" : "FCRA Bank", value: TRUST.fcraBank.bank },
                            { key: "fAcct", label: isTa ? "கணக்கு எண்" : "Account Number", value: TRUST.fcraBank.accountNumber },
                            { key: "fIfsc", label: "IFSC Code", value: TRUST.fcraBank.ifsc },
                            { key: "fSwift", label: "SWIFT Code", value: TRUST.fcraBank.swift },
                          ].map((row) => (
                            <div key={row.key} className="receipt-bank-cell">
                              <div className="receipt-strip-label">{row.label}</div>
                              <div className="receipt-copy-line">
                                <span className="tabular receipt-copy-val">{row.value}</span>
                                <button
                                  type="button"
                                  className="receipt-icon-copy"
                                  aria-label={`Copy ${row.label}`}
                                  onClick={() => copyValue(row.key, row.value, row.label)}
                                >
                                  {copiedKey === row.key ? (
                                    <Check size={13} aria-hidden="true" />
                                  ) : (
                                    <Copy size={13} aria-hidden="true" />
                                  )}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {errors.form && (
                      <div
                        className="surface-soft"
                        role="alert"
                        aria-live="assertive"
                        style={{
                          padding: "10px 14px",
                          fontSize: 13,
                          color: "var(--terracotta)",
                          borderLeft: "3px solid var(--terracotta)",
                        }}
                      >
                        {errors.form}
                      </div>
                    )}

                    {/* Quick amount selector */}
                    <div className="stack-sm">
                      <div className="flex-between" style={{ gap: 12 }}>
                        <label htmlFor="modal-amount" className="field-label">
                          {isTa ? `தொகை (${currency})` : `Amount Contributed (${currency})`}{" "}
                          <span aria-hidden="true">*</span>
                        </label>
                        <div className="receipt-quick-row">
                          {quickAmounts.map((q) => (
                            <button
                              key={q}
                              type="button"
                              className={`receipt-quick-btn tabular${Number(amount) === q ? " is-active" : ""}`}
                              onClick={() => setAmount(q)}
                            >
                              {formatVal(q)}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="receipt-form-grid">
                        <div className="field-group">
                          <input
                            id="modal-amount"
                            type="number"
                            min={currency === "USD" ? 10 : 100}
                            required
                            aria-required="true"
                            aria-invalid={!!errors.amount}
                            aria-describedby={errors.amount ? "modal-amount-error" : undefined}
                            className="input tabular"
                            value={amount}
                            onChange={(e) => setAmount(Number(e.target.value))}
                          />
                          {errors.amount && (
                            <span id="modal-amount-error" className="field-error" role="alert">
                              {errors.amount}
                            </span>
                          )}
                        </div>
                        <div className="field-group">
                          <EditorialSelect
                            id="modal-fund"
                            value={fundId}
                            onChange={setFundId}
                            options={fundOptions.map((opt) => ({ value: opt.id, label: opt.label }))}
                            ariaLabel={isTa ? "நோக்கம்" : "Designate Purpose"}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Donor details */}
                    <div className="receipt-form-grid">
                      <div className="field-group">
                        <label htmlFor="modal-donor-name" className="field-label">
                          {isTa ? "முழுப் பெயர்" : "Full Name"} <span aria-hidden="true">*</span>
                        </label>
                        <input
                          id="modal-donor-name"
                          type="text"
                          required
                          aria-required="true"
                          aria-invalid={!!errors.donorName}
                          aria-describedby={errors.donorName ? "modal-donor-name-error" : undefined}
                          className="input"
                          autoComplete="name"
                          placeholder={isTa ? "எ.கா. மீனா சுந்தரம்" : "e.g. Meena Sundaram"}
                          value={donorName}
                          onChange={(e) => setDonorName(e.target.value)}
                        />
                        {errors.donorName && (
                          <span id="modal-donor-name-error" className="field-error" role="alert">
                            {errors.donorName}
                          </span>
                        )}
                      </div>
                      <DonorPhoneField
                        id="modal-donor-phone"
                        currency={currency}
                        countryCode={phoneCountry}
                        localPhone={phone}
                        onCountryChange={(nextCode) => {
                          setPhoneCountry(nextCode);
                          setErrors((prev) => ({ ...prev, phone: undefined }));
                        }}
                        onLocalPhoneChange={(nextPhone) => {
                          setPhone(nextPhone);
                          if (errors.phone) setErrors((prev) => ({ ...prev, phone: undefined }));
                        }}
                        error={errors.phone}
                        isTa={isTa}
                      />
                    </div>

                    <div className="receipt-form-grid">
                      <div className="field-group">
                        <label htmlFor="modal-donor-email" className="field-label">
                          {isTa ? "மின்னஞ்சல்" : "Email Address"} <span aria-hidden="true">*</span>
                        </label>
                        <input
                          id="modal-donor-email"
                          type="email"
                          required
                          aria-required="true"
                          aria-invalid={!!errors.email}
                          aria-describedby={errors.email ? "modal-donor-email-error" : undefined}
                          className="input"
                          autoComplete="email"
                          placeholder="name@example.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                        />
                        {errors.email && (
                          <span id="modal-donor-email-error" className="field-error" role="alert">
                            {errors.email}
                          </span>
                        )}
                      </div>
                      <div className="field-group">
                        <label htmlFor="modal-utr" className="field-label">
                          {isTa ? modeMeta.refLabelTa : modeMeta.refLabelEn} <span aria-hidden="true">*</span>
                        </label>
                        <input
                          id="modal-utr"
                          type="text"
                          required
                          aria-required="true"
                          aria-invalid={!!errors.utrRef}
                          aria-describedby={errors.utrRef ? "modal-utr-error" : "modal-utr-hint"}
                          className="input tabular"
                          maxLength={40}
                          placeholder={modeMeta.refPlaceholder}
                          value={utrRef}
                          onChange={(e) => setUtrRef(e.target.value.toUpperCase())}
                        />
                        <span id="modal-utr-hint" className="field-hint">
                          {isTa
                            ? "சமர்ப்பிக்க உண்மையான 6+ எழுத்து UTR / பரிமாற்ற எண் கட்டாயம்."
                            : "Mandatory: enter the real 6+ character UTR / bank ref from your payment app."}
                        </span>
                        {errors.utrRef && (
                          <span id="modal-utr-error" className="field-error" role="alert">
                            {errors.utrRef}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="field-group">
                      <label htmlFor="modal-pan-city" className="field-label">
                        {currency === "USD" ? (
                          <>
                            {isTa ? "நகரம் & நாடு (FCRA பதிவு)" : "City & Country (for FCRA)"}{" "}
                            <span aria-hidden="true">*</span>
                          </>
                        ) : isTa ? (
                          "PAN எண் (80G / Form 10BE-க்கு, விருப்பத்திற்குரியது)"
                        ) : (
                          "PAN Number (for 80G / Form 10BE, optional)"
                        )}
                      </label>
                      {currency === "USD" ? (
                        <input
                          id="modal-pan-city"
                          type="text"
                          required
                          aria-required="true"
                          aria-invalid={!!errors.city}
                          aria-describedby={errors.city ? "modal-pan-city-error" : "modal-pan-city-hint"}
                          className="input"
                          autoComplete="country-name"
                          placeholder={
                            isTa
                              ? `எ.கா. ${activeCountry.nameTa}`
                              : `e.g. City, ${activeCountry.nameEn}`
                          }
                          value={city}
                          onChange={(e) => {
                            setCity(e.target.value);
                            if (errors.city) setErrors((prev) => ({ ...prev, city: undefined }));
                          }}
                        />
                      ) : (
                        <input
                          id="modal-pan-city"
                          type="text"
                          className="input tabular"
                          maxLength={10}
                          aria-invalid={!!errors.pan}
                          aria-describedby={errors.pan ? "modal-pan-city-error" : undefined}
                          style={{ textTransform: "uppercase" }}
                          placeholder="ABCDE1234F"
                          value={pan}
                          onChange={(e) => setPan(e.target.value.toUpperCase())}
                        />
                      )}
                      {currency === "USD" && (
                        <span id="modal-pan-city-hint" className="field-hint">
                          {isTa
                            ? "FCRA வெளிநாட்டுப் பரிமாற்ற அறிக்கைக்கு கட்டாயம் (80G பொருந்தாது)."
                            : "Required for FCRA wire reporting (Indian 80G does not apply to USD)."}
                        </span>
                      )}
                      {errors.city && (
                        <span id="modal-pan-city-error" className="field-error" role="alert">
                          {errors.city}
                        </span>
                      )}
                      {errors.pan && (
                        <span id="modal-pan-city-error" className="field-error" role="alert">
                          {errors.pan}
                        </span>
                      )}
                    </div>

                    <div className="receipt-modal-foot">
                      <div className="receipt-trust-note">
                        <ShieldCheck size={14} aria-hidden="true" style={{ color: "var(--forest-accent)", flexShrink: 0 }} />
                        <span>
                          {isTa
                            ? "உடனடி A4 80G PDF ரசீது உருவாகும்."
                            : "Generates an instant A4 80G PDF receipt."}
                        </span>
                      </div>
                      <div className="flex-row" style={{ gap: 10 }}>
                        <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
                          {isTa ? "ரத்து" : "Cancel"}
                        </button>
                        <button type="submit" className="btn btn-primary" disabled={submitting}>
                          {submitting
                            ? isTa
                              ? "தயாராகிறது…"
                              : "Generating…"
                            : isTa
                            ? `ரசீது உருவாக்கு (${formatVal(amount || 0)})`
                            : `Generate Receipt (${formatVal(amount || 0)})`}
                        </button>
                      </div>
                    </div>
                  </motion.form>
                ) : (
                  <motion.div
                    key="receipt-preview"
                    className="stack-md"
                    initial={{ opacity: 0, y: reducedMotion ? 0 : 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: reducedMotion ? 0 : -6 }}
                    transition={{ duration: 0.28, ease: EDITORIAL_EASE }}
                  >
                    <div className="receipt-confirm-line">
                      <CheckCircle2 size={17} aria-hidden="true" style={{ color: "var(--forest-accent)", flexShrink: 0 }} />
                      <span>
                        {savedToCloud
                          ? isTa
                            ? "ரசீது பாதுகாப்பாகச் சேமிக்கப்பட்டு பதிவிறக்கத்திற்குத் தயாராக உள்ளது."
                            : "Receipt saved securely and ready for immediate PDF download."
                          : isTa
                          ? "ரசீது தயாராக உள்ளது. உடனே PDF ஆகப் பதிவிறக்கலாம்."
                          : "Receipt generated and ready to download as PDF."}
                      </span>
                    </div>

                    {/* Archival Editorial Receipt Sheet */}
                    <article className="receipt-sheet" aria-label="Donation receipt summary">
                      <div className="receipt-sheet-accent" aria-hidden="true" />

                      <div className="receipt-sheet-header">
                        <div>
                          <div className="receipt-sheet-brand font-display">{TRUST.name}</div>
                          <div className="receipt-sheet-sub">{TRUST.nameTa} · {TRUST.tagline}</div>
                        </div>
                        <div className="receipt-sheet-reg">
                          <div>80G: <span className="tabular">{TRUST.cert80G}</span></div>
                          <div>PAN: <span className="tabular">{TRUST.pan}</span></div>
                        </div>
                      </div>

                      <div className="receipt-sheet-meta">
                        <div>
                          <div className="receipt-strip-label">{isTa ? "ரசீது எண்" : "Receipt No."}</div>
                          <div className="tabular receipt-meta-strong">{receipt.receiptNo}</div>
                        </div>
                        <div>
                          <div className="receipt-strip-label">{isTa ? "தேதி" : "Date"}</div>
                          <div className="tabular receipt-meta-strong">{receipt.dateFormatted}</div>
                        </div>
                        <div>
                          <div className="receipt-strip-label">{isTa ? "குறிப்பு / UTR" : "Ref / UTR"}</div>
                          <div className="tabular receipt-meta-strong">{receipt.paymentRef}</div>
                        </div>
                      </div>

                      <div className="receipt-sheet-amount">
                        <div>
                          <div className="receipt-strip-label" style={{ color: "#7D5410" }}>
                            {isTa ? "பெறப்பட்ட தொகை" : "Amount Recorded"}
                          </div>
                          <div className="font-display tabular receipt-amount-figure">
                            {receipt.currency === "USD" ? formatUsd(receipt.amount) : formatInr(receipt.amount)}
                          </div>
                        </div>
                        <div className="receipt-amount-purpose">
                          <div>{receipt.fundLabel}</div>
                          <div className="receipt-amount-mode">{receipt.modeLabel}</div>
                        </div>
                      </div>

                      <dl className="receipt-sheet-dl">
                        <div>
                          <dt>{isTa ? "நன்கொடையாளர்" : "Received From"}</dt>
                          <dd>{receipt.donorName}</dd>
                        </div>
                        <div>
                          <dt>{isTa ? "தொடர்பு" : "Contact"}</dt>
                          <dd className="tabular">{receipt.email} · {receipt.phone}</dd>
                        </div>
                        <div>
                          <dt>{isTa ? "சரிபார்ப்பு நிலை" : "Verification"}</dt>
                          <dd
                            style={{
                              color:
                                receipt.verificationStatus === "Verified"
                                  ? "var(--forest-accent)"
                                  : "var(--ochre-deep)",
                            }}
                          >
                            {receipt.verificationStatus === "Verified"
                              ? isTa
                                ? "சரிபார்க்கப்பட்டது"
                                : "Verified by Trust"
                              : isTa
                              ? "UTR சரிபார்ப்பு நிலுவையில்"
                              : "Pending UTR verification"}
                          </dd>
                        </div>
                        <div>
                          <dt>{receipt.currency === "USD" ? (isTa ? "நாடு / நகரம்" : "Location") : "PAN (80G)"}</dt>
                          <dd className="tabular">
                            {receipt.currency === "USD"
                              ? receipt.city || "International"
                              : receipt.pan || (isTa ? "வழங்கப்படவில்லை" : "Not provided")}
                          </dd>
                        </div>
                      </dl>

                      {/* Audited FY Allocation Preview */}
                      <div className="receipt-allocation">
                        <div className="receipt-strip-label" style={{ marginBottom: 8 }}>
                          {isTa ? "பங்களிப்பின் பயன்பாடு (FY 2025–26)" : "Where This Contribution Goes (Audited Split)"}
                        </div>
                        <div className="receipt-alloc-list">
                          {ALLOCATION_BUCKETS.map((bucket) => {
                            const share = Math.round((receipt.amount * bucket.pct) / 100);
                            return (
                              <div key={bucket.id} className="receipt-alloc-row">
                                <span className="receipt-alloc-name">{bucket.name}</span>
                                <span className="receipt-alloc-track" aria-hidden="true">
                                  <span
                                    className="receipt-alloc-fill"
                                    style={{ width: `${bucket.pct}%`, background: bucket.color }}
                                  />
                                </span>
                                <span className="receipt-alloc-val tabular">
                                  {receipt.currency === "USD" ? formatUsd(share) : formatInr(share)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </article>

                    {/* Actions */}
                    <div className="receipt-preview-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={busyPdf}
                        onClick={() => handleDownloadPdf(receipt)}
                      >
                        <Download size={16} aria-hidden="true" />
                        {busyPdf
                          ? isTa
                            ? "PDF தயாராகிறது…"
                            : "Preparing PDF…"
                          : isTa
                          ? "80G PDF பதிவிறக்கவும்"
                          : "Download 80G PDF"}
                      </button>

                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => copyValue("summary", buildReceiptSummary(receipt), "Receipt summary")}
                      >
                        {copiedKey === "summary" ? (
                          <Check size={15} aria-hidden="true" />
                        ) : (
                          <Copy size={15} aria-hidden="true" />
                        )}
                        {copiedKey === "summary"
                          ? isTa
                            ? "நகலானது"
                            : "Copied"
                          : isTa
                          ? "சுருக்கம் நகல்"
                          : "Copy Summary"}
                      </button>

                      <a
                        className="btn btn-outline"
                        href={`https://wa.me/${TRUST.whatsapp}?text=${encodeURIComponent(
                          buildReceiptSummary(receipt)
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <MessageCircle size={15} aria-hidden="true" />
                        {isTa ? "WhatsApp பகிர்" : "Share on WhatsApp"}
                      </a>
                    </div>

                    <div className="receipt-modal-foot">
                      <button
                        type="button"
                        className="receipt-back-link"
                        onClick={() => {
                          setReceipt(null);
                          setErrors({});
                        }}
                      >
                        <ArrowLeft size={14} aria-hidden="true" />
                        {isTa ? "புதிய ரசீது உருவாக்கு" : "Create another receipt"}
                      </button>
                      <button type="button" className="btn btn-dark btn-sm" onClick={onClose}>
                        {isTa ? "முடிந்தது" : "Done"}
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
