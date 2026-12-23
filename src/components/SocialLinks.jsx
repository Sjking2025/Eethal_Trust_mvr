import React from "react";
import { Globe, MessageCircle } from "lucide-react";
import { TRUST } from "../data/trustData";
import { useLang } from "../lib/i18n";

function InstagramGlyph({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
    </svg>
  );
}

function YoutubeGlyph({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17" />
      <path d="m10 15 5-3-5-3v6Z" />
    </svg>
  );
}

function FacebookGlyph({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    </svg>
  );
}

function LinkedinGlyph({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect x="2" y="9" width="4" height="12" />
      <circle cx="4" cy="4" r="2" />
    </svg>
  );
}

const ICONS = {
  whatsapp: MessageCircle,
  instagram: InstagramGlyph,
  youtube: YoutubeGlyph,
  facebook: FacebookGlyph,
  linkedin: LinkedinGlyph,
  web: Globe,
};

export function SocialLinks({
  variant = "light",
  compact = false,
  showLabel = true,
  className = "",
}) {
  const { lang } = useLang();
  const isTa = lang === "ta";
  const links = TRUST.socialLinks || [];

  return (
    <div className={`social-links-wrap is-${variant}${compact ? " is-compact" : ""}${className ? ` ${className}` : ""}`}>
      {showLabel && (
        <div className={`kicker${variant === "dark" ? " kicker-light" : ""}`}>
          {isTa ? "எங்களுடன் இணையுங்கள்" : "Connect with us"}
        </div>
      )}
      <div className="social-links-row" role="list" aria-label={isTa ? "சமூக வலைதள இணைப்புகள்" : "Social media links"}>
        {links.map((item) => {
          const Icon = ICONS[item.id] || Globe;
          const label = isTa && item.labelTa ? item.labelTa : item.label;
          return (
            <a
              key={item.id}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              role="listitem"
              className="social-link-btn"
              aria-label={`${label} — ${item.handle}`}
              title={`${label} (${item.handle})`}
            >
              <Icon size={compact ? 16 : 15} aria-hidden="true" />
              {!compact && <span>{label}</span>}
            </a>
          );
        })}
      </div>
    </div>
  );
}
