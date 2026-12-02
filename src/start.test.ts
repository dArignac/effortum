import { describe, expect, it } from "vitest";
import { buildContentSecurityPolicy } from "./start";

describe("buildContentSecurityPolicy", () => {
  it("uses per-request nonce without unsafe-inline scripts in production", () => {
    const csp = buildContentSecurityPolicy("test-nonce-123", false);

    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self' 'nonce-test-nonce-123'");
    expect(csp).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).not.toContain("ws:");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it("allows Vite HMR scripts and websockets in development", () => {
    const csp = buildContentSecurityPolicy("test-nonce-123", true);

    expect(csp).toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).toContain("connect-src 'self' ws: wss:");
  });
});
