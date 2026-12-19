import type { ReactNode } from "react";

// 3D-styled mining factory scene built from layered CSS 3D transforms and
// inline SVG workers. No WebGL / canvas: it renders everywhere (including
// devices without WebGL) and only animates transform + opacity so it stays
// light on Telegram Android. The Axionet core token is passed in as children.

interface MiningFactoryProps {
  active: boolean;
  workerCount: number;
  children?: ReactNode;
}

const WORKER_POSITIONS = ["mf-worker--b", "mf-worker--c", "mf-worker--a", "mf-worker--d"];

function Rig({ className, delay = 0 }: { className: string; delay?: number }) {
  return (
    <div className={`mf-rig ${className}`} aria-hidden="true">
      <div className="mf-rig__stack">
        <span className="mf-smoke mf-smoke--1" />
        <span className="mf-smoke mf-smoke--2" />
        <span className="mf-smoke mf-smoke--3" />
      </div>
      <div className="mf-rig__top" />
      <div className="mf-rig__body">
        <div className="mf-rig__screen"><i /><i /><i /><i /></div>
        <div className="mf-rig__fan" style={{ animationDelay: `${delay}s` }}><i /><i /><i /><i /></div>
        <div className="mf-rig__vents"><i /><i /><i /></div>
        <div className="mf-rig__leds">
          <span className="mf-led mf-led--g" />
          <span className="mf-led mf-led--a" />
          <span className="mf-led mf-led--c" />
        </div>
      </div>
      <div className="mf-rig__base" />
    </div>
  );
}

function Worker({ className, delay, flip, active }: { className: string; delay: number; flip?: boolean; active: boolean }) {
  return (
    <div
      className={`mf-worker ${className}${flip ? " mf-worker--flip" : ""}${active ? " is-working" : " is-idle"}`}
      style={{ animationDelay: `${delay}s` }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 96" focusable="false">
        <defs>
          <linearGradient id="mfVest" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffb347" />
            <stop offset="1" stopColor="#e07b1a" />
          </linearGradient>
          <linearGradient id="mfHelmet" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffd166" />
            <stop offset="1" stopColor="#e58e0c" />
          </linearGradient>
        </defs>
        <ellipse cx="32" cy="90" rx="18" ry="4" fill="rgba(0,0,0,0.45)" />
        <g>
          <rect className="mf-leg mf-leg--l" x="24" y="60" width="7" height="26" rx="3" fill="#22303f" />
          <rect className="mf-leg mf-leg--r" x="33" y="60" width="7" height="26" rx="3" fill="#2b3c4e" />
          <rect x="22" y="83" width="11" height="5" rx="2" fill="#0b1016" />
          <rect x="31" y="83" width="11" height="5" rx="2" fill="#0b1016" />
        </g>
        <g className="mf-worker__torso">
          <rect x="21" y="35" width="22" height="28" rx="7" fill="url(#mfVest)" />
          <rect x="22" y="47" width="20" height="4" fill="#fff3c4" opacity="0.9" />
          <rect x="30" y="35" width="4" height="28" fill="#1c2836" opacity="0.55" />
          <circle cx="32" cy="27" r="9" fill="#f2c49b" />
          <path d="M21.5 26c0-7.4 4.6-11.5 10.5-11.5S42.5 18.6 42.5 26z" fill="url(#mfHelmet)" />
          <rect x="19.5" y="24" width="25" height="4" rx="2" fill="#ffcf5c" />
          <circle className="mf-helmet-lamp" cx="32" cy="15.5" r="2.6" fill="#fff6c9" />
        </g>
        <g className="mf-worker__arm">
          <rect x="40" y="38" width="6" height="19" rx="3" fill="#e58e0c" />
          <rect x="45" y="30" width="3" height="28" rx="1.5" fill="#a9bccf" transform="rotate(18 46 44)" />
          <path d="M48 27l11-4 2.5 6-11 4z" fill="#d7e2ee" transform="rotate(18 46 44)" />
        </g>
      </svg>
    </div>
  );
}

/** Small worker bust used on the Recruit / Shop cards. */
export function WorkerAvatar({ hue = 28, locked = false, size = 52 }: { hue?: number; locked?: boolean; size?: number }) {
  const vest = locked ? "#3a4858" : `hsl(${hue} 88% 58%)`;
  const vestDark = locked ? "#263140" : `hsl(${hue} 80% 42%)`;
  const helmet = locked ? "#4a5a6c" : "#f5a524";
  return (
    <span style={{ width: "100%", height: "100%", display: "block" }} aria-hidden="true">
      <svg viewBox="0 0 64 64" width={size} height={size} style={{ width: "100%", height: "100%", display: "block" }} focusable="false">
        <rect x="0" y="0" width="64" height="64" fill="transparent" />
        <path d="M10 64c2-13 10-19 22-19s20 6 22 19z" fill={vest} />
        <path d="M32 45v19" stroke={vestDark} strokeWidth="4" />
        <rect x="11" y="54" width="42" height="4" fill="#fff3c4" opacity={locked ? 0.25 : 0.85} />
        <circle cx="32" cy="29" r="12" fill={locked ? "#7e8ea0" : "#f2c49b"} />
        <path d="M19 28c0-9.5 5.8-15 13-15s13 5.5 13 15z" fill={helmet} />
        <rect x="17" y="25.5" width="30" height="4.5" rx="2.2" fill={locked ? "#607086" : "#ffcf5c"} />
        <circle cx="32" cy="16.5" r="3" fill={locked ? "#9fb0c2" : "#fff6c9"} />
        {locked && (
          <g fill="none" stroke="#9fb0c2" strokeWidth="3" strokeLinecap="round">
            <rect x="25" y="28" width="14" height="11" rx="3" fill="rgba(10,16,23,0.65)" />
            <path d="M28 28v-3a4 4 0 0 1 8 0v3" />
          </g>
        )}
      </svg>
    </span>
  );
}

export default function MiningFactory({ active, workerCount, children }: MiningFactoryProps) {
  const crew = WORKER_POSITIONS.slice(0, Math.max(1, Math.min(4, workerCount)));
  return (
    <div
      className={`mf-scene${active ? " is-active" : " is-idle"}`}
      role="img"
      aria-label="3D mining factory: workers operate rigs while the Axionet core is tapped"
    >
      <div className="mf-sky" />
      <div className="mf-hall" />
      <div className="mf-lamp mf-lamp--1" />
      <div className="mf-lamp mf-lamp--2" />
      <div className="mf-lamp mf-lamp--3" />
      <div className="mf-floor" />
      <div className="mf-glow" />

      <Rig className="mf-rig--a" delay={0} />
      <Rig className="mf-rig--b" delay={0.4} />
      <Rig className="mf-rig--c" delay={0.8} />
      <Rig className="mf-rig--d" delay={1.2} />

      <div className="mf-conveyor">
        <span className="mf-ore" />
        <span className="mf-ore mf-ore--cyan" />
        <span className="mf-ore" />
        <span className="mf-ore" />
        <span className="mf-ore mf-ore--cyan" />
        <span className="mf-ore" />
      </div>

      {crew.map((position, index) => (
        <Worker
          key={position}
          className={position}
          delay={-1 - index * 1.1}
          flip={position === "mf-worker--c" || position === "mf-worker--d"}
          active={active}
        />
      ))}

      <div className="mf-token-slot">{children}</div>
      <div className="mf-vignette" />
    </div>
  );
}
