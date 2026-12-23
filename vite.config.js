import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["ankur.svg", "apple-touch-icon.png"],
      manifest: {
        id: "/",
        name: "Ankur Seva Trust — Digital Campus Tour",
        short_name: "Ankur Seva",
        description:
          "Interactive bilingual digital campus tour, transparency ledger, 80G receipts, and Staff CMS for Ankur Seva Trust.",
        theme_color: "#1E352B",
        background_color: "#E8EFE5",
        display: "standalone",
        start_url: "/",
        scope: "/",
        icons: [
          {
            src: "/pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/pwa-maskable-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,jpg,woff,woff2}"],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/api\//],
      },
      devOptions: {
        enabled: true,
        type: "module",
      },
    }),
  ],
  server: {
    host: "0.0.0.0",
    port: 3000,
  },
  build: {
    rolldownOptions: {
      onwarn(warning, warn) {
        // React Router marks its browser entry as a client component. This is a client-only bundle.
        if (
          warning.code === "MODULE_LEVEL_DIRECTIVE" &&
          warning.message.includes("use client") &&
          warning.message.includes("react-router")
        )
          return;
        warn(warning);
      },
    },
  },
});
