# Instagram Growth Dashboard

## Aperçu

Un tableau de bord qui affiche, pour chaque compte Instagram d'un utilisateur, le nombre de followers actuel et la variation sur 7 jours (en nombre et en %). Les données viennent d'une table de statistiques quotidiennes. Chaque utilisateur ne voit que ses propres comptes, ce qui est garanti par la Row Level Security de Postgres et non par le code de l'application. Stack : Next.js (App Router), TypeScript, Tailwind, Supabase (Auth + Postgres) en local.

![Dashboard](docs/dashboard.png)

## Prérequis

- Node.js 20+ et npm
- Docker (en cours d'exécution), pour la stack Supabase locale

Le CLI Supabase est une dépendance de développement du projet : pas d'installation globale, toutes les commandes passent par `npx supabase …`.

## Lancer le projet

Depuis un clone tout neuf :

```bash
npm install
cp .env.example .env.local
npx supabase start          # premier lancement : téléchargement des images Docker
npx supabase status -o env  # affiche API_URL et PUBLISHABLE_KEY
```

Copier ces deux valeurs dans `.env.local` :

```
NEXT_PUBLIC_SUPABASE_URL=<API_URL>                  # http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<PUBLISHABLE_KEY>
```

> Seule la clé publique (publishable / anon) va dans l'application. La clé `SECRET_KEY` / `SERVICE_ROLE_KEY` n'est jamais utilisée par le code Next.js.

```bash
npx supabase db reset       # applique les migrations + supabase/seed.sql
npm run dev                 # http://localhost:3000
```

Si le navigateur répond **HTTP 431** sur `localhost`, c'est qu'il garde des cookies d'autres projets Supabase locaux : utiliser une fenêtre privée/incognito.

Scripts disponibles : `npm run db:start`, `npm run db:reset`, `npm run db:test`, `npm run test`.

## Comptes de démo

Mot de passe pour les trois comptes : **`DemoPass123!`** (local uniquement).

| Email | Ce qu'il montre |
|---|---|
| `usera@demo.test` | 9 comptes, un par cas limite : croissance positive, négative, nulle, aucune stat, une seule stat, J-7 manquant (référence à J-8), historique < 7 jours, référence à 0 follower, dernière stat ancienne |
| `userb@demo.test` | 2 comptes privés, que A ne doit jamais voir |
| `userc@demo.test` | aucun compte : état vide |

Les dates du seed sont relatives à `current_date` : les cas limites restent valides quel que soit le jour du `db reset`.

## Tests

```bash
npx supabase test db   # pgTAP : isolation RLS (A/B/C/anon), lecture seule, valeurs de la vue
npm run test           # Vitest : formatage, badges et tri (lib/growth.ts)
```

## Schéma et sécurité

- `accounts(id, user_id, username)` : `user_id` → `auth.users` (`on delete cascade`), `unique (user_id, username)`.
- `daily_stats(account_id, date, followers, posts)` : PK `(account_id, date)`, `account_id` → `accounts` (`on delete cascade`), `check followers >= 0` et `posts >= 0`.
- **RLS activée** sur les deux tables.
  - `accounts` : lisible si `user_id = (select auth.uid())`.
  - `daily_stats` : lisible si un `accounts` du même `account_id` appartient à l'utilisateur (`EXISTS`).
  - `(select auth.uid())` est évalué une fois par requête et non pour chaque ligne.
- **Lecture seule** : `revoke all` pour `anon` et `authenticated`, puis `grant select` pour `authenticated` uniquement. Le revoke sur `authenticated` est nécessaire : sur Supabase, les privilèges par défaut du schéma `public` accordent tous les droits à ces rôles sur chaque nouvel objet. `anon` n'a aucun accès (erreur `permission denied`).
- **Vue `account_growth` avec `security_invoker = true`** : elle s'exécute avec les droits de l'appelant, donc la RLS des tables s'applique. Sans cette option, une vue s'exécute avec les droits de son propriétaire (`postgres`) et exposerait les comptes de tous les utilisateurs. Elle a les mêmes droits que les tables : `select` pour `authenticated` uniquement.
- L'application lit uniquement via la session de l'utilisateur (client serveur `@supabase/ssr` + cookie). Aucune clé de service n'est utilisée.

## Calcul de la croissance

Tout est calculé en SQL dans la vue `account_growth` :

- **dernière stat** : la stat la plus récente du compte ;
- **référence** : la stat la plus récente dont la date est comprise entre `dernière date − 10` et `dernière date − 7` ;
- **variation** = followers (dernière) − followers (référence) ;
- **%** = variation / référence × 100, arrondi à 2 décimales.

Règles :

- **Aucune interpolation** : si aucune stat n'existe dans la fenêtre J-7…J-10, pas de variation (« historique insuffisant »).
- Si J-7 manque, on prend la stat la plus récente avant (J-8, J-9 ou J-10). Le badge **« sur N j »** indique alors l'écart réel.
- **Référence à 0 follower** : la variation est affichée, mais le % vaut « — » (division par zéro).
- **Compte sans aucune stat** : il apparaît quand même (badge « aucune donnée »).
- **Données anciennes** : si la dernière stat date de plus de 2 jours, un badge l'indique (avec sa date JJ/MM). La fenêtre de comparaison reste calculée à partir de cette dernière stat.

Affichage : nombres au format fr-FR (`12 450`, `+6,54 %`, signe moins `−`), vert si positif, rouge si négatif, neutre si 0 ou non disponible.

## Tri

1. % décroissant ;
2. à % égal, variation décroissante ;
3. puis `username` alphabétique.

Les comptes sans % (pas de référence, référence à 0, aucune stat) sont placés en dernier. Ils sont départagés par variation décroissante (une variation absente passe après) puis par nom.

Un compte aux données anciennes est classé selon sa croissance réelle sur sa propre fenêtre. Il n'est pas pénalisé, mais il est signalé par son badge.

## Utilisation de l'IA

Le code a été écrit avec l'assistance de Claude (Claude Code), phase par phase, avec relecture et validation manuelle à chaque étape.

Généré par l'IA : migrations SQL, politiques RLS, seed, vue `account_growth`, `lib/growth.ts` et ses tests, tests pgTAP, page dashboard, nettoyage du starter, ce README.

Points vérifiés ou corrigés en cours de route :

- **Bug de cache au changement d'utilisateur** : trouvé lors des tests dans le navigateur. Après déconnexion de A puis connexion de B dans le même onglet, le routeur client de Next.js réaffichait la page `/dashboard` de A. La RLS n'était pas en cause : le problème venait uniquement du cache client. Corrigé par une navigation complète (`window.location.assign`) au login et au logout, ce qui vide ce cache.
- **Dépendance `vite`** : Vitest 5 la déclare en peer dependency et `npm run test` échouait sans elle. Elle a été ajoutée explicitement.
- **`revoke … from authenticated`** avant `grant select` : sans lui, les privilèges par défaut de Supabase auraient laissé `authenticated` écrire dans les tables et la vue.
- **Configuration ESLint du starter cassée** : `npm run lint` analysait `.next/` (des milliers d'erreurs) et `tailwind.config.ts` utilisait `require`. Ajout d'`ignores` et passage à un `import`.
- **`cacheComponents`** (activé par le starter) : la session doit être lue à l'intérieur d'un `<Suspense>`, et `export const dynamic` est refusé. Les redirections `/` → `/login` ou `/dashboard` sont donc faites dans le proxy (vraies réponses 307), et la page dashboard revérifie la session.
- AGENTS.md est généré automatiquement par Next.js 16 au lancement de `next dev` ; je l'ai conservé.
- **Redirection ouverte** dans `/auth/confirm` (paramètre `next` du starter) : limitée aux chemins internes.
- Chaque phase a été vérifiée par commande : `db reset`, `supabase test db`, Vitest, `tsc`, lint, build, connexions réelles A/B/C dans le navigateur, et un clone neuf suivi pas à pas avec ce README.

J'ai utilisé Claude Code pour générer le code par phases, avec des critères de validation à chaque étape. J'ai vérifié moi-même l'isolation dans le navigateur avec deux comptes, et contrôlé à la main les calculs du tableau de croissance.

## Avec une journée de plus

- Pagination (ou virtualisation) de la liste des comptes.
- Ingestion réelle des stats Instagram : un cron ou une Edge Function qui écrit dans `daily_stats` avec un rôle dédié (le front reste en lecture seule).
- Fenêtre de comparaison et seuil « données anciennes » configurables.
- Tests E2E (Playwright), en particulier pour le changement d'utilisateur dans un même onglet.
- CI qui lance les deux suites de tests (`supabase test db` + Vitest), le lint et le build.
- Sparkline de l'historique des followers par compte.
