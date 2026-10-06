import React from "react";
import { HELP_RESOURCES } from "../data/crisisSignals";

export default function HelpBanner({ compact = false }) {
  return (
    <div
      className={`font-body rounded-2xl border ${compact ? "p-3" : "p-4"} fade-up`}
      style={{ background: "rgba(216,140,154,0.12)", borderColor: "rgba(216,140,154,0.4)" }}
    >
      <p className="text-[13px] text-night-text leading-relaxed">
        Quello che hai scritto sembra pesante da portare da solo. Se in questo momento hai bisogno di parlarne con
        qualcuno preparato, c'è aiuto disponibile subito:
      </p>
      <ul className="mt-2 space-y-1 text-[12px] text-night-muted">
        {HELP_RESOURCES.map((r) => (
          <li key={r.name}>
            <span className="text-rose font-medium">{r.name}</span> — {r.detail}
          </li>
        ))}
      </ul>
    </div>
  );
}
