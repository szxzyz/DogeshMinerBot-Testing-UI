/**
 * TurnstileGate — minimal popup that blocks the app until Cloudflare
 * Turnstile verification is complete.
 *
 * Flow:
 *  1. Mount → GET /api/turnstile/status
 *     → verified / not configured : render children immediately (no popup)
 *     → unverified                : show modal with Turnstile widget
 *  2. Widget success → POST token to /api/turnstile/verify
 *     → success  : dismiss popup, render children
 *     → failure  : error message + retry button inside popup
 *  3. If Cloudflare is unreachable (503 / network): friendly message + retry
 *  4. Session stamp lasts 24 h; after expiry the status check triggers the
 *     popup again automatically.
 */

import { useEffect, useRef, useState, useCallback } from "react";

// ── Turnstile loader ─────────────────────────────────────────────────────────

const CF_SCRIPT =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileLoad";

// Separate local type so we don't conflict with the invisible-mode declaration
// in lib/turnstile.ts — we access the API via (window as any).turnstile.
type CfTurnstile = {
  render: (
    el: HTMLElement,
    opts: {
      sitekey: string;
      theme: "dark" | "light" | "auto";
      size?: "normal" | "compact" | "flexible";
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": (code?: string) => void;
    },
  ) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    onTurnstileLoad?: () => void;
  }
}

const cf = (): CfTurnstile | undefined => (window as any).turnstile;

let scriptPromise: Promise<void> | null = null;
function loadScript(): Promise<void> {
  if (cf()) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<void>((resolve, reject) => {
    if (document.querySelector(`script[src^="https://challenges.cloudflare.com/turnstile"]`) && cf()) {
      return resolve();
    }
    window.onTurnstileLoad = () => resolve();
    const s = document.createElement("script");
    s.src = CF_SCRIPT;
    s.async = true;
    s.defer = true;
    s.onerror = () => { scriptPromise = null; reject(new Error("script load failed")); };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

// ── Types ────────────────────────────────────────────────────────────────────

type State =
  | "checking"    // GET /api/turnstile/status in flight
  | "widget"      // showing the widget
  | "submitting"  // POST /api/turnstile/verify in flight
  | "success"     // brief success flash
  | "error"       // verification rejected
  | "unavailable" // Cloudflare / network down
  | "done";       // popup dismissed — children visible

// ── Component ────────────────────────────────────────────────────────────────

// ── Fresh-launch detection key stored in sessionStorage ──────────────────────
// sessionStorage is cleared when the Telegram Mini App is closed (tab close).
// A page refresh within the same session preserves the key, so the user is
// not re-challenged on refresh — only on a genuine app close + reopen.
const LAUNCH_VERIFIED_KEY = "ts_launch_verified";

export default function TurnstileGate({ children }: { children: React.ReactNode }) {
  const siteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() ?? "";
  const isDevelopment = import.meta.env.DEV;

  // Always start in "checking" — never skip the gate regardless of site-key presence.
  // A missing site key means misconfiguration and must block access, not grant it.
  const [state, setState] = useState<State>("checking");
  const [msg, setMsg] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const alive = useRef(true);

  // ── cleanup ────────────────────────────────────────────────────────────────
  const dropWidget = useCallback(() => {
    const api = cf();
    if (widgetId.current !== null && api) {
      try { api.remove(widgetId.current); } catch { /* ignore */ }
      widgetId.current = null;
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; dropWidget(); };
  }, [dropWidget]);

  // ── step 1 — check feature setting and session ─────────────────────────────
  // The server setting is authoritative; when Turnstile is disabled, do not
  // load Cloudflare's script or block the app, even on a fresh launch.
  const checkStatus = useCallback(async () => {
    // Local development remains usable without production Cloudflare keys.
    if (!siteKey && isDevelopment) {
      setState("done");
      return;
    }

    setState("checking");
    try {
      const r = await fetch("/api/turnstile/status", { credentials: "include", cache: "no-store" });
      if (!r.ok) throw new Error("Turnstile status request failed");
      const d = await r.json() as { verified: boolean; configured: boolean; enabled?: boolean };
      if (!alive.current) return;

      if (d.enabled === false) {
        setState("done");
        return;
      }

      // Missing site key means misconfiguration only while the challenge is enabled.
      if (!siteKey) {
        console.error('[Turnstile] ❌ VITE_TURNSTILE_SITE_KEY is not set — access blocked');
        setMsg("Security verification is not properly configured. Contact support.");
        setState("unavailable");
        return;
      }

      const launchVerified = sessionStorage.getItem(LAUNCH_VERIFIED_KEY) === "1";
      if (!launchVerified) {
        // Fresh app launch: clear any old server session and require a challenge.
        fetch("/api/turnstile/invalidate", { method: "POST", credentials: "include" })
          .catch(() => { /* non-critical */ });
        setState("widget");
        return;
      }

      if (d.verified) {
        console.log('[Turnstile] ✅ Session already verified — skipping challenge');
        setState("done");
      } else if (!d.configured) {
        // Server keys missing — this is a misconfiguration, not a pass-through.
        console.error('[Turnstile] ❌ Server reports Turnstile not configured — access blocked');
        setMsg("Security verification is not configured on the server. Contact support.");
        setState("unavailable");
      } else {
        console.log('[Turnstile] ℹ️ Not yet verified — showing challenge widget');
        setState("widget");
      }
    } catch {
      if (alive.current) {
        if (!siteKey) {
          setMsg("Security verification is not properly configured. Contact support.");
          setState("unavailable");
        } else {
          console.warn('[Turnstile] ⚠️ Status check failed — showing widget as fallback');
          setState("widget");
        }
      }
    }
  }, [siteKey, isDevelopment]);

  useEffect(() => { checkStatus(); }, [checkStatus]);

  // ── step 2 — render widget ─────────────────────────────────────────────────
  useEffect(() => {
    if (state !== "widget") return;
    // Missing site key means misconfiguration — block, never grant access.
    if (!siteKey) {
      console.error('[Turnstile] ❌ Site key missing — cannot render widget, blocking access');
      setMsg("Security verification is not properly configured. Contact support.");
      setState("unavailable");
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        console.log('[Turnstile] 🔄 Loading Cloudflare Turnstile script...');
        await loadScript();
        if (cancelled || !alive.current) return;
        console.log('[Turnstile] ✅ Cloudflare script loaded successfully');
        const el = containerRef.current;
        if (!el) return;
        dropWidget();
        const api = cf()!;
        const id = api.render(el, {
          sitekey: siteKey,
          theme: "dark",
          size: "normal",
          callback: (token) => {
            if (alive.current) {
              console.log('[Turnstile] ✅ Token received from widget — starting backend verification');
              submit(token);
            }
          },
          "expired-callback": () => {
            const a = cf();
            if (widgetId.current !== null && a) {
              console.log('[Turnstile] ℹ️ Token expired — resetting widget');
              try { a.reset(widgetId.current); } catch { /* ignore */ }
            }
          },
          "error-callback": (code) => {
            if (!alive.current) return;
            console.error('[Turnstile] ❌ Widget error, code:', code);
            const net = !code || code.startsWith("110") || code === "crashed";
            setMsg(net
              ? "Cloudflare could not load. Check your connection and retry."
              : "Widget error. Please retry.");
            setState(net ? "unavailable" : "error");
          },
        });
        widgetId.current = id;
        console.log('[Turnstile] ✅ Widget rendered successfully, id:', id);
      } catch (err) {
        if (!alive.current) return;
        console.error('[Turnstile] ❌ Failed to load Cloudflare script:', err);
        setMsg("Failed to load verification widget. Please retry.");
        setState("unavailable");
      }
    })();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, siteKey]);

  // ── step 3 — verify token ──────────────────────────────────────────────────
  // Retries the POST with the same token on transient network / 503 errors
  // (exponential back-off: 1 s → 2 s → 4 s) before surfacing the "unavailable"
  // state.  The token is only refreshed (widget re-render) after all fetch
  // retries fail — this keeps the user on "Verifying…" instead of flashing
  // an error before they even saw the challenge widget.
  const MAX_FETCH_RETRIES = 3;

  async function submit(token: string, attempt = 0, idempotencyKey = window.crypto.randomUUID()): Promise<void> {
    setState("submitting");
    console.log(`[Turnstile] 🔄 Backend verification started (attempt ${attempt + 1})`);
    try {
      const r = await fetch("/api/turnstile/verify", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, idempotencyKey }),
      });
      const d = await r.json() as { success: boolean; message?: string; retryable?: boolean };
      if (!alive.current) return;

      if (d.success) {
        console.log('[Turnstile] ✅ Backend verification success — access granted');
        // Mark this launch as verified so page refreshes skip the challenge
        try { sessionStorage.setItem(LAUNCH_VERIFIED_KEY, "1"); } catch { /* ignore */ }
        setState("success");
        setTimeout(() => { if (alive.current) setState("done"); }, 700);
        return;
      }

      console.warn(`[Turnstile] ❌ Backend verification failed: ${d.message ?? 'unknown'} retryable=${d.retryable}`);
      const isTransient = r.status === 503 || d.retryable === true;
      if (isTransient && attempt < MAX_FETCH_RETRIES) {
        // Back-off and retry the same token — the server is warming up
        await new Promise(res => setTimeout(res, Math.min(1000 * 2 ** attempt, 8000)));
        if (!alive.current) return;
        return submit(token, attempt + 1, idempotencyKey);
      }

      if (isTransient) {
        // All retries exhausted — surface a clear error so the user can act.
        // Do NOT silently reset to "widget"; that creates an invisible loop.
        setMsg(d.message ?? "Verification service unavailable. Please retry.");
        setState("unavailable");
      } else {
        setMsg(d.message ?? "Verification failed. Please try again.");
        setState("error");
      }
    } catch (err) {
      if (!alive.current) return;
      console.error(`[Turnstile] ❌ Network error during verification (attempt ${attempt + 1}):`, err);
      // Network error — retry silently before surfacing anything.
      // Root-cause scenario: server is still starting when Cloudflare
      // auto-solves the challenge, so the POST fires before the API is ready.
      if (attempt < MAX_FETCH_RETRIES) {
        await new Promise(res => setTimeout(res, Math.min(1000 * 2 ** attempt, 8000)));
        if (!alive.current) return;
        return submit(token, attempt + 1, idempotencyKey);
      }
      // All retries exhausted — show error with a manual retry button
      setMsg("Verification service temporarily unavailable. Please retry.");
      setState("unavailable");
    }
  }

  // Keep the app branded and visibly loading while verification blocks the app.
  if (state === "done") return <>{children}</>;

  const widgetIsVisible =
    state === "widget" || state === "submitting" || state === "error" || state === "unavailable";
  const screenReaderMessage = state === "error" || state === "unavailable" ? msg : "";
  const loadingMessage = state === "checking"
    ? "Loading AdzBux…"
    : state === "submitting"
      ? "Verifying…"
      : state === "success"
        ? "Verified. Opening AdzBux…"
        : state === "widget"
          ? "Complete the security check to continue"
          : msg;

  return (
    <main className="adzbux-splash" aria-label="AdzBux loading screen">
      <h1 className="adzbux-splash__title">AdzBux</h1>
      <img className="adzbux-splash__image" src="/adzbux-loading.png" alt="AdzBux" />
      <p className="adzbux-splash__message" role="status" aria-live="polite">{loadingMessage}</p>
      {(state === "checking" || state === "submitting" || state === "success") && (
        <span className="adzbux-splash__spinner" aria-hidden="true" />
      )}
      {widgetIsVisible && siteKey && (
        <div ref={containerRef} className="adzbux-splash__widget" />
      )}
      {screenReaderMessage && (
        <button
          type="button"
          className="adzbux-splash__retry"
          onClick={() => {
            setMsg("");
            void checkStatus();
          }}
        >
          Try again
        </button>
      )}
    </main>
  );
}
