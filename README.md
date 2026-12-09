# Rapide et Curieux

Application web française, mobile d’abord, pour un quiz collectif synchronisé. Les participants rejoignent une session par QR code, répondent à de 1 à 50 questions de 7 secondes, puis l’organisateur peut constituer exactement cinq groupes équilibrés.

## Principes

- React, TypeScript et Vite.
- Supabase Auth, PostgreSQL, Row Level Security et Supabase Realtime.
- Aucun secret `service_role` dans le navigateur.
- Une seule session peut être en attente, en cours ou en résultats.
- Les horaires de début et de fin sont générés par PostgreSQL. Les téléphones corrigent leur décalage avec l’heure serveur.
- Une réponse reçue à ou après l’échéance est refusée dans la fonction PostgreSQL `submit_answer`.
- Tous les clients connectés déclenchent périodiquement la progression sûre `advance_game_session`. La fonction verrouille la session, enregistre les absences et calcule des échéances partagées. Plusieurs appels simultanés restent idempotents.
- Après une coupure, la progression rattrape les fenêtres expirées dès qu’un client revient. Ce mécanisme évite qu’une minuterie locale indépendante ne pilote le jeu.
- Seules les réponses personnelles sont lisibles par un participant. L’organisateur voit les agrégats pendant et après la partie.

## Configuration Supabase

### 1. Créer le projet

Créez un projet Supabase, puis récupérez depuis **Project Settings → API** :

- l’URL du projet ;
- la clé publique `anon` ou `publishable`.

N’utilisez jamais la clé `service_role` dans ce projet frontend.

### 2. Installer le schéma

Ouvrez **SQL Editor**, collez le contenu complet de [`supabase/schema.sql`](supabase/schema.sql), puis exécutez-le une seule fois. Le script crée :

- les organisateurs autorisés ;
- les sessions, participants, réponses et affectations de groupes ;
- l’index partiel empêchant deux sessions actives ;
- les fonctions protégées ;
- les politiques RLS ;
- les tables publiées dans Supabase Realtime.

### 3. Activer les participants anonymes

Dans **Authentication → Providers**, activez **Anonymous Sign-Ins**. Le navigateur conserve uniquement le jeton d’authentification Supabase afin qu’un participant retrouve son profil après un rafraîchissement. Aucune donnée de jeu n’est placée dans `localStorage`.

Si votre configuration limite le taux d’inscriptions, augmentez-le suffisamment pour le nombre attendu de téléphones. En production, activez la protection anti-abus disponible pour l’authentification anonyme.

### 4. Créer le compte organisateur

Créez un utilisateur par e-mail/mot de passe dans **Authentication → Users**. Relevez son adresse, puis exécutez dans le SQL Editor :

```sql
insert into public.organizers (user_id)
select id
from auth.users
where email = 'organisateur@example.com';
```

La présence dans cette table — vérifiée côté base de données — autorise les fonctions de création, de démarrage, de création des groupes, de fin et de réinitialisation. Aucun code secret n’est embarqué dans JavaScript.

### 5. Autoriser les URL

Dans **Authentication → URL Configuration**, ajoutez au moins :

- `http://localhost:5173` ;
- l’URL de production GitHub Pages, par exemple `https://utilisateur.github.io/nom-du-depot/`.

## Lancement local

Pré-requis : Node.js 22 ou plus.

```bash
cp .env.example .env.local
npm install
npm run dev
```

Renseignez dans `.env.local` :

```dotenv
VITE_SUPABASE_URL=https://votre-projet.supabase.co
VITE_SUPABASE_ANON_KEY=votre-cle-anon-publique
VITE_GITHUB_PAGES_BASE=/
```

- Participant : `http://localhost:5173/` puis scannez le QR créé par l’organisateur.
- Organisateur : `http://localhost:5173/?organisateur=1`.

## Modifier les questions

La liste modifiable est centralisée dans [`src/questions.ts`](src/questions.ts). Elle peut contenir de 1 à 50 questions, chacune avec deux choix. Cette limite est appliquée par la fonction de création de session et par une contrainte de la base ; pour une base déjà installée, exécutez [`supabase/set-conformity-groups.sql`](supabase/set-conformity-groups.sql). Avec 7 secondes par question et 2 secondes de transition, comptez environ 9 secondes par question.

À chaque création de session, PostgreSQL mélange une fois les index des questions
et stocke l’ordre obtenu dans `game_sessions.question_order`. Tous les appareils
reçoivent ainsi le même ordre aléatoire, même après une reconnexion. Pour une base
existante, exécutez [`supabase/add-random-question-order.sql`](supabase/add-random-question-order.sql)
avant la prochaine partie.

Déployez une nouvelle version avant de lancer une partie si vous changez les questions : tous les appareils doivent charger la même version.

## Déploiement GitHub Pages

1. Poussez le projet sur GitHub dans la branche `main`.
2. Dans **Settings → Pages**, choisissez **GitHub Actions** comme source.
3. Dans **Settings → Secrets and variables → Actions**, ajoutez les secrets :
   - `VITE_SUPABASE_URL` ;
   - `VITE_SUPABASE_ANON_KEY`.
4. Le workflow [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) construit automatiquement le site et définit `base` sur `/<nom-du-repo>/`.
5. Après le premier déploiement, ajoutez l’URL Pages à la liste des URL Supabase autorisées.
6. Ouvrez `https://utilisateur.github.io/nom-du-repo/?organisateur=1`, connectez-vous, puis créez la session.

Pour un domaine personnalisé, modifiez `VITE_GITHUB_PAGES_BASE` et le workflow.

## Parcours d’une partie

1. L’organisateur se connecte, crée la session et projette le grand QR code.
2. L’organisateur affiche aussi un code court de six caractères. Les participants peuvent soit scanner le QR code, soit saisir ce code sur la page d’accueil.
3. Ils reçoivent une identité anonyme Supabase, choisissent un pseudo et rejoignent.
4. Le démarrage enregistre une échéance commune trois secondes plus tard, puis la première question pendant 7 secondes.
5. Chaque question reste ouverte 7 secondes, même si tous les participants ont répondu.
6. Après l’échéance, PostgreSQL ajoute une ligne « sans réponse » aux personnes concernées, puis passe à une transition commune de deux secondes.
7. L’organisateur voit les résultats agrégés. Les choix d’une personne ne sont jamais exposés aux autres participants.
8. Avec au moins cinq personnes, il lance le calcul des cinq groupes.
9. Dès que les groupes sont créés, chaque participant voit sur son propre écran uniquement son groupe et son nom. L’organisateur voit simultanément les cinq listes complètes.
10. Il termine puis confirme la réinitialisation définitive de la session.

Pour ajouter le code court à une base Supabase déjà installée, exécutez
[`supabase/add-session-code.sql`](supabase/add-session-code.sql). Le code ne permet
de retrouver que les sessions encore en attente ; il n’autorise pas les nouvelles
inscriptions après le démarrage.

## Temps de réponse stockés

Pour chaque réponse acceptée, PostgreSQL enregistre :

- `answered_at` : l’horodatage serveur de réception ;
- `response_ms` : le nombre de millisecondes entre le début partagé de la question et la réception.

Ces valeurs sont calculées côté serveur, jamais fournies ou calculées par le téléphone. Une réponse reçue tardivement est refusée. Les lignes sans réponse conservent ces champs à `null`.

## Méthode de répartition

La méthode est simple, déterministe et n’utilise ni IA ni service externe. Elle
crée exactement cinq groupes portant les noms :

1. **Lucky Luke** : les temps moyens de réponse les plus courts ;
2. **Mainstream** : parmi les personnes restantes, celles qui ont le plus souvent
   voté comme la majorité de la salle ;
3. **Atypiques** : parmi les personnes restantes, celles qui ont le plus souvent
   voté comme la minorité ;
4. **Les abstentionnistes** : parmi les personnes restantes après Lucky Luke,
   celles qui ont le plus de questions sans réponse ;
5. **Les équilibristes** : toutes les personnes restantes.

Pour chaque question, la majorité est l’option choisie par strictement plus de
participants. En cas d’égalité, la question ne compte ni pour la majorité ni pour
la minorité. Le taux de conformité d’une personne est
`réponses avec la majorité / (réponses avec la majorité + réponses avec la minorité)` ;
il vaut 50 % lorsqu’aucune question n’était tranchée.

Les affectations sont traitées dans cet ordre : Lucky Luke, abstentionnistes,
Mainstream, Atypiques, puis les équilibristes. Cela évite qu’une même personne
occupe deux catégories. À critères égaux, l’identifiant participant fixe l’ordre
afin que le résultat reste reproductible.

La capacité de chaque groupe est calculée au départ, avec une répartition équilibrée
des personnes supplémentaires. Les tailles diffèrent donc au maximum d’une
personne. Par exemple, 25 personnes produisent cinq groupes de cinq. Comme les
tailles sont imposées, un groupe peut accueillir des personnes qui ne correspondent
que partiellement à son nom, par exemple des abstentionnistes avec peu de questions
manquées si peu de personnes se sont abstenues.

Les noms sont ludiques. Cette répartition ne constitue pas une analyse
psychologique ou scientifique. Avec moins de cinq participants, la fonction SQL
refuse le calcul et aucun groupe n’est créé.

Pour mettre à jour une base déjà installée, exécutez
[`supabase/set-conformity-groups.sql`](supabase/set-conformity-groups.sql).

## Sécurité

- RLS est activé sur toutes les tables.
- Aucun rôle navigateur ne reçoit d’autorisation directe `insert`, `update` ou `delete`.
- Les transitions passent uniquement par des fonctions `SECURITY DEFINER` qui appliquent les contrôles d’identité et verrouillent la ligne de session.
- Le participant ne peut lire que ses propres réponses. L’organisateur est reconnu par sa présence dans `public.organizers`.
- Les pseudos sont limités et l’unicité est insensible à la casse dans une session.
- L’index unique `one_active_game_session` interdit plusieurs sessions en état attente/cours/résultats, y compris si deux organisateurs tentent de créer simultanément.
- La clé `anon` est publique par conception. La sécurité repose sur RLS et les contrôles serveur, pas sur cette clé.

## Vérification réelle sur plusieurs appareils

Avant une animation, effectuez ce protocole avec au moins trois téléphones et l’écran organisateur :

1. **Inscription** : ouvrez le QR depuis tous les téléphones, saisissez des pseudos distincts et vérifiez leur apparition en direct.
2. **Fermeture des inscriptions** : lancez la partie, puis ouvrez le QR sur un nouvel appareil. Il doit voir « La partie a déjà commencé ».
3. **Début synchronisé** : comparez les écrans pendant le compte à rebours de 3 secondes. Tous doivent recevoir la même question.
4. **Horloge partagée** : mettez volontairement une horloge téléphone en retard/avance si les réglages le permettent. Le compteur doit rester aligné sur l’horloge serveur.
5. **Réponse unique** : répondez sur un téléphone ; les boutons doivent être désactivés. Un rechargement ne permet pas de modifier le choix.
6. **Absence** : ne répondez pas sur un téléphone. À la question suivante, la réponse doit être comptée comme manquante dans le récapitulatif final.
7. **Refus tardif** : désactivez le réseau juste avant l’échéance, appuyez sur un choix si l’UI l’autorise, puis réactivez. La réponse, reçue après l’échéance, doit être refusée.
8. **Durée fixe** : quand tous les téléphones ont répondu, la question doit quand même rester affichée jusqu’à zéro.
9. **Reconnexion** : rechargez un téléphone pendant une question. Il doit retrouver la question courante et le temps serveur restant.
10. **Résultats** : vérifiez que les totaux A/B et les absences correspondent, sans choix individuel visible sur les téléphones.
11. **Groupes** : avec quatre personnes, vérifiez le message d’insuffisance. Avec cinq ou plus, créez puis recomptez : exactement cinq groupes, tailles équilibrées à une unité près.
12. **Fin** : terminez puis confirmez la réinitialisation ; vérifiez que l’ancien lien ne permet plus de rejoindre la session.

## Validation du projet

```bash
npm run build
```

Le script vérifie TypeScript puis construit Vite. La compilation ne remplace pas le protocole multi-appareils : celui-ci nécessite un vrai projet Supabase.
