import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, FileText } from "lucide-react";
import { LEDGER_ENTRIES, SPONSORS } from "../data/trustData";
import { fetchPublicSponsors, fetchPublicVouchers } from "../lib/trustStore";
import { exportCsrAnnualReportPdf } from "../lib/ledgerExport";
import { LanguageToggle, useLang } from "../lib/i18n";
import { SponsorMarquee } from "../components/SponsorMarquee";
import { useToast } from "../components/Shell";
import {
  BotanicalArc,
  RevealBlock,
  StaggerGroup,
  StaggerItem,
} from "../components/MotionPrimitives";

export function SponsorsPage() {
  const { lang } = useLang();
  const showToast = useToast();
  const [partners, setPartners] = useState(SPONSORS);
  const [vouchers, setVouchers] = useState(LEDGER_ENTRIES);
  const [busyReport, setBusyReport] = useState(false);

  useEffect(() => {
    let active = true;
    fetchPublicSponsors()
      .then((docs) => {
        if (!active || !docs || docs.length === 0) return;
        setPartners(docs);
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
    <main id="main" className="page-shell" tabIndex={-1}>
      <section className="container">
        <RevealBlock className="flex-between" style={{ alignItems: "flex-start", gap: 16 }}>
          <div>
            <div className="flex-row" style={{ gap: 12 }}>
              <span className="kicker kicker-accent">
                {lang === "ta" ? "சமூக நம்பிக்கை & நிறுவனக் கூட்டாளர்கள்" : "Social Proof & Institutional Allies"}
              </span>
              <BotanicalArc />
            </div>
            <h1 className="h-display mt-3" style={{ fontSize: "clamp(2.4rem, 4.6vw, 4rem)", maxWidth: "18ch" }}>
              {lang === "ta" ? "முற்றத்தின் அருகில் நிற்கும் கூட்டாளர்கள்" : "Partners standing beside the courtyard"}
            </h1>
            <p className="prose-body mt-4">
              Local cooperatives, corporate CSR teams, solar engineers, and pediatric clinics sustain
              our daily operations with materials, expertise, and multi-year grants.
            </p>
            <div className="flex-row mt-5">
              <button
                type="button"
                className="btn btn-dark btn-sm"
                disabled={busyReport}
                onClick={handleDownloadReport}
              >
                <FileText size={15} aria-hidden="true" />
                {busyReport ? "Generating PDF…" : "Download CSR & Annual Report PDF"}
              </button>
              <Link to="/programs#campus-map" className="link-underline">
                Explore interactive campus map <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </div>
          <LanguageToggle compact />
        </RevealBlock>
      </section>

      <div className="mt-8">
        <SponsorMarquee />
      </div>

      <section className="band band-ivory">
        <div className="container">
          <StaggerGroup className="grid-3">
            {partners.map((partner, idx) => {
              const displayName = lang === "ta" && partner.nameTa ? partner.nameTa : partner.name;
              return (
                <StaggerItem key={partner.docId || partner.name} className="surface-soft stack-sm">
                  <div className="meta-row">
                    <span className="tabular">{String(idx + 1).padStart(2, "0")}</span>
                    <span className="meta-sep">·</span>
                    <span>{partner.sector}</span>
                  </div>
                  <h2 className="h-card" style={{ fontSize: "1.45rem" }}>{displayName}</h2>
                  <p style={{ fontSize: 13.5, color: "var(--ink-soft)" }}>{partner.note}</p>
                </StaggerItem>
              );
            })}
          </StaggerGroup>

          <RevealBlock className="surface-ochre mt-8 flex-between" style={{ gap: 24, flexWrap: "wrap" }}>
            <div>
              <div className="kicker">Corporate Social Responsibility (CSR)</div>
              <h2 className="h-card mt-2">Explore a CSR partnership or campus audit visit</h2>
              <p style={{ fontSize: 14, color: "var(--ink-soft)", maxWidth: "56ch", marginTop: 6 }}>
                Download our 2-page live CSR-1 & Annual Impact Report PDF above, or request a
                quarterly voucher pack ahead of any grant commitment.
              </p>
            </div>
            <div className="flex-row">
              <button type="button" className="btn btn-outline" disabled={busyReport} onClick={handleDownloadReport}>
                <FileText size={15} aria-hidden="true" />
                Annual Report PDF
              </button>
              <Link to="/contact?topic=CSR%20Partnership" className="btn btn-primary">
                Start CSR enquiry <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </RevealBlock>
        </div>
      </section>
    </main>
  );
}
