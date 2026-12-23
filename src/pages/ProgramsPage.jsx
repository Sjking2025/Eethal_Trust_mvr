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

export function ProgramsPage() {
  const { lang } = useLang();
  return (
    <main id="main" className="page-shell" tabIndex={-1}>
      <section className="container">
        <RevealBlock className="flex-between" style={{ alignItems: "flex-start", gap: 16 }}>
          <div>
            <div className="flex-row" style={{ gap: 12 }}>
              <span className="kicker kicker-accent">
                {lang === "ta" ? "தினசரி செயல்பாடுகள் · திங்கள் முதல் சனி வரை" : "Daily Operations · Monday to Saturday"}
              </span>
              <BotanicalArc />
            </div>
            <h1 className="h-display mt-3" style={{ fontSize: "clamp(2.4rem, 4.6vw, 4rem)", maxWidth: "18ch" }}>
              {lang === "ta" ? "ஒவ்வொரு நாளையும் வடிவமைக்கும் செயல்பாடுகள்" : "Steady pillars shaping each day"}
            </h1>
            <p className="prose-body mt-4">
              Rather than short-term campaigns, Ankur Seva Trust runs an integrated campus rhythm
              where classroom learning, hot midday meals, reading hours, mothers' organic gardens,
              and preventive health camps reinforce one another every week.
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

      <div className="mt-8">
        {PROGRAMS.map((program, idx) => (
          <section key={program.id} id={program.id} className={`band ${program.tone}`}>
            <div className="container">
              <div className="grid-2" style={{ alignItems: "center" }}>
                <div style={{ order: idx % 2 === 1 ? 2 : 1 }}>
                  <ParallaxFrame
                    src={program.image}
                    alt={program.title}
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
                    {String(idx + 1).padStart(2, "0")}. {program.time}
                  </div>
                  <h2 className="h-section">{program.title}</h2>
                  <p className="prose-body">{program.summary}</p>
                  <EditorialRuleDraw />
                  <ul style={{ paddingLeft: 18, display: "flex", flexDirection: "column", gap: 10, color: "var(--ink-soft)", fontSize: 14.5 }}>
                    {program.details.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                  <div className="flex-row mt-2">
                    <Link
                      to={`/donate?fund=${program.id === "library" || program.id === "health" ? "education" : program.id}`}
                      className="btn btn-primary"
                    >
                      Support this program
                    </Link>
                    <Link to="/transparency" className="link-underline">
                      Inspect vouchers <ArrowRight size={14} aria-hidden="true" />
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
