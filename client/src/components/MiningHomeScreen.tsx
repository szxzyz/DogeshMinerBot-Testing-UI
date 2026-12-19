import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Loader2 } from "lucide-react";
import { showNotification } from "@/components/AppNotification";
import ProfileMissionPopup from "@/components/ProfileMissionPopup";
import { formatUserReward } from "@/lib/rewardFormat";
import { formatDogs } from "@/lib/currency";
import { accruedDogs, remainingSeconds, MINING_SESSION_SECONDS } from "../../../shared/miningCalc";

// Dogesh Miner — original futuristic Bitcoin mining facility (Home screen).
// UI redesign only: mining start/claim + daily check-in reuse the existing
// endpoints and shared/miningCalc display helpers; nothing is recomputed
// differently and the server remains authoritative.
// Honest placeholders (no invented data): BTC balance 0.00000000 (no BTC
// ledger exists yet — existing balances are DOGS, preserved untouched),
// BTC-earned stat, worker/equipment cards (visual slots, "—" values),
// player level when XP is disabled. Real data: profile photo/name,
// mining state (ON/OFF, powerGh, hourly rate, session progress), check-in.

const DAILY_BONUS = 0.2; // mirrors DailyCheckinCard's existing reward constant

type ClaimError = Error & { requiresNameTag?: boolean };

function soon(label: string) {
  showNotification(`${label} is coming soon`, "info");
}

function fmtHours(v: number) {
  return Number.isFinite(v) ? v.toFixed(2) : "0.00";
}

function fmtDuration(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

/* ───────────────────────── coins & small icons ───────────────────────── */

function BtcCoin({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" style={{ flexShrink: 0, filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.6))" }}>
      <defs>
        <radialGradient id="facBtcCoin" cx="35%" cy="30%" r="85%">
          <stop offset="0%" stopColor="#FFE9B8" /><stop offset="45%" stopColor="#F7931A" /><stop offset="100%" stopColor="#C86404" />
        </radialGradient>
      </defs>
      <circle cx="24" cy="24" r="22" fill="url(#facBtcCoin)" />
      <circle cx="24" cy="24" r="18.5" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="1.6" />
      <path d="M20.5 10.5v3M27.5 10.5v3M20.5 34.5v3M27.5 34.5v3" stroke="#FFF3D6" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M18 17.5c0-1.4 1.1-2.5 2.5-2.5h4.2c2.9 0 5.3 2 5.3 4.6 0 1.8-1.2 3.3-2.9 4 2.1.5 3.6 2.2 3.6 4.3 0 2.8-2.6 5.1-5.9 5.1h-4.3c-1.4 0-2.5-1.1-2.5-2.5v-13Z" fill="#FFF7E0" />
      <path d="M22.5 19.4h1.9c1.1 0 2 .8 2 1.8s-.9 1.9-2 1.9h-1.9v-3.7Zm0 6.6h2.3c1.2 0 2.1.9 2.1 2s-.9 1.9-2.1 1.9h-2.3V26Z" fill="#E07B0F" />
    </svg>
  );
}

function GearIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="fac-util-art">
      <path d="M24 4l3.2 6.4 6.8-2.2 1.2 6.8 6.6 2.4-2.4 6.4 2.4 6.4-6.6 2.4-1.2 6.8-6.8-2.2L24 44l-3.2-6.8-6.8 2.2-1.2-6.8-6.6-2.4 2.4-6.4L6.2 17.4l6.6-2.4L14 8.2l6.8 2.2L24 4Z" fill="#9FB3C8" stroke="#5B7186" strokeWidth="1.6" />
      <circle cx="24" cy="24" r="7" fill="#DCE6EF" stroke="#5B7186" strokeWidth="1.6" />
    </svg>
  );
}

function DocIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="fac-util-art">
      <rect x="10" y="5" width="26" height="38" rx="3" fill="#F1F5F9" stroke="#94A3B8" strokeWidth="1.6" />
      <rect x="17" y="12" width="14" height="3.4" rx="1.7" fill="#64748B" />
      <rect x="17" y="19" width="14" height="3.4" rx="1.7" fill="#94A3B8" />
      <rect x="17" y="26" width="10" height="3.4" rx="1.7" fill="#94A3B8" />
    </svg>
  );
}

function MegaphoneIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="fac-util-art">
      <path d="M8 28v-8c0-1.1.9-2 2-2h4v12h-4c-1.1 0-2-.9-2-2Z" fill="#64748B" />
      <path d="M14 22 36 10c1.8-1 4 .3 4 2.3v17.4c0 2-2.2 3.3-4 2.3L14 30Z" fill="#F59E0B" />
      <path d="M14 27h4l-1 10a3.5 3.5 0 0 1-7-.8l1.6-8.2c.2-.7 1.2-1 2.4-1Z" fill="#334155" transform="translate(4 4)" />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="fac-util-art">
      <path d="M24 4l5.6 11.9 13 1.6-9.6 8.9 2.5 12.9L24 33.2l-11.5 6.1L15 26.4 5.4 17.5l13-1.6L24 4Z" fill="#FBBF24" stroke="#B45309" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

/* ───────────────────────── characters ───────────────────────── */
// Visual worker classes only (no records/data). Future classes slot in
// here with unique art/name/level/GH/s once a worker backend exists.

type WorkerClass = "farmer" | "engineer" | "digger" | "ragged";

function MinerFigure({ variant = "farmer", swing = false }: { variant?: WorkerClass; swing?: boolean }) {
  return (
    <svg viewBox="0 0 100 122" aria-hidden="true" style={{ width: "100%", height: "100%", display: "block" }}>
      <defs>
        <linearGradient id={`fac-suit-${variant}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#31517D" /><stop offset="100%" stopColor="#1B2C4A" />
        </linearGradient>
        <linearGradient id={`fac-skin-${variant}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFE3C2" /><stop offset="100%" stopColor="#FFCF9E" />
        </linearGradient>
      </defs>
      <ellipse cx="50" cy="116" rx="31" ry="5" fill="rgba(0,0,0,0.35)" />
      <rect x="33" y="102" width="13" height="10" rx="4" fill="#3A2A1A" stroke="#241708" strokeWidth="1.4" />
      <rect x="54" y="102" width="13" height="10" rx="4" fill="#2C1F12" stroke="#241708" strokeWidth="1.4" />
      <rect x="35" y="78" width="12" height="27" rx="4" fill={variant === "engineer" ? "#22375E" : "#2D6DB0"} stroke="#16283C" strokeWidth="1.3" />
      <rect x="53" y="78" width="12" height="27" rx="4" fill={variant === "engineer" ? "#1B2C4A" : "#2563A8"} stroke="#16283C" strokeWidth="1.3" />
      {variant === "engineer" ? (
        <>
          <rect x="32" y="46" width="36" height="36" rx="9" fill={`url(#fac-suit-${variant})`} stroke="#0F1D33" strokeWidth="1.4" />
          <path d="M44 46h12l-6 14Z" fill="#22D3EE" />
          <path d="M48 58h4l-2 10Z" fill="#0EA5C6" />
          <rect x="38" y="64" width="10" height="7" rx="1.5" fill="#0F1D33" stroke="#22D3EE" strokeWidth="1" />
          <circle cx="43" cy="67.5" r="1.6" fill="#22D3EE" />
        </>
      ) : variant !== "ragged" ? (
        <>
          <rect x="32" y="46" width="36" height="36" rx="9" fill="#2D6DB0" stroke="#1D4E7A" strokeWidth="1.4" />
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
        </>
      ) : (
        <>
          <rect x="33" y="47" width="34" height="35" rx="9" fill="#A68B6B" stroke="#6E583E" strokeWidth="1.4" />
          <path d="M33 60l10 4-4 6 8 3-5 5 6 4H34c-2-7-2-15-1-22Z" fill="#8F7557" opacity="0.8" />
          <path d="M44 48c3 4 9 4 12 0l-2 8c-2.6 1.6-5.4 1.6-8 0l-2-8Z" fill="#7A6248" />
        </>
      )}
      <rect x="22" y="50" width="12" height="24" rx="6" fill={variant === "engineer" ? "#22375E" : "#FFF3D6"} transform="rotate(14 28 56)" />
      <g className={swing ? "fac-swing-arm" : undefined} style={swing ? { transformOrigin: "68px 54px" } : undefined}>
        <rect x="64" y="50" width="12" height="24" rx="6" fill={variant === "engineer" ? "#22375E" : "#FFF3D6"} transform="rotate(-16 70 56)" />
        <circle cx="76" cy="72" r="6" fill={`url(#fac-skin-${variant})`} />
        {variant === "farmer" ? (
          <g stroke="#8A6A45" strokeWidth="3.4" strokeLinecap="round">
            <path d="M76 74 84 44" />
            <path d="M84 44v-13M79.5 44V31M88.5 44V31" stroke="#C7D2DC" strokeWidth="2.8" />
          </g>
        ) : variant === "engineer" ? (
          <g transform="rotate(18 82 62)">
            <rect x="74" y="48" width="17" height="24" rx="2.5" fill="#0F172A" stroke="#22D3EE" strokeWidth="1.8" />
            <rect x="77" y="52" width="11" height="14" rx="1.5" fill="#164E63" />
            <path d="M79 62h7M79 58h5" stroke="#22D3EE" strokeWidth="1.6" strokeLinecap="round" />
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
      <circle cx="24" cy="72" r="6" fill={`url(#fac-skin-${variant})`} />
      <circle cx="50" cy="33" r="21" fill={`url(#fac-skin-${variant})`} stroke="#C98A4B" strokeWidth="1.5" />
      <circle cx="29.5" cy="35" r="4.5" fill={`url(#fac-skin-${variant})`} />
      <circle cx="70.5" cy="35" r="4.5" fill={`url(#fac-skin-${variant})`} />
      {variant === "farmer" ? (
        <>
          <ellipse cx="50" cy="19" rx="27" ry="6.5" fill="#D9A85C" stroke="#B07E35" strokeWidth="1.6" />
          <path d="M36 18c1-8 6-12 14-12s13 4 14 12" fill="#E8BC72" stroke="#B07E35" strokeWidth="1.6" />
          <rect x="36" y="14.5" width="28" height="4" fill="#B07E35" />
        </>
      ) : variant === "digger" ? (
        <>
          <path d="M31 24c1-11 9-17 19-17s18 6 19 17" fill="#FBBF24" stroke="#B45309" strokeWidth="1.8" />
          <ellipse cx="50" cy="24" rx="25" ry="5" fill="#F59E0B" stroke="#B45309" strokeWidth="1.6" />
          <rect x="44" y="11" width="12" height="9" rx="3" fill="#334155" />
          <circle cx="50" cy="15.5" r="3.4" fill="#FDE68A" stroke="#F59E0B" strokeWidth="1.4" />
        </>
      ) : variant === "engineer" ? (
        <>
          <path d="M29 30c0-11 9-18 21-18s21 7 21 18" fill="none" stroke="#22D3EE" strokeWidth="3.2" strokeLinecap="round" />
          <rect x="25" y="28" width="8" height="12" rx="3" fill="#0F172A" stroke="#22D3EE" strokeWidth="1.4" />
          <rect x="67" y="28" width="8" height="12" rx="3" fill="#0F172A" stroke="#22D3EE" strokeWidth="1.4" />
          <path d="M71 40q-2 8-10 9" fill="none" stroke="#22D3EE" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="60" cy="49" r="2.4" fill="#22D3EE" />
          <path d="M33 20c3-6 9-9 17-9 3 0 6 .7 8 2-8-1-16 2-20 7Z" fill="#334155" />
        </>
      ) : (
        <path d="M29 32c-2-13 7-22 21-22s23 9 21 22c-2 2.5-5 1.5-7-1-1-4-4-6-7-5.5-2 3-6 3.5-9 1.5-6-3.5-13-1-15 3-1 2-2.5 3.5-4 2Z" fill="#6B4423" stroke="#4A2F18" strokeWidth="1.3" />
      )}
      <circle cx="42.5" cy="35" r="2.7" fill="#111827" />
      <circle cx="57.5" cy="35" r="2.7" fill="#111827" />
      {variant === "engineer" && <path d="M38 31h9M53 31h9" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />}
      <path d="M45 43c2.6 2.6 7.4 2.6 10 0" stroke="#B45309" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <circle cx="35" cy="41" r="3.4" fill="#FDA4AF" opacity="0.75" />
      <circle cx="65" cy="41" r="3.4" fill="#FDA4AF" opacity="0.75" />
    </svg>
  );
}

/* ───────────────────────── facility scene ───────────────────────── */

function FanUnit({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle r="15" fill="#0F1D33" stroke="#33507A" strokeWidth="2.5" />
      <g className="fac-fan-spin">
        <path d="M0 0 4-11 10-6Z" fill="#7DD3FC" opacity="0.9" />
        <path d="M0 0 4-11 10-6Z" fill="#7DD3FC" opacity="0.9" transform="rotate(120)" />
        <path d="M0 0 4-11 10-6Z" fill="#7DD3FC" opacity="0.9" transform="rotate(240)" />
      </g>
      <circle r="3.2" fill="#E2E8F0" />
    </g>
  );
}

function Rig({ x, flip = false }: { x: number; flip?: boolean }) {
  return (
    <g transform={`translate(${x} 0) ${flip ? "scale(-1 1)" : ""}`}>
      <rect x="0" y="118" width="74" height="104" rx="6" fill="#16283F" stroke="#33507A" strokeWidth="2" />
      <rect x="0" y="118" width="74" height="16" rx="6" fill="#1E3A5F" />
      <rect x="6" y="122" width="62" height="5" rx="2.5" fill="#22D3EE" opacity="0.75" />
      <FanUnit x={20} y={152} />
      <FanUnit x={54} y={152} />
      <FanUnit x={20} y={186} />
      <FanUnit x={54} y={186} />
      <circle cx="12" cy="210" r="3" fill="#34D399" className="fac-blink" />
      <circle cx="24" cy="210" r="3" fill="#FBBF24" className="fac-blink fac-blink-d" />
      <circle cx="36" cy="210" r="3" fill="#22D3EE" className="fac-blink fac-blink-d2" />
      <rect x="48" y="204" width="18" height="9" rx="2" fill="#0B1526" stroke="#33507A" strokeWidth="1.2" />
      <path d="M51 208.5h12" stroke="#22D3EE" strokeWidth="2" strokeLinecap="round" className="fac-blink" />
    </g>
  );
}

function FacilityScene() {
  return (
    <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-label="Futuristic bitcoin mining facility" role="img" style={{ width: "100%", height: "100%", display: "block" }}>
      <defs>
        <linearGradient id="facWall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#131E33" /><stop offset="100%" stopColor="#0A111F" />
        </linearGradient>
        <linearGradient id="facFloor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1B2C48" /><stop offset="100%" stopColor="#0B1424" />
        </linearGradient>
        <linearGradient id="facGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFF3B0" /><stop offset="55%" stopColor="#FFD93D" /><stop offset="100%" stopColor="#F28C13" />
        </linearGradient>
        <radialGradient id="facCoreGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFD93D" stopOpacity="0.5" /><stop offset="60%" stopColor="#F5A623" stopOpacity="0.18" /><stop offset="100%" stopColor="#F5A623" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="facMetal" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3D5A85" /><stop offset="50%" stopColor="#22375E" /><stop offset="100%" stopColor="#12233E" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="400" height="210" fill="url(#facWall)" />
      {/* wall panels + vents + LED strips */}
      <g stroke="#243B5F" strokeWidth="2">
        <path d="M100 0v210M200 0v210M300 0v210" />
        <path d="M0 70h400M0 140h400" opacity="0.6" />
      </g>
      <g fill="#0F1D33" stroke="#33507A" strokeWidth="1.6">
        <rect x="116" y="18" width="68" height="26" rx="4" />
        <rect x="216" y="18" width="68" height="26" rx="4" />
      </g>
      <g stroke="#33507A" strokeWidth="2.4" strokeLinecap="round">
        <path d="M124 26h52M124 34h52" /><path d="M224 26h52M224 34h52" />
      </g>
      <rect x="0" y="66" width="400" height="4" fill="#22D3EE" opacity="0.55" />
      <rect x="0" y="66" width="400" height="4" fill="#22D3EE" opacity="0.25" className="fac-blink" />
      {/* floor with perspective grid */}
      <path d="M0 210 400 210 400 300 0 300Z" fill="url(#facFloor)" />
      <g stroke="#22D3EE" strokeWidth="1" opacity="0.28">
        <path d="M60 300 150 210M140 300 180 210M220 300 215 210M300 300 250 210M380 300 285 210" />
        <path d="M0 228h400M0 250h400M0 276h400" opacity="0.7" />
      </g>
      <ellipse cx="200" cy="256" rx="170" ry="26" fill="url(#facCoreGlow)" />
      {/* rigs */}
      <Rig x={14} />
      <Rig x={312} flip />
      {/* energy arcs core -> rigs */}
      <path d="M168 168 C120 150 104 170 88 178" fill="none" stroke="#22D3EE" strokeWidth="2.4" strokeDasharray="6 7" className="fac-arc" opacity="0.85" />
      <path d="M232 168 C280 150 296 170 312 178" fill="none" stroke="#22D3EE" strokeWidth="2.4" strokeDasharray="6 7" className="fac-arc" opacity="0.85" />
      <path d="M200 210 C170 226 130 232 96 230" fill="none" stroke="#FBBF24" strokeWidth="1.8" strokeDasharray="5 8" className="fac-arc fac-arc-rev" opacity="0.7" />
      <path d="M200 210 C230 226 270 232 304 230" fill="none" stroke="#FBBF24" strokeWidth="1.8" strokeDasharray="5 8" className="fac-arc fac-arc-rev" opacity="0.7" />
      {/* central golden core on pedestal */}
      <g transform="translate(200 158)">
        <circle r="86" fill="url(#facCoreGlow)" className="fac-pulse" />
        <g className="fac-ring-spin">
          <ellipse rx="72" ry="20" fill="none" stroke="#22D3EE" strokeWidth="2.5" opacity="0.65" transform="rotate(-14)" />
        </g>
        <g className="fac-ring-spin-rev">
          <ellipse rx="80" ry="24" fill="none" stroke="#FBBF24" strokeWidth="2" opacity="0.5" transform="rotate(10)" />
        </g>
        <path d="M0-58 34-14 20 38-20 38-34-14Z" fill="url(#facGold)" stroke="#B45309" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M0-58 34-14 8-10Z" fill="#FFE873" opacity="0.9" />
        <path d="M-34-14 0-58 8-10-14 6Z" fill="#FFEC8B" opacity="0.55" />
        <circle cy="-6" r="17" fill="#F7931A" stroke="#FFF3D6" strokeWidth="2.2" />
        <text y="-0.5" textAnchor="middle" fontSize="17" fontWeight="900" fill="#FFF7E0">₿</text>
        <path d="M-46 44h92l10 22H-56Z" fill="url(#facMetal)" stroke="#0F1D33" strokeWidth="2" strokeLinejoin="round" />
        <rect x="-40" y="50" width="80" height="6" rx="3" fill="#22D3EE" opacity="0.8" />
        <circle cx="-30" cy="53" r="3" fill="#34D399" className="fac-blink" />
        <circle cx="30" cy="53" r="3" fill="#FBBF24" className="fac-blink fac-blink-d" />
      </g>
      {/* engineers at the rigs */}
      <svg x="62" y="168" width="52" height="64" viewBox="0 0 100 122"><MinerFigure variant="engineer" swing /></svg>
      <svg x="286" y="168" width="52" height="64" viewBox="0 0 100 122"><MinerFigure variant="digger" swing /></svg>
      <svg x="118" y="196" width="42" height="52" viewBox="0 0 100 122"><MinerFigure variant="farmer" /></svg>
      {/* floating BTC particles */}
      <g className="fac-rise">
        <circle cx="150" cy="230" r="4" fill="#F7931A" opacity="0.9" />
        <circle cx="262" cy="238" r="3.4" fill="#F7931A" opacity="0.8" />
      </g>
      <g className="fac-rise fac-rise-d">
        <circle cx="196" cy="242" r="3" fill="#22D3EE" opacity="0.85" />
        <circle cx="308" cy="228" r="2.6" fill="#FFD93D" opacity="0.9" />
        <circle cx="96" cy="240" r="2.6" fill="#FFD93D" opacity="0.9" />
      </g>
      <g className="fac-coin-float">
        <circle cx="132" cy="92" r="12" fill="#F7931A" stroke="#FFF3D6" strokeWidth="2" />
        <text x="132" y="97" textAnchor="middle" fontSize="12" fontWeight="900" fill="#FFF7E0">₿</text>
      </g>
      <g className="fac-coin-float-d">
        <circle cx="282" cy="104" r="10" fill="#F7931A" stroke="#FFF3D6" strokeWidth="2" />
        <text x="282" y="108.5" textAnchor="middle" fontSize="10" fontWeight="900" fill="#FFF7E0">₿</text>
      </g>
    </svg>
  );
}

/* ───────────────────────── nav icons ───────────────────────── */

function MineNavIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="fac-nav-art">
      <path d="M10 38 26 20" stroke="#8A6A45" strokeWidth="4.4" strokeLinecap="round" />
      <path d="M26 20c-6-9-14-12-20-10 4 1 6.5 3 8.5 6C10 14 6.5 15.5 4 19c7-2 14-1 19 3Z" fill="#9FB3C8" stroke="#64748B" strokeWidth="1.6" transform="translate(6 4)" />
      <path d="M30 12c6-4 12-4 16 0-5 1-8 3-10 6-2-3-4-5-6-6Z" fill="#F7931A" stroke="#B45309" strokeWidth="1.6" />
    </svg>
  );
}

function ShopNavIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="fac-nav-art">
      <path d="M9 20 12 9h24l3 11" fill="#FCA5A5" />
      {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${12 + i * 6} 12v8`} stroke="#DC2626" strokeWidth="3" />)}
      <rect x="11" y="20" width="26" height="20" rx="2" fill="#FDE68A" stroke="#B45309" strokeWidth="1.4" />
      <rect x="15" y="27" width="9" height="13" rx="1.5" fill="#92400E" />
      <rect x="27" y="27" width="7" height="6" rx="1" fill="#38BDF8" />
    </svg>
  );
}

function RecruitNavIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="fac-nav-art">
      <circle cx="20" cy="15" r="8" fill="#38BDF8" />
      <path d="M5 40c1.5-8 7.5-12 15-12s13.5 4 15 12Z" fill="#2563EB" />
      <circle cx="37" cy="32" r="9" fill="#FBBF24" stroke="#fff" strokeWidth="2" />
      <path d="M37 27v10M32 32h10" stroke="#92400E" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function TaskNavIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="fac-nav-art">
      <rect x="12" y="6" width="24" height="37" rx="4" fill="#F1F5F9" stroke="#94A3B8" strokeWidth="1.8" />
      <rect x="18" y="3.5" width="12" height="7" rx="3.5" fill="#22D3EE" />
      <path d="M18 24l4.5 4.5L31 19" stroke="#22C55E" strokeWidth="3.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="18" y="33" width="12" height="3" rx="1.5" fill="#CBD5E1" />
    </svg>
  );
}

function WalletNavIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="fac-nav-art">
      <defs><linearGradient id="facWallet" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#FFB347" /><stop offset="100%" stopColor="#F28C13" /></linearGradient></defs>
      <rect x="5" y="11" width="38" height="27" rx="6" fill="url(#facWallet)" stroke="#B45309" strokeWidth="1.8" />
      <path d="M5 19c8-4 20-5 38-3v5H5Z" fill="#F7931A" />
      <rect x="30" y="23" width="13" height="10" rx="5" fill="#FFF3D6" stroke="#B45309" strokeWidth="1.4" />
      <circle cx="34.5" cy="28" r="2" fill="#B45309" />
    </svg>
  );
}

/* ───────────────────────── screen ───────────────────────── */

// Future worker classes get entries here (art/name) once backends exist.
const WORKER_SLOTS: { variant: WorkerClass; name: string; role: string; icon: string }[] = [
  { variant: "farmer", name: "Basic Miner", role: "Farmer", icon: "⛏" },
  { variant: "engineer", name: "Engineer", role: "Systems", icon: "▣" },
  { variant: "digger", name: "Specialist", role: "Drilling", icon: "⬢" },
];

export default function MiningHomeScreen() {
  const [location, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const [nameTagOpen, setNameTagOpen] = useState(false);
  const [nameTagMissing, setNameTagMissing] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const { data: user } = useQuery<any>({ queryKey: ["/api/auth/user"], retry: false });
  const { data: state, isLoading: miningLoading } = useQuery<any>({
    queryKey: ["/api/mining/state"], retry: false, staleTime: 10_000, refetchInterval: 20_000,
  });
  const { data: xp } = useQuery<any>({
    queryKey: ["/api/xp/status"],
    queryFn: async () => (await fetch("/api/xp/status", { credentials: "include" })).json(),
    retry: false, staleTime: 30_000,
  });
  const { data: checkin } = useQuery<any>({
    queryKey: ["/api/daily-checkin/status"],
    queryFn: async () => {
      const r = await fetch("/api/daily-checkin/status", { credentials: "include" });
      if (!r.ok) throw new Error("check-in status unavailable");
      return r.json();
    },
    retry: false,
  });

  const powerGh = Math.max(0, Number(state?.powerGh ?? 0) || 0);
  const perHour = Math.max(0, Number(state?.perHourDogs ?? 0));
  const startedAtMs = state?.startedAt ? new Date(state.startedAt).getTime() : 0;
  const elapsed = startedAtMs ? Math.max(0, (now - startedAtMs) / 1000) : 0;
  const accrued = startedAtMs ? accruedDogs(powerGh, elapsed) : 0;
  const remaining = startedAtMs ? remainingSeconds(elapsed) : MINING_SESSION_SECONDS;
  const isActive = !!state?.isActive;
  const isComplete = isActive && remaining <= 0;
  const progressPct = startedAtMs ? Math.min(100, (elapsed / MINING_SESSION_SECONDS) * 100) : 0;

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/mining/state"] });
    queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
  };
  const startMutation = useMutation({
    mutationFn: async () => {
      const r = await fetch("/api/mining/start", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: "{}" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "Could not start mining");
      return d;
    },
    onSuccess: () => { showNotification("Mining started — rewards accrue hourly", "success"); invalidate(); },
    onError: (e: any) => showNotification(e?.message || "Could not start mining", "error"),
  });
  const claimMutation = useMutation({
    mutationFn: async () => {
      const r = await fetch("/api/mining/claim", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: "{}" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "Could not claim mining reward");
      return d;
    },
    onSuccess: (d: any) => { showNotification(`+${fmtHours(Number(d.amountDogs || 0))} DOGS claimed`, "success"); invalidate(); },
    onError: (e: any) => showNotification(e?.message || "Could not claim mining reward", "error"),
  });
  const pending = startMutation.isPending || claimMutation.isPending;

  const claimed = Boolean(checkin?.alreadyClaimedToday) || dismissed;
  const checkinMutation = useMutation({
    mutationFn: async () => {
      const r = await fetch("/api/missions/daily-checkin/claim", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}), credentials: "include",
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
  const claimCheckin = () => { setNameTagMissing(false); checkinMutation.mutate(); };

  const telegramUser = typeof window !== "undefined" ? (window as any).Telegram?.WebApp?.initDataUnsafe?.user : null;
  const photoUrl = user?.displayPhotoUrl || telegramUser?.photo_url || user?.profileImageUrl || null;
  const displayName = user?.displayName || user?.firstName || telegramUser?.first_name || "Miner";
  const initial = String(displayName).trim().charAt(0).toUpperCase() || "M";
  const levelLabel = xp?.enabled ? `Lv ${xp.level}` : "Lv —";

  const currentPath = location.split("?")[0];
  const crumb = (label: string) => label.toUpperCase();

  return (
    <div className="mine-home fac-home">
      {/* ── HUD header ── */}
      <header className="fac-hud">
        <button type="button" className="fac-avatar" onClick={() => setLocation("/account")} aria-label="Open account">
          {photoUrl ? <img src={photoUrl} alt="" /> : <span aria-hidden="true">{initial}</span>}
          <span className="fac-level-badge" aria-label={`Player level ${xp?.enabled ? xp.level : "unknown"}`}>{levelLabel}</span>
        </button>
        <div className="fac-hud-id">
          <span className="fac-hud-name">{displayName}</span>
          <span className="fac-hud-sub">BITCOIN MINER</span>
        </div>
        <div className="fac-btc-pill" role="status" aria-label="BTC balance coming soon. Placeholder shows zero.">
          <BtcCoin size={32} />
          <span className="fac-btc-value">0.00000000</span>
        </div>
      </header>
      <div className="fac-statusbar" aria-label="Mining status">
        <span className={`fac-status-dot ${isActive ? "fac-status-dot--on" : ""}`} aria-hidden="true" />
        <span className="fac-status-label">{miningLoading ? "CONNECTING" : isActive ? "MINING ONLINE" : "MINING OFFLINE"}</span>
        <span className="fac-status-sep" aria-hidden="true" />
        <span className="fac-status-hash">{fmtHours(powerGh)} GH/s</span>
        <span className="fac-status-sep" aria-hidden="true" />
        <span className="fac-status-rate">+{fmtHours(perHour)} DOGS/h</span>
      </div>

      {/* ── facility scene (contained area, no overlays into panels) ── */}
      <div className="fac-scene-wrap">
        <FacilityScene />
      </div>

      {/* ── mining statistics ── */}
      <section className="fac-panel" aria-label="Mining statistics">
        <div className="fac-stat-grid">
          <div className="fac-stat fac-stat--main">
            <span className="fac-stat-label">TOTAL HASHRATE</span>
            <span className="fac-stat-value fac-stat-value--hash"><span className="fac-hex" aria-hidden="true">#</span>{fmtHours(powerGh)} <small>GH/s</small></span>
          </div>
          <div className="fac-stat">
            <span className="fac-stat-label">EARNING RATE</span>
            <span className="fac-stat-value">{formatDogs(perHour)}<small>/h</small></span>
          </div>
          <div className="fac-stat">
            <span className="fac-stat-label">BTC EARNED</span>
            <span className="fac-stat-value fac-stat-value--btc">0.00000000</span>
          </div>
          <div className="fac-stat">
            <span className="fac-stat-label">ACTIVE WORKERS</span>
            <span className="fac-stat-value">—</span>
          </div>
          <div className="fac-stat">
            <span className="fac-stat-label">ACCRUED</span>
            <span className="fac-stat-value">{isActive ? `+${formatDogs(accrued)}` : "—"}</span>
          </div>
        </div>
        <div className="fac-session">
          <div className="fac-session-head">
            <span>SESSION</span>
            <span>{isActive ? (isComplete ? "COMPLETE" : fmtDuration(remaining)) : "READY"}</span>
          </div>
          <div className="fac-progress" role="progressbar" aria-valuenow={Math.round(progressPct)} aria-valuemin={0} aria-valuemax={100} aria-label="Mining session progress">
            <span style={{ width: `${progressPct}%` }} />
          </div>
        </div>
        <div className="fac-actions">
          <button
            type="button"
            className="fac-btn-primary"
            onClick={() => (isActive ? claimMutation.mutate() : startMutation.mutate())}
            disabled={miningLoading || pending}
            aria-label={isActive ? "Claim mining reward" : "Start mining session"}
          >
            {(startMutation.isPending || claimMutation.isPending) && <Loader2 size={16} className="animate-spin" />}
            {miningLoading ? "CONNECTING…" : claimMutation.isPending ? "CLAIMING…" : startMutation.isPending ? "STARTING…" : isActive ? `CLAIM ${formatDogs(accrued)}` : "START MINING"}
          </button>
          <button
            type="button"
            className="fac-btn-checkin"
            onClick={() => { if (!claimed && !checkinMutation.isPending) claimCheckin(); }}
            disabled={claimed || checkinMutation.isPending}
            aria-label={claimed ? "Daily check-in claimed today" : "Claim daily check-in reward"}
          >
            <span className="fac-btn-checkin-title">Check-in Pass</span>
            <span className="fac-btn-checkin-sub">{claimed ? "Claimed today" : checkinMutation.isPending ? "Claiming…" : `Claim Daily Reward · +${formatUserReward(DAILY_BONUS)}`}</span>
          </button>
        </div>
        <div className="fac-utils" aria-label="Facility utilities">
          <button type="button" onClick={() => setLocation("/account")}><GearIcon />Settings</button>
          <button type="button" onClick={() => setLocation("/help")}><DocIcon />FAQs</button>
          <button type="button" onClick={() => setLocation("/notifications")}><MegaphoneIcon />Alerts</button>
          <button type="button" onClick={() => soon("Rate Us")}><StarIcon />Rate Us</button>
        </div>
      </section>

      {/* ── crew & equipment ── */}
      <section className="fac-panel fac-panel--crew" aria-label="Mining crew and equipment">
        <div className="fac-section-head">
          <span>MINING CREW</span>
          <button type="button" onClick={() => setLocation("/recruit")}>RECRUIT ›</button>
        </div>
        <div className="fac-crew-grid">
          <button type="button" className="fac-recruit-entry" onClick={() => setLocation("/recruit")} aria-label="Open Recruit">
            <span className="fac-recruit-plus" aria-hidden="true">+</span>
            <span>Free Recruit</span>
          </button>
          {WORKER_SLOTS.map((w) => (
            <button type="button" key={w.name} className="fac-worker" onClick={() => setLocation("/recruit")} aria-label={`${w.name} slot placeholder — open Recruit`}>
              <span className="fac-worker-art" aria-hidden="true"><MinerFigure variant={w.variant} /></span>
              <span className="fac-worker-name"><span aria-hidden="true">{w.icon} </span>{w.name}</span>
              <span className="fac-worker-meta">
                <span className="fac-worker-status">STANDBY</span>
                <span className="fac-worker-level">Lv —</span>
              </span>
              <span className="fac-worker-gh">— GH/s <span className="fac-worker-up" aria-hidden="true">▲</span></span>
            </button>
          ))}
        </div>
        <div className="fac-section-head fac-section-head--equip">
          <span>EQUIPMENT</span>
          <button type="button" onClick={() => setLocation("/shop")}>SHOP ›</button>
        </div>
        <div className="fac-equip-row">
          {[["RIG MK-I", "OFFLINE"], ["COOLING", "OFFLINE"], ["POWER CORE", "OFFLINE"]].map(([n, s]) => (
            <button type="button" key={n} className="fac-equip" onClick={() => setLocation("/shop")} aria-label={`${n} equipment placeholder — open Shop`}>
              <span>{n}</span><small>{s}</small>
            </button>
          ))}
        </div>
        <p className="fac-note">Crew and equipment slots are visual placeholders — recruitment arrives in a later phase. Mining above uses your live session.</p>
      </section>

      {/* ── fixed five-item navigation ── */}
      <nav className="fac-bottom-nav" aria-label="Main navigation">
        <button type="button" className={`fac-nav-item ${currentPath === "/" ? "fac-nav-item--active" : ""}`} onClick={() => setLocation("/")} aria-label="Mine" aria-current={currentPath === "/" ? "page" : undefined}>
          <MineNavIcon /><span>{crumb("Mine")}</span>
        </button>
        <button type="button" className={`fac-nav-item ${currentPath === "/shop" ? "fac-nav-item--active" : ""}`} onClick={() => setLocation("/shop")} aria-label="Shop" aria-current={currentPath === "/shop" ? "page" : undefined}>
          <ShopNavIcon /><span>SHOP</span>
        </button>
        <button type="button" className={`fac-nav-item ${currentPath === "/recruit" ? "fac-nav-item--active" : ""}`} onClick={() => setLocation("/recruit")} aria-label="Recruit" aria-current={currentPath === "/recruit" ? "page" : undefined}>
          <RecruitNavIcon /><span>RECRUIT</span>
        </button>
        <button type="button" className={`fac-nav-item ${["/tasks", "/mission"].includes(currentPath) ? "fac-nav-item--active" : ""}`} onClick={() => setLocation("/tasks")} aria-label="Tasks" aria-current={["/tasks", "/mission"].includes(currentPath) ? "page" : undefined}>
          <TaskNavIcon /><span>TASKS</span>
        </button>
        <button type="button" className={`fac-nav-item ${currentPath === "/wallet" ? "fac-nav-item--active" : ""}`} onClick={() => setLocation("/wallet")} aria-label="Wallet" aria-current={currentPath === "/wallet" ? "page" : undefined}>
          <WalletNavIcon /><span>WALLET</span>
        </button>
      </nav>

      <ProfileMissionPopup
        mode="name_tag"
        open={nameTagOpen}
        checking={checkinMutation.isPending}
        missing={nameTagMissing}
        referralLink=""
        onClose={() => setNameTagOpen(false)}
        onCheck={claimCheckin}
      />
    </div>
  );
}
