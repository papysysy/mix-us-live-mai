import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useGameSession } from "../hooks/useGameSession";
import { useServerClock } from "../hooks/useServerClock";
import { getQuestionAtPosition, questions } from "../questions";
import { getGroupDescription, getGroupName } from "../groupNames";
import { getTransitionMessage } from "../transitionMessages";
import type { Answer, Participant as ParticipantRecord } from "../types";
import { Card, Page, QuestionTimer, Spinner, Status } from "./Shared";

export default function Participant({
  sessionId,
  authenticated,
}: {
  sessionId: string;
  authenticated: boolean;
}) {
  const { session, loading: sessionLoading, error: sessionError } =
    useGameSession(sessionId, authenticated);
  const { now, synced } = useServerClock();
  const [participant, setParticipant] = useState<ParticipantRecord | null>(null);
  const [nickname, setNickname] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [groupNumber, setGroupNumber] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);

  const loadParticipant = useCallback(async () => {
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!authData.user) return;

    const { data, error } = await supabase
      .from("participants")
      .select("*")
      .eq("id", authData.user.id)
      .eq("session_id", sessionId)
      .maybeSingle();
    if (error) throw error;
    setParticipant(data);
  }, [sessionId]);

  useEffect(() => {
    let cancelled = false;
    async function authenticate() {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!data.session) {
          const { error: anonymousError } =
            await supabase.auth.signInAnonymously();
          if (anonymousError) throw anonymousError;
        }
        if (!cancelled) await loadParticipant();
      } catch (error) {
        if (!cancelled) {
          setConnectionError(
            error instanceof Error ? error.message : "Connexion au jeu impossible.",
          );
        }
      }
    }
    void authenticate();
    return () => {
      cancelled = true;
    };
  }, [loadParticipant]);

  useEffect(() => {
    if (!session || session.state !== "running") return;
    const timer = window.setInterval(() => {
      void supabase
        .rpc("advance_game_session", { p_session_id: sessionId })
        .then(({ error }) => {
          if (error) setConnectionError("La progression est en cours de reconnexion. Votre réponse reste conservée.");
        });
    }, 750);
    return () => window.clearInterval(timer);
  }, [session, sessionId]);

  useEffect(() => {
    async function loadOwnAnswer() {
      if (!participant || !session || session.state !== "running") {
        setAnswer(null);
        return;
      }
      const { data, error } = await supabase
        .from("answers")
        .select("*")
        .eq("session_id", sessionId)
        .eq("participant_id", participant.id)
        .eq("question_index", session.question_index)
        .maybeSingle();
      if (error) {
        setConnectionError(error.message);
      } else {
        setAnswer(data);
      }
    }
    void loadOwnAnswer();
  }, [participant, session, sessionId]);

  useEffect(() => {
    if (
      !participant ||
      !session ||
      (session.state !== "results" && session.state !== "finished")
    ) {
      setGroupNumber(null);
      return;
    }

    let active = true;
    const loadGroup = async () => {
      const { data, error } = await supabase
        .from("group_assignments")
        .select("group_number")
        .eq("session_id", sessionId)
        .eq("participant_id", participant.id)
        .maybeSingle();
      if (!active) return;
      if (error) {
        setConnectionError(error.message);
        return;
      }
      setGroupNumber(data?.group_number ?? null);
    };

    void loadGroup();
    const channel = supabase
      .channel(`my-group-${sessionId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "group_assignments",
          filter: `participant_id=eq.${participant.id}`,
        },
        () => void loadGroup(),
      )
      .subscribe();
    const fallback = window.setInterval(() => void loadGroup(), 2_000);

    return () => {
      active = false;
      window.clearInterval(fallback);
      void supabase.removeChannel(channel);
    };
  }, [participant, session, sessionId]);

  async function join() {
    setBusy(true);
    setConnectionError(null);
    const { data, error } = await supabase.rpc("join_game_session", {
      p_session_id: sessionId,
      p_nickname: nickname,
    });
    setBusy(false);
    if (error) {
      setConnectionError(error.message);
      return;
    }
    if (!data) {
      setConnectionError("L’inscription n’a pas pu être confirmée.");
      return;
    }
    await loadParticipant();
  }

  async function submit(choice: 0 | 1) {
    if (!session || answer) return;
    setBusy(true);
    setConnectionError(null);
    const { data, error } = await supabase.rpc("submit_answer", {
      p_session_id: sessionId,
      p_question_index: session.question_index,
      p_choice: choice,
    });
    setBusy(false);
    if (error) {
      setConnectionError(
        error.message.includes("deadline")
          ? "Le délai est terminé. Cette réponse n’a pas été prise en compte."
          : error.message,
      );
      return;
    }
    if (!data) return;
    const { data: saved } = await supabase
      .from("answers")
      .select("*")
      .eq("id", Number(data))
      .maybeSingle();
    setAnswer(saved);
  }

  if (!sessionId) {
    return (
      <Page>
        <Card>
          <h1>Il manque le lien de session</h1>
          <p>Scannez le QR code affiché par l’organisateur.</p>
        </Card>
      </Page>
    );
  }

  if (sessionLoading || !session) {
    return (
      <Page>
        <Card>
          {sessionError ? (
            <Status tone="error">{sessionError}</Status>
          ) : (
            <Spinner label="Recherche de la partie…" />
          )}
        </Card>
      </Page>
    );
  }

  if (!participant && session.state !== "waiting") {
    return (
      <Page>
        <Card>
          <h1>La partie a déjà commencé</h1>
          <p>Les nouvelles inscriptions sont fermées. Restez avec l’organisateur pour la prochaine session.</p>
        </Card>
      </Page>
    );
  }

  if (!participant) {
    return (
      <Page>
        <header className="brand">
          <span className="brand__dot" aria-hidden="true" />
          Rapide et Curieux
        </header>
        <Card>
          <p className="eyebrow">Vous êtes au bon endroit</p>
          <h1>Entrez dans la partie</h1>
          <p>Choisissez un pseudo reconnaissable. Il apparaîtra à l’écran principal.</p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void join();
            }}
          >
            <label htmlFor="nickname">Votre pseudo</label>
            <input
              id="nickname"
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
              minLength={2}
              maxLength={30}
              autoComplete="nickname"
              required
              autoFocus
              placeholder="Ex. Alex"
            />
            <button className="button button--primary" disabled={busy || nickname.trim().length < 2}>
              {busy ? "Inscription…" : "Rejoindre"}
            </button>
          </form>
          {connectionError && <Status tone="error">{connectionError}</Status>}
        </Card>
      </Page>
    );
  }

  if (session.state === "waiting") {
    return (
      <Page>
        <Card className="centered">
          <div className="avatar" aria-hidden="true">{participant.nickname.slice(0, 1).toUpperCase()}</div>
          <p className="eyebrow">Vous êtes inscrit</p>
          <h1>Bienvenue, {participant.nickname} !</h1>
          <p>L’écran principal lancera bientôt les questions pour tout le monde.</p>
          <Spinner label="En attente de l’organisateur…" />
          {!synced && <Status tone="warning">Synchronisation de l’heure en cours. Les questions attendront l’horloge serveur.</Status>}
        </Card>
      </Page>
    );
  }

  if (session.state === "finished") {
    return (
      <Page>
        <Card className="centered">
          <p className="eyebrow">Session terminée</p>
          {groupNumber ? (
            <>
              <div className="result-group-number" aria-hidden="true">{groupNumber}</div>
              <h1>Vous êtes dans « {getGroupName(groupNumber)} »</h1>
              <p>{getGroupDescription(groupNumber)}</p>
              <Status tone="success">Merci d’avoir joué ! Rejoignez ce groupe avec les autres participants.</Status>
            </>
          ) : (
            <>
              <h1>Merci d’avoir joué !</h1>
              <p>Votre groupe n’a pas été créé ou n’est pas encore disponible.</p>
            </>
          )}
        </Card>
      </Page>
    );
  }

  if (session.state === "results") {
    return (
      <Page>
        <Card className="centered">
          <p className="eyebrow">Quiz terminé</p>
          {groupNumber ? (
            <>
              <div className="result-group-number" aria-hidden="true">{groupNumber}</div>
              <h1>Votre groupe : {getGroupName(groupNumber)}</h1>
              <p>{getGroupDescription(groupNumber)}</p>
              <Status tone="success">C’est votre groupe. L’écran de l’organisateur affiche tous les participants.</Status>
            </>
          ) : (
            <>
              <h1>Vos réponses sont enregistrées</h1>
              <p>L’organisateur constitue maintenant les cinq groupes.</p>
              <Spinner label="En attente de votre attribution…" />
            </>
          )}
          <Status>Les réponses individuelles restent privées.</Status>
          {connectionError && <Status tone="error">{connectionError}</Status>}
        </Card>
      </Page>
    );
  }

  const question = getQuestionAtPosition(
    session.question_index,
    session.question_order,
  );
  const startMs = session.question_started_at
    ? new Date(session.question_started_at).getTime()
    : 0;
  const endMs = session.question_ends_at
    ? new Date(session.question_ends_at).getTime()
    : 0;
  const isCountingDown = now < startMs;
  const isOpen = now >= startMs && now < endMs;

  if (!question) {
    return (
      <Page><Card><Status tone="error">Question introuvable dans la version de l’application.</Status></Card></Page>
    );
  }

  return (
    <Page>
      <header className="participant-progress">
        <span>Question {session.question_index + 1} sur {questions.length}</span>
        <span className={synced ? "connection connection--ok" : "connection"}>
          {synced ? "Synchronisé" : "Synchronisation…"}
        </span>
      </header>
      <Card className="question-card">
        {isCountingDown ? (
          <div className="launch-countdown" aria-live="polite">
            <p className="eyebrow">
              {session.question_index === 0 ? "Préparez-vous" : "Prochaine question"}
            </p>
            <strong>{Math.max(1, Math.ceil((startMs - now) / 1000))}</strong>
            <p>
              {session.question_index === 0
                ? "La première question arrive pour tout le monde."
                : getTransitionMessage(session.id, session.question_index)}
            </p>
          </div>
        ) : (
          <>
            <QuestionTimer remainingMs={endMs - now} label="Temps restant" />
            <h1 className="question-title">{question.text}</h1>
            <div className="answers">
              {question.choices.map((choice, index) => (
                <button
                  key={choice}
                  className={`answer answer--${index === 0 ? "a" : "b"}`}
                  disabled={busy || !isOpen || Boolean(answer)}
                  onClick={() => void submit(index as 0 | 1)}
                >
                  <span className="answer__letter">{index === 0 ? "A" : "B"}</span>
                  <span>{choice}</span>
                </button>
              ))}
            </div>
            {answer && (
              <Status tone="success">
                Réponse enregistrée — en attente de la prochaine question.
              </Status>
            )}
            {!answer && !isOpen && (
              <Status tone="warning">Le temps est écoulé. Cette question est enregistrée sans réponse.</Status>
            )}
          </>
        )}
        {connectionError && <Status tone="error">{connectionError}</Status>}
      </Card>
    </Page>
  );
}
