import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Play, X } from "lucide-react";
import { GALLERY_ITEMS, SOCIAL_POSTS } from "../data/trustData";
import { fetchPublicMedia, fetchPublicSocialPosts, resolveMediaSrc } from "../lib/trustStore";
import { LanguageToggle, useLang } from "../lib/i18n";
import { BotanicalArc, EDITORIAL_EASE, RevealBlock } from "../components/MotionPrimitives";
import { GouacheBrushUnderlineSvg } from "../components/EditorialGraphics";
import { useSwipeGesture } from "../lib/touchEffects";

const FILTERS = [
  { id: "all", label: "All Media", labelTa: "அனைத்தும்" },
  { id: "education", label: "Education", labelTa: "கல்வி" },
  { id: "nutrition", label: "Nutrition", labelTa: "சத்துணவு" },
  { id: "community", label: "Community", labelTa: "சமூகம்" },
  { id: "videos", label: "Video Dispatches", labelTa: "காணொளிகள்" },
];

const PLATFORMS = ["All Platforms", "Instagram", "YouTube", "LinkedIn", "Facebook"];

const CATEGORY_LABELS = {
  education: "Education",
  nutrition: "Nutrition",
  community: "Community",
};

function normalizeCloudMedia(doc) {
  return {
    id: doc.docId,
    title: doc.title,
    titleTa: doc.titleTa || "",
    type: doc.type === "video" ? "video" : "photo",
    category: doc.category || "education",
    categoryLabel: CATEGORY_LABELS[doc.category] || "Campus",
    caption: doc.caption || "",
    captionTa: doc.captionTa || "",
    location: doc.location || "Trust Campus",
    date: doc.dateLabel || "",
    duration: doc.duration || "",
    image: resolveMediaSrc(doc.imageUrl),
  };
}

function MediaModal({ item, lang, onClose, onStep }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    const onKey = (e) => {
      if (e.key === "ArrowLeft") onStep(-1);
      if (e.key === "ArrowRight") onStep(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onStep]);

  const lightboxSwipe = useSwipeGesture({
    onSwipeLeft: () => onStep(1),
    onSwipeRight: () => onStep(-1),
    onSwipeDown: onClose,
    threshold: 42,
  });

  if (!item) return null;

  const displayTitle = lang === "ta" && item.titleTa ? item.titleTa : item.title;
  const displayCaption = lang === "ta" && item.captionTa ? item.captionTa : item.caption;

  return (
    <dialog
      ref={ref}
      className="lightbox-dialog"
      aria-label={displayTitle}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      {...lightboxSwipe}
    >
      <div className="lightbox-body">
        <div className="flex-between">
          <div style={{ fontSize: 13, color: "var(--on-dark-muted)" }}>
            {item.categoryLabel} · {item.location}{item.date ? ` · ${item.date}` : ""}
          </div>
          <button
            type="button"
            className="circle-btn"
            style={{ width: 38, height: 38 }}
            aria-label="Close viewer"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="lightbox-media">
          <img src={item.image} alt={displayTitle} referrerPolicy="no-referrer" />
          {item.type === "video" && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: "rgba(15, 28, 22, 0.56)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: 24,
                textAlign: "center",
                gap: 12,
              }}
            >
              <div className="gallery-play-circle" style={{ width: 64, height: 64, background: "var(--terracotta)", borderColor: "var(--terracotta)" }}>
                <Play size={24} fill="currentColor" aria-hidden="true" />
              </div>
              <div className="font-display" style={{ fontSize: 26, color: "var(--ivory)" }}>
                Video Reel Preview{item.duration ? ` · ${item.duration}` : ""}
              </div>
              <p style={{ fontSize: 13.5, color: "var(--on-dark-muted)", maxWidth: "46ch" }}>
                Documentary video dispatch from our daily classrooms, veranda kitchen, and community wings.
              </p>
              {item.chapters && (
                <div className="stack-sm mt-2" style={{ textAlign: "left", fontSize: 12.5, color: "var(--ivory)" }}>
                  {item.chapters.map((ch) => (
                    <span key={ch} style={{ opacity: 0.9 }}>{ch}</span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex-between" style={{ gap: 16 }}>
          <div>
            <h3 className="font-display" style={{ fontSize: 24, color: "var(--ivory)" }}>
              {displayTitle}
            </h3>
            <p style={{ fontSize: 13.5, color: "var(--on-dark-muted)", marginTop: 4, maxWidth: "66ch" }}>
              {displayCaption}
            </p>
          </div>
          <div className="flex-row" style={{ flexShrink: 0 }}>
            <button type="button" className="circle-btn" aria-label="Previous item" onClick={() => onStep(-1)}>
              <ArrowLeft size={16} />
            </button>
            <button type="button" className="circle-btn" aria-label="Next item" onClick={() => onStep(1)}>
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}

export function GalleryPage() {
  const { lang, t } = useLang();
  const [filter, setFilter] = useState("all");
  const [activeIdx, setActiveIdx] = useState(null);
  const [platform, setPlatform] = useState("All Platforms");
  const [items, setItems] = useState(GALLERY_ITEMS);
  const [socialPosts, setSocialPosts] = useState(SOCIAL_POSTS);

  useEffect(() => {
    let active = true;
    fetchPublicMedia()
      .then((docs) => {
        if (!active || !docs || docs.length === 0) return;
        setItems(docs.map(normalizeCloudMedia));
      })
      .catch(() => {
        // Keep demo fallback gracefully
      });
    fetchPublicSocialPosts()
      .then((docs) => {
        if (!active || !docs || docs.length === 0) return;
        setSocialPosts(
          docs.map((p) => ({
            id: p.docId,
            platform: p.platform,
            handle: p.handle,
            time: p.timeLabel,
            excerpt: p.excerpt,
            excerptTa: p.excerptTa || "",
            metric: p.metric,
            postUrl: p.postUrl || "",
            image: resolveMediaSrc(p.imageUrl),
          }))
        );
      })
      .catch(() => {
        // Keep demo fallback gracefully
      });
    return () => {
      active = false;
    };
  }, []);

  const visibleItems = items.filter((item) => {
    if (filter === "all") return true;
    if (filter === "videos") return item.type === "video";
    return item.category === filter;
  });

  const visibleSocial = socialPosts.filter(
    (p) => platform === "All Platforms" || p.platform === platform
  );

  function stepModal(dir) {
    setActiveIdx((prev) => {
      if (prev === null || visibleItems.length === 0) return prev;
      return (prev + dir + visibleItems.length) % visibleItems.length;
    });
  }

  return (
    <main id="main" className="page-shell" tabIndex={-1}>
      <section className="container">
        <RevealBlock className="flex-between" style={{ alignItems: "flex-start", gap: 16 }}>
          <div>
            <div className="flex-row" style={{ gap: 12 }}>
              <span className="kicker kicker-accent">{t.gallery.kicker}</span>
              <BotanicalArc />
            </div>
            <h1 className="h-display mt-3" style={{ fontSize: "clamp(2.4rem, 4.6vw, 4rem)" }}>
              {t.gallery.title}
            </h1>
            <GouacheBrushUnderlineSvg opacity={0.58} />
            <p className="prose-body mt-3">{t.gallery.sub}</p>
          </div>
          <LanguageToggle compact />
        </RevealBlock>

        <div className="flex-between mt-6">
          <div className="segmented" role="group" aria-label="Filter media gallery">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`seg-btn${filter === f.id ? " active" : ""}`}
                onClick={() => {
                  setFilter(f.id);
                  setActiveIdx(null);
                }}
              >
                {lang === "ta" ? f.labelTa : f.label}
              </button>
            ))}
          </div>
          <span style={{ fontSize: 13, color: "var(--muted)" }} className="tabular">
            Showing {visibleItems.length} item{visibleItems.length === 1 ? "" : "s"}
          </span>
        </div>

        <motion.div layout className="gallery-grid mt-6">
          <AnimatePresence mode="popLayout">
            {visibleItems.map((item, idx) => {
              const displayTitle = lang === "ta" && item.titleTa ? item.titleTa : item.title;
              const displayCaption = lang === "ta" && item.captionTa ? item.captionTa : item.caption;
              return (
                <motion.button
                  layout
                  key={item.id}
                  type="button"
                  className="gallery-card"
                  onClick={() => setActiveIdx(idx)}
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  whileHover={{ y: -4 }}
                  transition={{ duration: 0.42, ease: EDITORIAL_EASE }}
                >
                  <div className="gallery-frame">
                    <img src={item.image} alt={displayTitle} referrerPolicy="no-referrer" />
                    {item.type === "video" && (
                      <div className="gallery-play">
                        <span className="gallery-play-circle">
                          <Play size={20} fill="currentColor" aria-hidden="true" />
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="meta-row">
                    <span>{item.categoryLabel}</span>
                    <span className="meta-sep">·</span>
                    <span>{item.type === "video" ? `Video${item.duration ? ` ${item.duration}` : ""}` : "Photograph"}</span>
                    {item.date && (
                      <>
                        <span className="meta-sep">·</span>
                        <span>{item.date}</span>
                      </>
                    )}
                  </div>
                  <h3 className="h-card" style={{ fontSize: "1.35rem" }}>{displayTitle}</h3>
                  <p style={{ fontSize: 13.5, color: "var(--ink-soft)", lineHeight: 1.55 }}>
                    {displayCaption}
                  </p>
                </motion.button>
              );
            })}
          </AnimatePresence>
        </motion.div>
      </section>

      {/* Social Media Sync Showcase */}
      <section id="social" className="band band-celadon mt-8">
        <div className="container">
          <div className="flex-between" style={{ alignItems: "flex-end", gap: 16 }}>
            <div>
              <div className="kicker">{t.gallery.socialKicker}</div>
              <h2 className="h-section mt-2">{t.gallery.socialTitle}</h2>
              <p className="prose-body mt-2">
                {lang === "ta"
                  ? "அன்றாட அன்புத் தருணங்கள் — நேரடியாக எங்கள் வளாகத்திலிருந்து."
                  : "Everyday moments of care, shared straight from our courtyard."}
              </p>
            </div>
            <div className="segmented" role="group" aria-label="Filter social posts by platform">
              {PLATFORMS.map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`seg-btn${platform === p ? " active" : ""}`}
                  onClick={() => setPlatform(p)}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <motion.div layout className="grid-2 mt-6">
            <AnimatePresence mode="popLayout">
              {visibleSocial.map((post) => {
                const displayExcerpt = lang === "ta" && post.excerptTa ? post.excerptTa : post.excerpt;
                return (
                  <motion.article
                    layout
                    key={post.id}
                    className="surface social-card"
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    whileHover={{ y: -3 }}
                    transition={{ duration: 0.38, ease: EDITORIAL_EASE }}
                  >
                    <div className="tour-photo-frame" style={{ aspectRatio: "4 / 3" }}>
                      <img src={post.image} alt={`${post.platform} update from ${post.handle}`} referrerPolicy="no-referrer" />
                    </div>
                    <div className="stack-sm">
                      <div className="meta-row">
                        <span style={{ fontWeight: 600, color: "var(--ink)" }}>{post.platform}</span>
                        <span className="meta-sep">·</span>
                        <span>{post.handle}</span>
                        <span className="meta-sep">·</span>
                        <span>{post.time}</span>
                      </div>
                      <p style={{ fontSize: 13.5, lineHeight: 1.6, color: "var(--ink-soft)" }}>
                        {displayExcerpt}
                      </p>
                      <div className="flex-between" style={{ gap: 8 }}>
                        <span style={{ fontSize: 12.5, color: "var(--muted)" }}>{post.metric}</span>
                        {post.postUrl && (
                          <a
                            href={post.postUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="link-underline"
                            style={{ fontSize: 12.5 }}
                          >
                            View post
                          </a>
                        )}
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </AnimatePresence>
          </motion.div>
        </div>
      </section>

      {activeIdx !== null && (
        <MediaModal
          item={visibleItems[activeIdx]}
          lang={lang}
          onClose={() => setActiveIdx(null)}
          onStep={stepModal}
        />
      )}
    </main>
  );
}
