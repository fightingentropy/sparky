import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

import { contentCacheVersion } from "./scripts/content-cache-version";
import { examAssets } from "./scripts/exam-assets";
import { splitThree } from "./scripts/split-three";

const ROOT_DIR = import.meta.dirname;
const CONTENT_CACHE_VERSION = contentCacheVersion(ROOT_DIR);
// The service worker serves precached HTML with the response headers it was
// cached with, including the Content-Security-Policy from public/_headers.
// Folding the headers file into each HTML page's precache revision makes a
// header-only change refresh those cached pages for returning visitors.
const HEADERS_REVISION = createHash("sha256")
  .update(readFileSync(resolve(ROOT_DIR, "public/_headers")))
  .digest("hex")
  .slice(0, 12);

export default defineConfig({
  plugins: [
    react(),
    examAssets(ROOT_DIR),
    splitThree(),
    VitePWA({
      // Exam answers are persisted as they are selected, so activate a new app
      // shell as soon as it is installed. Leaving updates in `prompt` mode
      // without an update prompt can strand an open PWA on an old UI forever.
      registerType: "autoUpdate",
      includeAssets: [
        "icons/icon.svg",
        "icons/apple-touch-icon.png",
        "icons/icon-192.png",
        "icons/icon-512.png",
        "icons/maskable-512.png"
      ],
      manifest: {
        name: "Sparky",
        short_name: "Sparky",
        description: "Electrical practice exams, notes, and site tools.",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#100e0c",
        theme_color: "#100e0c",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }
        ]
      },
      workbox: {
        // Precache the app shell and the exam page the app opens on, so it starts
        // offline after one visit. The heavy three.js chunks and per-exam JSON
        // are deliberately lazy-loaded at runtime, so we exclude them from the
        // install-time precache and cache them on first actual use via
        // runtimeCaching below. Precaching everything (the old `json` glob plus
        // the react-three chunks) inflated the install payload to ~3.3 MB and
        // defeated the lazy-load architecture.
        globPatterns: ["**/*.{js,css,html,svg,png,ico,webmanifest,woff2}"],
        globIgnores: [
          "assets/react-three-*.js",
          "assets/three-core*.js",
          "assets/three-examples-*.js",
          "assets/InteractivePage-*.js",
          "assets/FaultFinding-*.*",
          "assets/PanelTrainer-*.*",
          "assets/Practice-*.*",
          "assets/pdfmake-*.js",
          "assets/vfs_fonts-*.js",
          // Build source for maskable-512.png — never referenced at runtime.
          "icons/maskable.svg",
          // Per-question diagram images are runtime-cached on first use (see
          // runtimeCaching), not precached, to keep the install payload small.
          "exam-images/**"
        ],
        manifestTransforms: [
          async (entries) => ({
            manifest: entries.map((entry) =>
              entry.url.endsWith(".html") && entry.revision
                ? { ...entry, revision: `${entry.revision}-${HEADERS_REVISION}` }
                : entry
            ),
            warnings: []
          })
        ],
        navigateFallback: "/index.html",
        // /api: a library book opens as a page of its own (functions/api/materials).
        navigateFallbackDenylist: [/^\/(privacy|support|delete-account)(\.html)?\/?$/, /^\/api\//],
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        runtimeCaching: [
          {
            // Per-exam content fetched on demand (examRegistry.ts). Hashed
            // filenames make CacheFirst safe — a new build is a new URL.
            urlPattern: /\/assets\/.*\.json$/,
            handler: "CacheFirst",
            options: {
              cacheName: `exam-data-${CONTENT_CACHE_VERSION}`,
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 60 }
            }
          },
          {
            // Heavy three.js / @react-three chunks for the 3D trainer pages.
            urlPattern: /\/assets\/(react-three|three-core|three-examples)[-~].*\.js$/,
            handler: "CacheFirst",
            options: {
              cacheName: "three-chunks",
              expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 60 }
            }
          },
          {
            // Feature pages and PDF tooling are fetched only when opened. Their
            // Vite-hashed URLs make CacheFirst safe without adding megabytes to
            // the service worker's initial install transaction.
            urlPattern:
              /\/assets\/(InteractivePage|FaultFinding|PanelTrainer|Practice|pdfmake|vfs_fonts)-.*\.(?:js|css)$/,
            handler: "CacheFirst",
            options: {
              cacheName: `lazy-pages-${CONTENT_CACHE_VERSION}`,
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 60 }
            }
          },
          {
            // Same-origin font for the 3D trainer's troika text labels.
            urlPattern: /\/fonts\/Roboto-Regular\.ttf$/,
            handler: "CacheFirst",
            options: {
              cacheName: "trainer-fonts",
              expiration: { maxEntries: 2, maxAgeSeconds: 60 * 60 * 24 * 60 }
            }
          },
          {
            // Per-question diagram images under /exam-images, loaded with their
            // exam. Runtime-cached so they work offline after first view without
            // bloating the install precache.
            urlPattern: /\/exam-images\/.*\.(png|jpe?g)$/,
            handler: "CacheFirst",
            options: {
              cacheName: `exam-images-${CONTENT_CACHE_VERSION}`,
              expiration: { maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 60 }
            }
          }
        ]
      },
      devOptions: {
        enabled: true,
        type: "module",
        navigateFallback: "index.html"
      }
    })
  ],
  server: {
    host: true,
    // Honor a port assigned via the PORT env var (e.g. preview tooling that
    // auto-picks a free port to avoid collisions); fall back to 4173 otherwise.
    port: Number(process.env.PORT) || 4173,
    proxy: {
      "/api": "http://localhost:8788"
    }
  },
  preview: {
    host: true,
    port: Number(process.env.PORT) || 4173
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          // Each group takes only the modules it names. Letting it pull in their
          // dependencies made the three.js split differ from build to build.
          includeDependenciesRecursively: false,
          groups: [
            {
              // Named apart from react-three so the service worker precaches it:
              // without React the installed app cannot start offline.
              name: "react",
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 4
            },
            {
              // The board and the consumer unit trainer use different parts of
              // three.js (scripts/split-three.ts). Split by page, so opening the
              // board does not download the trainer's parts.
              name: "three-core",
              test: /node_modules[\\/]three[\\/]src[\\/]/,
              entriesAware: true,
              priority: 3
            },
            {
              name: "three-examples",
              test: /node_modules[\\/]three[\\/]examples[\\/]/,
              maxSize: 260 * 1024,
              priority: 2
            },
            {
              // With their own dependencies, so the two never import each other.
              name: "react-three",
              test: /node_modules[\\/](?:@react-three|@babel|three-stdlib|troika-[\w-]+|zustand|use-sync-external-store|suspend-react|its-fine|react-use-measure|bidi-js|webgl-sdf-generator)[\\/]/,
              priority: 1
            }
          ]
        }
      }
    }
  }
});
