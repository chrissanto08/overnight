// Service worker di Overnight: mostra le notifiche push.
// Per privacy il testo è sempre generico: il contenuto dei messaggi non viene mai mostrato.
// Se l'app è già aperta e visibile sullo schermo, non mostriamo la notifica di sistema:
// in quel caso basta l'avviso interno (toast) che l'app mostra già da sola.

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = {};
  }

  const title = data.title || "Overnight";
  const options = {
    body: data.body || "Hai un nuovo messaggio",
    tag: "overnight-message",
    renotify: true,
  };

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      const appIsVisible = clientList.some((client) => client.visibilityState === "visible");
      if (appIsVisible) return; // l'utente ha già l'app aperta davanti: niente notifica di sistema
      return self.registration.showNotification(title, options);
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow("/");
    })
  );
});
