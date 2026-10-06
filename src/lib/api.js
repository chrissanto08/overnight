// Il client NON chiama mai api.anthropic.com direttamente: la chiave API
// deve restare solo sul server. Questo file parla con il nostro backend,
// che a sua volta parla con Claude in modo sicuro. Vedi /server per l'esempio.

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:8787";

export async function categorizeThoughts(text) {
  const res = await fetch(`${API_BASE}/api/categorize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error("Categorizzazione non riuscita");
  return res.json(); // { category: "lavoro" | ..., crisis: boolean }
}
