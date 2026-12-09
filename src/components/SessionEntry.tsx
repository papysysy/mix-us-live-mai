import { useState } from "react";
import { supabase } from "../lib/supabase";
import { Card, Page, Status } from "./Shared";

export default function SessionEntry({
  onSessionFound,
}: {
  onSessionFound: (sessionId: string) => void;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function findSession() {
    setBusy(true);
    setError(null);
    const normalized = code.toUpperCase().replace(/[^A-F0-9]/g, "");
    const { data, error: lookupError } = await supabase.rpc(
      "find_game_session_by_code",
      { p_code: normalized },
    );
    setBusy(false);
    if (lookupError) {
      setError("Le code ne peut pas être vérifié pour le moment. Réessayez.");
      return;
    }
    if (!data) {
      setError("Code inconnu ou session déjà commencée. Vérifiez les six caractères.");
      return;
    }
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}?session=${encodeURIComponent(data)}`,
    );
    onSessionFound(data);
  }

  return (
    <Page>
      <header className="brand">
        <span className="brand__dot" aria-hidden="true" />
        Rapide et Curieux
      </header>
      <Card className="centered">
        <p className="eyebrow">Rejoindre une partie</p>
        <h1>Entrez le code de session</h1>
        <p>Demandez les six caractères affichés sur l’écran de l’organisateur.</p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void findSession();
          }}
        >
          <label htmlFor="session-code">Code de session</label>
          <input
            id="session-code"
            className="session-code-input"
            value={code}
            onChange={(event) =>
              setCode(event.target.value.toUpperCase().replace(/[^A-F0-9]/g, "").slice(0, 6))
            }
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={6}
            minLength={6}
            pattern="[A-F0-9]{6}"
            placeholder="A1B2C3"
            aria-describedby={error ? "session-code-error" : undefined}
            autoFocus
            required
          />
          <button
            className="button button--primary button--large"
            disabled={busy || code.length !== 6}
          >
            {busy ? "Recherche…" : "Continuer"}
          </button>
        </form>
        {error && (
          <div id="session-code-error">
            <Status tone="error">{error}</Status>
          </div>
        )}
        <p className="entry-help">Vous pouvez aussi scanner directement le QR code de l’organisateur.</p>
      </Card>
    </Page>
  );
}
