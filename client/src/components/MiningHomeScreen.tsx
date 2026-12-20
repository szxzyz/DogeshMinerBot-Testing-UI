import { Component, Suspense, lazy, useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { showNotification } from "@/components/AppNotification";
import ProfileMissionPopup from "@/components/ProfileMissionPopup";
import { formatUserReward } from "@/lib/rewardFormat";
import { buildWorkers } from "@/game/workers";

// Home / Mine screen — premium idle-mining game UI (reference layout).
// UI ONLY: no mining engine, balances, hashrate or worker math lives here.
// Real data used where it exists: avatar (Telegram/user, unchanged) and
// daily check-in status + claim (existing endpoints).
// Placeholders, clearly not functional yet: BTC balance (no BTC ledger
// exists yet — shows 0.00000000, never a fake positive amount), hearts and
// diamonds (both show "—" per Phase 1.1 — no TON value displayed in this
// UI phase), Total Hashrate (0 GH/s — no workers exist yet), worker cards
// (visual class placeholders, no invented GH/s or worker records).

const DAILY_BONUS = 0.2; // mirrors DailyCheckinCard's existing reward constant

/** Dynamic total hashrate from real powerGh (GH/s, rolling up to TH/s). */
function formatTotalHashrate(powerGh: number): string {
  if (!Number.isFinite(powerGh) || powerGh <= 0) return "0 GH/s";
  if (powerGh >= 1000) return `${(powerGh / 1000).toFixed(2)} TH/s`;
  return `${Number.isInteger(powerGh) ? powerGh : powerGh.toFixed(2)} GH/s`;
}

function formatGhCard(gh: number | null): string {
  if (gh === null) return "— GH/s";
  return `${Number.isInteger(gh) ? gh : gh.toFixed(2)} GH/s`;
}

function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

type ClaimError = Error & { requiresNameTag?: boolean };

// 3D island (Phase 2): lazy-loaded so three/fiber only download on Mine.
// The SVG MiningScene below remains the loading + WebGL fallback.
const MiningWorld3D = lazy(() => import("@/components/tycoon/MiningWorld3D"));

function webglAvailable(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/* If WebGL context creation fails at runtime, fall back to the SVG scene. */
class SceneErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <MiningScene /> : this.props.children;
  }
}

function soon(label: string) {
  showNotification(`${label} is coming soon`, "info");
}

/* ───────────────────────── small game icons ───────────────────────── */

function BtcCoin({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" style={{ flexShrink: 0, filter: "drop-shadow(0 2px 3px rgba(0,0,0,0.45))" }}>
      <defs>
        <radialGradient id="btcCoinG" cx="35%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#FFE3A3" /><stop offset="45%" stopColor="#F7931A" /><stop offset="100%" stopColor="#D96F06" />
        </radialGradient>
      </defs>
      <circle cx="24" cy="24" r="22" fill="url(#btcCoinG)" />
      <circle cx="24" cy="24" r="18.5" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.6" />
      <path d="M20.5 10.5v3M27.5 10.5v3M20.5 34.5v3M27.5 34.5v3" stroke="#FFF3D6" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M18 17.5c0-1.4 1.1-2.5 2.5-2.5h4.2c2.9 0 5.3 2 5.3 4.6 0 1.8-1.2 3.3-2.9 4 2.1.5 3.6 2.2 3.6 4.3 0 2.8-2.6 5.1-5.9 5.1h-4.3c-1.4 0-2.5-1.1-2.5-2.5v-13Z" fill="#FFF7E0" />
      <path d="M22.5 19.4h1.9c1.1 0 2 .8 2 1.8s-.9 1.9-2 1.9h-1.9v-3.7Zm0 6.6h2.3c1.2 0 2.1.9 2.1 2s-.9 1.9-2.1 1.9h-2.3V26Z" fill="#E07B0F" />
    </svg>
  );
}

function HeartIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0, filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.4))" }}>
      <defs>
        <linearGradient id="heartG" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FF7D9C" /><stop offset="100%" stopColor="#F43F5E" />
        </linearGradient>
      </defs>
      <path d="M12 21s-7.5-4.7-10-9.3C.4 8.6 2.3 4.9 6 4.9c2.2 0 3.7 1.2 6 3.6 2.3-2.4 3.8-3.6 6-3.6 3.7 0 5.6 3.7 4 6.8C19.5 16.3 12 21 12 21Z" fill="url(#heartG)" />
      <ellipse cx="7.5" cy="9" rx="2.4" ry="1.5" fill="rgba(255,255,255,0.55)" transform="rotate(-25 7.5 9)" />
    </svg>
  );
}

function DiamondIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0, filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.4))" }}>
      <path d="M6 3h12l4 6-10 12L2 9l4-6Z" fill="#22C3EE" />
      <path d="M6 3h12l4 6H2l4-6Z" fill="#7DD3FC" />
      <path d="M2 9h20L12 21 2 9Z" fill="#38BDF8" />
      <path d="M9.5 3 12 9l2.5-6" fill="#BAE6FD" opacity="0.85" />
      <path d="M12 9v12L6.5 9h5.5Zm0 0L17.5 9H12Z" fill="#0284C7" opacity="0.55" />
    </svg>
  );
}

function GearIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="mine-shortcut-art">
      <defs><radialGradient id="gearG" cx="40%" cy="35%"><stop offset="0%" stopColor="#E8EEF4" /><stop offset="100%" stopColor="#8FA3B5" /></radialGradient></defs>
      <path d="M24 4l3.2 6.4 6.8-2.2 1.2 6.8 6.6 2.4-2.4 6.4 2.4 6.4-6.6 2.4-1.2 6.8-6.8-2.2L24 44l-3.2-6.8-6.8 2.2-1.2-6.8-6.6-2.4 2.4-6.4L6.2 17.4l6.6-2.4L14 8.2l6.8 2.2L24 4Z" fill="url(#gearG)" stroke="#5B7186" strokeWidth="1.6" />
      <circle cx="24" cy="24" r="7" fill="#DCE6EF" stroke="#5B7186" strokeWidth="1.6" />
    </svg>
  );
}

function DocIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="mine-shortcut-art">
      <rect x="10" y="5" width="26" height="38" rx="3" fill="#F8FAFC" stroke="#B6C2D2" strokeWidth="1.6" />
      <rect x="17" y="12" width="14" height="3.4" rx="1.7" fill="#94A3B8" />
      <rect x="17" y="19" width="14" height="3.4" rx="1.7" fill="#CBD5E1" />
      <rect x="17" y="26" width="10" height="3.4" rx="1.7" fill="#CBD5E1" />
      <circle cx="33" cy="33" r="9" fill="#38BDF8" stroke="#fff" strokeWidth="2" />
      <path d="M33 27.5a5.5 5.5 0 0 1 0 11Z" fill="#7C3AED" />
    </svg>
  );
}

function MegaphoneIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="mine-shortcut-art">
      <path d="M8 28v-8c0-1.1.9-2 2-2h4v12h-4c-1.1 0-2-.9-2-2Z" fill="#64748B" />
      <path d="M14 22 36 10c1.8-1 4 .3 4 2.3v17.4c0 2-2.2 3.3-4 2.3L14 30Z" fill="#F43F5E" />
      <path d="M14 27h4l-1 10a3.5 3.5 0 0 1-7-.8l1.6-8.2c.2-.7 1.2-1 2.4-1Z" fill="#334155" transform="translate(4 4)" />
      <path d="M36 14c2.5 2 4 5 4 8s-1.5 6-4 8" fill="none" stroke="#FDA4AF" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M14 22 36 10v22L14 30Z" fill="rgba(255,255,255,0.18)" />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="mine-shortcut-art">
      <defs><linearGradient id="starG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#FFE9A8" /><stop offset="100%" stopColor="#F59E0B" /></linearGradient></defs>
      <path d="M24 4l5.6 11.9 13 1.6-9.6 8.9 2.5 12.9L24 33.2l-11.5 6.1L15 26.4 5.4 17.5l13-1.6L24 4Z" fill="url(#starG)" stroke="#B45309" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M24 4l5.6 11.9 13 1.6-9.6 8.9 2.5 12.9L24 33.2V4Z" fill="rgba(255,255,255,0.25)" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="mine-shortcut-art">
      <rect x="7" y="10" width="34" height="32" rx="4" fill="#FFF7ED" stroke="#C2410C" strokeWidth="1.8" />
      <rect x="7" y="10" width="34" height="11" rx="4" fill="#F97316" />
      <rect x="14" y="5" width="4" height="9" rx="2" fill="#94A3B8" /><rect x="30" y="5" width="4" height="9" rx="2" fill="#94A3B8" />
      <rect x="13" y="26" width="6" height="5" rx="1.4" fill="#FDBA74" /><rect x="21" y="26" width="6" height="5" rx="1.4" fill="#38BDF8" /><rect x="29" y="26" width="6" height="5" rx="1.4" fill="#FDBA74" />
      <rect x="13" y="34" width="6" height="5" rx="1.4" fill="#CBD5E1" /><rect x="21" y="34" width="6" height="5" rx="1.4" fill="#F43F5E" />
    </svg>
  );
}

function GiftIcon({ box = "#EF4444", ribbon = "#FDE68A" }: { box?: string; ribbon?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="mine-shortcut-art">
      <rect x="9" y="18" width="30" height="24" rx="3" fill={box} />
      <rect x="6" y="12" width="36" height="8" rx="2.5" fill={box} stroke="rgba(0,0,0,0.18)" strokeWidth="1.2" />
      <rect x="21" y="12" width="6" height="30" fill={ribbon} />
      <path d="M24 12c-5 0-8-2.2-8-5 0-2.4 2.4-3.8 4.6-3 2.5.9 3.4 4.4 3.4 8Zm0 0c5 0 8-2.2 8-5 0-2.4-2.4-3.8-4.6-3C24.9 4.9 24 8.4 24 12Z" fill={ribbon} stroke="rgba(0,0,0,0.15)" strokeWidth="1" />
      <rect x="9" y="18" width="30" height="24" rx="3" fill="rgba(255,255,255,0.14)" />
    </svg>
  );
}

function FaceIcon({ kind }: { kind: "hero" | "angel" | "demon" }) {
  if (kind === "demon") {
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true" className="mine-shortcut-art">
        <path d="M9 16C5 10 4 6 5 3c3 1 6.5 4 8.5 8Z" fill="#DC2626" stroke="#7F1D1D" strokeWidth="1.4" />
        <path d="M39 16c4-6 5-10 4-13-3 1-6.5 4-8.5 8Z" fill="#DC2626" stroke="#7F1D1D" strokeWidth="1.4" />
        <circle cx="24" cy="25" r="17" fill="#7C6AAE" />
        <path d="M9 22a15 15 0 0 1 30 0c0 2-1 3-3 3H12c-2 0-3-1-3-3Z" fill="#5B4A8A" />
        <circle cx="17.5" cy="27" r="2.6" fill="#F87171" /><circle cx="30.5" cy="27" r="2.6" fill="#F87171" />
        <path d="M17 34c2.4 2.4 11.6 2.4 14 0" stroke="#2E1065" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        <path d="M19 33.5l1.5 3 1.8-2.6M28.5 33.5l-1.5 3-1.8-2.6" fill="#fff" />
      </svg>
    );
  }
  if (kind === "angel") {
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true" className="mine-shortcut-art">
        <ellipse cx="24" cy="7" rx="10" ry="3.6" fill="none" stroke="#FBBF24" strokeWidth="3" />
        <circle cx="24" cy="26" r="16" fill="#FFD9B3" />
        <path d="M8 25c0-10 7-16 16-16s16 6 16 16c0 1.5-1 2.5-2.5 2.5h-7l-1.5-5h-9l-1.5 5h-8C9 27.5 8 26.5 8 25Z" fill="#FDE68A" />
        <circle cx="18" cy="27" r="2.2" fill="#292524" /><circle cx="30" cy="27" r="2.2" fill="#292524" />
        <path d="M20 33c1.4 1.6 6.6 1.6 8 0" stroke="#B45309" strokeWidth="2" fill="none" strokeLinecap="round" />
        <circle cx="13.5" cy="31" r="2.4" fill="#FDA4AF" opacity="0.8" /><circle cx="34.5" cy="31" r="2.4" fill="#FDA4AF" opacity="0.8" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="mine-shortcut-art">
      <circle cx="24" cy="25" r="16" fill="#FFD9B3" />
      <path d="M8 24c-1-9 6-15 16-15s17 6 16 15c-1 1.5-3 1-4.5-.5C34 20 30 19 26 20c-6 1.5-12-1-14.5 2C10 24 8.8 25.5 8 24Z" fill="#6B4423" />
      <circle cx="18" cy="27" r="2.2" fill="#292524" /><circle cx="30" cy="27" r="2.2" fill="#292524" />
      <path d="M20 33c1.4 1.6 6.6 1.6 8 0" stroke="#92400E" strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle cx="13.5" cy="31" r="2.4" fill="#FDA4AF" opacity="0.8" /><circle cx="34.5" cy="31" r="2.4" fill="#FDA4AF" opacity="0.8" />
    </svg>
  );
}

/* ───────────────────────── miner characters ───────────────────────── */

/** One visual worker class. Future phases add classes here (unique art,
 * name, level, GH/s) — slots below are placeholders with no worker records. */
type WorkerClass = "farmer" | "digger" | "ragged" | "hero";

function MinerFigure({ variant = "farmer", swing = false }: { variant?: WorkerClass; swing?: boolean }) {
  return (
    <svg viewBox="0 0 100 122" aria-hidden="true" style={{ width: "100%", height: "100%", display: "block" }}>
      <defs>
        <linearGradient id={`overalls-${variant}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4A90D9" /><stop offset="100%" stopColor="#2563A8" />
        </linearGradient>
        <linearGradient id={`skin-${variant}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFE3C2" /><stop offset="100%" stopColor="#FFCF9E" />
        </linearGradient>
      </defs>
      <ellipse cx="50" cy="116" rx="31" ry="5" fill="rgba(74,47,24,0.22)" />
      {/* boots + legs */}
      <rect x="33" y="102" width="13" height="10" rx="4" fill="#6B4423" stroke="#4A2F18" strokeWidth="1.4" />
      <rect x="54" y="102" width="13" height="10" rx="4" fill="#5A3A1E" stroke="#4A2F18" strokeWidth="1.4" />
      <rect x="35.5" y="103.5" width="5" height="3" rx="1.5" fill="#A9743F" />
      <rect x="56.5" y="103.5" width="5" height="3" rx="1.5" fill="#A9743F" />
      <rect x="35" y="78" width="12" height="27" rx="4" fill="#2D6DB0" stroke="#1D4E7A" strokeWidth="1.3" />
      <rect x="53" y="78" width="12" height="27" rx="4" fill="#2563A8" stroke="#1D4E7A" strokeWidth="1.3" />
      {/* torso */}
      {variant === "hero" && (
        <path d="M32 44h36l7 54c-7-1-12-5-14-11l-3 9c-2.5-4-5-7-8-9-3 2-5.5 5-8 9l-3-9c-2 6-7 10-14 11Z" fill="#DC2626" stroke="#991B1B" strokeWidth="1.4" />
      )}
      {variant !== "ragged" ? (
        <>
          <rect x="32" y="46" width="36" height="36" rx="9" fill={`url(#overalls-${variant})`} stroke="#1D4E7A" strokeWidth="1.4" />
          <rect x="37" y="46" width="7" height="16" fill="#2D6DB0" /><rect x="56" y="46" width="7" height="16" fill="#2D6DB0" />
          <circle cx="40.5" cy="62" r="2.2" fill="#FDE68A" stroke="#B45309" strokeWidth="0.8" /><circle cx="59.5" cy="62" r="2.2" fill="#FDE68A" stroke="#B45309" strokeWidth="0.8" />
          <rect x="42" y="68" width="16" height="11" rx="2" fill="#1D4ED8" opacity="0.55" stroke="#1D4E7A" strokeWidth="1" strokeDasharray="3 2" />
          {variant === "digger" && (
            <>
              <path d="M32 55h36l-3 14H35Z" fill="#F59E0B" opacity="0.92" />
              <rect x="46" y="55" width="8" height="14" fill="#D97706" />
              <rect x="48.5" y="58" width="3" height="8" rx="1" fill="#FDE68A" />
            </>
          )}
          {variant === "hero" && (
            <rect x="32" y="66" width="36" height="7" fill="#F59E0B" stroke="#B45309" strokeWidth="1.2" />
          )}
        </>
      ) : (
        <>
          <rect x="33" y="47" width="34" height="35" rx="9" fill="#A68B6B" />
          <path d="M33 60l10 4-4 6 8 3-5 5 6 4H34c-2-7-2-15-1-22Z" fill="#8F7557" opacity="0.8" />
          <path d="M44 48c3 4 9 4 12 0l-2 8c-2.6 1.6-5.4 1.6-8 0l-2-8Z" fill="#7A6248" />
        </>
      )}
      {/* arms */}
      <rect x="22" y="50" width="12" height="24" rx="6" fill="#FFF3D6" transform="rotate(14 28 56)" />
      <g className={swing ? "mine-swing-arm" : undefined} style={swing ? { transformOrigin: "68px 54px" } : undefined}>
        <rect x="64" y="50" width="12" height="24" rx="6" fill="#FFF3D6" transform="rotate(-16 70 56)" />
        <circle cx="76" cy="72" r="6" fill={`url(#skin-${variant})`} />
        {variant === "hero" ? (
          <g strokeLinecap="round">
            <path d="M76 74 84 46" stroke="#92600F" strokeWidth="3.6" />
            <path d="M84 46V25l3.5-6L91 25v21Z" fill="#C7D2DC" stroke="#64748B" strokeWidth="1.4" />
            <path d="M78 46h13" stroke="#F59E0B" strokeWidth="3.4" />
          </g>
        ) : variant === "farmer" ? (
          <g stroke="#8A6A45" strokeWidth="3.4" strokeLinecap="round">
            <path d="M76 74 84 44" />
            <path d="M84 44v-13M79.5 44V31M88.5 44V31" stroke="#C7D2DC" strokeWidth="2.8" />
            <path d="M84 44h-13" stroke="#8A6A45" strokeWidth="3" />
          </g>
        ) : variant === "digger" ? (
          <g strokeLinecap="round">
            <path d="M76 74 86 42" stroke="#92600F" strokeWidth="3.6" />
            <path d="M86 42c4-3 7-3 10-1l-2 9c-3 3-8 2-11-1Z" fill="#9FB3C8" stroke="#64748B" strokeWidth="1.4" transform="rotate(24 89 44)" />
          </g>
        ) : (
          <g stroke="#8A6A45" strokeWidth="3.4" strokeLinecap="round">
            <path d="M76 74 88 48" />
            <path d="M88 48c-10-9-19-10-25-6 5-1.5 8.5-.5 11 1.5C70 41 64 42.5 60 47c9-2.5 19-1 28 4" fill="#9FB3C8" stroke="none" />
          </g>
        )}
      </g>
      <circle cx="24" cy="72" r="6" fill={`url(#skin-${variant})`} />
      {/* head */}
      <circle cx="50" cy="33" r="21" fill={`url(#skin-${variant})`} stroke="#C98A4B" strokeWidth="1.5" />
      <circle cx="29.5" cy="35" r="4.5" fill={`url(#skin-${variant})`} />
      <circle cx="70.5" cy="35" r="4.5" fill={`url(#skin-${variant})`} />
      {variant === "farmer" ? (
        <>
          <ellipse cx="50" cy="19" rx="27" ry="6.5" fill="#D9A85C" stroke="#B07E35" strokeWidth="1.6" />
          <path d="M36 18c1-8 6-12 14-12s13 4 14 12" fill="#E8BC72" stroke="#B07E35" strokeWidth="1.6" />
          <rect x="36" y="14.5" width="28" height="4" fill="#B07E35" />
          <path d="M42 9q2 4 0 9M50 7v11M58 9q-2 4 0 9" stroke="#C99B54" strokeWidth="1.4" fill="none" />
        </>
      ) : variant === "digger" ? (
        <>
          <path d="M31 24c1-11 9-17 19-17s18 6 19 17" fill="#FBBF24" stroke="#B45309" strokeWidth="1.8" />
          <ellipse cx="50" cy="24" rx="25" ry="5" fill="#F59E0B" stroke="#B45309" strokeWidth="1.6" />
          <rect x="44" y="11" width="12" height="9" rx="3" fill="#334155" />
          <circle cx="50" cy="15.5" r="3.4" fill="#FDE68A" stroke="#F59E0B" strokeWidth="1.4" />
          <circle cx="50" cy="15.5" r="7" fill="#FDE68A" opacity="0.35" />
        </>
      ) : (
        <path d="M29 32c-2-13 7-22 21-22s23 9 21 22c-2 2.5-5 1.5-7-1-1-4-4-6-7-5.5-2 3-6 3.5-9 1.5-6-3.5-13-1-15 3-1 2-2.5 3.5-4 2Z" fill="#6B4423" stroke="#4A2F18" strokeWidth="1.3" />
      )}
      <circle cx="42.5" cy="35" r="2.7" fill="#292524" />
      <circle cx="57.5" cy="35" r="2.7" fill="#292524" />
      <path d="M45 43c2.6 2.6 7.4 2.6 10 0" stroke="#B45309" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <circle cx="35" cy="41" r="3.4" fill="#FDA4AF" opacity="0.75" />
      <circle cx="65" cy="41" r="3.4" fill="#FDA4AF" opacity="0.75" />
    </svg>
  );
}

function Mascot() {
  // Gift-carrying miner mascot for the check-in banner.
  return (
    <svg viewBox="0 -8 110 108" aria-hidden="true" style={{ width: "100%", height: "100%", display: "block" }}>
      <rect x="58" y="58" width="13" height="17" rx="3" fill="#2563A8" />
      <rect x="73" y="58" width="13" height="17" rx="3" fill="#1D4ED8" />
      <rect x="55" y="73" width="15" height="9" rx="4" fill="#6B4423" />
      <rect x="72" y="73" width="15" height="9" rx="4" fill="#5A3A1E" />
      <rect x="53" y="34" width="36" height="28" rx="9" fill="#2D6DB0" />
      <rect x="44" y="38" width="11" height="20" rx="5.5" fill="#FFF3D6" transform="rotate(18 49 48)" />
      <circle cx="42" cy="58" r="5.5" fill="#FFCF9E" />
      <g className="mine-gift-bob">
        <rect x="14" y="44" width="30" height="30" rx="4" fill="#EF4444" />
        <rect x="11" y="37" width="36" height="9" rx="3" fill="#DC2626" stroke="rgba(0,0,0,0.2)" strokeWidth="1" />
        <rect x="26" y="37" width="6" height="37" fill="#FDE68A" />
        <path d="M29 37c-5 0-8-2.2-8-5 0-2.3 2.3-3.6 4.4-2.8C27.8 30 29 33.4 29 37Zm0 0c5 0 8-2.2 8-5 0-2.3-2.3-3.6-4.4-2.8C30.2 30 29 33.4 29 37Z" fill="#FDE68A" />
      </g>
      <rect x="84" y="40" width="11" height="20" rx="5.5" fill="#FFF3D6" transform="rotate(-18 89 50)" />
      <circle cx="97" cy="60" r="5.5" fill="#FFCF9E" />
      <circle cx="71" cy="21" r="20" fill="#FFCF9E" />
      <ellipse cx="71" cy="8" rx="26" ry="6" fill="#D9A85C" stroke="#B07E35" strokeWidth="1.5" />
      <path d="M57 7c1-8 6-11.5 14-11.5S84-1 85 7" fill="#E8BC72" stroke="#B07E35" strokeWidth="1.5" transform="translate(0 3)" />
      <circle cx="64" cy="23" r="2.5" fill="#292524" /><circle cx="78" cy="23" r="2.5" fill="#292524" />
      <path d="M66 30c2.4 2.4 7.6 2.4 10 0" stroke="#B45309" strokeWidth="2.1" fill="none" strokeLinecap="round" />
      <circle cx="57" cy="28" r="3.2" fill="#FDA4AF" opacity="0.8" /><circle cx="85" cy="28" r="3.2" fill="#FDA4AF" opacity="0.8" />
    </svg>
  );
}

/* ───────────────────────── mining scene ───────────────────────── */

function MiningScene() {
  return (
    <svg viewBox="0 0 400 340" preserveAspectRatio="xMidYMid slice" aria-label="Miners at work on a golden crystal rock" role="img" style={{ width: "100%", height: "100%", display: "block" }}>
      <defs>
        <linearGradient id="sceneSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5EB2F2" /><stop offset="45%" stopColor="#9FD8FF" /><stop offset="100%" stopColor="#FFE3B3" />
        </linearGradient>
        <linearGradient id="sceneRock" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#9A6B48" /><stop offset="100%" stopColor="#5F3D24" />
        </linearGradient>
        <linearGradient id="sceneField" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8ED081" /><stop offset="100%" stopColor="#4CAF50" />
        </linearGradient>
        <linearGradient id="goldA" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFF3B0" /><stop offset="55%" stopColor="#FFD93D" /><stop offset="100%" stopColor="#F5A623" />
        </linearGradient>
        <linearGradient id="goldB" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFD93D" /><stop offset="100%" stopColor="#F28C13" />
        </linearGradient>
        <linearGradient id="goldC" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F5A623" /><stop offset="100%" stopColor="#E8760A" />
        </linearGradient>
        <radialGradient id="goldGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFD93D" stopOpacity="0.55" /><stop offset="60%" stopColor="#F5A623" stopOpacity="0.22" /><stop offset="100%" stopColor="#F5A623" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="lanternGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.9" /><stop offset="100%" stopColor="#FDE68A" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="400" height="340" fill="url(#sceneSky)" />
      {/* sun + drifting clouds */}
      <circle cx="52" cy="34" r="30" fill="url(#lanternGlow)" />
      <circle cx="52" cy="34" r="15" fill="#FFE9A8" stroke="#F5A623" strokeWidth="2" />
      <g fill="#FFFFFF" opacity="0.92" className="mine-cloud-drift">
        <ellipse cx="330" cy="36" rx="34" ry="13" /><ellipse cx="310" cy="28" rx="22" ry="11" /><ellipse cx="354" cy="28" rx="20" ry="10" />
      </g>
      <g fill="#FFFFFF" opacity="0.85" className="mine-cloud-drift mine-cloud-drift-d">
        <ellipse cx="150" cy="52" rx="26" ry="10" /><ellipse cx="134" cy="45" rx="17" ry="9" /><ellipse cx="166" cy="45" rx="15" ry="8" />
      </g>
      {/* distant fantasy mountains */}
      <path d="M0 110 52 66 104 100 158 56 214 96 268 62 322 100 400 70 V140 H0Z" fill="#8E7CC3" opacity="0.55" />
      <ellipse cx="200" cy="150" rx="185" ry="145" fill="url(#goldGlow)" />
      {/* floating island top surface */}
      <path d="M0 104 Q200 82 400 104 L400 246 Q300 302 200 308 Q100 302 0 246 Z" fill="url(#sceneField)" />
      <path d="M0 150 Q120 128 250 146 T400 140 V230 Q300 282 200 288 Q100 282 0 230 Z" fill="#66BB6A" opacity="0.55" />
      {/* island rocky underside cone */}
      <path d="M52 282 Q200 316 348 282 L300 306 Q200 330 100 306 Z" fill="url(#sceneRock)" />
      <path d="M118 302 282 298 200 340Z" fill="#7A5136" />
      <path d="M118 302 200 340 176 304Z" fill="#8F6238" opacity="0.8" />
      <path d="M150 314h100M172 326h56" stroke="#4E3421" strokeWidth="3" strokeLinecap="round" opacity="0.6" />
      {/* background machinery: drill rig (left) + mine cart (right) */}
      <g>
        <path d="M30 246 52 176l22 70M16 246h72M52 176v52" stroke="#7A5A38" strokeWidth="5" strokeLinecap="round" fill="none" />
        <path d="M52 228l-5 10 5 8 5-8Z" fill="#9FB3C8" stroke="#64748B" strokeWidth="1.4" />
        <circle cx="52" cy="184" r="7" fill="#5B4A38" stroke="#3E2F22" strokeWidth="2" />
        <path d="M16 246h72l6 8H10Z" fill="#6B4E2E" />
      </g>
      <g>
        <path d="M318 222h64l-8 34h-48Z" fill="#8A5A3A" stroke="#5F3D24" strokeWidth="2" strokeLinejoin="round" />
        <path d="M322 234h56M326 246h48" stroke="#5F3D24" strokeWidth="2" />
        <circle cx="332" cy="262" r="8" fill="#3E2F22" stroke="#1F150E" strokeWidth="2" />
        <circle cx="366" cy="262" r="8" fill="#3E2F22" stroke="#1F150E" strokeWidth="2" />
        <circle cx="336" cy="220" r="7" fill="#F5A623" stroke="#B45309" strokeWidth="1.6" />
        <circle cx="352" cy="216" r="8" fill="#FFD93D" stroke="#B45309" strokeWidth="1.6" />
        <circle cx="366" cy="221" r="6.5" fill="#F28C13" stroke="#B45309" strokeWidth="1.6" />
      </g>
      {/* crates */}
      <g stroke="#5F3D24" strokeWidth="2">
        <rect x="98" y="238" width="30" height="26" rx="3" fill="#A9743F" />
        <path d="M98 238l30 26M128 238L98 264" />
        <rect x="108" y="216" width="24" height="22" rx="3" fill="#BC8648" />
        <path d="M108 216l24 22M132 216l-24 22" />
      </g>
      {/* island trees + flowers */}
      <g>
        <path d="M44 176v-22" stroke="#6B4E2E" strokeWidth="6" strokeLinecap="round" />
        <circle cx="44" cy="142" r="17" fill="#3E9B4F" /><circle cx="30" cy="152" r="12" fill="#57B368" /><circle cx="58" cy="152" r="12" fill="#2F7D3E" />
        <circle cx="38" cy="138" r="2.4" fill="#FF6B81" /><circle cx="50" cy="148" r="2.4" fill="#FFD93D" />
        <path d="M356 204v-26" stroke="#6B4E2E" strokeWidth="6" strokeLinecap="round" />
        <circle cx="356" cy="166" r="19" fill="#3E9B4F" /><circle cx="340" cy="178" r="13" fill="#57B368" /><circle cx="372" cy="178" r="13" fill="#2F7D3E" />
        <circle cx="349" cy="161" r="2.6" fill="#FFD93D" /><circle cx="364" cy="172" r="2.6" fill="#FF6B81" />
      </g>
      <g>
        <circle cx="92" cy="272" r="3" fill="#FF6B81" /><circle cx="132" cy="284" r="2.6" fill="#FFD93D" />
        <circle cx="286" cy="278" r="3" fill="#FFFFFF" /><circle cx="316" cy="288" r="2.6" fill="#FF6B81" />
        <circle cx="176" cy="290" r="2.6" fill="#FFFFFF" /><circle cx="238" cy="286" r="2.6" fill="#FF8FAB" />
      </g>
      {/* crystal + miners scaled up to fill the scene (composition preserved) */}
      <g transform="translate(-52 -38) scale(1.26)">
      <ellipse cx="200" cy="196" rx="150" ry="20" fill="rgba(0,0,0,0.20)" />
      {/* golden crystal rock */}
      <g className="mine-crystal-glow">
        <path d="M200 28 268 118 242 200 150 200 128 116Z" fill="url(#goldA)" stroke="#D97706" strokeWidth="2" strokeLinejoin="round" />
        <path d="M200 28 268 118 236 122 208 62Z" fill="#FFE873" opacity="0.85" />
        <path d="M150 200 128 116 182 108 186 200Z" fill="url(#goldC)" opacity="0.9" />
        <path d="M186 200 182 108 236 122 242 200Z" fill="url(#goldB)" opacity="0.9" />
        <path d="M128 116 200 28 236 122 182 108Z" fill="#FFEC8B" opacity="0.55" />
        <path d="M272 150 322 168 306 202 252 196Z" fill="url(#goldB)" stroke="#D97706" strokeWidth="2" strokeLinejoin="round" />
        <path d="M272 150 322 168 290 176Z" fill="#FFE873" opacity="0.8" />
        <path d="M132 158 170 172 158 202 118 194Z" fill="url(#goldC)" stroke="#D97706" strokeWidth="2" strokeLinejoin="round" />
        <path d="M132 158 170 172 146 180Z" fill="#FFD93D" opacity="0.85" />
      </g>
      {/* sparkles */}
      <g fill="#FFF7CC">
        <path className="mine-sparkle" d="M170 58l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5Z" />
        <path className="mine-sparkle mine-sparkle-d" d="M252 92l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" />
        <path className="mine-sparkle mine-sparkle-d2" d="M140 140l1.8 4.4 4.4 1.8-4.4 1.8-1.8 4.4-1.8-4.4-4.4-1.8 4.4-1.8Z" />
      </g>
      {/* miners around the rock */}
      <svg x="88" y="118" width="62" height="76" viewBox="0 0 100 122"><MinerFigure variant="farmer" swing /></svg>
      <svg x="252" y="92" width="58" height="72" viewBox="0 0 100 122"><MinerFigure variant="ragged" swing /></svg>
      <svg x="118" y="172" width="52" height="64" viewBox="0 0 100 122"><MinerFigure variant="farmer" /></svg>
      <svg x="238" y="52" width="46" height="56" viewBox="0 0 100 122"><MinerFigure variant="digger" /></svg>
      {/* floating BTC coins */}
      <g className="mine-coin-float">
        <circle cx="120" cy="96" r="13" fill="#F7931A" stroke="#FFF3D6" strokeWidth="2" />
        <text x="120" y="101" textAnchor="middle" fontSize="13" fontWeight="900" fill="#FFF7E0">₿</text>
      </g>
      <g className="mine-coin-float-d">
        <circle cx="298" cy="66" r="11" fill="#F7931A" stroke="#FFF3D6" strokeWidth="2" />
        <text x="298" y="70.5" textAnchor="middle" fontSize="11" fontWeight="900" fill="#FFF7E0">₿</text>
      </g>
      </g>
      {/* glowing lanterns in the foreground */}
      <g>
        <path d="M64 300v-42" stroke="#4A3520" strokeWidth="4" strokeLinecap="round" />
        <circle cx="64" cy="252" r="15" fill="url(#lanternGlow)" />
        <circle cx="64" cy="252" r="6" fill="#FDE68A" stroke="#B45309" strokeWidth="1.6" className="mine-sparkle" />
        <path d="M340 296v-40" stroke="#4A3520" strokeWidth="4" strokeLinecap="round" />
        <circle cx="340" cy="250" r="15" fill="url(#lanternGlow)" />
        <circle cx="340" cy="250" r="6" fill="#FDE68A" stroke="#B45309" strokeWidth="1.6" className="mine-sparkle mine-sparkle-d" />
      </g>
      {/* grass tufts */}
      <g stroke="#2F6B33" strokeWidth="3" strokeLinecap="round" fill="none">
        <path d="M36 256q3-10 7-12M44 256q0-11-3-14M52 256q4-9 8-11" />
        <path d="M334 252q3-10 7-12M342 252q0-11-3-14M350 252q4-9 8-11" />
        <path d="M66 238q3-8 6-10M74 238q0-9-3-12" />
      </g>
    </svg>
  );
}

/* ───────────────────────── bottom nav icons ───────────────────────── */

function ShopIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="mine-nav-art">
      <path d="M9 20 12 9h24l3 11" fill="#FCA5A5" />
      <path d="M9 20h30" stroke="#DC2626" strokeWidth="2" />
      {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${12 + i * 6} 12v8`} stroke="#DC2626" strokeWidth="3" />)}
      <rect x="11" y="20" width="26" height="20" rx="2" fill="#FDE68A" />
      <rect x="15" y="27" width="9" height="13" rx="1.5" fill="#92400E" />
      <rect x="27" y="27" width="7" height="6" rx="1" fill="#38BDF8" />
    </svg>
  );
}

function RecruitIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="mine-nav-art">
      <circle cx="20" cy="15" r="8" fill="#3B82F6" />
      <path d="M5 40c1.5-8 7.5-12 15-12s13.5 4 15 12Z" fill="#2563EB" />
      <circle cx="37" cy="32" r="9" fill="#38BDF8" stroke="#fff" strokeWidth="2" />
      <path d="M37 27v10M32 32h10" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function WalletArt() {
  return (
    <svg viewBox="0 0 56 44" aria-hidden="true" className="mine-nav-art" style={{ width: 52, height: 40 }}>
      <rect x="3" y="7" width="50" height="34" rx="7" fill="#22C55E" />
      <rect x="3" y="7" width="50" height="34" rx="7" fill="rgba(255,255,255,0.16)" />
      <path d="M3 15c10-5 24-7 50-4v6H3Z" fill="#16A34A" />
      <rect x="38" y="20" width="15" height="11" rx="5.5" fill="#FDE68A" stroke="#D97706" strokeWidth="1.5" />
      <circle cx="43" cy="25.5" r="2.2" fill="#D97706" />
    </svg>
  );
}

function TaskArt() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="mine-nav-art">
      <rect x="12" y="6" width="24" height="37" rx="4" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.8" />
      <rect x="18" y="3.5" width="12" height="7" rx="3.5" fill="#38BDF8" />
      <path d="M18 24l4.5 4.5L31 19" stroke="#22C55E" strokeWidth="3.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="18" y="33" width="12" height="3" rx="1.5" fill="#CBD5E1" />
    </svg>
  );
}

function CrownIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="mine-nav-art">
      <defs><linearGradient id="crownG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#FDE68A" /><stop offset="100%" stopColor="#F59E0B" /></linearGradient></defs>
      <path d="M6 38 9 16l9 8 6-13 6 13 9-8 3 22Z" fill="url(#crownG)" stroke="#B45309" strokeWidth="1.8" strokeLinejoin="round" />
      <rect x="6" y="36" width="36" height="6" rx="3" fill="#F59E0B" stroke="#B45309" strokeWidth="1.4" />
      <path d="M24 23l3 5.5L24 34l-3-5.5Z" fill="#F43F5E" />
      <circle cx="9" cy="14" r="3" fill="#FDE68A" stroke="#B45309" strokeWidth="1.2" />
      <circle cx="24" cy="9" r="3" fill="#FDE68A" stroke="#B45309" strokeWidth="1.2" />
      <circle cx="39" cy="14" r="3" fill="#FDE68A" stroke="#B45309" strokeWidth="1.2" />
    </svg>
  );
}

/* ───────────────────────── screen ───────────────────────── */

export default function MiningHomeScreen() {
  const [, setLocation] = useLocation();
  const [webglOk] = useState(webglAvailable);
  const queryClient = useQueryClient();
  const [nameTagOpen, setNameTagOpen] = useState(false);
  const [nameTagMissing, setNameTagMissing] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const { data: user } = useQuery<any>({ queryKey: ["/api/auth/user"], retry: false });
  const { data: checkin } = useQuery<any>({
    queryKey: ["/api/daily-checkin/status"],
    queryFn: async () => {
      const r = await fetch("/api/daily-checkin/status", { credentials: "include" });
      if (!r.ok) throw new Error("check-in status unavailable");
      return r.json();
    },
    retry: false,
  });

  // Real mining data (same endpoints/queries as Recruit): Total hashrate and
  // worker cards are derived from powerGh via the existing buildWorkers —
  // no new formulas, endpoints or invented values.
  const { data: miningState } = useQuery<any>({ queryKey: ["/api/mining/state"], retry: false, staleTime: 15_000 });
  const { data: xpStatus } = useQuery<any>({ queryKey: ["/api/xp/status"], retry: false, staleTime: 60_000 });
  const powerGh = Math.max(0, Number(miningState?.powerGh ?? 0) || 0);
  const userLevel = xpStatus?.enabled ? Math.max(1, Number(xpStatus.level) || 1) : 1;
  const [nowMs, setNowMs] = useState(Date.now());
  useEffect(() => {
    if (!miningState?.isActive) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [miningState?.isActive]);
  const sessionRemaining =
    miningState?.isActive && miningState?.startedAt
      ? Math.max(
          0,
          Number(miningState.sessionSeconds || 14400) -
            Math.floor((nowMs - new Date(miningState.startedAt).getTime()) / 1000),
        )
      : null;
  const rosterWorkers = miningState ? buildWorkers(powerGh, userLevel, !!miningState.isActive) : null;

  const claimed = Boolean(checkin?.alreadyClaimedToday) || dismissed;
  const claimMutation = useMutation({
    mutationFn: async () => {
      const r = await fetch("/api/missions/daily-checkin/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
        credentials: "include",
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        const e = new Error(d.error || d.message || "Could not claim Daily Check-in Reward") as ClaimError;
        e.requiresNameTag = d.requiresNameTag === true;
        throw e;
      }
      return d;
    },
    onSuccess: (d: any) => {
      setDismissed(true);
      setNameTagOpen(false);
      showNotification(d.message || `${formatUserReward(DAILY_BONUS)} claimed`, "success");
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      queryClient.invalidateQueries({ queryKey: ["/api/daily-checkin/status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/missions/status"] });
    },
    onError: (e: ClaimError) => {
      if (e.requiresNameTag) { setNameTagMissing(true); setNameTagOpen(true); return; }
      showNotification(e.message || "Could not claim reward", "error");
    },
  });
  const claimCheckin = () => { setNameTagMissing(false); claimMutation.mutate(); };

  const telegramUser = typeof window !== "undefined" ? (window as any).Telegram?.WebApp?.initDataUnsafe?.user : null;
  const photoUrl = user?.displayPhotoUrl || telegramUser?.photo_url || user?.profileImageUrl || null;
  const displayName = user?.displayName || user?.firstName || telegramUser?.first_name || "Miner";
  const initial = String(displayName).trim().charAt(0).toUpperCase() || "M";

  const leftShortcuts: { label: string; art: React.ReactNode; onClick: () => void }[] = [
    { label: "Settings", art: <GearIcon />, onClick: () => setLocation("/account") },
    { label: "FAQs", art: <DocIcon />, onClick: () => setLocation("/help") },
    { label: "Alerts", art: <MegaphoneIcon />, onClick: () => setLocation("/notifications") },
    { label: "Rate Us", art: <StarIcon />, onClick: () => soon("Rate Us") },
  ];
  const rightShortcuts: { label: string; art: React.ReactNode; onClick: () => void }[] = [
    { label: "Daily", art: <CalendarIcon />, onClick: () => setLocation("/tasks") },
    { label: "Free", art: <FaceIcon kind="hero" />, onClick: () => setLocation("/recruit") },
    { label: "Starter", art: <GiftIcon box="#EF4444" ribbon="#FDE68A" />, onClick: () => setLocation("/shop") },
    { label: "Value Power", art: <GiftIcon box="#2563EB" ribbon="#FDE68A" />, onClick: () => setLocation("/shop") },
    { label: "Demon King", art: <FaceIcon kind="demon" />, onClick: () => setLocation("/recruit") },
    { label: "Angel", art: <FaceIcon kind="angel" />, onClick: () => setLocation("/recruit") },
    { label: "Hero", art: <FaceIcon kind="hero" />, onClick: () => setLocation("/recruit") },
  ];
  // Worker cards (reference layout): class labels over the real roster from
  // buildWorkers (slot order below); locked slots stay honest placeholders.
  // The Hero card is a visual slot only — no worker record exists for it yet.
  const SLOT_CLASSES: { name: string; variant: WorkerClass }[] = [
    { name: "Farmer", variant: "farmer" },
    { name: "Farmer", variant: "farmer" },
    { name: "Digger", variant: "digger" },
    { name: "Farmer", variant: "farmer" },
    { name: "Slave", variant: "ragged" },
    { name: "Farmer", variant: "farmer" },
  ];
  const workerCards = rosterWorkers
    ? rosterWorkers.map((w, i) => ({
        ...SLOT_CLASSES[i],
        level: w.status === "locked" ? null : w.level,
        gh: w.status === "locked" ? null : w.hashrateGh,
        perHour: w.perHourDogs,
        timer:
          w.status === "working" && sessionRemaining !== null
            ? formatCountdown(sessionRemaining)
            : w.status === "working"
              ? "—"
              : w.status === "standby"
                ? "IDLE"
                : "LOCKED",
      }))
    : SLOT_CLASSES.map((s) => ({ ...s, level: null, gh: null, perHour: 0, timer: "—" }));

  const renderWorkerCard = (w: (typeof workerCards)[number], key: number) => (
    <button
      type="button"
      key={key}
      className="mine-worker-card"
      onClick={() => setLocation("/recruit")}
      aria-label={`${w.name} worker — open Recruit`}
    >
      <span className="mine-worker-head">
        <span className="mine-worker-name">{w.name}</span>
        <span className="mine-worker-level">{w.level ?? "—"}</span>
      </span>
      <span className="mine-worker-art" aria-hidden="true"><MinerFigure variant={w.variant} /></span>
      {w.perHour > 0 && (
        <span className="mine-worker-bonus">+{formatUserReward(w.perHour)} DOGS/h</span>
      )}
      <span className="mine-worker-timer">⏱ {w.timer}</span>
      <span className="mine-worker-gh">
        <span className="mine-hex mine-hex--sm" aria-hidden="true">#</span>{formatGhCard(w.gh)}
      </span>
    </button>
  );

  return (
    <div className="mine-home">
      {/* ── header: avatar + BTC pill, heart / diamond row ── */}
      <header className="mine-header">
        <button
          type="button"
          className="mine-avatar"
          aria-label="Open account"
          onClick={() => setLocation("/account")}
        >
          {photoUrl ? <img src={photoUrl} alt="" /> : <span aria-hidden="true" className="mine-avatar-initial">{initial}</span>}
        </button>
        <div className="mine-btc-pill" role="status" aria-label="BTC balance coming soon. Placeholder shows zero.">
          <BtcCoin size={36} />
          <span className="mine-btc-value">0.00000000</span>
        </div>
      </header>
      <div className="mine-currency-row">
        <span className="mine-currency-spacer" aria-hidden="true" />
        <span className="mine-currency-pill mine-currency-pill--heart" aria-label="Hearts coming soon">
          <HeartIcon size={16} /><span>—</span>
        </span>
        <span className="mine-currency-pill mine-currency-pill--diamond" aria-label="Diamonds coming soon">
          <DiamondIcon size={16} /><span>—</span>
          <button type="button" className="mine-currency-plus" aria-label="Open wallet" onClick={() => setLocation("/wallet")}>+</button>
        </span>
      </div>

      {/* ── daily check-in banner ── */}
      <button
        type="button"
        className="mine-banner"
        aria-label={claimed ? "Daily check-in claimed today" : "Claim daily reward"}
        onClick={() => { if (!claimed && !claimMutation.isPending) claimCheckin(); }}
        disabled={claimed || claimMutation.isPending}
      >
        <span className="mine-banner-mascot" aria-hidden="true"><Mascot /></span>
        <span className="mine-banner-text">
          <span className="mine-banner-title">CHECK-IN PASS</span>
          <span className="mine-banner-sub">{claimed ? "Claimed today" : claimMutation.isPending ? "Claiming…" : "Claim Daily Reward"}</span>
        </span>
        <span className="mine-banner-reward">
          <span className="mine-banner-coin" aria-hidden="true"><BtcCoin size={17} /></span>
          {claimed ? "Done" : `+${formatUserReward(DAILY_BONUS)}`}
        </span>
        <span className="mine-banner-arrow" aria-hidden="true">›</span>
      </button>

      {/* ── central mining environment with side shortcuts ── */}
      <div className="mine-scene-wrap">
        <nav className="mine-side-col mine-side-col--left" aria-label="Help shortcuts">
          {leftShortcuts.map((s) => (
            <button key={s.label} type="button" className="mine-shortcut" onClick={s.onClick} aria-label={s.label}>
              <span className="mine-shortcut-tile">{s.art}<span className="mine-shortcut-label">{s.label}</span></span>
            </button>
          ))}
        </nav>
        <div className="mine-scene">
          {webglOk ? (
            <SceneErrorBoundary>
              <Suspense fallback={<MiningScene />}>
                <div className="mine-scene-3d"><MiningWorld3D /></div>
              </Suspense>
            </SceneErrorBoundary>
          ) : (
            <MiningScene />
          )}
        </div>
        <nav className="mine-side-col mine-side-col--right" aria-label="Bonus shortcuts">
          {rightShortcuts.map((s) => (
            <button key={s.label} type="button" className="mine-shortcut" onClick={s.onClick} aria-label={s.label}>
              <span className="mine-shortcut-tile">{s.art}<span className="mine-shortcut-label">{s.label}</span></span>
            </button>
          ))}
        </nav>
      </div>

      {/* ── total hashrate (dynamic) + worker collection grid ── */}
      <section className="mine-panel" aria-label="Workers and total hashrate">
        <div className="mine-hashrate">
          <span className="mine-hex" aria-hidden="true">#</span>
          <span className="mine-hashrate-text">Total: <strong>{formatTotalHashrate(powerGh)}</strong></span>
        </div>
        <div className="mine-workers">
          <button type="button" className="mine-free-recruit" onClick={() => setLocation("/recruit")} aria-label="Free Recruit — open Recruit">
            <span className="mine-free-clapper" aria-hidden="true">▶</span>
            <span className="mine-free-plus" aria-hidden="true">+</span>
            <span className="mine-free-label">Free Recruit</span>
          </button>
          {workerCards.slice(0, 2).map((w, i) => renderWorkerCard(w, i))}
          <button
            type="button"
            className="mine-worker-card mine-worker-card--hero"
            onClick={() => setLocation("/recruit")}
            aria-label="Hero slot placeholder — open Recruit"
          >
            <span className="mine-worker-head">
              <span className="mine-worker-name">Hero</span>
              <span className="mine-worker-level">—</span>
            </span>
            <span className="mine-worker-art" aria-hidden="true"><MinerFigure variant="hero" /></span>
            <span className="mine-worker-timer">⏱ —</span>
            <span className="mine-worker-gh">
              <span className="mine-hex mine-hex--sm" aria-hidden="true">#</span>{formatGhCard(null)}
            </span>
          </button>
          {workerCards.slice(2).map((w, i) => renderWorkerCard(w, i + 2))}
        </div>
      </section>

      {/* ── fixed five-item bottom navigation ── */}
      <nav className="mine-bottom-nav" aria-label="Main navigation">
        <button type="button" className="mine-nav-item" onClick={() => setLocation("/shop")} aria-label="Shop">
          <ShopIcon /><span>SHOP</span>
        </button>
        <button type="button" className="mine-nav-item" onClick={() => setLocation("/recruit")} aria-label="Recruit">
          <RecruitIcon /><span>RECRUIT</span>
        </button>
        <button type="button" className="mine-nav-item mine-nav-item--center" onClick={() => setLocation("/wallet")} aria-label="Withdraw">
          <WalletArt /><span>WITHDRAW</span>
        </button>
        <button type="button" className="mine-nav-item" onClick={() => setLocation("/tasks")} aria-label="Task">
          <TaskArt /><span>TASK</span>
          <span className="mine-nav-dot" aria-hidden="true" />
        </button>
        <button type="button" className="mine-nav-item" onClick={() => setLocation("/vip")} aria-label="VIP">
          <CrownIcon /><span>VIP</span>
        </button>
      </nav>

      <ProfileMissionPopup
        mode="name_tag"
        open={nameTagOpen}
        checking={claimMutation.isPending}
        missing={nameTagMissing}
        referralLink=""
        onClose={() => setNameTagOpen(false)}
        onCheck={claimCheckin}
      />
    </div>
  );
}
