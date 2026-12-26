import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  FileText,
  Handshake,
  MapPin,
  ShieldCheck,
  X,
} from "lucide-react";
import { LEDGER_ENTRIES, SPONSORS, allySlug, formatInr } from "../data/trustData";
import { fetchPublicSponsors, fetchPublicVouchers } from "../lib/trustStore";
import { exportCsrAnnualReportPdf } from "../lib/ledgerExport";
import { LanguageToggle, useLang } from "../lib/i18n";
import { SponsorMarquee } from "../components/SponsorMarquee";
import { TestimonialCarousel } from "../components/TestimonialCarousel";
import {
  OurImpactStatsSection,
  SponsorshipHelpsChildBand,
} from "../components/ImpactShowcaseSections";
import {
  BotanicalLeafSilhouetteSvg,
  GouacheBrushUnderlineSvg,
} from "../components/EditorialGraphics";
import { useToast } from "../components/Shell";
import {
  BotanicalArc,
  EDITORIAL_EASE,
  RevealBlock,
} from "../components/MotionPrimitives";
import { triggerHaptic } from "../lib/touchEffects";

const SECTOR_FILTERS = [
  { id: "all", labelEn: "All Allies", labelTa: "அனைத்தும்" },
  { id: "nutrition", labelEn: "Nutrition", labelTa: "உணவு" },
  { id: "education", labelEn: "Education", labelTa: "கல்வி" },
  { id: "health", labelEn: "Health & Eye Camps", labelTa: "மருத்துவம்" },
  { id: "community", labelEn: "Community & Green", labelTa: "சமூகம்" },
];

function inferCategory(partner) {
  if (partner.category) return partner.category;
  const hay = `${partner.sector || ""} ${partner.note || ""} ${partner.name || ""}`.toLowerCase();
  if (hay.includes("nutri") || hay.includes("food") || hay.includes("grain") || hay.includes("meal")) {
    return "nutrition";
  }
  if (hay.includes("health") || hay.includes("medical") || hay.includes("eye") || hay.includes("clinic")) {
    return "health";
  }
  if (hay.includes("edu") || hay.includes("solar") || hay.includes("paper") || hay.includes("book") || hay.includes("library") || hay.includes("csr grant")) {
    return "education";
  }
  return "community";
}

function enrichPartner(partner) {
  const slug = allySlug(partner.name);
  const localMatch = SPONSORS.find(
    (item) => allySlug(item.name) === slug || item.name.toLowerCase() === String(partner.name || "").toLowerCase()
  );
  const category = inferCategory({ ...localMatch, ...partner });
  const programMap = {
    nutrition: {
      href: "/programs#nutrition",
      en: "Warm Midday Meals",
      ta: "சூடான மதிய உணவு",
    },
    education: {
      href: "/programs#education",
      en: "Small, Caring Classrooms",
      ta: "அன்போடு கற்கும் வகுப்பறை",
    },
    health: {
      href: "/programs#health",
      en: "Eye Donation & Vision Camps",
      ta: "கண் தான முகாம் & பார்வை நலன்",
    },
    community: {
      href: "/programs#community",
      en: "Mothers' Kitchen Garden & Seva",
      ta: "தாய்மார்கள் தோட்டம் & சமூக சேவை",
    },
  };
  const fallbackProgram = programMap[category] || programMap.community;

  return {
    ...localMatch,
    ...partner,
    slug,
    category,
    since: partner.since || localMatch?.since || "Active Ally",
    location: partner.location || localMatch?.location || "Tamil Nadu",
    programHref: partner.programHref || localMatch?.programHref || fallbackProgram.href,
    programLabel: partner.programLabel || localMatch?.programLabel || fallbackProgram.en,
    programLabelTa: partner.programLabelTa || localMatch?.programLabelTa || fallbackProgram.ta,
    impact:
      partner.impact ||
      localMatch?.impact ||
      partner.note ||
      "Direct support to Eethal Trust community initiatives.",
    impactTa:
      partner.impactTa ||
      localMatch?.impactTa ||
      partner.note ||
      "ஈதல் அறக்கட்டளையின் சமூகப் பணிகளுக்கு நேரடி ஆதரவு.",
    description:
      partner.description ||
      localMatch?.description ||
      `Standing beside Eethal Trust as a ${partner.sector || "community ally"} — ${partner.note || "supporting children's meals, learning, and local community care in Tamil Nadu"}.`,
    descriptionTa:
      partner.descriptionTa ||
      localMatch?.descriptionTa ||
      `ஈதல் அறக்கட்டளையின் குழந்தைகளின் உணவு, கல்வி மற்றும் சமூக நலப் பணிகளில் ${partner.sectorTa || partner.sector || "பங்காளராக"} தொடர்ந்து துணை நிற்கிறார்கள்.`,
  };
}

function AllyDetailModal({ ally, allAllies, vouchers, onClose, onNavigate }) {
  const { lang } = useLang();
  const isTa = lang === "ta";
  const dragStartY = useRef(null);
  const [dragY, setDragY] = useState(0);

  useEffect(() => {
    if (!ally) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") onNavigate(1);
      if (e.key === "ArrowLeft") onNavigate(-1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [ally, onClose, onNavigate]);

  const relatedVouchers = useMemo(() => {
    if (!ally) return [];
    const direct = vouchers.filter((v) => v.category === ally.category);
    return direct.slice(0, 3);
  }, [ally, vouchers]);

  const index = ally ? allAllies.findIndex((item) => item.slug === ally.slug) : -1;

  const handleTouchStart = (e) => {
    if (!e.touches || e.touches.length !== 1) return;
    const bodyEl = e.currentTarget.querySelector(".ally-detail-body");
    if (bodyEl && bodyEl.scrollTop > 4 && !e.target.closest(".ally-sheet-grip, .ally-detail-head")) {
      return;
    }
    dragStartY.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e) => {
    if (dragStartY.current === null || !e.touches || e.touches.length !== 1) return;
    const dy = e.touches[0].clientY - dragStartY.current;
    if (dy > 0) setDragY(dy);
  };

  const handleTouchEnd = () => {
    if (dragStartY.current === null) return;
    const finalY = dragY;
    dragStartY.current = null;
    if (finalY > 105) {
      triggerHaptic(8);
      setDragY(0);
      onClose();
    } else {
      setDragY(0);
    }
  };

  return (
    <AnimatePresence>
      {ally && (
        <motion.div
          key="ally-backdrop"
          className="ally-detail-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            key={ally.slug}
            role="dialog"
            aria-modal="true"
            aria-labelledby="ally-detail-title"
            className="ally-detail-dialog"
            initial={{ opacity: 0, y: 28, scale: 0.98 }}
            animate={{ opacity: 1, y: dragY, scale: 1 }}
            exit={{ opacity: 0, y: 22, scale: 0.98 }}
            transition={{ duration: dragY > 0 ? 0 : 0.28, ease: EDITORIAL_EASE }}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={() => {
              dragStartY.current = null;
              setDragY(0);
            }}
          >
            <div className="ally-sheet-grip" aria-hidden="true" />

            <div className="ally-detail-head">
              <div>
                <div className="meta-row" style={{ color: "var(--muted)" }}>
                  <span className="tabular">{String(index + 1).padStart(2, "0")} / {String(allAllies.length).padStart(2, "0")}</span>
                  <span className="meta-sep">·</span>
                  <span>{isTa && ally.sectorTa ? ally.sectorTa : ally.sector}</span>
                </div>
                <h2 id="ally-detail-title" className="h-section mt-2" style={{ fontSize: "clamp(1.75rem, 3.2vw, 2.35rem)" }}>
                  {isTa && ally.nameTa ? ally.nameTa : ally.name}
                </h2>
              </div>
              <button
                type="button"
                className="receipt-modal-close"
                aria-label={isTa ? "மூடு" : "Close ally details"}
                onClick={onClose}
              >
                <X size={18} />
              </button>
            </div>

            <div className="ally-detail-body">
              <div className="ally-detail-meta-grid">
                <div className="ally-detail-meta-cell">
                  <Calendar size={14} aria-hidden="true" />
                  <span>
                    {isTa ? "துணை நிற்பது" : "Ally since"} <strong className="tabular">{ally.since}</strong>
                  </span>
                </div>
                <div className="ally-detail-meta-cell">
                  <MapPin size={14} aria-hidden="true" />
                  <span>{ally.location}</span>
                </div>
                <div className="ally-detail-meta-cell">
                  <Handshake size={14} aria-hidden="true" />
                  <span>{isTa ? ally.programLabelTa : ally.programLabel}</span>
                </div>
              </div>

              <div className="ally-detail-impact">
                <div className="kicker kicker-accent">
                  {isTa ? "முக்கியப் பங்களிப்பு" : "Primary Impact"}
                </div>
                <div className="font-display mt-1" style={{ fontSize: "1.35rem", fontWeight: 600, color: "var(--deep)" }}>
                  {isTa ? ally.impactTa : ally.impact}
                </div>
              </div>

              <p className="prose-body" style={{ fontSize: 15, lineHeight: 1.72, color: "var(--ink-soft)" }}>
                {isTa ? ally.descriptionTa : ally.description}
              </p>

              {relatedVouchers.length > 0 && (
                <div className="ally-detail-vouchers">
                  <div className="flex-between" style={{ marginBottom: 10, gap: 10 }}>
                    <span className="kicker" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <ShieldCheck size={14} aria-hidden="true" style={{ color: "var(--forest-accent)" }} />
                      {isTa ? "தொடர்புடைய தணிக்கை ரசீதுகள்" : "Related Open-Ledger Entries"}
                    </span>
                    <Link to="/transparency" className="link-underline" style={{ fontSize: 12.5 }}>
                      {isTa ? "முழுப் பதிவேடு" : "Full ledger"} <ArrowRight size={12} aria-hidden="true" />
                    </Link>
                  </div>
                  <div className="ally-voucher-list">
                    {relatedVouchers.map((v) => (
                      <div key={v.docId || v.id} className="ally-voucher-row">
                        <div style={{ minWidth: 0 }}>
                          <div className="tabular" style={{ fontSize: 11.5, fontWeight: 600, color: "var(--muted)" }}>
                            {v.id} · {v.date}
                          </div>
                          <div style={{ fontSize: 13.5, color: "var(--ink)", marginTop: 2 }}>
                            {v.particulars}
                          </div>
                        </div>
                        <span className="tabular" style={{ fontSize: 13.5, fontWeight: 600, color: "var(--deep)", whiteSpace: "nowrap" }}>
                          {formatInr(v.amountInr)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="ally-detail-actions">
                <Link to={ally.programHref} className="btn btn-outline">
                  {isTa ? "திட்டத்தைப் பார்க்க" : "View supported program"} <ArrowRight size={14} aria-hidden="true" />
                </Link>
                <Link to="/contact?topic=CSR%20Partnership" className="btn btn-primary">
                  {isTa ? "நீங்களும் இணையுங்கள்" : "Partner with us"}
                </Link>
              </div>
            </div>

            {allAllies.length > 1 && (
              <div className="ally-detail-foot">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate(-1)}>
                  <ArrowLeft size={14} aria-hidden="true" /> {isTa ? "முந்தையது" : "Previous ally"}
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => onNavigate(1)}>
                  {isTa ? "அடுத்தது" : "Next ally"} <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function SponsorsPage() {
  const { lang } = useLang();
  const isTa = lang === "ta";
  const showToast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [rawPartners, setRawPartners] = useState(SPONSORS);
  const [vouchers, setVouchers] = useState(LEDGER_ENTRIES);
  const [busyReport, setBusyReport] = useState(false);
  const [activeFilter, setActiveFilter] = useState("all");

  useEffect(() => {
    let active = true;
    fetchPublicSponsors()
      .then((docs) => {
        if (!active || !docs || docs.length === 0) return;
        setRawPartners(docs);
      })
      .catch(() => {
        // Fallback to static SPONSORS
      });
    fetchPublicVouchers()
      .then((docs) => {
        if (!active || !docs || docs.length === 0) return;
        setVouchers(docs);
      })
      .catch(() => {
        // Fallback to static LEDGER_ENTRIES
      });
    return () => {
      active = false;
    };
  }, []);

  const partners = useMemo(() => rawPartners.map(enrichPartner), [rawPartners]);

  const filteredPartners = useMemo(() => {
    if (activeFilter === "all") return partners;
    return partners.filter((p) => p.category === activeFilter);
  }, [partners, activeFilter]);

  const selectedSlug = searchParams.get("ally") || "";
  const selectedAlly = useMemo(
    () => (selectedSlug ? partners.find((p) => p.slug === selectedSlug) || null : null),
    [partners, selectedSlug]
  );

  function openAlly(partner) {
    triggerHaptic(6);
    const next = new URLSearchParams(searchParams);
    next.set("ally", partner.slug || allySlug(partner.name));
    setSearchParams(next, { replace: false });
  }

  function closeAlly() {
    const next = new URLSearchParams(searchParams);
    next.delete("ally");
    setSearchParams(next, { replace: true });
  }

  function navigateAlly(delta) {
    if (!selectedAlly || partners.length < 2) return;
    const idx = partners.findIndex((p) => p.slug === selectedAlly.slug);
    const nextIdx = (idx + delta + partners.length) % partners.length;
    openAlly(partners[nextIdx]);
  }

  async function handleDownloadReport() {
    if (busyReport) return;
    setBusyReport(true);
    try {
      await exportCsrAnnualReportPdf({ vouchers, sponsors: partners });
      showToast("CSR Partner & Annual Report PDF downloaded");
    } catch {
      showToast("Unable to generate report PDF");
    } finally {
      setBusyReport(false);
    }
  }

  return (
    <main id="main" className="page-shell page-shell--flush-bottom" tabIndex={-1}>
      <section className="container">
        <RevealBlock className="flex-between" style={{ alignItems: "flex-start", gap: 16 }}>
          <div>
            <div className="flex-row" style={{ gap: 12 }}>
              <span className="kicker kicker-accent">
                {isTa ? "நல்ல மனங்கள் ஒன்றாக" : "Allies & Friends"}
              </span>
              <BotanicalArc />
            </div>
            <h1 className="h-display mt-3" style={{ fontSize: "clamp(2.4rem, 4.6vw, 4rem)", maxWidth: "18ch" }}>
              {isTa ? "அன்போடு துணை நிற்பவர்கள்" : "Allies standing beside us"}
            </h1>
            <p className="prose-body mt-4">
              {isTa
                ? "நமது குழந்தைகளின் ஒளிமயமான நாளையிற்காகக் கைகோர்க்கும் நல்லவர்கள். எந்த ஒரு நிறுவனத்தையும் தட்டி முழு விவரம் அறியலாம்."
                : "Local cooperatives, clinics, and companies keeping our courtyard warm. Select any ally below for full partnership details and linked ledger entries."}
            </p>
            <div className="flex-row mt-5">
              <button
                type="button"
                className="btn btn-dark btn-sm"
                disabled={busyReport}
                onClick={handleDownloadReport}
              >
                <FileText size={15} aria-hidden="true" />
                {busyReport
                  ? isTa ? "PDF உருவாகிறது…" : "Generating PDF…"
                  : isTa ? "ஆண்டு அறிக்கை PDF" : "Download CSR & Annual Report PDF"}
              </button>
              <Link to="/programs#campus-map" className="link-underline">
                {isTa ? "வளாக வரைபடம்" : "Explore interactive campus map"} <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </div>
          <LanguageToggle compact />
        </RevealBlock>
      </section>

      <div className="mt-8">
        <SponsorMarquee onSelectAlly={openAlly} />
      </div>

      <section className="band band-ivory">
        <div className="container">
          <div className="ally-filter-bar" role="tablist" aria-label={isTa ? "பங்காளர் பிரிவுகள்" : "Filter allies by sector"}>
            {SECTOR_FILTERS.map((filter) => {
              const active = activeFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`seg-btn${active ? " active" : ""}`}
                  onClick={() => setActiveFilter(filter.id)}
                >
                  {isTa ? filter.labelTa : filter.labelEn}
                </button>
              );
            })}
          </div>

          <div className="grid-3 mt-6">
            {filteredPartners.map((partner, idx) => {
              const displayName = isTa && partner.nameTa ? partner.nameTa : partner.name;
              const sector = isTa && partner.sectorTa ? partner.sectorTa : partner.sector;
              const isSelected = selectedAlly?.slug === partner.slug;
              return (
                <motion.div
                  key={`${activeFilter}-${partner.docId || partner.slug}`}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.28,
                    delay: Math.min(idx * 0.04, 0.2),
                    ease: EDITORIAL_EASE,
                  }}
                >
                  <button
                    type="button"
                    className={`surface-soft ally-card stack-sm${isSelected ? " is-selected" : ""}`}
                    onClick={() => openAlly(partner)}
                    aria-label={`${displayName} — ${isTa ? "முழு விவரம் பார்க்க" : "View full ally profile"}`}
                  >
                    <div className="flex-between" style={{ width: "100%" }}>
                      <div className="meta-row">
                        <span className="tabular">{String(idx + 1).padStart(2, "0")}</span>
                        <span className="meta-sep">·</span>
                        <span>{sector}</span>
                      </div>
                      <span className="tabular" style={{ fontSize: 11.5, fontWeight: 600, color: "var(--muted)" }}>
                        {partner.since}
                      </span>
                    </div>
                    <h2 className="h-card" style={{ fontSize: "1.45rem", textAlign: "left" }}>{displayName}</h2>
                    <p style={{ fontSize: 13.5, color: "var(--ink-soft)", textAlign: "left", lineHeight: 1.55 }}>
                      {isTa ? partner.impactTa : partner.impact}
                    </p>
                    <div className="ally-card-foot">
                      <span>{partner.location}</span>
                      <span className="ally-card-cta">
                        {isTa ? "விவரம்" : "View details"} <ArrowRight size={13} aria-hidden="true" />
                      </span>
                    </div>
                  </button>
                </motion.div>
              );
            })}
          </div>

          <RevealBlock className="surface-ochre mt-8 flex-between ed-frame" style={{ gap: 24, flexWrap: "wrap" }}>
            <BotanicalLeafSilhouetteSvg className="ph3-csr-leaf" color="var(--forest-accent)" opacity={0.08} />
            <div className="ed-layer-content">
              <div className="kicker">{isTa ? "நிறுவனப் பங்களிப்பு (CSR)" : "CSR Partnership"}</div>
              <h2 className="h-card mt-2">
                {isTa ? "நல்ல மாற்றத்திற்கு கைகோருங்கள்" : "Walk with us on a lasting cause"}
              </h2>
              <p style={{ fontSize: 14, color: "var(--ink-soft)", maxWidth: "56ch", marginTop: 6 }}>
                {isTa
                  ? "ஆண்டு அறிக்கை PDF-ஐப் பதிவிறக்கவும் அல்லது நேரில் வந்து பாருங்கள்."
                  : "Download our 2-page annual report PDF or visit our courtyard in person."}
              </p>
            </div>
            <div className="flex-row ed-layer-content">
              <button type="button" className="btn btn-outline" disabled={busyReport} onClick={handleDownloadReport}>
                <FileText size={15} aria-hidden="true" />
                {isTa ? "ஆண்டு அறிக்கை PDF" : "Annual Report PDF"}
              </button>
              <Link to="/contact?topic=CSR%20Partnership" className="btn btn-primary">
                {isTa ? "CSR தொடர்பு" : "Start CSR enquiry"} <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </RevealBlock>
        </div>
      </section>

      <OurImpactStatsSection />

      <SponsorshipHelpsChildBand />

      <section className="band band-celadon" aria-label={isTa ? "ஆதரவாளர்களின் கதைகள்" : "Supporter stories"}>
        <div className="container">
          <RevealBlock style={{ marginBottom: 28 }}>
            <div className="flex-row" style={{ gap: 12 }}>
              <span className="kicker kicker-accent">
                {isTa ? "மனதிலிருந்து வரும் வார்த்தைகள்" : "From Our Regular Supporters"}
              </span>
              <BotanicalArc />
            </div>
            <h2 className="h-section mt-3">
              {isTa ? "அன்பின் சின்னச் சாட்சிகள்" : "Stories of kindness that stay"}
            </h2>
            <GouacheBrushUnderlineSvg className="ph3-brush-tight" opacity={0.56} />
          </RevealBlock>
          <TestimonialCarousel />
        </div>
      </section>

      <AllyDetailModal
        ally={selectedAlly}
        allAllies={partners}
        vouchers={vouchers}
        onClose={closeAlly}
        onNavigate={navigateAlly}
      />
    </main>
  );
}
