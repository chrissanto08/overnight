import React, { useState, useEffect, useRef } from "react";
import { Moon, Users, User, Sparkles, ArrowRight, ArrowLeft, Send, X } from "lucide-react";
import Starfield from "./components/Starfield";
import BreathingMoon from "./components/BreathingMoon";
import HelpBanner from "./components/HelpBanner";
import AuthScreen from "./components/AuthScreen";
import { supabase } from "./lib/supabase";
import { CATEGORIES, categorizeLocally } from "./data/categories";
import { containsCrisisSignal } from "./data/crisisSignals";
import { categorizeThoughts, chatWithAI } from "./lib/api";
import { loadGroupMessages, sendGroupMessage, subscribeToGroup, reportMessage } from "./lib/groupChat";
import {
  findOrQueue,
  subscribeToMyMatch,
  leaveQueue,
  loadDirectMessages,
  sendDirectMessage,
  subscribeToConversation,
  markAsFriendship,
  loadMyFriendships,
} from "./lib/matching";
import { blockUser, unblockUser, loadBlockedIds, loadBlockedUsers } from "./lib/blocking";
import { getPushStatus, enablePush, disablePush } from "./lib/push";

function isNightWindow(hour) {
  return hour >= 21 || hour < 6;
}

function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function mapDbMessage(row, myId) {
  return {
    id: row.id,
    from: row.sender_id === myId ? "me" : "them",
    text: row.content,
    nickname: row.profiles?.nickname,
    senderId: row.sender_id,
  };
}

export default function App() {
  const [session, setSession] = useState(undefined);
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => setSession(newSession));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session?.user) {
      supabase
        .from("profiles")
        .select("id, nickname")
        .eq("id", session.user.id)
        .single()
        .then(({ data }) => setProfile(data));
    } else {
      setProfile(null);
    }
  }, [session]);

  const now = useClock();
  const hour = now.getHours();
  const nightOpen = isNightWindow(hour);

  const [demoOverride, setDemoOverride] = useState(false);
  const appIsOpen = nightOpen || demoOverride;

  const [view, setView] = useState("gate");
  const [thoughts, setThoughts] = useState("");
  const [category, setCategory] = useState(null);
  const [choice, setChoice] = useState(null); // gruppo | persona | ia | ia_fallback | friend
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const sendingRef = useRef(false);
  const [aiCrisisFlag, setAiCrisisFlag] = useState(false);
  const [conversation, setConversation] = useState(null);
  const [friendships, setFriendships] = useState([]);
  const [unread, setUnread] = useState({});
  const [toast, setToast] = useState(null);
  const [blockedIds, setBlockedIds] = useState(new Set());
  const [pushStatus, setPushStatus] = useState("unknown"); // unknown | unsupported | denied | enabled | disabled
  const [blockedList, setBlockedList] = useState([]);

  const unsubscribeRef = useRef(null);
  const matchListenerRef = useRef(null);
  const viewRef = useRef("gate");
  const conversationRef = useRef(null);
  const friendshipsRef = useRef([]);
  const blockedIdsRef = useRef(new Set());

  useEffect(() => {
    viewRef.current = view;
    conversationRef.current = conversation;
    friendshipsRef.current = friendships;
  }, [view, conversation, friendships]);

  useEffect(() => {
    blockedIdsRef.current = blockedIds;
  }, [blockedIds]);

  const typedCrisisSignal = containsCrisisSignal(thoughts);
  const crisisDetected = typedCrisisSignal || aiCrisisFlag;
  const nextOpenLabel = "21:00";
  const totalUnread = friendships.reduce((sum, f) => sum + (unread[f.id] || 0), 0);

  async function refreshFriendships() {
    if (!profile) return;
    try {
      const list = await loadMyFriendships(profile.id);
      setFriendships(list);
    } catch (err) {
      console.error("Errore caricando le amicizie:", err);
    }
  }

  useEffect(() => {
    if (profile) refreshFriendships();
  }, [profile]);

  // Carica chi ho bloccato, così posso filtrare subito i loro messaggi.
  useEffect(() => {
    if (!profile) return;
    loadBlockedIds(profile.id)
      .then(setBlockedIds)
      .catch((err) => console.error("Errore caricando i blocchi:", err));
  }, [profile]);

  // Stato delle notifiche push su questo dispositivo.
  useEffect(() => {
    if (!profile) {
      setPushStatus("unknown");
      return;
    }
    getPushStatus()
      .then(setPushStatus)
      .catch(() => setPushStatus("unsupported"));
  }, [profile]);

  // Notifiche dentro l'app: nuovi messaggi dagli amici quando la loro chat non è aperta.
  // Il testo della notifica non mostra mai il contenuto del messaggio.
  useEffect(() => {
    if (!profile) return;
    const channel = supabase
      .channel(`inbox:${profile.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "direct_messages" }, (payload) => {
        const row = payload.new;
        if (row.sender_id === profile.id) return;
        const isFriend = friendshipsRef.current.some((f) => f.id === row.conversation_id);
        if (!isFriend) return;
        const viewing = viewRef.current === "chat" && conversationRef.current?.id === row.conversation_id;
        if (viewing) return;
        setUnread((u) => ({ ...u, [row.conversation_id]: (u[row.conversation_id] || 0) + 1 }));
        setToast("Hai un nuovo messaggio");
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversations" }, (payload) => {
        if (payload.new.user_a === profile.id || payload.new.user_b === profile.id) refreshFriendships();
      })
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [profile]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    return () => {
      unsubscribeRef.current?.();
      matchListenerRef.current?.();
    };
  }, []);

  function cleanupSubscriptions() {
    unsubscribeRef.current?.();
    unsubscribeRef.current = null;
    matchListenerRef.current?.();
    matchListenerRef.current = null;
  }

  async function handleTogglePush() {
    if (!profile) return;
    if (pushStatus === "denied") {
      window.alert("Hai bloccato le notifiche per questo sito. Per riattivarle usa l'icona del lucchetto accanto all'indirizzo del browser.");
      return;
    }
    try {
      if (pushStatus === "enabled") {
        await disablePush();
      } else {
        await enablePush(profile.id);
      }
    } catch (err) {
      console.error("Errore con le notifiche push:", err);
      window.alert("Notifiche: " + (err?.message || JSON.stringify(err)));
    }
    try {
      setPushStatus(await getPushStatus());
    } catch (err) {
      setPushStatus("unsupported");
    }
  }

  // Prima di uscire disattiva le notifiche di questo dispositivo, così chi accede dopo
  // non riceve gli avvisi dell'account precedente.
  async function handleSignOut() {
    try {
      await disablePush();
    } catch (err) {
      console.error("Errore disattivando le notifiche all'uscita:", err);
    }
    await supabase.auth.signOut();
  }

  async function handleAnalyse() {
    if (!thoughts.trim()) return;
    setView("matching");
    try {
      const parsed = await categorizeThoughts(thoughts);
      const cat = CATEGORIES.find((c) => c.id === parsed.category) || CATEGORIES.find((c) => c.id === "notte");
      const crisisNow = !!parsed.crisis || typedCrisisSignal;
      setCategory(crisisNow ? CATEGORIES.find((c) => c.id === "crisi") : cat);
      setAiCrisisFlag(crisisNow);
    } catch (err) {
      console.error("Chiamata al server fallita:", err);
      setCategory(typedCrisisSignal ? CATEGORIES.find((c) => c.id === "crisi") : categorizeLocally(thoughts));
      setAiCrisisFlag(typedCrisisSignal);
    } finally {
      setView("result");
    }
  }

  async function startChat(kind) {
    cleanupSubscriptions();
    setConversation(null);
    setView("chat");

    if (kind === "gruppo") {
      setChoice("gruppo");
      const opener = { from: "system", text: `Sei entrato nel gruppo "${category.label}". È un gruppo sempre aperto. Nessuno vede il tuo nome vero.` };
      setMessages([opener]);
      try {
        const rows = await loadGroupMessages(category.id);
        const visibleRows = rows.filter((r) => !blockedIdsRef.current.has(r.sender_id));
        setMessages([opener, ...visibleRows.map((r) => mapDbMessage(r, profile.id))]);
        unsubscribeRef.current = subscribeToGroup(category.id, (row) => {
          if (blockedIdsRef.current.has(row.sender_id)) return;
          setMessages((m) => [...m, mapDbMessage(row, profile.id)]);
        }, (hiddenId) => setMessages((list) => list.filter((x) => x.id !== hiddenId)));
      } catch (err) {
        console.error("Errore caricando il gruppo:", err);
      }
      return;
    }

    if (kind === "ia") {
      setChoice("ia");
      setMessages([{ from: "system", text: `Sono qui, e ti ascolto. Hai scritto di ${category?.label.toLowerCase() || "quello che ti pesa stasera"}. Vuoi raccontarmi di più, con calma?` }]);
      return;
    }

    if (kind === "persona") {
      setChoice("persona");
      setMessages([{ from: "system", text: "Sto cercando qualcuno compatibile, un momento…" }]);
      try {
        const conv = await findOrQueue(profile.id, category.id);
        if (conv) {
          setConversation(conv);
          const rows = await loadDirectMessages(conv.id);
          setMessages([
            { from: "system", text: "Sei stato messo in contatto con qualcuno, sveglio anche lui/lei stanotte per un motivo simile." },
            ...rows.map((r) => mapDbMessage(r, profile.id)),
          ]);
          unsubscribeRef.current = subscribeToConversation(conv.id, (row) => {
            setMessages((m) => [...m, mapDbMessage(row, profile.id)]);
          }, (hiddenId) => setMessages((list) => list.filter((x) => x.id !== hiddenId)));
        } else {
          setChoice("ia_fallback");
          setMessages([
            { from: "system", text: "In questo momento non c'è nessuno online compatibile per parlarne uno a uno. Nel frattempo sono qui io: se vuoi, iniziamo a parlarne e appena si libera qualcuno ti metto in contatto." },
          ]);
          matchListenerRef.current = subscribeToMyMatch(profile.id, async (newConv) => {
            matchListenerRef.current?.();
            matchListenerRef.current = null;
            setConversation(newConv);
            setChoice("persona");
            try {
              const rows = await loadDirectMessages(newConv.id);
              setMessages((m) => [
                ...m,
                { from: "system", text: "Si è appena liberata una persona compatibile: ora potete parlare direttamente." },
                ...rows.map((r) => mapDbMessage(r, profile.id)),
              ]);
              unsubscribeRef.current = subscribeToConversation(newConv.id, (row) => {
                setMessages((m2) => [...m2, mapDbMessage(row, profile.id)]);
              }, (hiddenId) => setMessages((list) => list.filter((x) => x.id !== hiddenId)));
            } catch (err) {
              console.error("Errore caricando la nuova conversazione:", err);
            }
          });
        }
      } catch (err) {
        console.error("Errore nel matching:", err);
        setMessages((m) => [...m, { from: "system", text: "C'è stato un problema nel trovare qualcuno. Riprova tra poco." }]);
      }
    }
  }

  async function becomeFriends() {
    if (!conversation) return;
    try {
      await markAsFriendship(conversation.id);
      setConversation((c) => ({ ...c, is_friendship: true }));
      setChoice("friend");
      setMessages((m) => [...m, { from: "system", text: "Ora è tra i tuoi amici: potrete continuare a scrivervi anche fuori da Overnight, in qualsiasi momento del giorno." }]);
      refreshFriendships();
    } catch (err) {
      console.error("Errore diventando amici:", err);
    }
  }

  async function openFriendChat(friendship) {
    cleanupSubscriptions();
    setConversation(friendship);
    setUnread((u) => ({ ...u, [friendship.id]: 0 }));
    setChoice("friend");
    setView("chat");
    try {
      const rows = await loadDirectMessages(friendship.id);
      setMessages(rows.map((r) => mapDbMessage(r, profile.id)));
      unsubscribeRef.current = subscribeToConversation(friendship.id, (row) => {
        setMessages((m) => [...m, mapDbMessage(row, profile.id)]);
      }, (hiddenId) => setMessages((list) => list.filter((x) => x.id !== hiddenId)));
    } catch (err) {
      console.error("Errore caricando la chat con l'amico:", err);
    }
  }

  function goBackFromChat() {
    if (choice === "ia_fallback" && profile) {
      leaveQueue(profile.id).catch((err) => console.error(err));
    }
    cleanupSubscriptions();
    setView(choice === "friend" ? "friendsList" : "result");
  }

  async function handleReport(m) {
    if (!m.id) return;
    if (!window.confirm("Vuoi segnalare e nascondere questo messaggio?")) return;
    try {
      await reportMessage(choice === "gruppo" ? "group" : "direct", m.id);
      setMessages((list) => list.filter((x) => x.id !== m.id));
    } catch (err) {
      console.error("Errore nella segnalazione:", err);
      window.alert("Errore nella segnalazione: " + (err?.message || JSON.stringify(err)));
    }
  }

  async function openBlockedList() {
    if (!profile) return;
    setView("blockedList");
    try {
      setBlockedList(await loadBlockedUsers(profile.id));
    } catch (err) {
      console.error("Errore caricando le persone bloccate:", err);
      window.alert("Errore caricando le persone bloccate: " + (err?.message || JSON.stringify(err)));
    }
  }

  async function handleUnblock(userId) {
    if (!profile) return;
    if (!window.confirm("Vuoi sbloccare questa persona? Rivedrai i suoi messaggi nei gruppi e potreste essere abbinati di nuovo.")) return;
    try {
      await unblockUser(profile.id, userId);
      setBlockedIds((prev) => {
        const next = new Set(prev);
        next.delete(userId);
        return next;
      });
      setBlockedList((list) => list.filter((b) => b.id !== userId));
    } catch (err) {
      console.error("Errore nello sblocco:", err);
      window.alert("Errore nello sblocco: " + (err?.message || JSON.stringify(err)));
    }
  }

  async function handleBlock(m) {
    if (!m.senderId || !profile) return;
    if (!window.confirm("Vuoi bloccare questa persona? Non vedrai più i suoi messaggi nei gruppi, e non potrete più essere abbinati in futuro.")) return;
    try {
      await blockUser(profile.id, m.senderId);
      setBlockedIds((prev) => new Set(prev).add(m.senderId));
      setMessages((list) => list.filter((x) => x.senderId !== m.senderId));
    } catch (err) {
      console.error("Errore nel blocco:", err);
      window.alert("Errore nel blocco: " + (err?.message || JSON.stringify(err)));
    }
  }

  async function sendMessage() {
    const MAX_MESSAGE_LENGTH = 2000;
    const showToast = (msg) => {
      setToast(msg);
      setTimeout(() => setToast(null), 4000);
    };

    if (sendingRef.current) return;
    const text = draft.trim();
    if (!text) return;
    if (!session || !profile) {
      showToast("Sessione scaduta, accedi di nuovo.");
      return;
    }
    if (text.length > MAX_MESSAGE_LENGTH) {
      showToast("Messaggio troppo lungo (max " + MAX_MESSAGE_LENGTH + " caratteri).");
      return;
    }

    if (choice === "ia" || choice === "ia_fallback") {
      setDraft("");
      const history = [...messages, { from: "me", text }];
      setMessages(history);

      const convo = [
        ...(thoughts.trim()
          ? [{ role: "user", content: "Prima di iniziare ho scritto questo: " + thoughts.trim().slice(0, 1500) }]
          : []),
        ...history
          .filter((m) => m.from === "me" || m.from === "them")
          .map((m) => ({ role: m.from === "me" ? "user" : "assistant", content: m.text })),
      ].slice(-16);
      while (convo.length && convo[0].role === "assistant") convo.shift();

      sendingRef.current = true;
      chatWithAI(convo)
        .then((reply) => setMessages((m) => [...m, { from: "them", text: reply }]))
        .catch((err) => {
          console.error("Errore nella chat con l'IA:", err);
          setMessages((m) => [
            ...m,
            {
              from: "them",
              text: "Scusa, in questo momento non riesco a risponderti. Ci sono ancora: riprova tra un attimo, oppure scegli un gruppo o una persona.",
            },
          ]);
        })
        .finally(() => {
          sendingRef.current = false;
        });
      return;
    }

    const canSendGroup = choice === "gruppo" && category;
    const canSendDirect = (choice === "persona" || choice === "friend") && conversation;
    if (!canSendGroup && !canSendDirect) return;

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      showToast("Sei offline: il messaggio non e' stato inviato.");
      return;
    }

    sendingRef.current = true;
    setDraft("");
    try {
      if (canSendGroup) {
        await sendGroupMessage(category.id, profile.id, text);
      } else {
        await sendDirectMessage(conversation.id, profile.id, text);
      }
    } catch (err) {
      console.error("Errore inviando il messaggio:", err);
      setDraft((d) => d || text);
      showToast("Invio non riuscito. Riprova tra poco.");
    } finally {
      sendingRef.current = false;
    }
  }

  return (
    <div className="w-full h-dvh min-h-screen bg-night-bg font-body">
      <div className="relative w-full h-full overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-night-bg via-[#121A2E] to-night-bg" />
        <Starfield />

        <div className="relative z-10 flex items-center justify-between px-5 pt-5">
          <span className="text-[11px] tracking-wide text-night-faint">
            {now.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}
          </span>
          <span
            className="text-[11px] tracking-wide px-2 py-1 rounded-full border"
            style={{ color: appIsOpen ? "#E9B872" : "#8890A8", borderColor: appIsOpen ? "rgba(233,184,114,0.4)" : "#2A3350" }}
          >
            {appIsOpen ? "● aperto ora" : `chiuso · apre alle ${nextOpenLabel}`}
          </span>
          {session && (
            <div className="flex items-center gap-3">
              {pushStatus !== "unknown" && pushStatus !== "unsupported" && (
                <button onClick={handleTogglePush} className="text-[11px] text-night-dim underline underline-offset-4 decoration-dotted">
                  {pushStatus === "enabled" ? "Notifiche: sì" : pushStatus === "denied" ? "Notifiche bloccate" : "Attiva notifiche"}
                </button>
              )}
              <button onClick={handleSignOut} className="text-[11px] text-night-dim underline underline-offset-4 decoration-dotted">
                Esci
              </button>
            </div>
          )}
        </div>

        {toast && (
          <button
            onClick={() => setToast(null)}
            className="absolute top-14 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-full text-[12px] border border-night-border bg-night-panel text-night-text fade-up"
          >
            {toast}
          </button>
        )}

        {session === undefined && (
          <div className="relative z-10 h-[calc(100%-56px)] flex items-center justify-center">
            <span className="text-sm text-night-faint">Un momento…</span>
          </div>
        )}

        {session === null && <AuthScreen onAuthenticated={() => {}} />}

        {session && view === "gate" && !appIsOpen && (
          <div className="relative z-10 h-[calc(100%-56px)] flex flex-col items-center justify-center px-8 text-center fade-up">
            <BreathingMoon size={72} />
            <h1 className="font-display text-2xl text-night-text mt-8 leading-snug">
              Overnight apre
              <br />
              quando il resto si spegne
            </h1>
            <p className="text-sm text-night-muted mt-3 leading-relaxed">
              Torna dopo le {nextOpenLabel}. È lì che i pensieri si fanno più forti — ed è lì che ci saremo anche noi.
            </p>
            <button onClick={() => setDemoOverride(true)} className="text-[11px] text-night-dim mt-10 underline underline-offset-4 decoration-dotted">
              entra comunque per vedere come funziona
            </button>
            {friendships.length > 0 && (
              <button onClick={() => setView("friendsList")} className="text-[12px] text-amber mt-4 flex items-center gap-1.5">
                <Users size={13} /> I tuoi amici ({friendships.length})
                {totalUnread > 0 && <span className="w-2 h-2 rounded-full" style={{ background: "#E9B872" }} />}
              </button>
            )}
            {blockedIds.size > 0 && (
              <button onClick={openBlockedList} className="text-[11px] text-night-dim mt-4 underline underline-offset-4 decoration-dotted">
                Persone bloccate ({blockedIds.size})
              </button>
            )}
          </div>
        )}

        {session && view === "gate" && appIsOpen && (
          <div className="relative z-10 h-[calc(100%-56px)] flex flex-col items-center justify-center px-8 text-center fade-up">
            <BreathingMoon size={80} />
            <h1 className="font-display text-2xl text-night-text mt-8">Overnight</h1>
            <p className="text-sm text-night-muted mt-3 leading-relaxed">
              Un posto per chi rimugina di notte.
              <br />
              Stanotte non sei l'unico sveglio.
            </p>
            <button
              onClick={() => setView("entry")}
              className="mt-9 flex items-center gap-2 px-6 py-3 rounded-full text-sm text-night-bg font-medium"
              style={{ background: "linear-gradient(145deg, #F2E4C9, #E9B872)" }}
            >
              Entra <ArrowRight size={16} />
            </button>
            {friendships.length > 0 && (
              <button onClick={() => setView("friendsList")} className="text-[12px] text-amber mt-5 flex items-center gap-1.5">
                <Users size={13} /> I tuoi amici ({friendships.length})
                {totalUnread > 0 && <span className="w-2 h-2 rounded-full" style={{ background: "#E9B872" }} />}
              </button>
            )}
            {blockedIds.size > 0 && (
              <button onClick={openBlockedList} className="text-[11px] text-night-dim mt-4 underline underline-offset-4 decoration-dotted">
                Persone bloccate ({blockedIds.size})
              </button>
            )}
          </div>
        )}

        {session && view === "friendsList" && (
          <div className="relative z-10 h-[calc(100%-56px)] flex flex-col px-6 pt-4 fade-up">
            <div className="flex items-center gap-2">
              <button onClick={() => setView("gate")} className="text-night-faint">
                <X size={18} />
              </button>
              <h2 className="font-display text-lg text-night-text">I tuoi amici</h2>
            </div>
            <p className="text-xs text-night-faint mt-1">Queste chat restano aperte anche di giorno.</p>
            <div className="mt-5 flex flex-col gap-3 overflow-y-auto">
              {friendships.map((f) => (
                <button
                  key={f.id}
                  onClick={() => openFriendChat(f)}
                  className="flex items-center gap-3 p-4 rounded-2xl bg-night-panel border border-night-border text-left hover:border-amber transition-colors"
                >
                  <User size={20} color="#8C7AE6" />
                  <span className="flex-1">
                    <span className="block text-sm text-night-text">{f.otherNickname}</span>
                  </span>
                  {unread[f.id] > 0 && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full text-night-bg" style={{ background: "#E9B872" }}>
                      {unread[f.id]}
                    </span>
                  )}
                </button>
              ))}
              {friendships.length === 0 && <p className="text-xs text-night-faint">Nessuna amicizia ancora.</p>}
            </div>
          </div>
        )}

        {session && view === "blockedList" && (
          <div className="relative z-10 h-[calc(100%-56px)] flex flex-col px-6 pt-4 fade-up">
            <div className="flex items-center gap-2">
              <button onClick={() => setView("gate")} className="text-night-faint">
                <X size={18} />
              </button>
              <h2 className="font-display text-lg text-night-text">Persone bloccate</h2>
            </div>
            <p className="text-xs text-night-faint mt-1">Non vedi i loro messaggi nei gruppi e non vieni abbinato a loro.</p>
            <div className="mt-5 flex flex-col gap-3 overflow-y-auto">
              {blockedList.map((b) => (
                <div key={b.id} className="flex items-center gap-3 p-4 rounded-2xl bg-night-panel border border-night-border">
                  <User size={20} color="#8890A8" />
                  <span className="flex-1 text-sm text-night-text">{b.nickname}</span>
                  <button onClick={() => handleUnblock(b.id)} className="text-[11px] px-2.5 py-1.5 rounded-full border border-night-border text-amber">
                    Sblocca
                  </button>
                </div>
              ))}
              {blockedList.length === 0 && <p className="text-xs text-night-faint">Nessuna persona bloccata.</p>}
            </div>
          </div>
        )}

        {session && view === "entry" && (
          <div className="relative z-10 h-[calc(100%-56px)] flex flex-col px-6 pt-4 fade-up">
            <button onClick={() => setView("gate")} className="text-night-faint mb-3 self-start">
              <ArrowLeft size={18} />
            </button>
            <h2 className="font-display text-xl text-night-text">Cosa hai in testa, stasera?</h2>
            <p className="text-xs text-night-faint mt-2">Scrivi liberamente. Nessuno lo legge finché non decidi con chi condividerlo.</p>
            <textarea
              value={thoughts}
              onChange={(e) => setThoughts(e.target.value)}
              maxLength={2000}
              placeholder="Continuo a pensare a…"
              className="mt-5 flex-1 bg-night-panel border border-night-border rounded-2xl p-4 text-sm text-night-text placeholder-night-dim resize-none focus:outline-none focus:border-amber"
            />
            {typedCrisisSignal && (
              <div className="mt-3">
                <HelpBanner compact />
              </div>
            )}
            <button
              onClick={handleAnalyse}
              disabled={!thoughts.trim()}
              className="mt-4 mb-6 flex items-center justify-center gap-2 py-3 rounded-full text-sm font-medium disabled:opacity-40"
              style={{ background: "linear-gradient(145deg, #F2E4C9, #E9B872)", color: "#151B2E" }}
            >
              <Sparkles size={16} /> Trova un match
            </button>
          </div>
        )}

        {session && view === "matching" && (
          <div className="relative z-10 h-[calc(100%-56px)] flex flex-col items-center justify-center px-8 text-center fade-up">
            <div className="relative w-16 h-16">
              <div className="absolute inset-0 rounded-full border-2 border-night-border" />
              <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-amber" style={{ animation: "spin 1s linear infinite" }} />
            </div>
            <p className="text-sm text-night-muted mt-6">Sto leggendo con calma quello che hai scritto…</p>
          </div>
        )}

        {session && view === "result" && category && (
          <div className="relative z-10 h-[calc(100%-56px)] flex flex-col px-6 pt-4 fade-up overflow-y-auto pb-6">
            <button onClick={() => setView("entry")} className="text-night-faint mb-3 self-start">
              <ArrowLeft size={18} />
            </button>
            {crisisDetected && (
              <div className="mb-4">
                <HelpBanner compact />
              </div>
            )}
            <span className="text-[11px] px-3 py-1 rounded-full self-start" style={{ background: `${category.color}22`, color: category.color }}>
              {category.label}
            </span>
            <h2 className="font-display text-lg text-night-text mt-3 leading-snug">Ho un'idea di chi potrebbe capirti, stanotte.</h2>

            <div className="mt-5 flex flex-col gap-3">
              {category.id !== "crisi" && (
                <button onClick={() => startChat("gruppo")} className="flex items-center gap-3 p-4 rounded-2xl bg-night-panel border border-night-border text-left hover:border-amber transition-colors">
                  <Users size={20} color={category.color} />
                  <span className="flex-1">
                    <span className="block text-sm text-night-text">Un gruppo di persone come te</span>
                    <span className="block text-[11px] text-night-faint mt-0.5">Gruppo sempre aperto</span>
                  </span>
                </button>
              )}

              <button onClick={() => startChat("persona")} className="flex items-center gap-3 p-4 rounded-2xl bg-night-panel border border-night-border text-left hover:border-amber transition-colors">
                <User size={20} color="#8C7AE6" />
                <span className="flex-1">
                  <span className="block text-sm text-night-text">Una persona, uno a uno</span>
                  <span className="block text-[11px] text-night-faint mt-0.5">Anonimo, solo voi due</span>
                </span>
              </button>

              <button onClick={() => startChat("ia")} className="flex items-center gap-3 p-4 rounded-2xl bg-night-panel border border-night-border text-left hover:border-amber transition-colors">
                <Sparkles size={20} color="#E9B872" />
                <span className="flex-1">
                  <span className="block text-sm text-night-text">Parlarne prima con l'IA</span>
                  <span className="block text-[11px] text-night-faint mt-0.5">Se stasera preferisci partire da qui</span>
                </span>
              </button>
            </div>
          </div>
        )}

        {session && view === "chat" && (
          <div className="relative z-10 h-[calc(100%-56px)] flex flex-col fade-up">
            <div className="flex items-center gap-2 px-5 pt-2 pb-3 border-b border-night-border">
              <button onClick={goBackFromChat} className="text-night-faint">
                <X size={18} />
              </button>
              <span className="text-sm text-night-text flex-1">
                {choice === "gruppo"
                  ? category?.label
                  : choice === "persona"
                  ? "Persona anonima"
                  : choice === "friend"
                  ? "Amico/a"
                  : choice === "ia_fallback"
                  ? "Overnight IA (in attesa di una persona)"
                  : "Overnight IA"}
              </span>
              {choice === "persona" && conversation && !conversation.is_friendship && (
                <button onClick={becomeFriends} className="text-[11px] px-2.5 py-1.5 rounded-full border border-night-border text-amber">
                  + Amici
                </button>
              )}
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-3">
              {crisisDetected && <HelpBanner compact />}
              {messages.map((m, i) => (
                <div
                  key={m.id ?? i}
                  className={`text-sm max-w-[85%] px-4 py-2.5 rounded-2xl ${
                    m.from === "me"
                      ? "self-end text-night-bg"
                      : m.from === "system"
                      ? "self-center text-night-faint text-[11px] bg-transparent text-center"
                      : "self-start bg-night-panel border border-night-border text-night-text"
                  }`}
                  style={m.from === "me" ? { background: "linear-gradient(145deg, #F2E4C9, #E9B872)" } : {}}
                >
                  {m.from === "them" && m.nickname && choice === "gruppo" && (
                    <span className="block text-[10px] text-night-faint mb-0.5">{m.nickname}</span>
                  )}
                  {m.text}
                  {m.from === "them" && m.id && (
                    <div className="flex gap-2 mt-1">
                      <button onClick={() => handleReport(m)} className="text-[10px] text-night-dim underline underline-offset-2">
                        Segnala
                      </button>
                      {m.senderId && (
                        <button onClick={() => handleBlock(m)} className="text-[10px] text-night-dim underline underline-offset-2">
                          Blocca
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2 px-4 py-4 border-t border-night-border">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={2000}
                onKeyDown={(e) => e.key === "Enter" && sendMessage()}
                placeholder="Scrivi qualcosa…"
                className="flex-1 bg-night-panel border border-night-border rounded-full px-4 py-2.5 text-sm text-night-text placeholder-night-dim focus:outline-none focus:border-amber"
              />
              <button onClick={sendMessage} className="w-9 h-9 rounded-full flex items-center justify-center shrink-0" style={{ background: "linear-gradient(145deg, #F2E4C9, #E9B872)" }}>
                <Send size={15} color="#151B2E" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
