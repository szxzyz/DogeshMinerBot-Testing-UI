type IconProps = { size?: number };

export function DailyCheckinIcon({ size = 40 }: IconProps) {
  return <svg className="task-reward-icon task-reward-icon--checkin" width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" focusable="false">
    <path d="M9 9.5A3.5 3.5 0 0 1 12.5 6h15A3.5 3.5 0 0 1 31 9.5v22a3.5 3.5 0 0 1-3.5 3.5h-15A3.5 3.5 0 0 1 9 31.5v-22Z" fill="#173E76" stroke="#60A5FA" strokeWidth="1.8" />
    <path d="M9 14h22v-4.5A3.5 3.5 0 0 0 27.5 6h-15A3.5 3.5 0 0 0 9 9.5V14Z" fill="#2563EB" />
    <path d="M15 5v5m10-5v5" stroke="#FDE68A" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M14 19h4m-4 5h4" stroke="#BFDBFE" strokeWidth="2.2" strokeLinecap="round" />
    <circle cx="27.5" cy="27.5" r="7.5" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.6" />
    <path d="m24.1 27.4 2.2 2.2 4.6-4.8" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="m33 8 1 .8 1.3.2-.9.9.2 1.3-1.1-.6-1.1.6.2-1.3-.9-.9 1.3-.2L33 8Z" fill="#FDE68A" />
  </svg>;
}

export function PromoCodeIcon({ size = 40 }: IconProps) {
  return <svg className="task-reward-icon task-reward-icon--promo" width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" focusable="false">
    <path d="M7 11.5A3.5 3.5 0 0 1 10.5 8h19a3.5 3.5 0 0 1 3.5 3.5V15a4 4 0 0 0 0 8v3.5a3.5 3.5 0 0 1-3.5 3.5h-19A3.5 3.5 0 0 1 7 26.5V23a4 4 0 0 0 0-8v-3.5Z" fill="#70234D" stroke="#FB7185" strokeWidth="1.8" />
    <path d="M20 12v16" stroke="#FDA4AF" strokeWidth="1.5" strokeDasharray="2.5 2.5" />
    <path d="M12 15h4m-4 5h4m-4 5h4" stroke="#FDE68A" strokeWidth="2.2" strokeLinecap="round" />
    <path d="m27 15 .9 2 2.1.3-1.5 1.5.4 2.1-1.9-1-1.9 1 .4-2.1-1.5-1.5 2.1-.3.9-2Z" fill="#FCD34D" />
    <circle cx="31.5" cy="9" r="2" fill="#FDBA74" />
  </svg>;
}

export function ShareFriendsIcon({ size = 40 }: IconProps) {
  return <svg className="task-reward-icon task-reward-icon--share" width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" focusable="false">
    <path d="M5 31c.3-5.1 2.2-8 5.6-8 2.1 0 3.8 1.4 4.7 3.8-.7 1.3-1.1 2.8-1.2 4.2H5Z" fill="#F97316" stroke="#FDBA74" strokeWidth="1.2" />
    <path d="M24.7 26.8c.9-2.4 2.6-3.8 4.7-3.8 3.4 0 5.3 2.9 5.6 8h-9.1c-.1-1.4-.5-2.9-1.2-4.2Z" fill="#E11D48" stroke="#FDA4AF" strokeWidth="1.2" />
    <path d="M12 32c.2-6.2 3.1-10 8-10s7.8 3.8 8 10H12Z" fill="#087E8B" stroke="#67E8F9" strokeWidth="1.4" />
    <circle cx="10.6" cy="17.7" r="3.8" fill="#FDBA74" />
    <circle cx="29.4" cy="17.7" r="3.8" fill="#FDA4AF" />
    <circle cx="20" cy="14.4" r="4.6" fill="#67E8F9" />
    <path d="M30.8 7.2c1.9.3 3.4 1.8 3.7 3.7m-3.7-3.7v3m3.7-3.7h-3" stroke="#FDE68A" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

export function UpdatesIcon({ size = 40 }: IconProps) {
  return <svg className="task-reward-icon task-reward-icon--updates" width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" focusable="false">
    <path d="M11 7.5A3.5 3.5 0 0 1 14.5 4h11A3.5 3.5 0 0 1 29 7.5v25a3.5 3.5 0 0 1-3.5 3.5h-11A3.5 3.5 0 0 1 11 32.5v-25Z" fill="#123C57" stroke="#38BDF8" strokeWidth="1.8" />
    <path d="M14 9h12v17H14z" fill="#0E7490" />
    <path d="M17 13h6m-6 3.5h6m-6 3.5h3.5" stroke="#CFFAFE" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M18 31h4" stroke="#BAE6FD" strokeWidth="2" strokeLinecap="round" />
    <circle cx="29.5" cy="11" r="6.5" fill="#F59E0B" stroke="#FDE68A" strokeWidth="1.4" />
    <path d="M27 12.2c.8-.7 1.2-1.3 1.2-2.4a1.3 1.3 0 0 1 2.6 0c0 1.1.4 1.7 1.2 2.4l.5.4h-6l.5-.4Zm2.5 1.8h1" stroke="#FFF7ED" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="33.5" cy="6" r="2.1" fill="#FB7185" stroke="#1E293B" strokeWidth="1" />
  </svg>;
}

export function BioLinkIcon({ size = 40 }: IconProps) {
  return <svg className="task-reward-icon task-reward-icon--bio" width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" focusable="false">
    <path d="M6.5 10A3.5 3.5 0 0 1 10 6.5h20a3.5 3.5 0 0 1 3.5 3.5v20a3.5 3.5 0 0 1-3.5 3.5H10A3.5 3.5 0 0 1 6.5 30V10Z" fill="#134E4A" stroke="#2DD4BF" strokeWidth="1.8" />
    <circle cx="16" cy="16" r="4" fill="#5EEAD4" />
    <path d="M9.8 27c.5-4 2.5-6.2 6.2-6.2s5.7 2.2 6.2 6.2H9.8Z" fill="#14B8A6" />
    <path d="M24 14h5m-5 4h4" stroke="#CCFBF1" strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="28.5" cy="27.5" r="7" fill="#B45309" stroke="#FBBF24" strokeWidth="1.5" />
    <path d="m25.7 27.6 1.8 1.8 3.8-4" stroke="#FEF3C7" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <path d="m7 7 1-.2.5-.9.5.9 1 .2-.7.7.2 1-.9-.5-.9.5.2-1L7 7Z" fill="#FDE68A" />
  </svg>;
}

export function InviteFriendsIcon({ size = 40 }: IconProps) {
  return <svg className="task-reward-icon task-reward-icon--invite" width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" focusable="false">
    <circle cx="20" cy="12.5" r="5" fill="#5EEAD4" />
    <circle cx="9.5" cy="17.2" r="3.7" fill="#FBBF24" />
    <circle cx="30.5" cy="17.2" r="3.7" fill="#FB7185" />
    <path d="M11.7 33c.3-7 3.2-11 8.3-11s8 4 8.3 11H11.7Z" fill="#0E7490" stroke="#67E8F9" strokeWidth="1.4" />
    <path d="M3.5 32c.2-4.9 2.1-7.5 5.5-7.5 1.3 0 2.5.6 3.3 1.7-.8 1.8-1.3 3.8-1.4 5.8H3.5Z" fill="#B45309" stroke="#FCD34D" strokeWidth="1.1" />
    <path d="M29.1 26.2c.8-1.1 2-1.7 3.3-1.7 3.4 0 5.3 2.6 5.5 7.5h-6.9c-.1-2-.6-4-1.4-5.8Z" fill="#9F1239" stroke="#FDA4AF" strokeWidth="1.1" />
    <circle cx="31.5" cy="8" r="5.5" fill="#7C3AED" stroke="#C4B5FD" strokeWidth="1.3" />
    <path d="M31.5 5.4v5.2m-2.6-2.6h5.2" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
  </svg>;
}

export function StatisticsIcon({ size = 24 }: IconProps) {
  return <svg className="task-reward-icon task-reward-icon--stats" width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" focusable="false">
    <path d="M7 31.5h27" stroke="#A5B4FC" strokeWidth="2" strokeLinecap="round" />
    <path d="M10 29V21a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v8h-6Z" fill="#22D3EE" stroke="#A5F3FC" strokeWidth="1.3" />
    <path d="M19 29V15a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v14h-6Z" fill="#34D399" stroke="#A7F3D0" strokeWidth="1.3" />
    <path d="M28 29V10a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v19h-6Z" fill="#8B5CF6" stroke="#C4B5FD" strokeWidth="1.3" />
    <path d="m9 15 8-5 7 2 8-7m-5 0h5v5" stroke="#FBBF24" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="17" cy="10" r="1.7" fill="#FDE68A" />
    <circle cx="24" cy="12" r="1.7" fill="#FDE68A" />
  </svg>;
}

export function CopyActionIcon({ size = 24 }: IconProps) {
  return <svg className="task-reward-icon task-reward-icon--copy" width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" focusable="false">
    <path d="M10 8.5A3.5 3.5 0 0 1 13.5 5h15A3.5 3.5 0 0 1 32 8.5v19a3.5 3.5 0 0 1-3.5 3.5h-15A3.5 3.5 0 0 1 10 27.5v-19Z" fill="#0E7490" stroke="#67E8F9" strokeWidth="1.7" />
    <path d="M7 14.5A3.5 3.5 0 0 1 10.5 11H25a3.5 3.5 0 0 1 3.5 3.5v19a3.5 3.5 0 0 1-3.5 3.5h-15A3.5 3.5 0 0 1 7 33.5v-19Z" fill="#1D4ED8" stroke="#93C5FD" strokeWidth="1.7" />
    <path d="M12 19h11m-11 5h11m-11 5h7" stroke="#DBEAFE" strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="31.5" cy="10" r="5.5" fill="#F59E0B" stroke="#FDE68A" strokeWidth="1.3" />
    <path d="M31.5 7.5v5m-2.5-2.5h5" stroke="#FFF7ED" strokeWidth="1.8" strokeLinecap="round" />
  </svg>;
}

type NavIconProps = IconProps & { active: boolean };

export function BalanceFireIcon({ size = 18 }: IconProps) {
  return <svg className="task-reward-icon task-reward-icon--streak" width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" focusable="false">
    <path d="M21.5 3.5c2.2 8.1-3.8 9.9-1.8 15.1 1-2.2 3.3-3.4 4.5-6.4 5.1 4.3 8.4 9 8.4 14.1A12.7 12.7 0 0 1 20 39 12.7 12.7 0 0 1 7.4 26.3c0-6.2 3.4-11.1 8.4-15.1-.4 5.2.6 7.2 2.3 8.6.2-5.5 5.1-8.1 3.4-16.3Z" fill="#EA580C" stroke="#FB7185" strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M20.2 21c.7 3-2.8 4.6-2.8 8.1a4.9 4.9 0 0 0 9.8 0c0-2.5-1.4-4.4-3.7-6.4-.1 2-1.1 2.8-1.7 3.1.4-1.8-.2-3.3-1.6-4.8Z" fill="#FDE047" stroke="#FFF7AD" strokeWidth="1.2" strokeLinejoin="round" />
  </svg>;
}

export function NavigationHomeIcon({ size = 28, active }: NavIconProps) {
  return <svg className="task-reward-icon task-reward-icon--nav-home" width={size} height={size} viewBox="0 0 40 40" fill="none" data-active={active} aria-hidden="true" focusable="false">
    <path d="m4.5 18 15.5-13 15.5 13" stroke="#FBBF24" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M8.5 16.5v17h23v-17L20 7.3 8.5 16.5Z" fill="#0E7490" stroke="#67E8F9" strokeWidth="1.8" strokeLinejoin="round" />
    <rect x="11.5" y="20" width="6" height="6" rx="1.2" fill="#FBBF24" stroke="#FEF3C7" strokeWidth="1" />
    <path d="M22 33.5V23h6.5v10.5" fill="#7C3AED" stroke="#C4B5FD" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="m31.5 7 .9 2.1 2.2.2-1.7 1.5.5 2.1-1.9-1.1-1.9 1.1.5-2.1-1.7-1.5 2.2-.2.9-2.1Z" fill="#FB7185" />
  </svg>;
}

export function NavigationMissionIcon({ size = 28, active }: NavIconProps) {
  return <svg className="task-reward-icon task-reward-icon--nav-mission" width={size} height={size} viewBox="0 0 40 40" fill="none" data-active={active} aria-hidden="true" focusable="false">
    <path d="M10 7.5A3.5 3.5 0 0 1 13.5 4h13A3.5 3.5 0 0 1 30 7.5v25a3.5 3.5 0 0 1-3.5 3.5h-13A3.5 3.5 0 0 1 10 32.5v-25Z" fill="#4C1D95" stroke="#C4B5FD" strokeWidth="1.8" />
    <rect x="15" y="4" width="10" height="5" rx="2" fill="#A78BFA" />
    <path d="m14 16 1.5 1.5 2.5-3m2 2h6m-12 6 1.5 1.5 2.5-3m2 2h6m-12 6 1.5 1.5 2.5-3m2 2h6" stroke="#EDE9FE" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="30.5" cy="29.5" r="5.5" fill="#06B6D4" stroke="#A5F3FC" strokeWidth="1.4" />
    <path d="m28.4 29.5 1.5 1.5 2.8-3" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

export function NavigationFriendsIcon({ size = 28, active }: NavIconProps) {
  return <svg className="task-reward-icon task-reward-icon--nav-friends" width={size} height={size} viewBox="0 0 40 40" fill="none" data-active={active} aria-hidden="true" focusable="false">
    <circle cx="20" cy="12.5" r="5.2" fill="#67E8F9" stroke="#CFFAFE" strokeWidth="1.2" />
    <circle cx="9.3" cy="17" r="4" fill="#FBBF24" stroke="#FEF3C7" strokeWidth="1.1" />
    <circle cx="30.7" cy="17" r="4" fill="#FB7185" stroke="#FFE4E6" strokeWidth="1.1" />
    <path d="M10.5 34c.2-7.1 3.5-11.3 9.5-11.3s9.3 4.2 9.5 11.3h-19Z" fill="#0891B2" stroke="#67E8F9" strokeWidth="1.5" />
    <path d="M2.6 33c.2-4.8 2.3-7.4 5.8-7.4 1.2 0 2.3.4 3.2 1.2-.8 2-1.2 4.1-1.3 6.2H2.6Zm26.9-6.2c.9-.8 2-1.2 3.2-1.2 3.5 0 5.6 2.6 5.8 7.4h-7.7c-.1-2.1-.5-4.2-1.3-6.2Z" fill="#7C3AED" stroke="#C4B5FD" strokeWidth="1.1" />
    <path d="m33.5 3.7.9 2.1 2.2.2-1.7 1.5.5 2.1-1.9-1.1-1.9 1.1.5-2.1-1.7-1.5 2.2-.2.9-2.1Z" fill="#FDE68A" />
  </svg>;
}

export function NavigationGameIcon({ size = 28, active }: NavIconProps) {
  return <svg className="task-reward-icon task-reward-icon--nav-game" width={size} height={size} viewBox="0 0 40 40" fill="none" data-active={active} aria-hidden="true" focusable="false">
    <path d="M11.5 11h17c3.5 0 6.5 2.5 7.2 6l1.2 7.5c.6 3.7-3.7 5.8-6.2 3.1l-4-4.3H13.3l-4 4.3c-2.5 2.7-6.8.6-6.2-3.1L4.3 17c.7-3.5 3.7-6 7.2-6Z" fill="#115E59" stroke="#34D399" strokeWidth="2" strokeLinejoin="round" />
    <path d="M11 17v8m-4-4h8" stroke="#D1FAE5" strokeWidth="2.5" strokeLinecap="round" />
    <circle cx="26.5" cy="17.5" r="2.2" fill="#FBBF24" />
    <circle cx="31.5" cy="22.5" r="2.2" fill="#FB7185" />
    <path d="m20 12 3 5h-3l1.5 5-5-6h3l.5-4Z" fill="#FDE68A" />
  </svg>;
}

export function NavigationRankIcon({ size = 28, active }: NavIconProps) {
  return <svg className="task-reward-icon task-reward-icon--nav-rank" width={size} height={size} viewBox="0 0 40 40" fill="none" data-active={active} aria-hidden="true" focusable="false">
    <path d="M12 6.5h16v7.8c0 5.2-3.3 8.7-8 8.7s-8-3.5-8-8.7V6.5Z" fill="#92400E" stroke="#FBBF24" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M12 10H6.5v2.3c0 4.7 3 7.8 7.6 8.2M28 10h5.5v2.3c0 4.7-3 7.8-7.6 8.2" stroke="#FDE68A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="m20 9.5 1.7 3.3 3.7.5-2.7 2.6.6 3.7-3.3-1.8-3.3 1.8.6-3.7-2.7-2.6 3.7-.5 1.7-3.3Z" fill="#FDE68A" />
    <path d="M20 23v4m-6 1h12" stroke="#C4B5FD" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M8 34v-4h7v4H8Zm9 0v-8h7v8h-7Zm9 0v-6h6v6h-6Z" fill="#4C1D95" stroke="#A78BFA" strokeWidth="1.2" strokeLinejoin="round" />
  </svg>;
}

export function FriendJoinIcon({ size = 34 }: IconProps) {
  return <svg className="task-reward-icon task-reward-icon--friend-join" width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" focusable="false">
    <circle cx="16" cy="13" r="6" fill="#67E8F9" stroke="#CFFAFE" strokeWidth="1.5" />
    <path d="M5 33c.3-7.4 4.1-11.4 11-11.4S26.7 25.6 27 33H5Z" fill="#0E7490" stroke="#67E8F9" strokeWidth="1.7" />
    <circle cx="30" cy="25" r="8" fill="#7C3AED" stroke="#C4B5FD" strokeWidth="1.6" />
    <path d="M30 20.8v8.4m-4.2-4.2h8.4" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
    <path d="m8 8 1-.3.5-1 .5 1 1 .3-.7.7.2 1-.9-.5-.9.5.2-1L8 8Z" fill="#FDE68A" />
  </svg>;
}

export function FriendActiveIcon({ size = 34 }: IconProps) {
  return <svg className="task-reward-icon task-reward-icon--friend-active" width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" focusable="false">
    <circle cx="17" cy="12.5" r="6" fill="#FBBF24" stroke="#FEF3C7" strokeWidth="1.4" />
    <path d="M5.5 33c.3-7.1 4.1-11 11.5-11 4.1 0 7.2 1.4 9.2 4.1-.9 1.8-1.4 4.1-1.5 6.9H5.5Z" fill="#0F766E" stroke="#5EEAD4" strokeWidth="1.7" />
    <circle cx="29.5" cy="26.5" r="8.5" fill="#16A34A" stroke="#86EFAC" strokeWidth="1.5" />
    <path d="m25.5 26.5 2.7 2.7 5.3-5.6" stroke="white" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    <path d="m7 8 1 .2.6.9.4-1 1-.2-.7-.7.1-1-.9.5-.9-.5.1 1L7 8Z" fill="#FDA4AF" />
  </svg>;
}

export function CommissionIcon({ size = 34 }: IconProps) {
  return <svg className="task-reward-icon task-reward-icon--commission" width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true" focusable="false">
    <path d="M20 4.5 33.5 12v16L20 35.5 6.5 28V12L20 4.5Z" fill="#78350F" stroke="#FBBF24" strokeWidth="1.7" strokeLinejoin="round" />
    <circle cx="20" cy="20" r="10" fill="#D97706" stroke="#FDE68A" strokeWidth="1.5" />
    <path d="m14.8 25.2 10.4-10.4" stroke="#FFF7ED" strokeWidth="2.1" strokeLinecap="round" />
    <circle cx="15.3" cy="15.3" r="2.1" fill="#FFF7ED" />
    <circle cx="24.7" cy="24.7" r="2.1" fill="#FFF7ED" />
    <path d="M20 8v3m0 18v3M9.6 14l2.6 1.5m15.6 9 2.6 1.5M9.6 26l2.6-1.5m15.6-9 2.6-1.5" stroke="#FDE68A" strokeWidth="1.3" strokeLinecap="round" />
  </svg>;
}


export function SantaRocketIcon({ size = 100 }: IconProps) {
  return <svg className="task-reward-icon task-reward-icon--santa" width={size} height={size} viewBox="0 0 100 100" fill="none" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="santa-rocket-shell" x1="37" y1="34" x2="66" y2="87" gradientUnits="userSpaceOnUse">
        <stop stopColor="#F8FAFC" />
        <stop offset="1" stopColor="#A5D9E8" />
      </linearGradient>
      <linearGradient id="santa-rocket-fin" x1="24" y1="57" x2="39" y2="79" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FB7185" />
        <stop offset="1" stopColor="#BE123C" />
      </linearGradient>
      <linearGradient id="santa-coat" x1="40" y1="26" x2="59" y2="47" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FB4B5D" />
        <stop offset="1" stopColor="#C81E3A" />
      </linearGradient>
      <linearGradient id="santa-flame" x1="50" y1="80" x2="50" y2="99" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FDE68A" />
        <stop offset="1" stopColor="#FB7185" />
      </linearGradient>
    </defs>
    <circle cx="50" cy="53" r="38" fill="#67E8F9" fillOpacity=".08" />
    <path d="m21 35 1.5 3.7 3.8 1.3-3.8 1.2L21 45l-1.3-3.8-3.7-1.2 3.7-1.3L21 35Z" fill="#FDE68A" />
    <path d="m77 37 1.2 2.8 2.8 1.2-2.8 1.2L77 45l-1.2-2.8L73 41l2.8-1.2L77 37Z" fill="#BAE6FD" />
    <path d="M45 83c.7 3.2-2.7 5.1-.8 9.3 1.1 2.3 3.6 4.1 5.8 5.7 2.2-1.6 4.7-3.4 5.8-5.7 1.9-4.2-1.5-6.1-.8-9.3L50 87l-5-4Z" fill="url(#santa-flame)" stroke="#FDBA74" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M38 57 24 54l-5 21 19-8 4-7-4-3Zm24 0 14-3 5 21-19-8-4-7 4-3Z" fill="url(#santa-rocket-fin)" stroke="#FDA4AF" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M50 28c12 12 17 26 14 43l-6 15H42l-6-15c-3-17 2-31 14-43Z" fill="url(#santa-rocket-shell)" stroke="#E0F2FE" strokeWidth="2" strokeLinejoin="round" />
    <path d="M50 34c3 4 5 8 6 12H44c1-4 3-8 6-12Z" fill="#0F766E" />
    <circle cx="50" cy="64" r="8" fill="#0E7490" stroke="#38BDF8" strokeWidth="2" />
    <circle cx="50" cy="64" r="4.2" fill="#BAE6FD" />
    <path d="M43 75h14" stroke="#FB7185" strokeWidth="3" strokeLinecap="round" />
    <path d="M41 35c-4-1-7 1-9 5l8 8 7-3-6-10Zm18 0c4-1 7 1 9 5l-8 8-7-3 6-10Z" fill="#C81E3A" stroke="#FB7185" strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M34 39c-2 1-3 3-2 5l4 2 3-3-5-4Zm32 0c2 1 3 3 2 5l-4 2-3-3 5-4Z" fill="#FDE68A" stroke="#FEF3C7" strokeWidth="1.2" />
    <path d="M42 27c-4 1-6 5-6 9l6 7c2 2 5 3 8 3s6-1 8-3l6-7c0-4-2-8-6-9l-8-3-8 3Z" fill="url(#santa-coat)" stroke="#FDA4AF" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M39 40c6 3 16 3 22 0" stroke="#FDE68A" strokeWidth="2" />
    <path d="M47 30v13m6-13v13" stroke="#FFE4E6" strokeOpacity=".85" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M42 17a8 8 0 0 1 16 0v5H42v-5Z" fill="#FDBA74" stroke="#FED7AA" strokeWidth="1.2" />
    <path d="M40 16c1-7 7-12 14-10 4 1 7 4 8 9l-4 3-4-5-7 6-7-3Z" fill="#E11D48" stroke="#FDA4AF" strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M40 17c5 3 15 3 21 0" stroke="#FFF7ED" strokeWidth="4" strokeLinecap="round" />
    <circle cx="62" cy="16" r="4" fill="#FFF7ED" stroke="#E2E8F0" strokeWidth="1.2" />
    <path d="M41 21c0 8 4 13 9 13s9-5 9-13c-2-2-4-3-8-3s-7 1-10 3Z" fill="#FFF7ED" />
    <path d="M42 23c2 1 4 2 7 2s6-1 9-3c-.2 5-2 8-5 10l-4 1-4-2c-2-2-3-4-3-8Z" fill="#E2E8F0" />
    <path d="M46 21h.2m7.6 0h.2" stroke="#334155" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M48 25c1.2 1 2.8 1 4 0" stroke="#C2413B" strokeWidth="1.3" strokeLinecap="round" />
    <path d="m18 53 1 .8 1.2.2-.9.9.2 1.2-1.1-.6-1.1.6.2-1.2-.9-.9 1.2-.2 1.2-.8Z" fill="#FDE68A" />
    <circle cx="76" cy="58" r="1.7" fill="#FDE68A" />
  </svg>;
}
