import { useEffect, useState } from "react";
import Organizer from "./components/Organizer";
import Participant from "./components/Participant";
import SessionEntry from "./components/SessionEntry";
import ReactionDock from "./components/ReactionDock";
import { Card, Page, Status } from "./components/Shared";
import { isSupabaseConfigured, supabase } from "./lib/supabase";

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const [sessionId, setSessionId] = useState(params.get("session") ?? "");
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (active) setAuthenticated(Boolean(data.session));
    });
    const subscription = supabase.auth.onAuthStateChange(
      (_event, authSession) => {
        if (active) setAuthenticated(Boolean(authSession));
      },
    );
    return () => {
      active = false;
      subscription.data.subscription.unsubscribe();
    };
  }, []);

  if (!isSupabaseConfigured) {
    return (
      <Page>
        <Card>
          <p className="eyebrow">Configuration requise</p>
          <h1>Supabase n’est pas encore configuré</h1>
          <Status tone="warning">
            Copiez <code>.env.example</code> vers <code>.env.local</code>, renseignez l’URL et la clé publique
            anonyme, puis relancez l’application.
          </Status>
          <a className="button button--secondary" href="?organisateur=1">
            Ouvrir l’espace organisateur
          </a>
        </Card>
      </Page>
    );
  }

  if (params.has("organisateur")) return <Organizer />;
  if (!sessionId) {
    return <SessionEntry onSessionFound={setSessionId} />;
  }
  return (
    <>
      <Participant sessionId={sessionId} authenticated={authenticated} />
      <ReactionDock sessionId={sessionId} canSend enabled={authenticated} />
    </>
  );
}
