export const transitionMessages = [
  "Vous avez le droit de ne pas répondre",
  "Le temps de réponse est pris en compte",
  "Si vous trouvez un bug, merci de regarder ailleurs…",
  "C’est bientôt fini",
  "Ça y est c’est mardi, c’est bientôt le week-end !",
  "Aujourd’hui on teste en prod ^^'",
] as const;

function hashText(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function getTransitionMessage(
  sessionId: string,
  nextQuestionIndex: number,
) {
  const hash = hashText(`${sessionId}:${nextQuestionIndex}`);
  return transitionMessages[hash % transitionMessages.length];
}
