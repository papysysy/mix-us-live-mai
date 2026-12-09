export const groupNames = [
  "Lucky Luke",
  "Mainstream",
  "Atypiques",
  "Les abstentionnistes",
  "Les équilibristes",
] as const;

export const groupDescriptions = [
  "Les réponses les plus rapides en moyenne.",
  "Les réponses le plus souvent alignées avec la majorité.",
  "Les réponses le plus souvent alignées avec la minorité.",
  "Les participants qui ont le plus souvent laissé une question sans réponse.",
  "Le groupe qui complète et équilibre la répartition.",
] as const;

export function getGroupName(groupNumber: number) {
  return groupNames[groupNumber - 1] ?? `Groupe ${groupNumber}`;
}

export function getGroupDescription(groupNumber: number) {
  return groupDescriptions[groupNumber - 1] ?? "";
}
