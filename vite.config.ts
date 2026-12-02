import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "X-XSS-Protection": "0",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
};

const config = defineConfig({
  plugins: [devtools(), nitro(), tanstackStart(), viteReact()],
  nitro: {
    preset: "node_server",
    routeRules: {
      "/**": { headers: securityHeaders },
      "/assets/**": {
        headers: {
          "Content-Security-Policy":
            "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
        },
      },
      "/favicon-*.svg": {
        headers: {
          "Content-Security-Policy":
            "default-src 'none'; frame-ancestors 'none'",
        },
      },
    },
  },
  resolve: {
    tsconfigPaths: true,
  },
});

export default config;
