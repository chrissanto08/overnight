import { supabase } from "./supabase";

export async function blockUser(myUserId, userIdToBlock) {
  const { error } = await supabase
    .from("blocks")
    .insert({ blocker_id: myUserId, blocked_id: userIdToBlock });
  if (error) throw error;
}

export async function unblockUser(myUserId, userIdToUnblock) {
  const { error } = await supabase
    .from("blocks")
    .delete()
    .eq("blocker_id", myUserId)
    .eq("blocked_id", userIdToUnblock);
  if (error) throw error;
}

// Ritorna l'insieme (Set) degli id di chi ho bloccato io.
export async function loadBlockedIds(myUserId) {
  const { data, error } = await supabase
    .from("blocks")
    .select("blocked_id")
    .eq("blocker_id", myUserId);
  if (error) throw error;
  return new Set((data || []).map((r) => r.blocked_id));
}

// Ritorna l'elenco di chi ho bloccato, con il nickname: [{ id, nickname }].
export async function loadBlockedUsers(myUserId) {
  const ids = Array.from(await loadBlockedIds(myUserId));
  if (ids.length === 0) return [];
  const { data, error } = await supabase.from("profiles").select("id, nickname").in("id", ids);
  if (error) throw error;
  const byId = new Map((data || []).map((p) => [p.id, p.nickname]));
  return ids.map((id) => ({ id, nickname: byId.get(id) || "Utente anonimo" }));
}
