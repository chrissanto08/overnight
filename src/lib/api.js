// Il client NON chiama mai direttamente i provider AI: la chiave API
// deve restare solo sul server. Questo file parla con il nostro backend,
// che a sua volta parla con l'AI in modo sicuro. Vedi /server.

// Di default usa lo stesso indirizzo della pagina: in sviluppo Vite inoltra /api al server
// locale (vedi vite.config.js), quindi funziona sia da localhost sia tramite un tunnel.
// Quando il server sarà online su un altro indirizzo, basterà impostare VITE_API_BASE.
const API_BASE = import.meta.env.VITE_API_BASE || "";

export async function categorizeThoughts(text) {
  const res = await fetch(`${API_BASE}/api/categorize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error("Categorizzazione non riuscita");
  return res.json(); // { category: "lavoro" | ..., crisis: boolean }
}

// Conversazione con l'IA. `messages` è un elenco di { role: "user" | "assistant", content }.
// L'ultimo messaggio deve essere dell'utente. Ritorna il testo della risposta.
export async function chatWithAI(messages) {
  const res = await fetch(`${API_BASE}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages }),
  });
  if (!res.ok) throw new Error("Chat con l'IA non riuscita");
  const data = await res.json();
  return data.reply;
}
