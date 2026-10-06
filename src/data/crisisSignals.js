// Rete di sicurezza locale: non dipende dalla chiamata all'IA, quindi funziona
// anche se quella chiamata fallisce, è lenta, o non coglie un segnale indiretto.
// Va tenuta aggiornata e affiancata (mai sostituita) da un controllo più intelligente lato server.
export const CRISIS_KEYWORDS = [
  "suicid",
  "togliermi la vita",
  "togliersi la vita",
  "farla finita",
  "non voglio più vivere",
  "non ho più voglia di vivere",
  "uccidermi",
  "ammazzarmi",
  "non ce la faccio più",
  "voglio morire",
  "vorrei morire",
  "sparire per sempre",
  "voglio sparire",
  "farmi del male",
  "stanco di questa vita",
  "stanca di questa vita",
  "stanco di vivere",
  "stanca di vivere",
  "meglio se non ci fossi",
  "meglio senza di me",
  "sarebbe meglio senza di me",
  "non vedo via d'uscita",
  "non vedo vie d'uscita",
  "non c'è più senso",
  "non ha più senso vivere",
  "vorrei non essere mai nato",
  "vorrei non essere mai nata",
  "vorrei non esistere",
  "sono un peso per",
  "peso per gli altri",
];

export function containsCrisisSignal(text) {
  const t = text.toLowerCase();
  return CRISIS_KEYWORDS.some((kw) => t.includes(kw));
}

// Risorse verificate (Italia). Da rivedere periodicamente.
export const HELP_RESOURCES = [
  { name: "Telefono Amico Italia", detail: "02 2327 2327 · tutti i giorni, 9–24" },
  { name: "Telefono Verde Suicidio (ISS)", detail: "800 011 110 · gratuito, 24 ore su 24" },
  { name: "Emergenza immediata", detail: "112" },
];
