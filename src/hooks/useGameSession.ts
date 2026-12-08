import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import type { GameSession } from "../types";

export function useGameSession(sessionId: string | null) {
  const [session, setSession] = useState<GameSession | null>(null);
  const [loading, setLoading] = useState(Boolean(sessionId));
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!sessionId) {
      setSession(null);
      setLoading(false);
      return;
    }

    const { data, error: queryError } = await supabase
      .from("game_sessions")
      .select("*")
      .eq("id", sessionId)
      .maybeSingle();
    setSession(data);
    setError(queryError?.message ?? null);
    setLoading(false);
  }, [sessionId]);

  useEffect(() => {
    void reload();
    if (!sessionId) return;

    const syncTimer = window.setInterval(() => void reload(), 2_000);
    const syncWhenVisible = () => {
      if (document.visibilityState === "visible") void reload();
    };
    window.addEventListener("online", reload);
    window.addEventListener("focus", syncWhenVisible);
    document.addEventListener("visibilitychange", syncWhenVisible);

    const channel = supabase
      .channel(`session-${sessionId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "game_sessions",
          filter: `id=eq.${sessionId}`,
        },
        (payload) => {
          if (payload.new && "id" in payload.new) {
            setSession(payload.new as GameSession);
          }
        },
      )
      .subscribe();

    return () => {
      window.clearInterval(syncTimer);
      window.removeEventListener("online", reload);
      window.removeEventListener("focus", syncWhenVisible);
      document.removeEventListener("visibilitychange", syncWhenVisible);
      void supabase.removeChannel(channel);
    };
  }, [reload, sessionId]);

  return { session, setSession, loading, error, reload };
}
