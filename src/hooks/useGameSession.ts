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
      void supabase.removeChannel(channel);
    };
  }, [reload, sessionId]);

  return { session, setSession, loading, error, reload };
}
