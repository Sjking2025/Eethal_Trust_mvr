import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { SPONSORS, allySlug } from "../data/trustData";
import { fetchPublicSponsors } from "../lib/trustStore";
import { useLang } from "../lib/i18n";

export function SponsorMarquee({ compact = false, onSelectAlly }) {
  const { lang } = useLang();
  const [items, setItems] = useState(SPONSORS);

  useEffect(() => {
    let active = true;
    fetchPublicSponsors()
      .then((cloud) => {
        if (active && Array.isArray(cloud) && cloud.length > 0) {
          setItems(cloud);
        }
      })
      .catch(() => {
        // Fallback smoothly to bundled sponsors when cloud collection is empty or unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  const repeated = [...items, ...items];
  return (
    <div
      className="marquee-wrap"
      aria-label="Associated sponsors and partner organizations"
      style={compact ? { paddingBlock: "16px" } : undefined}
    >
      <div className="marquee-track">
        {repeated.map((partner, idx) => {
          const displayName = lang === "ta" && partner.nameTa ? partner.nameTa : partner.name;
          const sector = lang === "ta" && partner.sectorTa ? partner.sectorTa : partner.sector;
          const slug = allySlug(partner.name);

          if (onSelectAlly) {
            return (
              <button
                type="button"
                className="marquee-item marquee-item-link"
                key={`${partner.name}-${idx}`}
                onClick={() => onSelectAlly(partner)}
                aria-label={`${displayName} — ${lang === "ta" ? "விவரம் பார்க்க" : "View ally details"}`}
              >
                <span className="marquee-name" style={compact ? { fontSize: "20px" } : undefined}>
                  {displayName}
                </span>
                <span className="marquee-meta">
                  {sector} · {partner.note}
                </span>
              </button>
            );
          }

          return (
            <Link
              to={`/allies?ally=${encodeURIComponent(slug)}`}
              className="marquee-item marquee-item-link"
              key={`${partner.name}-${idx}`}
              aria-label={`${displayName} — ${lang === "ta" ? "விவரம் பார்க்க" : "View ally details"}`}
            >
              <span className="marquee-name" style={compact ? { fontSize: "20px" } : undefined}>
                {displayName}
              </span>
              <span className="marquee-meta">
                {sector} · {partner.note}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
