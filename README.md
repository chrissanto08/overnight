# Overnight

App di supporto per chi rimugina di notte. Un codice solo per web (browser) e app mobile vera (iOS/Android), grazie a Capacitor.

## Struttura del progetto

```
overnight-app/
├── src/
│   ├── App.jsx              → tutti i flussi dell'app (ingresso, scrittura, match, chat, amici)
│   ├── components/          → pezzi di interfaccia riutilizzabili
│   ├── data/
│   │   ├── categories.js    → temi dei pensieri + categorizzazione locale di riserva
│   │   └── crisisSignals.js → rete di sicurezza per pensieri sensibili + numeri di aiuto
│   └── lib/api.js           → comunica col backend (mai con Claude direttamente)
├── server/
│   └── index.js             → esempio minimo di backend che chiama Claude in modo sicuro
├── capacitor.config.json    → configurazione per generare le app iOS/Android
└── index.html
```

## Far partire l'app web in locale

```bash
npm install
npm run dev
```

Si apre su `http://localhost:5173`.

## Far partire il server di esempio

Il server è quello che parla con Claude per la categorizzazione — la chiave API non deve MAI stare nel codice del client (né web né mobile), altrimenti chiunque può rubarla ispezionando l'app.

```bash
cd server
npm install express cors
ANTHROPIC_API_KEY=la-tua-chiave node index.js
```

Poi, per collegare l'app web a questo server, crea un file `.env` nella root con:

```
VITE_API_BASE=http://localhost:8787
```

## Generare l'app mobile (iOS/Android)

Quando l'app web è pronta:

```bash
npm run build
npx cap add ios
npx cap add android
npm run cap:sync
npx cap open ios      # oppure: npx cap open android
```

Questo apre il progetto in Xcode / Android Studio, da dove si compila e si pubblica sugli store.

## Cosa manca ancora per una versione reale (non solo prototipo)

Questa base copre l'interfaccia e mostra come collegarla in modo sicuro a Claude per la categorizzazione. Mancano ancora, e sono il prossimo pezzo da costruire:

- **Account utenti** — anche solo un nickname anonimo, serve un sistema di login
- **Matching reale** — sapere chi è online ora, in quale categoria, e metterlo in contatto — serve un database e una connessione in tempo reale (es. WebSocket)
- **Chat persistente** — salvare i messaggi (gruppi, 1 a 1, amicizie) in un database, non solo in memoria come ora
- **Moderazione** — sistema per segnalare contenuti, e gestione più seria dei segnali di crisi (oggi il rilevamento è solo un primo livello, va affiancato da una revisione umana per i casi più delicati)
- **Notifiche push** — per avvisare quando si libera una persona compatibile, o arriva un messaggio da un amico

## Nota sulla sicurezza dei contenuti sensibili

Il rilevamento di pensieri di crisi (in `src/data/crisisSignals.js`) è un primo livello di attenzione, non un sistema clinico. Prima di un lancio reale, va rivisto con qualcuno competente in salute mentale, e i numeri di aiuto vanno tenuti aggiornati.
