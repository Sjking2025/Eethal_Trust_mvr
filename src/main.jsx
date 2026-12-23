import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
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

import { AnimatePresence, MotionConfig } from "framer-motion";
import { AuthProvider, ErrorBoundary } from "./lib/authContext";
import { LanguageProvider } from "./lib/i18n";
import { IndexDrawer, SiteFooter, ToastProvider, TopBar } from "./components/Shell";
import { OfflineBanner } from "./components/PWAInstall";
import { PageFade, ScrollProgressHairline } from "./components/MotionPrimitives";
import { HomeTour } from "./pages/HomeTour";
import { TransparencyPage } from "./pages/TransparencyPage";
import { DonatePage } from "./pages/DonatePage";
import { GalleryPage } from "./pages/GalleryPage";
import { ProgramsPage } from "./pages/ProgramsPage";
import { SponsorsPage } from "./pages/SponsorsPage";
import { ContactPage } from "./pages/ContactPage";
import { AdminPage } from "./pages/AdminPage";
import { useHorizontalEngine } from "./scroll";

const PAGE_TITLES = {
  "/": "Digital Campus Tour",
  "/transparency": "Transparency Ledger & Fund Journey",
  "/donate": "Donate & Instant 80G Receipt",
  "/gallery": "Photo, Video Gallery & Social Feed",
  "/programs": "Daily Programs",
  "/sponsors": "Sponsors & Partners",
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
    const title = PAGE_TITLES[path] || "Page Not Found";
    document.title = `${title} — Ankur Seva Trust`;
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
        onOpenMenu={() => setMenuOpen(true)}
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
          <AnimatePresence mode="wait">
            <Routes location={location} key={path}>
              <Route path="/transparency" element={<PageFade><TransparencyPage /></PageFade>} />
              <Route path="/donate" element={<PageFade><DonatePage /></PageFade>} />
              <Route path="/gallery" element={<PageFade><GalleryPage /></PageFade>} />
              <Route path="/programs" element={<PageFade><ProgramsPage /></PageFade>} />
              <Route path="/sponsors" element={<PageFade><SponsorsPage /></PageFade>} />
              <Route path="/contact" element={<PageFade><ContactPage /></PageFade>} />
              <Route path="/admin" element={<PageFade><AdminPage /></PageFade>} />
              <Route
                path="*"
                element={
                  <PageFade>
                    <main id="main" className="page-shell">
                      <div className="container stack-md" style={{ paddingBlock: 80 }}>
                        <div className="kicker">404 · Not Found</div>
                        <h1 className="h-section">This courtyard path does not exist.</h1>
                        <div>
                          <Link to="/" className="btn btn-primary">
                            Return to campus tour
                          </Link>
                        </div>
                      </div>
                    </main>
                  </PageFade>
                }
              />
            </Routes>
          </AnimatePresence>
          <SiteFooter />
        </>
      )}
      <OfflineBanner />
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
