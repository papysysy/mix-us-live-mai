import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";

export function useServerClock() {
  const offsetRef = useRef(0);
  const [now, setNow] = useState(() => Date.now());
  const [synced, setSynced] = useState(false);

  const sync = useCallback(async () => {
    const localBefore = Date.now();
    const { data, error } = await supabase.rpc("get_server_time");
    const localAfter = Date.now();
    if (error || !data) {
      setSynced(false);
      return;
    }

    const midpoint = (localBefore + localAfter) / 2;
    offsetRef.current = new Date(data).getTime() - midpoint;
    setSynced(true);
  }, []);

  useEffect(() => {
    void sync();
    const syncTimer = window.setInterval(() => void sync(), 15_000);
    const tickTimer = window.setInterval(
      () => setNow(Date.now() + offsetRef.current),
      100,
    );
    return () => {
      window.clearInterval(syncTimer);
      window.clearInterval(tickTimer);
    };
  }, [sync]);

  return { now, synced, sync };
}
