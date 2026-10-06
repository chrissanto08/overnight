export const CATEGORIES = [
  {
    id: "lavoro",
    label: "Lavoro e futuro professionale",
    keywords: ["lavoro", "capo", "colleghi", "carriera", "licenziat", "colloquio", "stipendio", "ufficio", "progetto", "scadenza"],
    color: "#E9B872",
  },
  {
    id: "relazioni",
    label: "Relazioni e legami",
    keywords: ["amore", "fidanzat", "ex", "cuore", "relazione", "tradiment", "amicizia", "amici", "solo", "sola", "solitudine"],
    color: "#8C7AE6",
  },
  {
    id: "famiglia",
    label: "Famiglia",
    keywords: ["famiglia", "genitori", "madre", "padre", "mamma", "papà", "fratello", "sorella", "figli", "figlio", "figlia"],
    color: "#6FA8A0",
  },
  {
    id: "futuro",
    label: "Ansia per il futuro",
    keywords: ["futuro", "ansia", "paura", "incertezza", "decisione", "scelta", "sbagliare"],
    color: "#D88C9A",
  },
  {
    id: "notte",
    label: "Pensieri notturni senza un tema preciso",
    keywords: [],
    color: "#7C93C3",
  },
  {
    id: "crisi",
    label: "Un peso che sembra troppo grande da portare da solo",
    keywords: [],
    color: "#D88C9A",
  },
];

export function categorizeLocally(text) {
  const t = text.toLowerCase();
  let best = null;
  let bestScore = 0;
  for (const cat of CATEGORIES) {
    let score = 0;
    for (const kw of cat.keywords) {
      if (t.includes(kw)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = cat;
    }
  }
  return best && bestScore > 0 ? best : CATEGORIES.find((c) => c.id === "notte");
}
