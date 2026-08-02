import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: false,
      manifest: {
        name: "PrincipalDesk Staff Operations",
        short_name: "PrincipalDesk",
        description:
          "Live attendance, staff decisions, and explainable payroll in one premium workspace.",
        theme_color: "#2D2924",
        background_color: "#F3F5F1",
        display: "standalone",
        orientation: "any",
        start_url: "/app/today",
        scope: "/",
        icons: [
          {
            src: "/icons/principaldesk-192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any"
          },
          {
            src: "/icons/principaldesk-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any"
          },
          {
            src: "/icons/principaldesk-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable"
          }
        ]
      },
      workbox: {
        clientsClaim: true,
        skipWaiting: true,
        sourcemap: false,
        navigateFallback: "/index.html",
        globPatterns: ["**/*.{js,css,html,png,svg,woff2}"],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/[^/]+\.supabase\.co\/rest\/v1\//,
            handler: "NetworkOnly"
          }
        ]
      }
    })
  ],
  build: {
    target: "es2022",
    sourcemap: false,
    cssCodeSplit: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "vendor-react",
              test: /node_modules[\\/](?:react|react-dom|react-router)[\\/]/,
              priority: 60
            },
            {
              name: "vendor-data",
              test: /node_modules[\\/]@supabase[\\/]supabase-js[\\/]/,
              priority: 50
            },
            {
              name: "vendor-query",
              test: /node_modules[\\/]@tanstack[\\/](?:react-query|react-table)[\\/]/,
              priority: 40
            },
            {
              name: "vendor-forms",
              test: /(?:node_modules[\\/](?:react-hook-form|zod)[\\/]|node_modules[\\/]@hookform[\\/]resolvers[\\/])/,
              priority: 30
            },
            {
              name: "vendor-ui",
              test: /(?:node_modules[\\/]@radix-ui[\\/](?:react-dialog|react-dropdown-menu)[\\/]|node_modules[\\/]lucide-react[\\/])/,
              priority: 20
            },
            {
              name: "vendor-local",
              test: /node_modules[\\/](?:dexie|react-i18next)[\\/]/,
              priority: 10
            }
          ]
        }
      }
    }
  },
  server: {
    port: 5173,
    strictPort: true
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"]
  }
});
