# Overnight

App per chi rimugina di notte, accessibile dalle 21:00 alle 06:00. Scrivi un pensiero e puoi parlare 1 a 1, in un gruppo tematico o con un'IA.

**Overnight non è un servizio medico né di emergenza.** Se sei in pericolo chiama il 112. Telefono Amico: 02 2327 2327.

## Stato
In test con poche persone fidate.

Funziona: account, matching, gruppi, chat private, amicizie, chat con l'IA, segnalazioni e blocco, rilevamento delle crisi, notifiche push.

Da fare: revisione umana dei casi delicati, pubblicazione online, app mobile.

## Tecnologie
React, Vite, Tailwind, Node, Express, Supabase, OmniRoute.

## Avvio in locale
Servono Node.js, un progetto Supabase (lo schema del database non è ancora documentato qui) e OmniRoute in esecuzione su `localhost:20128`.

```
npm install
npm run dev
```

L'app si apre su `http://localhost:5173`.

## Server
Imposta le variabili d'ambiente:

- `OMNIROUTE_API_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
- Facoltative: `OMNIROUTE_BASE_URL`, `OMNIROUTE_MODEL`, `OMNIROUTE_MODELS`, `PORT` (default 8787)

Poi, in un secondo terminale:

```
node server/index.js
```

Nel file `.env` principale:

```
VITE_API_BASE=http://localhost:8787
```

Non caricare mai chiavi nel repository.

## App mobile
Capacitor è nelle dipendenze ma non è ancora configurato.

## Licenza
MIT
