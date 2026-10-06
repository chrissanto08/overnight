import React from "react";
import { Moon } from "lucide-react";

export default function BreathingMoon({ size = 88 }) {
  return (
    <div className="relative flex items-center justify-center" style={{ width: size * 1.8, height: size * 1.8 }}>
      <div
        className="absolute rounded-full"
        style={{
          width: size * 1.8,
          height: size * 1.8,
          background: "radial-gradient(circle, rgba(233,184,114,0.20) 0%, rgba(233,184,114,0) 70%)",
          animation: "breathe 5s ease-in-out infinite",
        }}
      />
      <div
        className="relative rounded-full flex items-center justify-center"
        style={{
          width: size,
          height: size,
          background: "linear-gradient(145deg, #F2E4C9, #E9B872)",
          boxShadow: "0 0 30px rgba(233,184,114,0.35)",
        }}
      >
        <Moon size={size * 0.42} color="#151B2E" strokeWidth={1.5} />
      </div>
    </div>
  );
}
