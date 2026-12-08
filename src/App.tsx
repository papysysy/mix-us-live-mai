import Organizer from "./components/Organizer";
import Participant from "./components/Participant";
import { Card, Page, Status } from "./components/Shared";
import { isSupabaseConfigured } from "./lib/supabase";

export default function App() {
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

  const params = new URLSearchParams(window.location.search);
  if (params.has("organisateur")) return <Organizer />;
  return <Participant sessionId={params.get("session") ?? ""} />;
}
