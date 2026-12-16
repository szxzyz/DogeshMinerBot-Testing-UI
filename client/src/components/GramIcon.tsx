import type { CSSProperties } from 'react';

/**
 * GRAM coin icon. Same artwork everywhere a dollar sign used to sit inside a
 * circle (live payouts, contest sections). Accepts color/strokeWidth so it can
 * be a drop-in replacement for the previous lucide icon call sites.
 */
export default function GramIcon({ size = 20, style }: { size?: number; style?: CSSProperties; color?: string; strokeWidth?: number }) {
  return (
    <img
      src="/gram-icon.svg"
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      style={{ width: size, height: size, flexShrink: 0, display: 'inline-block', verticalAlign: 'middle', ...style }}
    />
  );
}
