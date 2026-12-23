import React, { useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Clock, MapPin, Users } from "lucide-react";
import { MEDIA } from "../data/trustData";
import { useLang } from "../lib/i18n";
import { EDITORIAL_EASE } from "./MotionPrimitives";

const CAMPUS_WINGS = [
  {
    id: "gate",
    num: "01",
    time: "07:00",
    labelEn: "Banyan Gate & Courtyard",
    labelTa: "ஆலமர வாயில் & முற்றம்",
    titleEn: "Where ten hamlets meet each dawn",
    titleTa: "பத்து கிராமங்கள் சங்கமிக்கும் காலை முற்றம்",
    descEn: "Ten hamlets meet under the banyan shade each morning.",
    descTa: "பத்து கிராமக் குழந்தைகள் தினமும் காலையில் அன்போடு கூடும் இடம்.",
    statEn: "342 children · 10 hamlets",
    statTa: "342 குழந்தைகள் · 10 கிராமங்கள்",
    image: MEDIA.courtyard,
    link: "/programs",
    ctaEn: "See daily rhythm",
    ctaTa: "தினசரி அட்டவணை",
    pin: { x: 165, y: 315 },
    color: "#1E352B",
  },
  {
    id: "classroom",
    num: "02",
    time: "09:00",
    labelEn: "Primary Classroom Wing",
    labelTa: "தொடக்கக் கல்விப் பிரிவு",
    titleEn: "Small rooms, 18 students per educator",
    titleTa: "18 மாணவர்களுக்கு ஒரு ஆசிரியர்",
    descEn: "Small rooms, kind teachers, uniforms and books for all.",
    descTa: "18 குழந்தைகளுக்கு ஒரு அன்பான ஆசிரியர். இலவச புத்தகங்கள், சீருடை.",
    statEn: "9 teachers · 32% of budget",
    statTa: "9 ஆசிரியர்கள் · 32% பட்ஜெட்",
    image: MEDIA.classroom,
    link: "/programs#education",
    ctaEn: "See classrooms",
    ctaTa: "வகுப்பறை பார்",
    pin: { x: 300, y: 155 },
    color: "#2D5A45",
  },
  {
    id: "kitchen",
    num: "03",
    time: "12:30",
    labelEn: "Veranda Nutrition Kitchen",
    labelTa: "திண்ணை சத்துணவு சமையலறை",
    titleEn: "Hot weighed meals cooked fresh daily",
    titleTa: "நாள்தோறும் சமைக்கப்படும் சூடான மதிய உணவு",
    descEn: "Warm home-style lunch cooked fresh every day, ₹32 a plate.",
    descTa: "நாள்தோறும் அன்போடு சமைக்கும் சூடான மதிய உணவு, வெறும் ₹32.",
    statEn: "338 meals/day · ₹32",
    statTa: "338 உணவுகள்/நாள் · ₹32",
    image: MEDIA.kitchen,
    link: "/donate?tier=tier-meals-day",
    ctaEn: "Give 50 meals",
    ctaTa: "50 உணவுகள் வழங்க",
    pin: { x: 525, y: 150 },
    color: "#C28725",
  },
  {
    id: "library",
    num: "04",
    time: "15:00",
    labelEn: "Reading Room & Arts Hall",
    labelTa: "வாசிப்பு அறை & கலைக்கூடம்",
    titleEn: "1,240 bilingual books & watercolors",
    titleTa: "1,240 இருமொழி புத்தகங்கள் & ஓவியம்",
    descEn: "Stories, clay art, and a safe table to read after school.",
    descTa: "கதைப் புத்தகங்கள், ஓவியம், சிரிப்பு நிறைந்த பாதுகாப்பான அறை.",
    statEn: "1,240 books · Fri club",
    statTa: "1,240 நூல்கள் · வெள்ளி நூலகம்",
    image: MEDIA.arts,
    link: "/programs#library",
    ctaEn: "See library",
    ctaTa: "நூலகம் பார்",
    pin: { x: 560, y: 295 },
    color: "#4B7B7E",
  },
  {
    id: "garden",
    num: "05",
    time: "17:00",
    labelEn: "Mothers' Terrace Garden",
    labelTa: "தாய்மார்கள் இயற்கை தோட்டம்",
    titleEn: "Organic greens & self-help livelihoods",
    titleTa: "இயற்கை காய்கறிகள் & மகளிர் வாழ்வாதாரம்",
    descEn: "18 local mothers grow fresh greens and support their homes.",
    descTa: "18 தாய்மார்கள் வளர்க்கும் கீரை, குழந்தைகளின் உணவாகிறது.",
    statEn: "18 mothers · 40% supply",
    statTa: "18 தாய்மார்கள் · 40% கீரை",
    image: MEDIA.harvest,
    link: "/programs#community",
    ctaEn: "See garden",
    ctaTa: "தோட்டம் பார்",
    pin: { x: 350, y: 365 },
    color: "#B35334",
  },
  {
    id: "ledger",
    num: "06",
    time: "18:30",
    labelEn: "Open Ledger & Study Desk",
    labelTa: "திறந்த பதிவேடு & மாலை வகுப்பு",
    titleEn: "Every rupee reconciled in daylight",
    titleTa: "ஒவ்வொரு ரூபாயின் வெளிப்படையான கணக்கு",
    descEn: "Every rupee tracked openly, plus evening exam mentoring.",
    descTa: "ஒவ்வொரு ரூபாயின் வெளிப்படையான கணக்கும் மாலை படிப்பு மையமும்.",
    statEn: "86% direct · Audited",
    statTa: "86% நேரடிப் பயன் · தணிக்கை",
    image: MEDIA.evening,
    link: "/transparency",
    ctaEn: "See open books",
    ctaTa: "கணக்கைப் பார்",
    pin: { x: 705, y: 240 },
    color: "#1E352B",
  },
];

export function CampusMap() {
  const { lang } = useLang();
  const [activeId, setActiveId] = useState("classroom");
  const active = CAMPUS_WINGS.find((w) => w.id === activeId) || CAMPUS_WINGS[0];

  return (
    <div className="campus-map-shell">
      <div className="campus-map-board">
        <div className="flex-between" style={{ marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
          <div>
            <div className="kicker">
              {lang === "ta" ? "ஊடாடும் வளாக வரைபடம்" : "Interactive Campus Courtyard Map"}
            </div>
            <p style={{ fontSize: 13, color: "var(--muted)", marginTop: 2 }}>
              {lang === "ta"
                ? "ஒவ்வொரு பகுதியையும் அறிய வரைபடத்தின் எண்களைக் கிளிக் செய்யவும்."
                : "Select any numbered wing stop to inspect daily schedules, costs, and photographs."}
            </p>
          </div>
          <span className="tabular" style={{ fontSize: 12, color: "var(--muted)" }}>
            {lang === "ta" ? "6 நிறுத்தங்கள் · மடிப்பாக்கம் வளாகம்" : "6 stops · Madipakkam Campus"}
          </span>
        </div>

        <svg
          viewBox="0 0 820 460"
          className="campus-map-svg"
          role="img"
          aria-label="Illustrated clickable campus map of Eethal Trust showing six courtyard wings"
        >
          {/* Grounds background */}
          <rect x="0" y="0" width="820" height="460" rx="8" fill="#DCE6D8" />
          {/* Outer boundary wall */}
          <rect
            x="24"
            y="24"
            width="772"
            height="412"
            rx="6"
            fill="#E8EFE5"
            stroke="#9EB09A"
            strokeWidth="2"
            strokeDasharray="6 5"
          />

          {/* Soft stone courtyard path network */}
          <path
            d="M 90 315 Q 210 315 260 250 T 430 235 T 620 245 L 705 240"
            fill="none"
            stroke="#F8F7F2"
            strokeWidth="28"
            strokeLinecap="round"
          />
          <path
            d="M 300 155 L 300 240 M 525 150 L 495 235 M 350 365 L 390 250 M 560 295 L 545 245"
            fill="none"
            stroke="#F8F7F2"
            strokeWidth="20"
            strokeLinecap="round"
          />

          {/* Decorative greenery / organic garden beds */}
          <g fill="#C6D6C1" stroke="#8FA38B" strokeWidth="1">
            <rect x="245" y="335" width="210" height="68" rx="8" />
            <line x1="258" y1="354" x2="442" y2="354" stroke="#8FA38B" strokeDasharray="4 4" />
            <line x1="258" y1="372" x2="442" y2="372" stroke="#8FA38B" strokeDasharray="4 4" />
            <line x1="258" y1="390" x2="442" y2="390" stroke="#8FA38B" strokeDasharray="4 4" />
          </g>

          {/* Architectural Wing Footprints */}
          {/* Primary Classroom Wing */}
          <g>
            <rect x="200" y="78" width="205" height="90" rx="5" fill="#F8F7F2" stroke="#1E352B" strokeWidth="1.6" />
            <rect x="200" y="78" width="205" height="18" rx="4" fill="#2D5A45" opacity="0.22" />
            <text x="302" y="128" textAnchor="middle" fill="#1E352B" fontSize="13" fontWeight="600">
              Primary Classrooms
            </text>
            <text x="302" y="144" textAnchor="middle" fill="#506257" fontSize="10.5">
              Grades 1–10 · Rooms 1–6
            </text>
          </g>

          {/* Midday Veranda Kitchen */}
          <g>
            <rect x="442" y="74" width="166" height="92" rx="5" fill="#FAF4E6" stroke="#8F6012" strokeWidth="1.6" />
            <rect x="442" y="74" width="166" height="18" rx="4" fill="#C28725" opacity="0.28" />
            <text x="525" y="124" textAnchor="middle" fill="#1E352B" fontSize="13" fontWeight="600">
              Veranda Kitchen
            </text>
            <text x="525" y="140" textAnchor="middle" fill="#6F5624" fontSize="10.5">
              Dining Mats · Grain Store
            </text>
          </g>

          {/* Reading Room & Library */}
          <g>
            <rect x="485" y="274" width="150" height="84" rx="5" fill="#EBF0EE" stroke="#4B7B7E" strokeWidth="1.6" />
            <text x="560" y="320" textAnchor="middle" fill="#1E352B" fontSize="13" fontWeight="600">
              Reading Room
            </text>
            <text x="560" y="336" textAnchor="middle" fill="#465D5C" fontSize="10.5">
              Library & Arts Hall
            </text>
          </g>

          {/* Open Ledger & Evening Desk */}
          <g>
            <rect x="652" y="182" width="110" height="116" rx="5" fill="#F8F7F2" stroke="#1E352B" strokeWidth="1.6" />
            <text x="707" y="232" textAnchor="middle" fill="#1E352B" fontSize="12.5" fontWeight="600">
              Ledger Desk
            </text>
            <text x="707" y="248" textAnchor="middle" fill="#506257" fontSize="10">
              Accounts &
            </text>
            <text x="707" y="261" textAnchor="middle" fill="#506257" fontSize="10">
              Study Circle
            </text>
          </g>

          {/* Banyan Tree & Entry Gate */}
          <g>
            <circle cx="152" cy="242" r="46" fill="#BFD1B8" stroke="#2D5A45" strokeWidth="1.2" opacity="0.85" />
            <circle cx="176" cy="256" r="32" fill="#A9C2A0" opacity="0.8" />
            <circle cx="142" cy="260" r="24" fill="#9BB691" opacity="0.7" />
            <text x="155" y="246" textAnchor="middle" fill="#1E352B" fontSize="11" fontWeight="600">
              Banyan
            </text>
            <text x="155" y="259" textAnchor="middle" fill="#1E352B" fontSize="10">
              Shade
            </text>
            <rect x="46" y="294" width="60" height="42" rx="4" fill="#F8F7F2" stroke="#B35334" strokeWidth="1.6" />
            <text x="76" y="319" textAnchor="middle" fill="#8C3D24" fontSize="10.5" fontWeight="600">
              GATE
            </text>
          </g>

          {/* Compass rose */}
          <g transform="translate(752, 68)" opacity="0.7">
            <circle cx="0" cy="0" r="20" fill="#F8F7F2" stroke="#8FA38B" strokeWidth="1" />
            <path d="M0 -13 L4 0 L0 -2 L-4 0 Z" fill="#B35334" />
            <path d="M0 13 L4 0 L0 2 L-4 0 Z" fill="#506257" />
            <text x="0" y="-17" textAnchor="middle" fill="#1E352B" fontSize="8" fontWeight="700">N</text>
          </g>

          {/* South Terrace Garden label */}
          <text x="350" y="421" textAnchor="middle" fill="#506257" fontSize="11" fontWeight="500">
            South Terrace · Mothers' Organic Kitchen Garden
          </text>

          {/* Clickable Wing Pins */}
          {CAMPUS_WINGS.map((wing) => {
            const isSelected = wing.id === activeId;
            return (
              <g
                key={wing.id}
                transform={`translate(${wing.pin.x}, ${wing.pin.y})`}
                onClick={() => setActiveId(wing.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setActiveId(wing.id);
                  }
                }}
                role="button"
                tabIndex={0}
                aria-label={`${wing.num} ${wing.labelEn}`}
                aria-pressed={isSelected}
                style={{ cursor: "pointer", outline: "none" }}
              >
                {isSelected && (
                  <circle cx="0" cy="0" r="26" fill={wing.color} opacity="0.18" />
                )}
                <circle
                  cx="0"
                  cy="0"
                  r={isSelected ? 20 : 16}
                  fill={isSelected ? "#B35334" : wing.color}
                  stroke="#F8F7F2"
                  strokeWidth="2.5"
                />
                <text
                  x="0"
                  y="4.5"
                  textAnchor="middle"
                  fill="#F8F7F2"
                  fontSize="11.5"
                  fontWeight="700"
                >
                  {wing.num}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Accessible quick-jump wing strip */}
        <div className="campus-map-tabs" role="tablist" aria-label="Campus wing stops">
          {CAMPUS_WINGS.map((wing) => (
            <button
              key={wing.id}
              type="button"
              role="tab"
              aria-selected={wing.id === activeId}
              className={`campus-wing-btn${wing.id === activeId ? " active" : ""}`}
              onClick={() => setActiveId(wing.id)}
            >
              <span className="tabular" style={{ opacity: 0.7 }}>{wing.num}</span>
              <span>{lang === "ta" ? wing.labelTa : wing.labelEn}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Selected Wing Detail Panel */}
      <aside className="surface campus-map-detail" aria-live="polite" style={{ overflow: "hidden" }}>
        <AnimatePresence mode="wait">
          <motion.div
            key={active.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.34, ease: EDITORIAL_EASE }}
          >
            <div className="tour-photo-frame" style={{ aspectRatio: "16 / 10" }}>
              <img
                src={active.image}
                alt={lang === "ta" ? active.labelTa : active.labelEn}
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="stack-sm mt-4">
              <div className="meta-row">
                <span className="flex-row" style={{ gap: 5 }}>
                  <Clock size={13} aria-hidden="true" />
                  <span className="tabular">{active.time}</span>
                </span>
                <span className="meta-sep">·</span>
                <span className="flex-row" style={{ gap: 5 }}>
                  <MapPin size={13} aria-hidden="true" />
                  <span>{lang === "ta" ? active.labelTa : active.labelEn}</span>
                </span>
              </div>
              <h3 className="h-card" style={{ fontSize: "1.55rem" }}>
                {lang === "ta" ? active.titleTa : active.titleEn}
              </h3>
              <p style={{ fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.6 }}>
                {lang === "ta" ? active.descTa : active.descEn}
              </p>
              <div
                className="flex-row"
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: "var(--forest-accent)",
                  paddingTop: 10,
                  borderTop: "1px solid var(--rule)",
                }}
              >
                <Users size={14} aria-hidden="true" />
                <span>{lang === "ta" ? active.statTa : active.statEn}</span>
              </div>
              <div className="mt-2">
                <Link to={active.link} className="btn btn-primary btn-sm">
                  {lang === "ta" ? active.ctaTa : active.ctaEn}
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </aside>
    </div>
  );
}
