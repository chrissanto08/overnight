import webpush from "web-push";
import WebSocket from "ws";
import { createClient } from "@supabase/supabase-js";

// Ascolta i nuovi messaggi su Supabase e manda una notifica push al destinatario.
// La notifica NON contiene mai il testo del messaggio: solo "Hai un nuovo messaggio".
// Si attiva solo se sono impostate tutte le variabili d'ambiente (le chiavi stanno solo nel terminale).
export function startPushNotifier() {
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = process.env;
  const subject = process.env.VAPID_SUBJECT || "mailto:admin@example.com";

  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    console.log("Notifiche push disattivate: mancano SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VAPID_PUBLIC_KEY o VAPID_PRIVATE_KEY.");
    return;
  }

  webpush.setVapidDetails(subject, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
    realtime: { transport: WebSocket },
  });

  async function handleNewMessage(row) {
    try {
      if (row.hidden) return;

      const { data: conv } = await admin
        .from("conversations")
        .select("user_a, user_b, is_friendship")
        .eq("id", row.conversation_id)
        .single();
      // Come nell'app: notifiche solo per le chat tra amici.
      if (!conv || !conv.is_friendship) return;

      const recipientId = conv.user_a === row.sender_id ? conv.user_b : conv.user_a;

      // Se il destinatario ha bloccato chi scrive, niente notifica.
      const { data: blocked } = await admin
        .from("blocks")
        .select("blocker_id")
        .eq("blocker_id", recipientId)
        .eq("blocked_id", row.sender_id)
        .limit(1);
      if (blocked && blocked.length > 0) return;

      const { data: subs } = await admin
        .from("push_subscriptions")
        .select("id, endpoint, p256dh, auth")
        .eq("user_id", recipientId);
      if (!subs || subs.length === 0) return;

      const payload = JSON.stringify({ title: "Overnight", body: "Hai un nuovo messaggio" });

      for (const sub of subs) {
        try {
          await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload);
          console.log("Notifica push inviata a un dispositivo.");
        } catch (err) {
          if (err.statusCode === 404 || err.statusCode === 410) {
            // Iscrizione scaduta o revocata: la rimuoviamo.
            await admin.from("push_subscriptions").delete().eq("id", sub.id);
            console.log("Iscrizione push scaduta, rimossa.");
          } else {
            console.error("Errore inviando la notifica push:", err.statusCode || "", err.body || err.message);
          }
        }
      }
    } catch (err) {
      console.error("Errore nel gestire il nuovo messaggio per le notifiche:", err);
    }
  }

  admin
    .channel("push-notifier")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "direct_messages" }, (payload) => {
      handleNewMessage(payload.new);
    })
    .subscribe((status, err) => {
      console.log("Notifiche push, collegamento a Supabase:", status, err ? err.message : "");
    });
}
