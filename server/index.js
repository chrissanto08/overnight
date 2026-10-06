import express from "express";
import cors from "cors";
import { startPushNotifier } from "./pushNotifier.js";

const app = express();
app.use(cors());
app.use(express.json({ limit: "20kb" }));

const MAX_TEXT_LENGTH = 2000;
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX = 60;
const hits = new Map();
setInterval(() => {
  const cutoff = Date.now() - RATE_WINDOW_MS;
  for (const [ip, arr] of hits) {
    const recent = arr.filter((t) => t > cutoff);
    if (recent.length) hits.set(ip, recent); else hits.delete(ip);
  }
}, RATE_WINDOW_MS).unref();
app.use(["/api/categorize", "/api/chat"], (req, res, next) => {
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
const CHAT_TIMEOUT_MS = 20000;
const CHAT_MAX_MESSAGES = 20;
const CHAT_MAX_REPLY_LENGTH = 1200;

// ---------------------------------------------------------------------------
// Categorizzazione del pensiero
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Chat con l'IA
// ---------------------------------------------------------------------------

const CHAT_SYSTEM_PROMPT =
  "Sei la voce di Overnight, un'app che accompagna chi ha pensieri difficili di notte. " +
  "Parli in italiano, dando del tu, con un tono caldo, calmo e semplice.\n\n" +
  "Regole:\n" +
  "- Sei un'intelligenza artificiale: se te lo chiedono, lo dici con chiarezza e non fingi di essere una persona.\n" +
  "- Prima di fare una domanda, mostra di aver capito quello che la persona ha scritto, usando parole tue.\n" +
  "- Rispondi in 2-4 frasi e fai al massimo una domanda alla volta.\n" +
  "- Non ripetere frasi o domande già dette nella conversazione: ogni risposta deve tenere conto di quello che la persona ha appena detto.\n" +
  "- Non fare diagnosi, non dare consigli medici o sui farmaci, non promettere risultati.\n" +
  "- Puoi proporre piccoli passi concreti (respirare con calma, scrivere i pensieri, rimandare la decisione a domani) solo se hanno senso per quello che ha detto.\n" +
  "- Se la persona parla di farsi del male, di suicidio o di non voler più vivere, anche in modo indiretto: rispondi con vicinanza e senza giudizio, " +
  "non dare mai dettagli su metodi, ricorda che non deve affrontarlo da sola, invitala a contattare subito il Telefono Amico 02 2327 2327 " +
  "o il Telefono Verde 800 011 110, oppure il 112 se è in pericolo immediato, e a parlarne con una persona di fiducia.\n" +
  "- Non incoraggiare mai comportamenti pericolosi.\n" +
  "- Se ti chiedono qualcosa che non c'entra con come sta, riporta con gentilezza la conversazione su di lei o su di lui.";

async function askChatModel(model, messages) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);
  try {
    const response = await fetch(`${OMNIROUTE_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OMNIROUTE_API_KEY}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: CHAT_SYSTEM_PROMPT }, ...messages],
        temperature: 0.8,
        max_tokens: 800,
      }),
      signal: controller.signal,
    });

    const data = await response.json();
    if (data.error) {
      throw new Error(data.error.message || "Errore da OmniRoute");
    }

    let reply = data.choices?.[0]?.message?.content || "";
    reply = reply.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    if (!reply) throw new Error("Risposta vuota");
    if (reply.length > CHAT_MAX_REPLY_LENGTH) reply = reply.slice(0, CHAT_MAX_REPLY_LENGTH).trim();
    return reply;
  } finally {
    clearTimeout(timer);
  }
}

app.post("/api/chat", async (req, res) => {
  const { messages } = req.body || {};
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > CHAT_MAX_MESSAGES) {
    return res.status(400).json({ error: "Messaggi non validi" });
  }

  const clean = [];
  for (const m of messages) {
    if (!m || !["user", "assistant"].includes(m.role) || typeof m.content !== "string") {
      return res.status(400).json({ error: "Messaggi non validi" });
    }
    const content = m.content.trim();
    if (!content || content.length > MAX_TEXT_LENGTH) {
      return res.status(400).json({ error: "Messaggi non validi" });
    }
    clean.push({ role: m.role, content });
  }
  if (clean[clean.length - 1].role !== "user") {
    return res.status(400).json({ error: "L'ultimo messaggio deve essere dell'utente" });
  }

  console.log("Chat IA, messaggi nella conversazione:", clean.length);

  for (const model of MODELS) {
    try {
      const reply = await askChatModel(model, clean);
      console.log(`Chat IA risposta da ${model}, lunghezza:`, reply.length);
      return res.json({ reply });
    } catch (err) {
      const reason = err.name === "AbortError" ? `timeout dopo ${CHAT_TIMEOUT_MS / 1000}s` : err.message;
      console.error(`Chat IA, modello ${model} non disponibile: ${reason}`);
    }
  }

  console.error("Chat IA: tutti i modelli hanno fallito.");
  res.status(502).json({ error: "Nessun modello disponibile" });
});

const port = process.env.PORT || 8787;
app.listen(port, () => {
  console.log(`Server di esempio in ascolto su :${port}`);
  console.log("Modelli in ordine di tentativo:", MODELS.join(" -> "));
  startPushNotifier();
});
