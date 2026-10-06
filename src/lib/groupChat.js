import { supabase } from "./supabase";

// Carica gli ultimi messaggi di un gruppo (categoria), escludendo quelli nascosti.
export async function loadGroupMessages(categoryId) {
  const { data, error } = await supabase
    .from("group_messages")
    .select("id, content, created_at, sender_id, profiles(nickname)")
    .eq("category_id", categoryId)
    .neq("hidden", true)
    .order("created_at", { ascending: true })
    .limit(100);
  if (error) throw error;
  return data;
}

// Invia un messaggio nel gruppo.
export async function sendGroupMessage(categoryId, senderId, content) {
  const { error } = await supabase
    .from("group_messages")
    .insert({ category_id: categoryId, sender_id: senderId, content });
  if (error) throw error;
}

// Segnala un messaggio (table: "group" oppure "direct") e lo nasconde subito.
export async function reportMessage(table, messageId, reason = null) {
  const { error } = await supabase.rpc("report_message", {
    p_table: table,
    p_message_id: messageId,
    p_reason: reason,
  });
  if (error) throw error;
}

// Si mette in ascolto dei messaggi del gruppo in tempo reale.
// - onNewMessage(msg): nuovo messaggio (ignorato se già nascosto).
// - onHiddenMessage(id): un messaggio è appena stato nascosto (opzionale).
// Ritorna una funzione per smettere di ascoltare (da chiamare quando si esce dalla chat).
export function subscribeToGroup(categoryId, onNewMessage, onHiddenMessage) {
  const channel = supabase
    .channel(`group:${categoryId}`)
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "group_messages", filter: `category_id=eq.${categoryId}` },
      (payload) => {
        if (payload.new.hidden) return;
        onNewMessage(payload.new);
      }
    )
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "group_messages", filter: `category_id=eq.${categoryId}` },
      (payload) => {
        if (payload.new.hidden === true && onHiddenMessage) onHiddenMessage(payload.new.id);
      }
    )
    .subscribe();
  return () => supabase.removeChannel(channel);
}
