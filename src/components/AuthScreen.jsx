import React, { useState } from "react";
import { supabase } from "../lib/supabase";
import BreathingMoon from "./BreathingMoon";

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState("login"); // login | signup
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nickname, setNickname] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (mode === "signup") {
        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { nickname: nickname || "Anonimo" } },
        });
        if (signUpError) throw signUpError;
        onAuthenticated();
      } else {
        const { error: loginError } = await supabase.auth.signInWithPassword({ email, password });
        if (loginError) throw loginError;
        onAuthenticated();
      }
    } catch (err) {
      setError(err.message || "Qualcosa è andato storto");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative z-10 h-[calc(100%-56px)] flex flex-col items-center justify-center px-8 text-center fade-up">
      <BreathingMoon size={64} />
      <h1 className="font-display text-xl text-night-text mt-6">{mode === "login" ? "Bentornato" : "Crea il tuo posto qui"}</h1>

      <form onSubmit={handleSubmit} className="w-full mt-6 flex flex-col gap-3 text-left">
        {mode === "signup" && (
          <input
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="Come vuoi farti chiamare"
            className="bg-night-panel border border-night-border rounded-xl px-4 py-3 text-sm text-night-text placeholder-night-dim focus:outline-none focus:border-amber"
          />
        )}
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          type="email"
          placeholder="Email"
          className="bg-night-panel border border-night-border rounded-xl px-4 py-3 text-sm text-night-text placeholder-night-dim focus:outline-none focus:border-amber"
        />
        <input
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          type="password"
          placeholder="Password"
          className="bg-night-panel border border-night-border rounded-xl px-4 py-3 text-sm text-night-text placeholder-night-dim focus:outline-none focus:border-amber"
        />

        {error && <p className="text-[12px] text-rose">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="mt-2 py-3 rounded-full text-sm font-medium disabled:opacity-50"
          style={{ background: "linear-gradient(145deg, #F2E4C9, #E9B872)", color: "#151B2E" }}
        >
          {loading ? "Un momento…" : mode === "login" ? "Entra" : "Crea account"}
        </button>
      </form>

      <button
        onClick={() => setMode(mode === "login" ? "signup" : "login")}
        className="text-[12px] text-night-dim mt-5 underline underline-offset-4 decoration-dotted"
      >
        {mode === "login" ? "Non hai un account? Registrati" : "Hai già un account? Entra"}
      </button>
    </div>
  );
}
