import React, { useRef } from "react";

export default function Starfield() {
  const stars = useRef(
    Array.from({ length: 60 }, (_, i) => ({
      left: (i * 37) % 100,
      top: (i * 53) % 100,
      size: (i % 3) + 1,
      delay: (i % 5) * 0.6,
    }))
  ).current;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {stars.map((s, i) => (
        <div
          key={i}
          className="absolute rounded-full bg-night-text"
          style={{
            left: `${s.left}%`,
            top: `${s.top}%`,
            width: s.size,
            height: s.size,
            opacity: 0.35,
            animation: `twinkle 4s ease-in-out ${s.delay}s infinite`,
          }}
        />
      ))}
    </div>
  );
}
