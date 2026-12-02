import type { CSSProperties } from 'react';

const flakes = Array.from({ length: 42 }, (_, index) => ({
  left: `${(index * 37) % 101}%`,
  delay: `${-((index * 1.73) % 14)}s`,
  duration: `${10 + ((index * 2.17) % 9)}s`,
  size: `${10 + ((index * 7) % 11)}px`,
  opacity: 0.24 + ((index * 13) % 48) / 100,
  drift: `${-48 + ((index * 29) % 97)}px`,
  blur: index % 5 === 0 ? '0.7px' : '0px',
}));

type FlakeStyle = CSSProperties & Record<`--${string}`, string | number>;

export default function Snowfall() {
  return (
    <div className="snowfall" aria-hidden="true">
      <div className="snowfall-glow" />
      {flakes.map((flake, index) => (
        <span
          key={index}
          className="snowflake"
          style={{
            left: flake.left,
            animationDelay: flake.delay,
            animationDuration: flake.duration,
            fontSize: flake.size,
            opacity: flake.opacity,
            filter: `blur(${flake.blur})`,
            '--snow-drift': flake.drift,
          } as FlakeStyle}
        >
          ❄
        </span>
      ))}
    </div>
  );
}
