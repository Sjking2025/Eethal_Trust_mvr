import React, { useEffect, useState } from "react";
import { SPONSORS } from "../data/trustData";
import { fetchPublicSponsors } from "../lib/trustStore";
import { useLang } from "../lib/i18n";

export function SponsorMarquee({ compact = false }) {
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
        {repeated.map((partner, idx) => (
          <div className="marquee-item" key={`${partner.name}-${idx}`}>
            <span className="marquee-name" style={compact ? { fontSize: "20px" } : undefined}>
              {lang === "ta" && partner.nameTa ? partner.nameTa : partner.name}
            </span>
            <span className="marquee-meta">
              {partner.sector} · {partner.note}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
