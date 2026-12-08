export type Question = {
  id: string;
  text: string;
  choices: readonly [string, string];
};

// Modifiez uniquement cette liste pour changer les questions du jeu.
export const questions: readonly Question[] = [
  {
    id: "energie",
    text: "Pour démarrer un projet, vous préférez…",
    choices: ["Imaginer toutes les possibilités", "Faire un premier essai tout de suite"],
  },
  {
    id: "decision",
    text: "Face à une décision rapide, vous vous fiez plutôt…",
    choices: ["À votre intuition", "Aux faits disponibles"],
  },
  {
    id: "cadre",
    text: "Quand vous travaillez en groupe, vous aimez…",
    choices: ["Un cadre clair", "Une grande liberté"],
  },
  {
    id: "imprevu",
    text: "Quand un imprévu survient, vous avez envie de…",
    choices: ["Repenser le plan ensemble", "Tester une solution concrète"],
  },
  {
    id: "rythme",
    text: "Vous êtes le plus à l’aise dans un rythme…",
    choices: ["Calme et régulier", "Intense et spontané"],
  },
  {
    id: "discussion",
    text: "Dans une discussion, vous êtes plutôt…",
    choices: ["Celui qui écoute et relie les idées", "Celui qui propose et relance"],
  },
  {
    id: "reussite",
    text: "Vous ressentez surtout la réussite quand…",
    choices: ["L’équipe a appris quelque chose", "Le résultat est atteint"],
  },
  {
    id: "pause",
    text: "Après une tâche difficile, vous avez besoin de…",
    choices: ["Prendre un moment seul", "En parler avec quelqu’un"],
  },
  {
    id: "nouveaute",
    text: "Une idée nouvelle vous donne plutôt envie de…",
    choices: ["Poser des questions", "Vous lancer et voir"],
  },
];

if (questions.length < 8 || questions.length > 10) {
  throw new Error("Le quiz doit contenir entre 8 et 10 questions.");
}
