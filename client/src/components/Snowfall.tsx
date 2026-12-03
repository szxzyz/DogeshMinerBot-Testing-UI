const FLAKES = Array.from({ length: 34 }, (_, index) => ({
  left: (index * 29 + 7) % 100,
  size: 8 + ((index * 7) % 10),
  opacity: 0.22 + ((index * 13) % 45) / 100,
  duration: 8 + ((index * 11) % 10),
  delay: -((index * 17) % 18),
  drift: -32 + ((index * 19) % 65),
}));

export default function Snowfall() {
  return (
    <div className="snowfall-layer" aria-hidden="true">
      {FLAKES.map((flake, index) => (
        <span
          key={index}
          className="snowflake"
          style={{
            left: `${flake.left}%`,
            fontSize: `${flake.size}px`,
            opacity: flake.opacity,
            animationDuration: `${flake.duration}s`,
            animationDelay: `${flake.delay}s`,
            ['--snow-drift' as string]: `${flake.drift}px`,
          }}
        >
          ❄
        </span>
      ))}
    </div>
  );
}
