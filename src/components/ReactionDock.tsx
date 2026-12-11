import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import type { Reaction } from "../types";

const reactions = ["👍", "👎", "💩", "‼️", "✅", "🤷", "🤣"] as const;
const labels = [
  "Pouce en l’air",
  "Pouce en bas",
  "Caca",
  "Double point d’exclamation",
  "Validé",
  "Je ne sais pas",
  "Mort de rire",
] as const;

type VisibleReaction = Reaction & { visibleAt: number; lane: number };

export default function ReactionDock({
  sessionId,
  canSend,
  enabled = true,
}: {
  sessionId: string;
  canSend: boolean;
  enabled?: boolean;
}) {
  const [visible, setVisible] = useState<VisibleReaction[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [available, setAvailable] = useState(false);
  const knownIds = useRef(new Set<number>());

  const reveal = useCallback((items: Reaction[]) => {
    const fresh = items.filter((item) => !knownIds.current.has(item.id));
    for (const item of items) knownIds.current.add(item.id);
    if (!fresh.length) return;

    setVisible((current) => [
      ...current,
      ...fresh.slice(-8).map((item) => ({
        ...item,
        visibleAt: Date.now(),
        lane: Math.floor(Math.random() * 5),
      })),
    ].slice(-18));
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const load = async () => {
      const { data, error: queryError } = await supabase
        .from("reactions")
        .select("id, session_id, emoji, created_at")
        .eq("session_id", sessionId)
        .gt("created_at", new Date(Date.now() - 8_000).toISOString())
        .order("created_at", { ascending: false })
        .limit(12);
      if (!active) return;
      if (queryError) {
        setAvailable(false);
        return;
      }
      setAvailable(true);
      setError(null);
      reveal([...(data ?? [])].reverse());
    };

    void load();
    const channel = supabase
      .channel(`reactions-${sessionId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "reactions",
          filter: `session_id=eq.${sessionId}`,
        },
        (payload) => reveal([payload.new as Reaction]),
      )
      .subscribe();
    const fallback = window.setInterval(() => void load(), 3_000);
    const cleanup = window.setInterval(
      () =>
        setVisible((items) =>
          items.filter((item) => Date.now() - item.visibleAt < 6_000),
        ),
      500,
    );

    return () => {
      active = false;
      window.clearInterval(fallback);
      window.clearInterval(cleanup);
      void supabase.removeChannel(channel);
    };
  }, [enabled, reveal, sessionId]);

  async function send(emoji: (typeof reactions)[number]) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const { error: sendError } = await supabase.rpc("send_reaction", {
      p_session_id: sessionId,
      p_emoji: emoji,
    });
    setBusy(false);
    if (sendError) {
      setError(
        sendError.message.includes("rate limit")
          ? "Attendez un instant avant la prochaine réaction."
          : "Réaction non envoyée. Réessayez dans un instant.",
      );
    }
  }

  return (
    <>
      <div className="reaction-stage" aria-live="polite" aria-label="Réactions en direct">
        {visible.map((item) => (
          <span
            key={item.id}
            className={`reaction-burst reaction-burst--${item.lane}`}
            aria-hidden="true"
          >
            {item.emoji}
          </span>
        ))}
      </div>
      {canSend && enabled && available && (
        <div className="reaction-dock">
          <span className="reaction-dock__label">Réagissez</span>
          <div className="reaction-buttons">
            {reactions.map((emoji, index) => (
              <button
                key={emoji}
                type="button"
                aria-label={`Envoyer ${labels[index]}`}
                title={labels[index]}
                disabled={busy}
                onClick={() => void send(emoji)}
              >
                {emoji}
              </button>
            ))}
          </div>
          {error && <span className="reaction-error" role="alert">{error}</span>}
        </div>
      )}
    </>
  );
}
