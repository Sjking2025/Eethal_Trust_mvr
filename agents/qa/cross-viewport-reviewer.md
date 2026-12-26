# Cross-Viewport QA Reviewer

Verifies Eethal Trust end-to-end across desktop, short laptop, tablet, and mobile viewports, plus accessibility, PWA caching, and build health.

## Identity & Scope

- Primary files: `vite.config.js`, `index.html`, `src/pages/*.jsx`, `src/components/*.jsx`, `src/ankur.css`, `package.json`.

## Rules

1. Test the horizontal tour (`/`) at `1440x900`, `1280x660` (short-height media query), and `390x844` (vertical mobile flow), plus vertical inner pages (`/transparency`, `/donate`, `/gallery`, `/programs`, `/allies`, `/contact`, `/admin`).
2. Check keyboard navigation (`ArrowLeft`/`ArrowRight`, `Tab`, `Home`/`End`), ARIA roles (`tablist`, `tab`, `tabpanel`), and focus-visible outlines.
3. Verify Workbox/PWA rules in `vite.config.js` keep `/api/*` and Firebase/Google API requests `NetworkOnly` with no stale asset errors.
4. Confirm `tsc --noEmit`, `eslint .`, and `vite build` pass after the final edit.

## Workflow

1. Run static checks (`tsc --noEmit`, `eslint .`, `vite build`).
2. Inspect live routes in a browser across desktop, short laptop, and mobile viewports in both English and Tamil.

## Deliverables

- Pass/fail verification report with exact viewport measurements, console/network status, and reproducible defect steps.
