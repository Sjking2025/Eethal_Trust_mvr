import React from "react";
import {
  BadgePercent,
  BookOpen,
  Crown,
  FileBarChart2,
  GraduationCap,
  Heart,
  HeartHandshake,
  ShieldCheck,
  Sparkles,
  Sprout,
  TrendingUp,
  Users,
  Utensils,
} from "lucide-react";
import { useLang } from "../lib/i18n";
import { RevealBlock, StaggerGroup, StaggerItem } from "./MotionPrimitives";
import {
  BotanicalLeafSilhouetteSvg,
  CornerDotMatrixSvg,
  EditorialRingArc,
  SparkleAccentSvg,
} from "./EditorialGraphics";

const SPONSORSHIP_BENEFITS = [
  {
    id: "meet-child",
    tone: "warm",
    badge: "dark",
    Icon: Users,
    titleEn: "Meet Your Sponsored Cohort",
    titleTa: "குழந்தைகளுடன் அன்பின் இணைப்பு",
    descEn: "Connect with our campus learning courtyard and witness the human story behind your gift.",
    descTa: "எங்கள் வளாகக் கற்றல் முற்றத்துடன் இணைந்து உங்கள் ஆதரவின் நேரடி மாற்றத்தைக் காணலாம்.",
  },
  {
    id: "regular-updates",
    tone: "cool",
    badge: "accent",
    Icon: FileBarChart2,
    titleEn: "Receive Regular Updates",
    titleTa: "தொடர் வளர்ச்சித் தகவல்கள்",
    descEn: "Follow term milestones, kitchen logs, and classroom progress shared transparently.",
    descTa: "பருவக் கல்வி முன்னேற்றம், உணவுப் பதிவுகள் மற்றும் செயல்பாடுகளைத் தொடர்ந்து அறியலாம்.",
  },
  {
    id: "tax-benefits",
    tone: "warm",
    badge: "dark",
    Icon: BadgePercent,
    titleEn: "Enjoy Section 80G Benefits",
    titleTa: "பிரிவு 80G வரிச் சலுகை",
    descEn: "Eligible Indian contributions receive verifiable receipts valid for Section 80G deductions.",
    descTa: "தகுதியான இந்திய நன்கொடைகளுக்குப் பிரிவு 80G வரி விலக்குப் பெறக்கூடிய ரசீது வழங்கப்படும்.",
  },
  {
    id: "guiding-light",
    tone: "cool",
    badge: "accent",
    Icon: Sparkles,
    titleEn: "Be Their Guiding Light",
    titleTa: "எதிர்காலத்தின் வழிகாட்டியாகுங்கள்",
    descEn: "Play an active, steady role in keeping meals, books, and care beside every student.",
    descTa: "ஒவ்வொரு மாணவரின் உணவு, புத்தகம் மற்றும் பாதுகாப்பான நாளையிற்குத் துணை நிற்கலாம்.",
  },
];

const IMPACT_GRID_METRICS = [
  {
    id: "students",
    Icon: ShieldCheck,
    value: "342",
    descEn: "Children learning daily across morning classrooms and evening study circles.",
    descTa: "காலை வகுப்புகளிலும் மாலைப் படிப்பு வட்டத்திலும் தினமும் கற்கும் குழந்தைகள்.",
  },
  {
    id: "meals",
    Icon: Utensils,
    value: "108,400+",
    descEn: "Warm, nutritious midday meals cooked fresh on campus this year.",
    descTa: "இந்த ஆண்டு வளாகச் சமையலறையில் சமைத்துப் பரிமாறப்பட்ட சூடான சத்தான உணவுகள்.",
  },
  {
    id: "direct-share",
    Icon: TrendingUp,
    value: "86%",
    descEn: "Of every verified contribution channelled directly into food, kits & care.",
    descTa: "சரிபார்க்கப்பட்ட ஒவ்வொரு ரூபாயிலும் குழந்தைகளின் நலனுக்கே நேரடியாகச் செல்லும் பங்கு.",
  },
  {
    id: "scholars",
    Icon: GraduationCap,
    value: "35+",
    descEn: "Grade 10 scholarship students studying nightly with solar lamps & mentors.",
    descTa: "சூரிய ஒளி விளக்குகள் மற்றும் வழிகாட்டிகளுடன் பயிலும் 10-ஆம் வகுப்பு மாணவர்கள்.",
  },
  {
    id: "educators",
    Icon: BookOpen,
    value: "9",
    descEn: "Full-time bilingual teachers guiding small groups of 18 learners per room.",
    descTa: "18 மாணவர்கள் கொண்ட சிறு குழுக்களுக்குப் பாடம் நடத்தும் முழுநேர ஆசிரியர்கள்.",
  },
  {
    id: "mothers",
    Icon: Sprout,
    value: "14",
    descEn: "Mothers in the self-help kitchen-garden cohort earning fair monthly stipends.",
    descTa: "தோட்டப் பணி மற்றும் சமையல் உதவியில் மாத ஊதியம் பெறும் தாய்மார்கள் குழு.",
  },
  {
    id: "vision",
    Icon: HeartHandshake,
    value: "26+",
    descEn: "Students & elders fitted with prescription spectacles in seasonal vision camps.",
    descTa: "கண் பரிசோதனை முகாம்களில் இலவசக் கண்ணாடி பெற்ற மாணவர்கள் மற்றும் பெரியவர்கள்.",
  },
  {
    id: "seva",
    Icon: Crown,
    value: "3",
    descEn: "Active Tamil Nadu Seva drives: eye pledges, temple care & native tree planting.",
    descTa: "கண் தானம், கோவில் சீரமைப்பு மற்றும் மரம் நடும் மூன்று சமூக சேவைப் பணிகள்.",
  },
];

const CHILD_SUPPORT_PILLARS = [
  {
    id: "health",
    Icon: Heart,
    labelEn: "Enjoy Better Health",
    labelTa: "நல்ல ஆரோக்கியம் பெற",
  },
  {
    id: "protected",
    Icon: ShieldCheck,
    labelEn: "Stay Protected",
    labelTa: "பாதுகாப்புடன் வளர",
  },
  {
    id: "education",
    Icon: GraduationCap,
    labelEn: "Access Quality Education",
    labelTa: "தரமான கல்வி கற்க",
  },
];

/**
 * Four-card Sponsorship Benefits strip with overlapping circular icon medallions.
 */
export function SponsorshipBenefitsSection({ className = "" }) {
  const { lang } = useLang();
  const isTa = lang === "ta";

  return (
    <section
      aria-labelledby="sponsorship-benefits-heading"
      className={`impact-benefits-wrap ${className}`.trim()}
    >
      <RevealBlock>
        <div className="impact-section-head">
          <div className="kicker kicker-accent" style={{ justifyContent: "center" }}>
            {isTa ? "அன்பின் பலன்கள்" : "With Every Sponsorship"}
          </div>
          <h2 id="sponsorship-benefits-heading" className="h-section impact-benefits-title mt-2">
            {isTa ? "ஆதரவாளர் நன்மைகள்" : "Sponsorship Benefits"}
          </h2>
        </div>

        <StaggerGroup className="benefits-grid">
          {SPONSORSHIP_BENEFITS.map((item) => {
            const Icon = item.Icon;
            return (
              <StaggerItem key={item.id}>
                <article className={`benefit-card benefit-card--${item.tone}`}>
                  <div className={`benefit-badge benefit-badge--${item.badge}`} aria-hidden="true">
                    <Icon size={34} strokeWidth={1.9} />
                  </div>
                  <h3 className={`h-card benefit-card-title benefit-card-title--${item.badge}`}>
                    {isTa ? item.titleTa : item.titleEn}
                  </h3>
                  <p className="benefit-card-desc">{isTa ? item.descTa : item.descEn}</p>
                </article>
              </StaggerItem>
            );
          })}
        </StaggerGroup>
      </RevealBlock>
    </section>
  );
}

/**
 * Eight-metric dashed hairline "Our Impact" editorial grid using verified Eethal Trust figures.
 */
export function OurImpactStatsSection({ className = "" }) {
  const { lang } = useLang();
  const isTa = lang === "ta";

  return (
    <section
      aria-labelledby="our-impact-heading"
      className={`band band-ivory our-impact-band ${className}`.trim()}
    >
      <svg
        className="our-impact-arc"
        viewBox="0 0 1200 420"
        fill="none"
        aria-hidden="true"
        preserveAspectRatio="none"
      >
        <path
          d="M-60 360 C 280 280, 560 90, 1260 150"
          stroke="var(--terracotta)"
          strokeOpacity="0.11"
          strokeWidth="42"
        />
        <path
          d="M-40 120 C 360 220, 740 380, 1260 260"
          stroke="var(--terracotta)"
          strokeOpacity="0.07"
          strokeWidth="2"
        />
      </svg>

      <CornerDotMatrixSvg className="our-impact-dots" cols={6} rows={4} opacity={0.14} />

      <div className="container" style={{ position: "relative", zIndex: 1 }}>
        <RevealBlock>
          <div className="impact-section-head">
            <div className="kicker kicker-accent" style={{ justifyContent: "center" }}>
              {isTa ? "வளாகச் செயல்பாட்டுப் பதிவுகள்" : "Verified Campus Footprint"}
            </div>
            <h2 id="our-impact-heading" className="h-section our-impact-title mt-2">
              <span>{isTa ? "எங்கள்" : "Our"}</span>{" "}
              <span className="our-impact-accent">{isTa ? "தாக்கம்" : "Impact"}</span>
            </h2>
          </div>

          <div className="our-impact-glass-shell">
            <StaggerGroup className="our-impact-grid">
              {IMPACT_GRID_METRICS.map((metric) => {
                const Icon = metric.Icon;
                return (
                  <StaggerItem key={metric.id} className="our-impact-cell">
                    <div className="our-impact-icon" aria-hidden="true">
                      <Icon size={24} strokeWidth={1.75} />
                    </div>
                    <div className="our-impact-num font-display tabular">{metric.value}</div>
                    <p className="our-impact-caption">
                      {isTa ? metric.descTa : metric.descEn}
                    </p>
                  </StaggerItem>
                );
              })}
            </StaggerGroup>
          </div>

          <p className="our-impact-source">
            {isTa
              ? "ஈதல் அறக்கட்டளை வளாகம் மற்றும் தணிக்கை ரசீதுப் பதிவுகளிலிருந்து தொகுக்கப்பட்டவை (2025–26)"
              : "Sourced from Eethal Trust campus & audited voucher logs (2025–26)"}
          </p>
        </RevealBlock>
      </div>
    </section>
  );
}

/**
 * Dark contrast editorial banner showcasing the three child-support outcomes.
 */
export function SponsorshipHelpsChildBand({ className = "" }) {
  const { lang } = useLang();
  const isTa = lang === "ta";

  return (
    <section
      aria-labelledby="child-support-band-heading"
      className={`child-support-band ${className}`.trim()}
    >
      <EditorialRingArc tone="terracotta" position="top-left" className="child-support-ring" />
      <BotanicalLeafSilhouetteSvg className="child-support-leaf" opacity={0.09} />
      <SparkleAccentSvg className="child-support-sparkle--left" size={16} opacity={0.34} />
      <SparkleAccentSvg className="child-support-sparkle--right" size={14} opacity={0.3} />
      <div className="container child-support-inner">
        <RevealBlock>
          <div className="kicker kicker-light" style={{ justifyContent: "center", marginBottom: 12 }}>
            {isTa ? "அக்கறையின் மூன்று தூண்கள்" : "Three Pillars of Care"}
          </div>
          <h2 id="child-support-band-heading" className="h-section child-support-heading">
            {isTa ? (
              <>
                உங்கள் ஆதரவு ஒரு குழந்தைக்கு
                <br />
                உதவுகிறது…
              </>
            ) : (
              <>
                Your Sponsorship Support
                <br />
                Helps a Child…
              </>
            )}
          </h2>

          <StaggerGroup className="child-support-pillars">
            {CHILD_SUPPORT_PILLARS.map((pillar) => {
              const Icon = pillar.Icon;
              return (
                <StaggerItem key={pillar.id} className="child-support-pillar">
                  <div className="child-support-icon child-support-icon-orb" aria-hidden="true">
                    <Icon size={38} strokeWidth={1.65} />
                  </div>
                  <div className="child-support-label">
                    {isTa ? pillar.labelTa : pillar.labelEn}
                  </div>
                </StaggerItem>
              );
            })}
          </StaggerGroup>
        </RevealBlock>
      </div>
    </section>
  );
}
