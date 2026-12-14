# Rapide et Curieux

Application web française, mobile d’abord, pour un quiz collectif synchronisé. Les participants rejoignent une session par QR code ou par un code de six caractères, répondent à 1 à 50 questions de 5 secondes, puis l’organisateur peut constituer exactement cinq groupes équilibrés.

## Principes

- React, TypeScript et Vite.
- Supabase Auth, PostgreSQL, Row Level Security et Supabase Realtime.
- Aucun secret `service_role` dans le navigateur.
- Une seule session peut être en attente, en cours ou en résultats.
- Les horaires de début et de fin sont générés par PostgreSQL. Les téléphones corrigent leur décalage avec l’heure serveur.
- Une réponse reçue à ou après l’échéance est refusée dans la fonction PostgreSQL `submit_answer`.
- Tous les clients connectés déclenchent périodiquement la progression sûre `advance_game_session`. La fonction verrouille la session, enregistre les absences et calcule des échéances partagées. Plusieurs appels simultanés restent idempotents.
- L’ordre des questions est tiré une seule fois par PostgreSQL à la création de la session, puis stocké dans `question_order` pour rester identique sur tous les téléphones et après reconnexion.
- Après une coupure, la progression rattrape les fenêtres expirées dès qu’un client revient. Ce mécanisme évite qu’une minuterie locale indépendante ne pilote le jeu.
- Seules les réponses personnelles sont lisibles par un participant. L’organisateur voit les agrégats pendant et après la partie.

## Configuration Supabase

### 1. Créer le projet

Créez un projet Supabase, puis récupérez depuis **Project Settings → API** :

- l’URL du projet ;
- la clé publique `anon` ou `publishable`.

N’utilisez jamais la clé `service_role` dans ce projet frontend.

### 2. Installer ou mettre à jour le schéma

Choisissez un seul parcours selon l’état du projet.

#### Installation neuve

Ouvrez **SQL Editor**, collez le contenu complet de [`supabase/schema.sql`](supabase/schema.sql), puis exécutez-le une seule fois. Le script crée :

- les organisateurs autorisés ;
- les sessions, participants, réponses et affectations de groupes ;
- l’index partiel empêchant deux sessions actives ;
- les fonctions protégées ;
- les politiques RLS ;
- les tables publiées dans Supabase Realtime.

Le fichier `schema.sql` contient déjà :

- les questions de 5 secondes ;
- le code court de session ;
- l’ordre aléatoire persistant ;
- la répartition Mainstream/Atypiques ;
- les permissions et politiques RLS corrigées.

Ne relancez pas les scripts de migration séparément sur une installation neuve.

#### Mise à jour d’une base déjà utilisée

Exécutez uniquement les migrations manquantes, dans cet ordre, entre deux
parties :

1. [`fix-all-permissions.sql`](supabase/fix-all-permissions.sql) — droits de lecture RLS et exécution des fonctions ;
2. [`set-five-second-questions.sql`](supabase/set-five-second-questions.sql) — fenêtres de réponse de 5 secondes ;
3. [`set-conformity-groups.sql`](supabase/set-conformity-groups.sql) — 1 à 50 questions et groupes selon la conformité ;
4. [`add-session-code.sql`](supabase/add-session-code.sql) — code d’accès de six caractères ;
5. [`add-random-question-order.sql`](supabase/add-random-question-order.sql) — ordre aléatoire partagé et persistant ;
6. [`set-five-second-transition.sql`](supabase/set-five-second-transition.sql) — message et attente de 5 secondes entre les questions ;
7. [`add-reactions.sql`](supabase/add-reactions.sql) — réactions émojis en direct et limite anti-spam.

Pour vérifier ensuite la répartition avec 25 profils prédéfinis, utilisez
[`supabase/seed-group-test.sql`](supabase/seed-group-test.sql). Ce script exige
qu’aucune partie active ne soit ouverte, crée cinq profils rapides, cinq
abstentionnistes, cinq proches de la majorité, cinq atypiques et cinq équilibrés,
calcule les groupes, puis affiche le contrôle des 5 × 5 participants. La requête
de nettoyage est incluse à la fin.

Les scripts peuvent être exécutés plusieurs fois sans dupliquer leurs colonnes ou
contraintes, mais n’exécutez pas un ancien script de correctif non documenté ici.

GitHub Pages ne migre jamais la base Supabase. Après chaque modification des
tables ou fonctions, exécutez explicitement la migration dans **Supabase → SQL
Editor**.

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

Utilisez l’URL publique complète comme **Site URL**. Pour une application en
ligne, ajoutez aussi l’origine exacte sous forme de redirect autorisé.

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

- Participant : `http://localhost:5173/`, puis scannez le QR ou saisissez le code de six caractères affiché par l’organisateur.
- Organisateur : `http://localhost:5173/?organisateur=1`.

## Modifier les questions

La liste modifiable est centralisée dans [`src/questions.ts`](src/questions.ts). Elle peut contenir de 1 à 50 questions, chacune avec deux choix. Avec 5 secondes par question et 5 secondes entre les questions, comptez environ 10 secondes par question.

À chaque création de session, PostgreSQL mélange une fois les index des questions
et stocke l’ordre obtenu dans `game_sessions.question_order`. Tous les appareils
reçoivent ainsi le même ordre aléatoire, même après une reconnexion. Pour une base
existante, exécutez [`supabase/add-random-question-order.sql`](supabase/add-random-question-order.sql)
avant la prochaine partie.

Déployez une nouvelle version avant de lancer une partie si vous changez les questions : tous les appareils doivent charger la même version. Ne modifiez pas les questions au milieu d’une session.

## Déploiement GitHub Pages

### Premier déploiement

1. Configurez d’abord Supabase et exécutez le schéma ou les migrations adaptées.
2. Dans GitHub, ouvrez **Settings → Pages** et choisissez **GitHub Actions** comme source.
3. Dans **Settings → Secrets and variables → Actions → Secrets**, ajoutez :
   - `VITE_SUPABASE_URL` ;
   - `VITE_SUPABASE_ANON_KEY`.
4. Copiez les valeurs depuis **Supabase → Project Settings → Data API**. `VITE_SUPABASE_URL` doit ressembler à `https://xxxxxxxx.supabase.co`, pas à une URL du dashboard.
5. Poussez la branche `main`. Le workflow [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) exécute `npm ci`, compile avec TypeScript/Vite, puis publie `dist`.
6. Le workflow définit automatiquement `VITE_GITHUB_PAGES_BASE=/<nom-du-depot>/`. Ne modifiez pas ce préfixe pour le dépôt standard.
7. Attendez l’état vert **Deploy to GitHub Pages succeeded** dans **Actions**.
8. Ajoutez l’URL publiée à **Supabase → Authentication → URL Configuration**.
9. Ouvrez :
   - participant : `https://utilisateur.github.io/nom-du-repo/` ;
   - organisateur : `https://utilisateur.github.io/nom-du-repo/?organisateur=1`.

### Déploiements suivants

Chaque push sur `main` relance automatiquement le workflow. Il est aussi
déclenchable manuellement depuis **Actions → Déployer sur GitHub Pages → Run
workflow**.

La mise à jour d’un secret ne redéploie pas le site : relancez ensuite le
workflow manuellement.

Pour un domaine personnalisé, remplacez la valeur codée dans le workflow par
`/` et configurez le domaine dans les paramètres Pages et dans Supabase.

## Parcours d’une partie

1. L’organisateur se connecte, crée la session et projette le grand QR code.
2. L’organisateur affiche aussi un code court de six caractères. Les participants peuvent soit scanner le QR code, soit saisir ce code sur la page d’accueil.
3. Ils reçoivent une identité anonyme Supabase, choisissent un pseudo et rejoignent.
4. Le démarrage enregistre une échéance commune trois secondes plus tard, puis la première question pendant 5 secondes.
5. Chaque question reste ouverte 5 secondes, même si tous les participants ont répondu.
6. Après l’échéance, PostgreSQL ajoute une ligne « sans réponse » aux personnes concernées, puis affiche pendant 5 secondes « Prochaine question » avec le compte à rebours.
   Pour les tests, l’organisateur peut utiliser **Terminer la session en cours** :
   toutes les questions restantes sont enregistrées sans réponse et les résultats
   s’affichent immédiatement.
7. L’organisateur voit les résultats agrégés. Les choix d’une personne ne sont jamais exposés aux autres participants.
8. Avec au moins cinq personnes, il lance le calcul des cinq groupes.
9. Dès que les groupes sont créés, chaque participant voit sur son propre écran uniquement son groupe et son nom. L’organisateur voit simultanément les cinq listes complètes.
10. Il termine puis confirme la réinitialisation définitive de la session.

Pendant toute partie active, les participants disposent d’une barre de réactions
avec `👍 👎 💩 ‼️ ✅ 🤷 🤣`. Chaque réaction apparaît pendant quelques secondes
sur tous les téléphones et sur l’écran de l’organisateur, sans afficher l’identité
de son auteur. L’envoi passe par une fonction serveur protégée et est limité à une
réaction toutes les 300 millisecondes par participant et par session.

Le code ne permet de retrouver que les sessions encore en attente ; il
n’autorise pas les nouvelles inscriptions après le démarrage.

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
2. **Code de session** : sur un appareil, ouvrez l’accueil sans paramètre et saisissez le code affiché. Vérifiez qu’il rejoint bien la salle d’attente.
3. **Fermeture des inscriptions** : lancez la partie, puis ouvrez le QR ou saisissez le code sur un nouvel appareil. Il doit voir « La partie a déjà commencé » ou refuser le code.
4. **Début synchronisé et ordre partagé** : comparez les écrans pendant le compte à rebours de 3 secondes. Tous doivent recevoir les mêmes questions dans le même ordre aléatoire.
5. **Horloge partagée** : mettez volontairement une horloge téléphone en retard/avance si les réglages le permettent. Le compteur doit rester aligné sur l’horloge serveur.
6. **Réponse unique** : répondez sur un téléphone ; les boutons doivent être désactivés. Un rechargement ne permet pas de modifier le choix.
7. **Absence** : ne répondez pas sur un téléphone. À la question suivante, la réponse doit être comptée comme manquante dans le récapitulatif final.
8. **Refus tardif** : désactivez le réseau juste avant l’échéance, appuyez sur un choix si l’UI l’autorise, puis réactivez. La réponse, reçue après l’échéance, doit être refusée.
9. **Durée fixe** : quand tous les téléphones ont répondu, la question doit quand même rester affichée jusqu’à zéro.
10. **Reconnexion** : rechargez un téléphone pendant une question. Il doit retrouver la même question, le même ordre et le temps serveur restant.
11. **Résultats** : vérifiez que les totaux A/B et les absences correspondent, sans choix individuel visible sur les téléphones.
12. **Groupes** : avec quatre personnes, vérifiez le message d’insuffisance. Avec cinq ou plus, créez puis recomptez : exactement cinq groupes, tailles équilibrées à une unité près.
13. **Affichage personnel** : après la création, chaque participant ne doit voir que son propre groupe, tandis que l’organisateur voit les cinq groupes.
14. **Fin** : terminez puis confirmez la réinitialisation ; vérifiez que l’ancien lien et l’ancien code ne permettent plus de rejoindre la session.

## Validation du projet

```bash
npm run build
```

Le script vérifie TypeScript puis construit Vite. La compilation ne remplace pas le protocole multi-appareils : celui-ci nécessite un vrai projet Supabase.
