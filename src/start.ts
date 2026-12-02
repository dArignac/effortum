import { createMiddleware, createStart } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";

function createCspNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Buffer.from(bytes).toString("base64");
}

/**
 * Builds the Content-Security-Policy header value for SSR/HTML responses.
 * Production enforces a per-request cryptographic nonce for scripts; dev mode
 * permits Vite's inline React Refresh preamble and HMR WebSocket connections.
 */
export function buildContentSecurityPolicy(
  nonce: string,
  isDev: boolean,
): string {
  const scriptSrc = isDev
    ? "script-src 'self' 'unsafe-inline'"
    : `script-src 'self' 'nonce-${nonce}'`;
  const connectSrc = isDev
    ? "connect-src 'self' ws: wss:"
    : "connect-src 'self'";

  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    connectSrc,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

const cspMiddleware = createMiddleware().server(async ({ next }) => {
  const nonce = createCspNonce();
  const isDev =
    process.env.TSS_DEV_SERVER === "true" ||
    process.env.NODE_ENV !== "production";

  setResponseHeader(
    "Content-Security-Policy",
    buildContentSecurityPolicy(nonce, isDev),
  );

  return next({
    context: {
      nonce,
    },
  });
});

export const startInstance = createStart(() => ({
  requestMiddleware: [cspMiddleware],
}));
