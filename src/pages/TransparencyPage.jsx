import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Search,
  ShieldCheck,
} from "lucide-react";
import {
  ALLOCATION_BUCKETS,
  LEDGER_ENTRIES,
  TRUST,
  formatInr,
  formatUsd,
} from "../data/trustData";
import { fetchPublicVouchers } from "../lib/trustStore";
import { exportLedgerCsv, exportLedgerPdf } from "../lib/ledgerExport";
import { LanguageToggle, useLang } from "../lib/i18n";
import { useToast } from "../components/Shell";
import {
  AnimatedAllocBar,
  BotanicalArc,
  RevealBlock,
  StaggerGroup,
  StaggerItem,
} from "../components/MotionPrimitives";

const CATEGORIES = [
  { id: "all", label: "All Entries" },
  { id: "nutrition", label: "Nutrition" },
  { id: "education", label: "Education" },
  { id: "community", label: "Community" },
  { id: "health", label: "Health" },
  { id: "operations", label: "Operations" },
];

const INR_PRESETS = [1500, 3500, 7500, 15000, 50000];
const USD_PRESETS = [25, 50, 100, 250, 500];

export function TransparencyPage() {
  const { t, lang } = useLang();
  const showToast = useToast();

  const [currency, setCurrency] = useState("INR");
  const [amount, setAmount] = useState(5000);
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [entries, setEntries] = useState(LEDGER_ENTRIES);
  const [fromCloud, setFromCloud] = useState(false);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    let active = true;
    fetchPublicVouchers()
      .then((cloud) => {
        if (active && Array.isArray(cloud) && cloud.length > 0) {
          setEntries(
            cloud.map((v) => ({
              ...v,
              id: v.voucherCode || v.docId,
              categoryLabel: v.category ? v.category.charAt(0).toUpperCase() + v.category.slice(1) : "General",
            }))
          );
          setFromCloud(true);
        }
      })
      .catch(() => {
        // Fallback gracefully to bundled demo entries
      });
    return () => {
      active = false;
    };
  }, []);

  const inrEquivalent = currency === "USD" ? amount * TRUST.usdToInr : amount;
  const formatValue = (val) => (currency === "USD" ? formatUsd(val) : formatInr(val));

  function handleCurrencySwitch(next) {
    if (next === currency) return;
    setCurrency(next);
    setAmount(next === "USD" ? 100 : 5000);
  }

  const mealsFunded = Math.floor((inrEquivalent * 0.34) / TRUST.costPerMealInr);
  const kitsFunded = Math.max(1, Math.floor((inrEquivalent * 0.32) / TRUST.costPerKitInr));
  const gardenHours = Math.max(1, Math.floor((inrEquivalent * 0.18) / 140));

  const filteredLedger = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (category !== "all" && entry.category !== category) return false;
      if (!q) return true;
      return (
        String(entry.id || "").toLowerCase().includes(q) ||
        String(entry.particulars || "").toLowerCase().includes(q) ||
        String(entry.particularsTa || "").toLowerCase().includes(q) ||
        String(entry.recipient || "").toLowerCase().includes(q) ||
        String(entry.status || "").toLowerCase().includes(q)
      );
    });
  }, [entries, category, query]);

  const totalDisplayed = useMemo(
    () => filteredLedger.reduce((sum, item) => sum + (Number(item.amountInr) || 0), 0),
    [filteredLedger]
  );

  return (
    <main id="main" className="page-shell" tabIndex={-1}>
      <section className="container">
        <RevealBlock>
          <div className="flex-between" style={{ alignItems: "center", gap: 12 }}>
            <div className="flex-row" style={{ gap: 12 }}>
              <span className="kicker kicker-accent">{t.transparency.kicker}</span>
              <BotanicalArc />
            </div>
            <LanguageToggle compact />
          </div>
          <h1 className="h-display mt-3" style={{ fontSize: "clamp(2.3rem, 4.4vw, 3.9rem)", maxWidth: "19ch" }}>
            {t.transparency.title}
          </h1>
          <p className="prose-body mt-4">{t.transparency.sub}</p>

          <div className="notice-bar mt-5">
            <span>
              {fromCloud ? t.transparency.cloudBadge : t.transparency.demoBadge}
            </span>
            <Link to="/admin" className="link-underline">
              {t.nav.admin}
            </Link>
          </div>
        </RevealBlock>
      </section>

      {/* End-to-End Visual Journey */}
      <section className="band band-ivory mt-8">
        <div className="container">
          <div className="flex-between">
            <div>
              <div className="kicker">{lang === "ta" ? "நம்பிக்கையின் பயணம்" : "How Your Help Moves"}</div>
              <h2 className="h-section mt-2">
                {lang === "ta" ? "நான்கு எளிய படிகள்" : "Four clear steps"}
              </h2>
            </div>
            <div className="meta-row">
              <ShieldCheck size={16} aria-hidden="true" style={{ color: "var(--forest-accent)" }} />
              <span>{lang === "ta" ? "தனித்தனி உள்நாட்டு & FCRA கணக்கு" : "Segregated INR & FCRA"}</span>
            </div>
          </div>

          <StaggerGroup className="grid-4 mt-6">
            {(lang === "ta"
              ? [
                  { step: "01", title: "உங்கள் உதவி", desc: "அன்போடு அளிக்கும் எந்தத் தொகையும் ரசீதுடன் பதிவாகும்.", detail: "உடனடி 80G ரசீது" },
                  { step: "02", title: "வங்கிப் பாதுகாப்பு", desc: "உள்நாட்டு & வெளிநாட்டு நிதி தனித்தனி கணக்குகளில் சேரும்.", detail: "கலப்பு இல்லை" },
                  { step: "03", title: "நேரடிப் பகிர்வு", desc: "உணவு 34%, கல்வி 32%, சமூகம் 18%, நலம் 9%.", detail: "86% நேரடிப் பயன்" },
                  { step: "04", title: "திறந்த கணக்கு", desc: "விவசாயி, ஆசிரியர், மருத்துவச் செலவு அனைத்தும் இங்கே.", detail: "ஒளிவற்ற பதிவேடு" },
                ]
              : [
                  { step: "01", title: "Your Gift", desc: "Every kindness is logged with an instant receipt.", detail: "Instant 80G PDF" },
                  { step: "02", title: "Safe Banking", desc: "INR and foreign gifts sit in separate bank accounts.", detail: "Zero cross-mixing" },
                  { step: "03", title: "Clear Split", desc: "Food 34%, Classes 32%, Care 18%, Health 9%.", detail: "86% direct impact" },
                  { step: "04", title: "Open Proof", desc: "Payments to farmers, teachers & clinics logged openly.", detail: "Public voucher book" },
                ]
            ).map((stage, i) => (
              <StaggerItem key={stage.step} className="surface-soft stack-sm" style={{ justifyContent: "space-between" }}>
                <div>
                  <div className="flex-between">
                    <span className="font-display tabular" style={{ fontSize: 28, fontWeight: 700, color: "var(--terracotta)" }}>
                      {stage.step}
                    </span>
                    {i < 3 && <ArrowRight size={16} aria-hidden="true" style={{ color: "var(--muted)" }} />}
                  </div>
                  <h3 className="h-card mt-2" style={{ fontSize: "1.4rem" }}>{stage.title}</h3>
                  <p style={{ fontSize: 13.5, lineHeight: 1.55, color: "var(--ink-soft)", marginTop: 8 }}>{stage.desc}</p>
                </div>
                <div style={{ fontSize: 12, color: "var(--muted)", paddingTop: 10, borderTop: "1px solid var(--rule)" }}>
                  {stage.detail}
                </div>
              </StaggerItem>
            ))}
          </StaggerGroup>
        </div>
      </section>

      {/* Interactive Simulator */}
      <section className="band band-ochre">
        <div className="container">
          <div className="grid-2" style={{ alignItems: "start" }}>
            <div className="stack-md">
              <div className="kicker">Interactive Allocation Simulator</div>
              <h2 className="h-section">See your exact gift split</h2>

              <div className="segmented" role="tablist" aria-label="Select currency">
                <button type="button" role="tab" aria-selected={currency === "INR"} className={`seg-btn${currency === "INR" ? " active" : ""}`} onClick={() => handleCurrencySwitch("INR")}>
                  {t.donate.indiaBtn}
                </button>
                <button type="button" role="tab" aria-selected={currency === "USD"} className={`seg-btn${currency === "USD" ? " active" : ""}`} onClick={() => handleCurrencySwitch("USD")}>
                  {t.donate.intlBtn}
                </button>
              </div>

              <div className="flex-row" style={{ flexWrap: "wrap", gap: 8 }}>
                {(currency === "INR" ? INR_PRESETS : USD_PRESETS).map((preset) => (
                  <button key={preset} type="button" className={`btn btn-sm ${amount === preset ? "btn-dark" : "btn-outline"}`} onClick={() => setAmount(preset)}>
                    {formatValue(preset)}
                  </button>
                ))}
              </div>

              <div className="surface">
                {(() => {
                  const minVal = currency === "INR" ? 500 : 10;
                  const maxVal = currency === "INR" ? 100000 : 1200;
                  const midVal = currency === "INR" ? 50000 : 600;
                  const pct = Math.max(0, Math.min(100, ((amount - minVal) / (maxVal - minVal)) * 100));
                  return (
                    <>
                      <div className="flex-between" style={{ gap: 12, flexWrap: "wrap", alignItems: "baseline" }}>
                        <label htmlFor="sim-amount-input" className="field-label">{t.home.simLabel} ({currency})</label>
                        <span
                          className={`range-value-live${dragging ? " is-dragging" : ""}`}
                          style={{ fontSize: 32 }}
                        >
                          {formatValue(amount)}
                        </span>
                      </div>
                      <div className="range-control">
                        <input
                          id="sim-amount-input"
                          type="range"
                          min={minVal}
                          max={maxVal}
                          step={currency === "INR" ? 500 : 10}
                          value={amount}
                          onChange={(e) => setAmount(Number(e.target.value))}
                          onPointerDown={() => setDragging(true)}
                          onPointerUp={() => setDragging(false)}
                          onPointerCancel={() => setDragging(false)}
                          onBlur={() => setDragging(false)}
                          className="range-slider"
                          style={{ "--slider-pct": `${pct}%` }}
                        />
                        <div className="range-scale" aria-hidden="true">
                          <span>{formatValue(minVal)}</span>
                          <span>{formatValue(midVal)}</span>
                          <span>{formatValue(maxVal)}</span>
                        </div>
                      </div>
                    </>
                  );
                })()}
                <div className="range-impact-row">
                  <div>
                    <div className="range-impact-num">{mealsFunded.toLocaleString("en-IN")}</div>
                    <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 4 }}>{lang === "ta" ? "மதிய உணவுகள்" : "Hot midday meals"}</div>
                  </div>
                  <div>
                    <div className="range-impact-num">{kitsFunded.toLocaleString("en-IN")}</div>
                    <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 4 }}>{lang === "ta" ? "பள்ளித் தொகுப்புகள்" : "Yearly school kits"}</div>
                  </div>
                  <div>
                    <div className="range-impact-num">{gardenHours.toLocaleString("en-IN")}</div>
                    <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 4 }}>{lang === "ta" ? "தோட்ட பணி மணி" : "Garden hrs supported"}</div>
                  </div>
                </div>
              </div>

              <div>
                <Link to={`/donate?currency=${currency}&amount=${amount}`} className="btn btn-primary">
                  {t.nav.donate} {formatValue(amount)} <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>

            <RevealBlock className="surface stack-md" delay={0.08}>
              <div className="flex-between" style={{ gap: 12, flexWrap: "wrap" }}>
                <span style={{ fontWeight: 600, fontSize: 14 }}>{t.home.auditTitle}</span>
                <span className="tabular" style={{ fontSize: 13, color: "var(--muted)" }}>Total: {formatValue(amount)}</span>
              </div>
              {ALLOCATION_BUCKETS.map((bucket, idx) => {
                const splitVal = currency === "USD"
                  ? Math.round((amount * bucket.pct)) / 100
                  : Math.round((amount * bucket.pct) / 100);
                return (
                  <div key={bucket.id} style={{ paddingBottom: 14, borderBottom: "1px solid var(--rule)" }}>
                    <div className="flex-between" style={{ fontSize: 14, fontWeight: 500, marginBottom: 8, gap: 10 }}>
                      <span>{bucket.name}</span>
                      <span className="tabular" style={{ whiteSpace: "nowrap" }}>{bucket.pct}% · {formatValue(splitVal)}</span>
                    </div>
                    <AnimatedAllocBar pct={bucket.pct} color={bucket.color} delay={idx * 0.07} />
                    <p style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 6 }}>{bucket.summary}</p>
                  </div>
                );
              })}
            </RevealBlock>
          </div>
        </div>
      </section>

      {/* Filterable Settlement Ledger with CSV & PDF Export */}
      <section className="band band-ivory">
        <div className="container">
          <div className="flex-between" style={{ alignItems: "flex-end", gap: 20 }}>
            <div>
              <div className="kicker">{t.transparency.ledgerKicker}</div>
              <h2 className="h-section mt-2">{t.transparency.ledgerTitle}</h2>
            </div>
            <div className="flex-row" style={{ alignItems: "center", gap: 16 }}>
              <div className="flex-row" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    exportLedgerCsv(filteredLedger);
                    showToast(`Exported ${filteredLedger.length} vouchers to CSV`);
                  }}
                >
                  <FileSpreadsheet size={14} aria-hidden="true" /> {t.transparency.exportCsv}
                </button>
                <button
                  type="button"
                  className="btn btn-dark btn-sm"
                  onClick={async () => {
                    await exportLedgerPdf(filteredLedger, category === "all" ? "All Entries" : category);
                    showToast(`Exported ${filteredLedger.length} vouchers to PDF`);
                  }}
                >
                  <FileText size={14} aria-hidden="true" /> {t.transparency.exportPdf}
                </button>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 12.5, color: "var(--muted)" }}>{filteredLedger.length} vouchers</div>
                <div className="font-display tabular" style={{ fontSize: 28, fontWeight: 700 }}>{formatInr(totalDisplayed)}</div>
              </div>
            </div>
          </div>

          <div className="flex-between mt-5" style={{ gap: 16 }}>
            <div className="segmented" role="group" aria-label="Filter ledger by category">
              {CATEGORIES.map((cat) => (
                <button key={cat.id} type="button" className={`seg-btn${category === cat.id ? " active" : ""}`} onClick={() => setCategory(cat.id)}>
                  {cat.label}
                </button>
              ))}
            </div>

            <div style={{ position: "relative", minWidth: "min(100%, 280px)" }}>
              <Search size={15} aria-hidden="true" style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--muted)" }} />
              <input
                type="search"
                className="input"
                style={{ paddingLeft: 36 }}
                placeholder={t.transparency.searchPlaceholder}
                aria-label="Search settlement ledger"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="table-wrap mt-5">
            {filteredLedger.length === 0 ? (
              <div className="surface-soft mt-4" style={{ textAlign: "center", padding: 36 }}>
                <p style={{ fontWeight: 500 }}>No vouchers match your current search.</p>
                <button type="button" className="btn btn-outline btn-sm mt-3" onClick={() => { setCategory("all"); setQuery(""); }}>
                  Reset filters
                </button>
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Voucher / Date</th>
                    <th>Category</th>
                    <th>Particulars & Payee</th>
                    <th>Payment Mode</th>
                    <th>Status</th>
                    <th className="num-right">Amount (INR)</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLedger.map((entry) => (
                    <tr key={entry.id}>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <div className="tabular" style={{ fontWeight: 600 }}>{entry.id}</div>
                        <div style={{ fontSize: 12.5, color: "var(--muted)" }}>{entry.date}</div>
                      </td>
                      <td style={{ whiteSpace: "nowrap", color: "var(--ink-soft)" }}>{entry.categoryLabel}</td>
                      <td>
                        <div style={{ fontWeight: 500 }}>
                          {lang === "ta" && entry.particularsTa ? entry.particularsTa : entry.particulars}
                        </div>
                        <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 2 }}>
                          Paid to: {entry.recipient}
                        </div>
                      </td>
                      <td style={{ whiteSpace: "nowrap", fontSize: 13, color: "var(--ink-soft)" }}>{entry.mode}</td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <span className="flex-row" style={{ gap: 6, fontSize: 13 }}>
                          <CheckCircle2
                            size={14}
                            aria-hidden="true"
                            style={{ color: entry.status === "In Progress" ? "var(--ochre-deep)" : "var(--forest-accent)" }}
                          />
                          {entry.status}
                        </span>
                      </td>
                      <td className="num-right" style={{ fontWeight: 600 }}>{formatInr(entry.amountInr)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
