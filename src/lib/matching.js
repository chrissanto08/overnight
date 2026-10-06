import { supabase } from "./supabase";

// Prova a trovare subito qualcuno in attesa nella stessa categoria (tutto in un
// colpo solo lato database, per evitare conflitti se due persone si cercano
// nello stesso istante). Ritorna la conversazione se trovata, altrimenti null
// (in quel caso, veniamo messi noi stessi in coda).
export async function findOrQueue(myUserId, categoryId) {
  const { data, error } = await supabase.rpc("attempt_match", {
    p_user_id: myUserId,
    p_category_id: categoryId,
  });
  if (error) throw error;
  return data && data.length > 0 ? data[0] : null;
}

// Mentre si aspetta (o si chatta con l'IA nel frattempo), resta in ascolto:
// se qualcun altro crea una conversazione con me, veniamo avvisati subito.
export function subscribeToMyMatch(myUserId, onMatched) {
  const channel = supabase
    .channel(`match:${myUserId}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "conversations" }, (payload) => {
      if (payload.new.user_a === myUserId || payload.new.user_b === myUserId) {
        onMatched(payload.new);
      }
    })
    .subscribe();
  return () => supabase.removeChannel(channel);
}

export async function leaveQueue(myUserId) {
  await supabase.from("waiting_queue").delete().eq("user_id", myUserId);
}

export async function loadDirectMessages(conversationId) {
  const { data, error } = await supabase
    .from("direct_messages")
    .select("id, content, created_at, sender_id, profiles(nickname)")
    .eq("conversation_id", conversationId)
    .neq("hidden", true)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) throw error;
  return data;
}

export async function sendDirectMessage(conversationId, senderId, content) {
  const { error } = await supabase
    .from("direct_messages")
    .insert({ conversation_id: conversationId, sender_id: senderId, content });
  if (error) throw error;
}

// - onNewMessage(msg): nuovo messaggio (ignorato se già nascosto).
// - onHiddenMessage(id): un messaggio è appena stato nascosto (opzionale).
export function subscribeToConversation(conversationId, onNewMessage, onHiddenMessage) {
  const channel = supabase
    .channel(`conversation:${conversationId}`)
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "direct_messages", filter: `conversation_id=eq.${conversationId}` },
      (payload) => {
        if (payload.new.hidden) return;
        onNewMessage(payload.new);
      }
    )
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "direct_messages", filter: `conversation_id=eq.${conversationId}` },
      (payload) => {
        if (payload.new.hidden === true && onHiddenMessage) onHiddenMessage(payload.new.id);
      }
    )
    .subscribe();
  return () => supabase.removeChannel(channel);
}

export async function markAsFriendship(conversationId) {
  const { error } = await supabase.from("conversations").update({ is_friendship: true }).eq("id", conversationId);
  if (error) throw error;
}

export async function loadMyFriendships(myUserId) {
  const { data, error } = await supabase
    .from("conversations")
    .select("id, user_a, user_b, is_friendship")
    .or(`user_a.eq.${myUserId},user_b.eq.${myUserId}`)
    .eq("is_friendship", true);
  if (error) throw error;

  const withNicknames = await Promise.all(
    data.map(async (c) => {
      const otherId = c.user_a === myUserId ? c.user_b : c.user_a;
      const { data: profile } = await supabase.from("profiles").select("nickname").eq("id", otherId).single();
      return { ...c, otherUserId: otherId, otherNickname: profile?.nickname || "Amico" };
    })
  );
  return withNicknames;
}
