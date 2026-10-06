import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  console.warn(
    "Manca VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY nel file .env — l'accesso e il matching reale non funzioneranno."
  );
}

export const supabase = createClient(url, anonKey);
