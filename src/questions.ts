export type Question = {
  id: string;
  text: string;
  choices: readonly [string, string];
};

// Modifiez uniquement cette liste pour changer les questions du jeu.
export const questions: readonly Question[] = [{
  id: "apero",
  text: "On t'invite à l'apéro, tu ammènes…",
  choices: ["Des bières", "Du saucisson"],
},
{
  id: "team_chat_chien",
  text: "Plutôt chat ou chien ",
  choices: ["Chien", "Chat"],
},
{
  id: "z",
  text: "Tu travailles au…",
  choices: ["Z", "z"],
},
{
  id: "sushi_burger",
  text: "Tu préfères manger…",
  choices: ["Sushi", "Burger"],
},
{
  id: "passe_futur",
  text: "Tu préfères voyager dans le …",
  choices: ["Passé", "Futur"],
},
{
  id: "gif",
  text: "Tu dis plutôt…",
  choices: ["Gif", "Jif"],
},
{
  id: "rap",
  text: "Le rap c'est plutôt…",
  choices: ["Oui", "Non"],
},
{
  id: "foot_rugby",
  text: "Tu préfères regarder…",
  choices: ["Rugby", "Foot"],
},
{
  id: "vieux_jeune",
  text: "Tu es plutôt…",
  choices: ["Jeune", "Vieux"],
},
{
  id: "apple_android",
  text: "Tu es plutôt…",
  choices: ["Apple", "Android"],
},
{
  id: "rando_dodo",
  text: "Tu préfères…",
  choices: ["Rando", "Dodo"],
},
{
  id: "pizza_crevette",
  text: "Sur ta pizza tu mets plutot…",
  choices: ["Ananas", "Crevette"],
},
{
  id: "huitre",
  text: "Les huitres c'est plutot…",
  choices: ["Miam", "Beurk"],
},
{
  id: "servicenow",
  text: "Tu préfères…",
  choices: ["Jira", "ServiceNow"],
},
{
  id: "excel_vs",
  text: "En arrivant au bureau tu ouvres…",
  choices: ["VSCode", "Excel"],
},
{
  id: "manager",
  text: "Ton manager préféré est plutôt…",
  choices: ["R...", "R......"],
},
{
  id: "bowling",
  text: "Au bowling tu es plutôt…",
  choices: ["Strike", "Split"],
},
{
  id: "baguette",
  text: "La baguette plutôt…",
  choices: ["Cuite", "Bien cuite"],
},
{
  id: "boeuf_fromage",
  text: "Les brochettes boeuf-fromage, plutôt…",
  choices: ["Une douzaine", "12"],
},
{
  id: "MR_PR",
  text: "Tu dis…",
  choices: ["Merge Request", "Pull Request"],
},
{
  id: "tong_doudoune",
  text: "Tu préfères…",
  choices: ["Une doudoune en été", "Des tongs en hiver"],
},
{
  id: "alarmes",
  text: "Pour te réveiller, tu mets…",
  choices: ["Une alarme", "Une série d’alarmes"],
},
{
  id: "batterie",
  text: "Ton téléphone est à 5 % : tu…",
  choices: ["Cherches un chargeur", "Tentes ta chance"],
},
{
  id: "messages",
  text: "Tu réponds aux messages…",
  choices: ["Tout de suite", "Quand tu t’en souviens"],
},
{
  id: "prenom_oublie",
  text: "Tu as oublié le prénom de quelqu’un : tu…",
  choices: ["Le redemandes", "Évites de l’appeler par son prénom"],
},
{
  id: "frites",
  text: "Avec les frites, tu prends…",
  choices: ["Ketchup", "Mayonnaise"],
},
{
  id: "raclette",
  text: "La raclette, c’est bon…",
  choices: ["Toute l’année", "En hiver seulement"],
},
{
  id: "pause_dej",
  text: "À la pause déjeuner, tu préfères…",
  choices: ["Manger avec l’équipe", "Avoir la paix"],
},
{
  id: "micro",
  text: "En visio, ton micro est…",
  choices: ["Toujours coupé", "Toujours ouvert"],
},
{
  id: "onglets",
  text: "Combien d’onglets sont ouverts sur ton navigateur ?",
  choices: ["Moins de 10", "Je préfère ne pas compter"],
},
{
  id: "vocal",
  text: "Un vocal de 4 minutes, c’est…",
  choices: ["Un podcast", "Un message"],
},
{
  id: "retard",
  text: "Tu es en retard : tu préviens…",
  choices: ["À l’heure", "Quand tu arrives"],
},
{
  id: "karaoke",
  text: "Au karaoké, tu…",
  choices: ["Prends le micro", "Encourages depuis ta place"],
},
];

export function getQuestionAtPosition(
  position: number,
  questionOrder: readonly number[] | null | undefined,
) {
  const sourceIndex = questionOrder?.[position] ?? position;
  return questions[sourceIndex];
}

export function getOrderedQuestions(
  questionOrder: readonly number[] | null | undefined,
) {
  if (!questionOrder?.length) return [...questions];
  return questionOrder
    .map((sourceIndex) => questions[sourceIndex])
    .filter((question): question is Question => question !== undefined);
}
