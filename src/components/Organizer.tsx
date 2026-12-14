import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { useGameSession } from "../hooks/useGameSession";
import { useServerClock } from "../hooks/useServerClock";
import { getOrderedQuestions, getQuestionAtPosition, questions } from "../questions";
import { groupNames } from "../groupNames";
import ReactionDock from "./ReactionDock";
import { getTransitionMessage } from "../transitionMessages";
import type {
  Answer,
  GroupAssignment,
  Participant,
} from "../types";
import { Card, Page, QuestionTimer, Spinner, Status } from "./Shared";

function publicJoinUrl(sessionId: string) {
  const url = new URL(import.meta.env.BASE_URL, window.location.origin);
  url.search = new URLSearchParams({ session: sessionId }).toString();
  return url.toString();
}

export default function Organizer() {
  const [user, setUser] = useState<User | null>(null);
  const [isOrganizer, setIsOrganizer] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [groups, setGroups] = useState<GroupAssignment[]>([]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { session, loading: sessionLoading, reload } = useGameSession(sessionId);
  const { now, synced } = useServerClock();

  const refreshSession = useCallback(async () => {
    const { data: sessionRow, error: queryError } = await supabase
      .from("game_sessions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (queryError) throw queryError;
    setSessionId(sessionRow?.id ?? null);
  }, []);

  useEffect(() => {
    const subscription = supabase.auth.onAuthStateChange(
      async (_event, authSession) => {
        const nextUser = authSession?.user ?? null;
        setUser(nextUser);
        if (!nextUser) {
          setIsOrganizer(false);
          setSessionId(null);
          return;
        }
        const { data, error: organizerError } = await supabase.rpc("is_organizer");
        if (organizerError || !data) {
          setIsOrganizer(false);
          setError(
            organizerError?.message ??
              "Ce compte n’est pas autorisé à administrer le jeu.",
          );
          return;
        }
        setIsOrganizer(true);
        try {
          await refreshSession();
        } catch (queryError) {
          setError(
            queryError instanceof Error ? queryError.message : "Chargement impossible.",
          );
        }
      },
    );
    return () => subscription.data.subscription.unsubscribe();
  }, [refreshSession]);

  const refreshParticipants = useCallback(async () => {
    if (!sessionId) {
      setParticipants([]);
      return;
    }
    const { data, error: queryError } = await supabase
      .from("participants")
      .select("*")
      .eq("session_id", sessionId)
      .order("joined_at");
    if (queryError) {
      setError(queryError.message);
      return;
    }
    setParticipants(data ?? []);
  }, [sessionId]);

  const refreshAnswers = useCallback(async () => {
    if (!sessionId) {
      setAnswers([]);
      return;
    }
    const { data, error: queryError } = await supabase
      .from("answers")
      .select("*")
      .eq("session_id", sessionId)
      .order("question_index");
    if (queryError) {
      setError(queryError.message);
      return;
    }
    setAnswers(data ?? []);
  }, [sessionId]);

  const refreshGroups = useCallback(async () => {
    if (!sessionId) {
      setGroups([]);
      return;
    }
    const [{ data: assignments, error: assignmentError }, { data: people }] =
      await Promise.all([
        supabase
          .from("group_assignments")
          .select("*")
          .eq("session_id", sessionId)
          .order("group_number"),
        supabase.from("participants").select("id, nickname").eq("session_id", sessionId),
      ]);
    if (assignmentError) {
      setError(assignmentError.message);
      return;
    }
    const nicknames = new Map(people?.map((person) => [person.id, person.nickname]));
    setGroups(
      (assignments ?? []).map((assignment) => ({
        participant_id: assignment.participant_id,
        group_number: assignment.group_number,
        nickname: nicknames.get(assignment.participant_id) ?? "Participant",
      })),
    );
  }, [sessionId]);

  useEffect(() => {
    void refreshParticipants();
    void refreshAnswers();
    void refreshGroups();
    if (!sessionId) return;

    const channel = supabase
      .channel(`organizer-${sessionId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "participants",
          filter: `session_id=eq.${sessionId}`,
        },
        () => void refreshParticipants(),
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "answers",
          filter: `session_id=eq.${sessionId}`,
        },
        () => void refreshAnswers(),
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "group_assignments",
          filter: `session_id=eq.${sessionId}`,
        },
        () => void refreshGroups(),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [refreshAnswers, refreshGroups, refreshParticipants, sessionId]);

  useEffect(() => {
    if (!sessionId || session?.state !== "running") return;
    const timer = window.setInterval(() => {
      void supabase
        .rpc("advance_game_session", { p_session_id: sessionId })
        .then(({ error }) => {
          if (error) setError("La progression est en cours de reconnexion. Rechargement automatique dans quelques secondes.");
        });
    }, 750);
    return () => window.clearInterval(timer);
  }, [session?.state, sessionId]);

  const currentAnswers = useMemo(
    () =>
      answers.filter(
        (answer) =>
          answer.question_index === session?.question_index &&
          answer.status === "answered",
      ).length,
    [answers, session?.question_index],
  );

  async function signIn() {
    setBusy(true);
    setError(null);
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    setBusy(false);
    if (signInError) setError("Identifiants refusés. Vérifiez l’adresse et le mot de passe.");
  }

  async function runAction(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Action impossible.");
    } finally {
      setBusy(false);
    }
  }

  async function createSession() {
    await runAction(async () => {
      const { data, error: createError } = await supabase.rpc(
        "create_game_session",
        { p_question_count: questions.length },
      );
      if (createError) throw createError;
      if (!data) throw new Error("La création n’a pas renvoyé de session.");
      setSessionId(data);
    });
  }

  async function startSession() {
    if (!sessionId) return;
    await runAction(async () => {
      const { error: startError } = await supabase.rpc("start_game_session", {
        p_session_id: sessionId,
      });
      if (startError) throw startError;
      await reload();
    });
  }

  async function createGroupAssignments() {
    if (!sessionId) return;
    await runAction(async () => {
      const { error: groupError } = await supabase.rpc("create_groups", {
        p_session_id: sessionId,
      });
      if (groupError) throw groupError;
      await refreshGroups();
    });
  }

  async function finishSession() {
    if (!sessionId || !window.confirm("Terminer la session ? Les participants verront son écran de fin.")) return;
    await runAction(async () => {
      const { error: finishError } = await supabase.rpc("finish_game_session", {
        p_session_id: sessionId,
      });
      if (finishError) throw finishError;
      await reload();
    });
  }

  async function endSessionEarly() {
    if (
      !sessionId ||
      !window.confirm(
        "Terminer le quiz maintenant ? La question courante et toutes les suivantes seront comptées comme sans réponse, puis les résultats seront affichés.",
      )
    ) {
      return;
    }
    await runAction(async () => {
      const { error: endError } = await supabase.rpc("end_game_session_early", {
        p_session_id: sessionId,
      });
      if (endError) throw endError;
      await reload();
      await Promise.all([refreshParticipants(), refreshAnswers(), refreshGroups()]);
    });
  }

  async function resetSession() {
    if (
      !sessionId ||
      !window.confirm("Réinitialiser définitivement cette session, ses réponses et ses groupes ?")
    ) {
      return;
    }
    await runAction(async () => {
      const { error: resetError } = await supabase.rpc("reset_game_session", {
        p_session_id: sessionId,
      });
      if (resetError) throw resetError;
      setSessionId(null);
      setParticipants([]);
      setAnswers([]);
      setGroups([]);
    });
  }

  if (!user || !isOrganizer) {
    return (
      <Page>
        <header className="brand">
          <span className="brand__dot" aria-hidden="true" />
          Rapide et Curieux
        </header>
        <Card>
          <p className="eyebrow">Espace sécurisé</p>
          <h1>Connexion organisateur</h1>
          <p>Utilisez le compte Supabase autorisé dans la table des organisateurs.</p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void signIn();
            }}
          >
            <label htmlFor="email">Adresse e-mail</label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
            <label htmlFor="password">Mot de passe</label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            <button className="button button--primary" disabled={busy}>
              {busy ? "Connexion…" : "Se connecter"}
            </button>
          </form>
          {error && <Status tone="error">{error}</Status>}
        </Card>
      </Page>
    );
  }

  if (sessionLoading) {
    return <Page wide><Card><Spinner label="Chargement de la session…" /></Card></Page>;
  }

  if (!sessionId || !session) {
    return (
      <Page wide>
        <Card className="hero-card">
          <p className="eyebrow">Espace organisateur</p>
          <h1>Une nouvelle énergie commence ici</h1>
          <p>Le jeu contient {questions.length} questions de 5 secondes. Une seule session active est autorisée.</p>
          <button className="button button--primary button--large" disabled={busy} onClick={() => void createSession()}>
            {busy ? "Création…" : "Créer une session"}
          </button>
          {error && <Status tone="error">{error}</Status>}
        </Card>
      </Page>
    );
  }

  const joinUrl = publicJoinUrl(session.id);
  const orderedQuestions = getOrderedQuestions(session.question_order);
  const currentQuestion = getQuestionAtPosition(
    session.question_index,
    session.question_order,
  );
  const missingAnswers = participants.length * questions.length - answers.filter((item) => item.status === "answered").length;

  return (
    <Page wide>
      <header className="organizer-header">
        <div className="brand">
          <span className="brand__dot" aria-hidden="true" />
          Rapide et Curieux
        </div>
        <div className="header-actions">
          <span className={synced ? "connection connection--ok" : "connection"}>
            {synced ? "Horloge synchronisée" : "Synchronisation…"}
          </span>
          <button className="button button--ghost" onClick={() => void supabase.auth.signOut()}>
            Déconnexion
          </button>
        </div>
      </header>

      {error && <Status tone="error">{error}</Status>}

      {session.state === "waiting" && (
        <div className="organizer-grid">
          <Card className="qr-card">
            <p className="eyebrow">Scannez pour rejoindre</p>
            <div className="session-code" aria-label={`Code de session ${session.session_code}`}>
              <span>Ou saisissez ce code</span>
              <strong>{session.session_code}</strong>
            </div>
            <div className="qr-wrap">
              <QRCodeSVG
                value={joinUrl}
                size={320}
                level="M"
                includeMargin
                aria-label="QR code du lien de participation"
              />
            </div>
            <a className="join-link" href={joinUrl} target="_blank" rel="noreferrer">
              {joinUrl}
            </a>
            <button
              className="button button--secondary"
              onClick={() => void navigator.clipboard.writeText(joinUrl)}
            >
              Copier le lien
            </button>
          </Card>
          <Card>
            <div className="section-title">
              <div>
                <p className="eyebrow">Salle d’attente</p>
                <h1>{participants.length} participant{participants.length > 1 ? "s" : ""}</h1>
              </div>
              <span className="live-pill">En direct</span>
            </div>
            {participants.length ? (
              <ul className="people-grid">
                {participants.map((participant) => (
                  <li key={participant.id}>
                    <span>{participant.nickname.slice(0, 1).toUpperCase()}</span>
                    {participant.nickname}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty-state">Les pseudos apparaîtront ici dès qu’un téléphone aura rejoint.</p>
            )}
            <button
              className="button button--primary button--large"
              disabled={busy || participants.length === 0}
              onClick={() => void startSession()}
            >
              {busy ? "Lancement…" : "Démarrer pour tout le monde"}
            </button>
          </Card>
        </div>
      )}

      {session.state === "running" && (
        <div className="game-layout">
          <Card className="host-question">
            <p className="eyebrow">Question {session.question_index + 1} sur {questions.length}</p>
            {session.question_started_at &&
            new Date(session.question_started_at).getTime() > now ? (
              <div className="launch-countdown">
                <p>
                  {session.question_index === 0
                    ? "La partie démarre dans"
                    : "Prochaine question dans"}
                </p>
                <strong>
                  {Math.max(1, Math.ceil((new Date(session.question_started_at).getTime() - now) / 1000))}
                </strong>
                {session.question_index > 0 && (
                  <p className="transition-message">
                    {getTransitionMessage(session.id, session.question_index)}
                  </p>
                )}
              </div>
            ) : (
              <>
                <QuestionTimer
                  remainingMs={
                    session.question_ends_at
                      ? new Date(session.question_ends_at).getTime() - now
                      : 0
                  }
                  label="Temps restant"
                />
                <h1>{currentQuestion?.text}</h1>
                <div className="host-choices">
                  {currentQuestion?.choices.map((choice, index) => (
                    <div key={choice}><b>{index === 0 ? "A" : "B"}</b>{choice}</div>
                  ))}
                </div>
              </>
            )}
          </Card>
          <Card className="response-count">
            <p className="eyebrow">Réponses reçues</p>
            <strong>{currentAnswers}</strong>
            <span>/ {participants.length}</span>
            <div className="mini-progress" aria-label={`${currentAnswers} réponses sur ${participants.length}`}>
              <span style={{ width: `${participants.length ? (currentAnswers / participants.length) * 100 : 0}%` }} />
            </div>
            <p>Aucun choix individuel n’est affiché avant la fin.</p>
            <button
              className="button button--danger button--large"
              disabled={busy}
              onClick={() => void endSessionEarly()}
            >
              Terminer la session en cours
            </button>
          </Card>
        </div>
      )}

      {(session.state === "results" || session.state === "finished") && (
        <div className="results-layout">
          <Card>
            <p className="eyebrow">Résultats agrégés</p>
            <h1>Le quiz est terminé</h1>
            <div className="result-metrics">
              <div><strong>{participants.length}</strong><span>participants</span></div>
              <div><strong>{Math.max(0, missingAnswers)}</strong><span>sans réponse</span></div>
              <div><strong>{questions.length}</strong><span>questions</span></div>
            </div>
            <div className="result-list">
              {orderedQuestions.map((question, questionIndex) => {
                const questionAnswers = answers.filter(
                  (answer) => answer.question_index === questionIndex,
                );
                const first = questionAnswers.filter((answer) => answer.choice === 0).length;
                const second = questionAnswers.filter((answer) => answer.choice === 1).length;
                const missing = questionAnswers.filter((answer) => answer.status === "missing").length;
                return (
                  <article key={question.id}>
                    <h2>{questionIndex + 1}. {question.text}</h2>
                    <div className="aggregate-bar" aria-label="Répartition A, B et sans réponse">
                      <span className="aggregate-bar__a" style={{ flex: Math.max(first, 0.01) }}>A · {first}</span>
                      <span className="aggregate-bar__b" style={{ flex: Math.max(second, 0.01) }}>B · {second}</span>
                      <span className="aggregate-bar__missing" style={{ flex: Math.max(missing, 0.01) }}>– · {missing}</span>
                    </div>
                  </article>
                );
              })}
            </div>
          </Card>

          <Card>
            <p className="eyebrow">Répartition</p>
            <h1>5 groupes aux profils variés</h1>
            <p>
              Lucky Luke réunit les temps de réponse moyens les plus courts, puis les
              abstentionnistes ceux qui ont le plus de questions sans réponse. Parmi les
              autres, Mainstream regroupe ceux qui ont le plus souvent voté comme la majorité
              de la salle, Atypiques ceux qui ont le plus souvent voté comme la minorité, et
              les équilibristes tous les autres. Les tailles restent équilibrées. Ces noms
              sont ludiques, sans analyse scientifique.
            </p>
            {participants.length < 5 ? (
              <Status tone="warning">
                Il faut au moins 5 personnes pour créer exactement cinq groupes. Aucun groupe n’a été créé.
              </Status>
            ) : groups.length ? (
              <div className="groups-grid">
                {[1, 2, 3, 4, 5].map((groupNumber) => (
                  <section className="group" key={groupNumber}>
                    <h2>{groupNames[groupNumber - 1]}</h2>
                    <ul>
                      {groups
                        .filter((group) => group.group_number === groupNumber)
                        .map((group) => <li key={group.participant_id}>{group.nickname}</li>)}
                    </ul>
                  </section>
                ))}
              </div>
            ) : (
              <button
                className="button button--primary button--large"
                disabled={busy || session.state === "finished"}
                onClick={() => void createGroupAssignments()}
              >
                Créer les 5 groupes
              </button>
            )}
            <div className="danger-actions">
              {session.state !== "finished" && (
                <button className="button button--secondary" disabled={busy} onClick={() => void finishSession()}>
                  Terminer la session
                </button>
              )}
              <button className="button button--danger" disabled={busy} onClick={() => void resetSession()}>
                Réinitialiser
              </button>
            </div>
          </Card>
        </div>
      )}
      <ReactionDock sessionId={session.id} canSend={false} />
    </Page>
  );
}
