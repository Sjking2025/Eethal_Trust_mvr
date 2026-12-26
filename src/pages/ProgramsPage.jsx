import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { PROGRAMS } from "../data/trustData";
import { CampusMap } from "../components/CampusMap";
import { LanguageToggle, useLang } from "../lib/i18n";
import {
  BotanicalArc,
  EditorialRuleDraw,
  ParallaxFrame,
  RevealBlock,
} from "../components/MotionPrimitives";
import { OurImpactStatsSection } from "../components/ImpactShowcaseSections";
import {
  CornerDotMatrixSvg,
  EditorialRingArc,
  GouacheBrushUnderlineSvg,
} from "../components/EditorialGraphics";

export function ProgramsPage() {
  const { lang } = useLang();
  const isTa = lang === "ta";
  return (
    <main id="main" className="page-shell page-shell--flush-bottom" tabIndex={-1}>
      <section className="container">
        <RevealBlock className="flex-between" style={{ alignItems: "flex-start", gap: 16 }}>
          <div>
            <div className="flex-row" style={{ gap: 12 }}>
              <span className="kicker kicker-accent">
                {isTa ? "தினசரி அன்பும் அக்கறையும்" : "Daily Care · Mon – Sat"}
              </span>
              <BotanicalArc />
            </div>
            <h1 className="h-display mt-3" style={{ fontSize: "clamp(2.4rem, 4.6vw, 4rem)", maxWidth: "18ch" }}>
              {isTa ? "ஒவ்வொரு நாளையும் ஒளிரச் செய்யும் பணிகள்" : "Simple care, every single day"}
            </h1>
            <GouacheBrushUnderlineSvg opacity={0.62} />
            <p className="prose-body mt-4">
              {isTa
                ? "கல்வி, சூடான உணவு, அன்பான சூழல் — இதுவே எங்கள் ஈதல் அறக்கட்டளை."
                : "Classrooms, warm food, and genuine care — that is Eethal Trust."}
            </p>
          </div>
          <LanguageToggle compact />
        </RevealBlock>

        <RevealBlock delay={0.12} className="mt-8" style={{ scrollMarginTop: 96 }}>
          <div id="campus-map">
            <CampusMap />
          </div>
        </RevealBlock>
      </section>

      <OurImpactStatsSection className="mt-8" />

      <div>
        {PROGRAMS.map((program, idx) => (
          <section key={program.id} id={program.id} className={`band ${program.tone} ed-frame`}>
            {idx % 2 === 0 ? (
              <CornerDotMatrixSvg className="ph3-band-dots" cols={6} rows={4} color="var(--terracotta)" opacity={0.12} />
            ) : (
              <EditorialRingArc tone="terracotta" position="top-left" className="ph3-band-ring" />
            )}
            <div className="container ed-layer-content">
              <div className="grid-2" style={{ alignItems: "center" }}>
                <div style={{ order: idx % 2 === 1 ? 2 : 1 }}>
                  <ParallaxFrame
                    src={program.image}
                    alt={isTa && program.titleTa ? program.titleTa : program.title}
                    aspectRatio="4 / 3"
                    strength={24}
                  />
                </div>
                <RevealBlock
                  className="stack-md"
                  style={{ order: idx % 2 === 1 ? 1 : 2 }}
                  delay={0.08}
                >
                  <div className="kicker">
                    {`${String(idx + 1).padStart(2, "0")}. ${program.time}`}
                  </div>
                  <h2 className="h-section">
                    {isTa && program.titleTa ? program.titleTa : program.title}
                  </h2>
                  <p className="prose-body">
                    {isTa && program.summaryTa ? program.summaryTa : program.summary}
                  </p>
                  <EditorialRuleDraw />
                  <ul style={{ paddingLeft: 18, display: "flex", flexDirection: "column", gap: 10, color: "var(--ink-soft)", fontSize: 14.5 }}>
                    {(isTa && program.detailsTa ? program.detailsTa : program.details).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                  <div className="flex-row mt-2">
                    <Link
                      to={`/donate?fund=${program.id === "library" ? "education" : program.id}`}
                      className="btn btn-primary"
                    >
                      {isTa ? "இதற்கு உதவுங்கள்" : "Support this care"}
                    </Link>
                    <Link to="/transparency" className="link-underline">
                      {isTa ? "கணக்கைப் பார்" : "See open books"} <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  </div>
                </RevealBlock>
              </div>
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
