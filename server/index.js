import express from "express";
import cors from "cors";
import { startPushNotifier } from "./pushNotifier.js";

const app = express();
app.use(cors());
app.use(express.json({ limit: "20kb" }));

const MAX_TEXT_LENGTH = 2000;
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX = 20;
const hits = new Map();
setInterval(() => {
  const cutoff = Date.now() - RATE_WINDOW_MS;
  for (const [ip, arr] of hits) {
    const recent = arr.filter((t) => t > cutoff);
    if (recent.length) hits.set(ip, recent); else hits.delete(ip);
  }
}, RATE_WINDOW_MS).unref();
app.use("/api/categorize", (req, res, next) => {
  const now = Date.now();
  const recent = (hits.get(req.ip) || []).filter((t) => t > now - RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX) {
    return res.status(429).json({ error: "Troppe richieste" });
  }
  recent.push(now);
  hits.set(req.ip, recent);
  next();
});

const OMNIROUTE_API_KEY = process.env.OMNIROUTE_API_KEY;
const OMNIROUTE_BASE_URL = process.env.OMNIROUTE_BASE_URL || "http://localhost:20128/v1";

// Elenco di modelli da provare in ordine: se uno dà errore o va in timeout, passa al successivo.
// Si può cambiare con OMNIROUTE_MODELS (separati da virgola). OMNIROUTE_MODEL, se impostato, viene provato per primo.
const DEFAULT_MODELS = [
  "gemini/gemini-3.8-flash",
  "gemini/gemini-3.7-flash",
  "groq/openai/gpt-oss-120b",
  "mistral/mistral-small-latest",
];
const MODELS = [
  ...(process.env.OMNIROUTE_MODEL ? [process.env.OMNIROUTE_MODEL] : []),
  ...(process.env.OMNIROUTE_MODELS ? process.env.OMNIROUTE_MODELS.split(",").map((m) => m.trim()).filter(Boolean) : DEFAULT_MODELS),
].filter((m, i, arr) => arr.indexOf(m) === i);

const VALID_CATEGORIES = ["lavoro", "relazioni", "famiglia", "futuro", "notte"];
const PER_MODEL_TIMEOUT_MS = 15000;

async function askModel(model, prompt) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PER_MODEL_TIMEOUT_MS);
  try {
    const response = await fetch(`${OMNIROUTE_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OMNIROUTE_API_KEY}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
      }),
      signal: controller.signal,
    });

    const data = await response.json();
    if (data.error) {
      throw new Error(data.error.message || "Errore da OmniRoute");
    }

    const raw = data.choices?.[0]?.message?.content || "";
    console.log(`[${model}] risposta grezza:`, raw);
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("Risposta senza JSON");
    const parsed = JSON.parse(match[0]);
    if (!VALID_CATEGORIES.includes(parsed.category) || typeof parsed.crisis !== "boolean") {
      throw new Error("JSON non valido: " + JSON.stringify(parsed));
    }
    return parsed;
  } finally {
    clearTimeout(timer);
  }
}

app.post("/api/categorize", async (req, res) => {
  const { text } = req.body || {};
  console.log("Richiesta ricevuta, lunghezza:", typeof text === "string" ? text.length : "n/a");
  if (!text || typeof text !== "string") {
    return res.status(400).json({ error: "Testo mancante" });
  }
  if (text.length > MAX_TEXT_LENGTH) {
    return res.status(400).json({ error: "Testo troppo lungo" });
  }

  const prompt =
    'Sei il motore di categorizzazione di un\'app di supporto emotivo notturno per chi rimugina di notte. Rispondi SOLO con un oggetto JSON valido, senza altro testo, backtick o spiegazioni:\n' +
    '{"category": "lavoro" | "relazioni" | "famiglia" | "futuro" | "notte", "crisis": true | false}\n\n' +
    '"crisis" è true se il testo lascia intendere, anche indirettamente, pensieri di farsi del male, suicidio, o di non avere più motivi per vivere.\n\n' +
    `Testo dell'utente:\n"""${text}"""`;

  for (const model of MODELS) {
    try {
      const parsed = await askModel(model, prompt);
      console.log(`Risultato (${model}):`, parsed);
      return res.json(parsed);
    } catch (err) {
      const reason = err.name === "AbortError" ? `timeout dopo ${PER_MODEL_TIMEOUT_MS / 1000}s` : err.message;
      console.error(`Modello ${model} non disponibile: ${reason}`);
    }
  }

  console.error("Tutti i modelli hanno fallito: l'app userà il riconoscimento locale.");
  res.status(502).json({ error: "Nessun modello disponibile" });
});

const port = process.env.PORT || 8787;
app.listen(port, () => {
  console.log(`Server di esempio in ascolto su :${port}`);
  console.log("Modelli in ordine di tentativo:", MODELS.join(" -> "));
  startPushNotifier();
});
