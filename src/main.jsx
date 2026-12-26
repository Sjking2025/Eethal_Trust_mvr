import React, { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import "@fontsource/cormorant-garamond/400.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/cormorant-garamond/700.css";
import "@fontsource/cormorant-garamond/400-italic.css";
import "@fontsource-variable/dm-sans";
import "@fontsource/noto-sans-tamil/400.css";
import "@fontsource/noto-sans-tamil/500.css";
import "@fontsource/noto-sans-tamil/600.css";
import "@fontsource/noto-sans-tamil/700.css";
import "@fontsource/noto-serif-tamil/400.css";
import "@fontsource/noto-serif-tamil/600.css";
import "@fontsource/noto-serif-tamil/700.css";
import "./ankur.css";
import "./liquid-glass.css";

import { AnimatePresence, MotionConfig } from "framer-motion";
import { AuthProvider, ErrorBoundary } from "./lib/authContext";
import { LanguageProvider } from "./lib/i18n";
import { IndexDrawer, SiteFooter, ToastProvider, TopBar } from "./components/Shell";
import { AuthModal } from "./components/AuthModal";
import { OfflineBanner } from "./components/PWAInstall";
import { StatusErrorPage } from "./components/StatusErrorPage";
import { PageFade, ScrollProgressHairline } from "./components/MotionPrimitives";
import { HomeTour } from "./pages/HomeTour";
import { useHorizontalEngine } from "./scroll";

function lazyNamed(loader, exportName) {
  return lazy(() => loader().then((mod) => ({ default: mod[exportName] })));
}

const TransparencyPage = lazyNamed(() => import("./pages/TransparencyPage"), "TransparencyPage");
const DonatePage = lazyNamed(() => import("./pages/DonatePage"), "DonatePage");
const GalleryPage = lazyNamed(() => import("./pages/GalleryPage"), "GalleryPage");
const ProgramsPage = lazyNamed(() => import("./pages/ProgramsPage"), "ProgramsPage");
const SponsorsPage = lazyNamed(() => import("./pages/SponsorsPage"), "SponsorsPage");
const ContactPage = lazyNamed(() => import("./pages/ContactPage"), "ContactPage");
const AdminPage = lazyNamed(() => import("./pages/AdminPage"), "AdminPage");

function RouteFallback() {
  return (
    <main id="main" className="page-shell" tabIndex={-1}>
      <section className="container" style={{ paddingBlock: "48px" }}>
        <p className="kicker">Loading...</p>
      </section>
    </main>
  );
}

const PAGE_TITLES = {
  "/": "Digital Campus Tour",
  "/transparency": "Transparency Ledger & Fund Journey",
  "/donate": "Donate & Instant 80G Receipt",
  "/gallery": "Photo, Video Gallery & Social Feed",
  "/programs": "Daily Programs",
  "/allies": "Allies & Partners",
  "/sponsors": "Allies & Partners",
  "/contact": "Enquiries & Donor Helpline",
  "/admin": "Staff Admin CMS",
};

function useIsDesktop() {
  const [desktop, setDesktop] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth > 960 : true
  );
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 961px)");
    const sync = () => setDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return desktop;
}

function App() {
  const location = useLocation();
  const { pathname, hash } = location;
  const path = pathname.replace(/\/+$/, "") || "/";
  const isHome = path === "/";
  const isDesktop = useIsDesktop();
  const horizontalActive = isHome && isDesktop;

  const stageRef = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [rail, setRail] = useState({
    pct: 0,
    canPrev: false,
    canNext: true,
    pastHero: false,
  });
  const [heroScrollClear, setHeroScrollClear] = useState(true);

  useHorizontalEngine(stageRef, horizontalActive);

  useLayoutEffect(() => {
    const title = PAGE_TITLES[path] || "Not Found";
    document.title = `${title} — Eethal Trust · ஈதல்`;
    document.documentElement.classList.toggle("tour-mode", horizontalActive);
    setMenuOpen(false);

    if (horizontalActive) {
      const stage = stageRef.current;
      if (!stage) return;
      stage.scrollLeft = 0;

      let raf = 0;
      const measure = () => {
        raf = 0;
        const x = stage.scrollLeft;
        const max = Math.max(0, stage.scrollWidth - stage.clientWidth);
        setHeroScrollClear(x < 90);
        setRail({
          pct: max > 4 ? Math.min(100, Math.max(0, (x / max) * 100)) : 0,
          canPrev: x > 32,
          canNext: max > 32 && x < max - 32,
          pastHero: x > window.innerWidth * 0.45,
        });
      };
      const onScroll = () => {
        if (!raf) raf = requestAnimationFrame(measure);
      };
      measure();
      stage.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", onScroll);
      return () => {
        stage.removeEventListener("scroll", onScroll);
        window.removeEventListener("resize", onScroll);
        if (raf) cancelAnimationFrame(raf);
      };
    }

    // Vertical scroll mode for inner pages and mobile Home
    setRail({ pct: 0, canPrev: false, canNext: false, pastHero: false });
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        requestAnimationFrame(() => target.scrollIntoView({ behavior: "smooth" }));
      }
    } else {
      window.scrollTo(0, 0);
    }

    if (isHome) {
      const onWinScroll = () => setHeroScrollClear(window.scrollY < 90);
      onWinScroll();
      window.addEventListener("scroll", onWinScroll, { passive: true });
      return () => window.removeEventListener("scroll", onWinScroll);
    }
    setHeroScrollClear(false);
  }, [path, hash, horizontalActive, isHome]);

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>

      <TopBar
        heroOverlay={isHome && heroScrollClear}
        menuOpen={menuOpen}
        onOpenMenu={() => setMenuOpen((prev) => !prev)}
      />

      <IndexDrawer open={menuOpen} onClose={() => setMenuOpen(false)} />

      {!horizontalActive && <ScrollProgressHairline />}

      {isHome ? (
        <div
          id="h-stage"
          ref={stageRef}
          className={horizontalActive ? "tour-stage" : undefined}
        >
          <HomeTour
            stageRef={stageRef}
            rail={rail}
            onOpenMenu={() => setMenuOpen(true)}
          />
        </div>
      ) : (
        <>
          <Suspense fallback={<RouteFallback />}>
            <AnimatePresence mode="wait">
              <Routes location={location} key={path}>
                <Route path="/transparency" element={<PageFade><TransparencyPage /></PageFade>} />
                <Route path="/donate" element={<PageFade><DonatePage /></PageFade>} />
                <Route path="/gallery" element={<PageFade><GalleryPage /></PageFade>} />
                <Route path="/programs" element={<PageFade><ProgramsPage /></PageFade>} />
                <Route path="/allies" element={<PageFade><SponsorsPage /></PageFade>} />
                <Route path="/sponsors" element={<PageFade><SponsorsPage /></PageFade>} />
                <Route path="/contact" element={<PageFade><ContactPage /></PageFade>} />
                <Route path="/admin" element={<PageFade><AdminPage /></PageFade>} />
                <Route
                  path="*"
                  element={
                    <PageFade>
                      <StatusErrorPage code={404} />
                    </PageFade>
                  }
                />
              </Routes>
            </AnimatePresence>
          </Suspense>
          <SiteFooter />
        </>
      )}
      <OfflineBanner />
      <AuthModal />
    </>
  );
}

createRoot(document.getElementById("root")).render(
  <ErrorBoundary>
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <LanguageProvider>
          <AuthProvider>
            <ToastProvider>
              <App />
            </ToastProvider>
          </AuthProvider>
        </LanguageProvider>
      </BrowserRouter>
    </MotionConfig>
  </ErrorBoundary>
);
