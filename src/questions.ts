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
    choices: ["Chat", "Chien"],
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
    choices: ["Foot", "Rugby"],
  },
  {
    id: "vieux_jeune",
    text: "Tu es plutôt…",
    choices: ["Vieux", "Jeune"],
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
    choices: ["Beurk", "Miam"],
  },
  {
    id: "servicenow",
    text: "Tu préfères…",
    choices: ["ServiceNow", "Jira"],
  },
  {
    id: "excel_vs",
    text: "En arrivant au bureau tu ouvres…",
    choices: ["Excel", "VSCode"],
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
    choices: ["Des tongs en hiver", "Une doudoune en été"],
  },
  {
    id: "merci",
    text: "On dit merci qui ?",
    choices: ["Merci Sylvain", "Merci Copilot"],
  }
];
