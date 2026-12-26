# Allegiance — server (allegiance_game)

Service Node sans dépendance (Node ≥ 18) qui fait tourner le moteur du Sandbox 2 sur la carte v6 (190×190 d, 52 sièges).
Le moteur est celui du Sandbox, **non modifié sur disque** (`vendor/sandbox2.html`); `lib/engine.js` l'adapte à la volée
(taille du plateau, 52 clés, point d'entrée `apply/turn/dump`) et l'exécute dans un contexte `vm` avec un faux DOM.

## Client (Svelte + Vite, dossier `client/`)
Refonte en cours (doc 28): l'écran-titre est en Svelte (`client/src/`), la table reste l'ancienne page `public/table.html`
le temps de porter la carte, les pièces et la version téléphone.
    npm install          # une fois (outils de build seulement; le serveur reste sans dépendance)
    npm run build        # construit dist/ = client Svelte + tout public/ (tuiles, table.html…)
    npm run dev          # développement: Vite sur :5173, /api relayé vers node server.js (:8080)
`server.js` sert `dist/` s'il existe, sinon `public/` (et `/` ouvre alors `table.html`).

## Lancer en local (gratuit, stockage fichier dans `var/`)
    npm run build && ADMIN_KEY=secret node server.js
    curl -X POST -H "X-Admin-Key: secret" -d '{"realms":52}' localhost:8080/api/admin/new   # affiche les 52 jetons UNE fois
    # joueur A: http://localhost:8080/?seat=A&token=<jeton>
    curl -X POST -H "X-Admin-Key: secret" localhost:8080/api/admin/resolve                    # clôture le tour (~10-15 s)

## Avec Supabase (persistance)
1. Crée un projet Supabase gratuit, colle `sql/schema.sql` dans SQL Editor.
2. Variables d'environnement du service: `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` (clé *service_role*, jamais côté client), `ADMIN_KEY`, `GAME_ID`.
3. Héberge `server.js` sur un service Node (Render, Fly, Railway…). Un service gratuit qui s'endort convient: l'état est en base et se recharge au réveil.
4. Optionnel: `TURN_HOURS=24` clôture automatiquement le tour à l'échéance.

## Déploiement sur Vercel (gratuit, plan Hobby)
Le dossier `api/` + `vercel.json` font tourner la même logique (`lib/router.js`) en fonction serverless; `dist/` (construit par `npm run build`) est servi en statique.
1. Sur vercel.com: *Add New → Project*, importe ce dépôt GitHub (`vercel.json` fixe la commande de build `npm run build` et le dossier `dist`).
2. *Settings → Environment Variables*: `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `ADMIN_KEY` (+ `CRON_SECRET` et `TURN_HOURS=24` si tu veux la clôture automatique).
3. Déploie, puis crée la partie avec `POST https://<ton-projet>.vercel.app/api/admin/new` (mêmes commandes `curl` qu'en local, en changeant l'adresse).
Notes: la résolution (~20 s) tient dans les 300 s du plan Hobby (Fluid compute). Le cron Hobby ne tourne qu'une fois par jour (`vercel.json`, 10 h UTC). Le drapeau `resolving` est par instance: la mise à jour conditionnelle `updateGameIfTurn` empêche qu'un tour soit résolu deux fois. Plan Hobby = usage personnel non commercial.

## API
| | |
|---|---|
| `GET /api/meta` | tour, échéance, résolution en cours |
| `GET /api/state` | état public complet (phase 1: pas d'information cachée) |
| `GET /api/orders?seat&token` / `POST /api/orders` | lire / remplacer les ordres du siège pour le tour courant |
| `GET /api/letters?seat&token`, `POST /api/letters {to,title,text}`, `POST /api/letters/read {id}` | private messages between players (profile feature `letters`) |
| `POST /api/letters {to,title,text,offer}` | with `offer` ({give:{pacts},ask:{pacts},third,turns,valid}) the letter carries terms (profile feature `agreements`; écus need `agreementMoney`, closed for now) |
| `POST /api/offers/accept {id}`, `GET /api/agreements?seat&token` | accept an offer as it stands (makes the agreement, signs the letter for both sides); the agreements of a seat |
| `POST /api/admin/token {seat}` | nouveau jeton pour un siège (l'ancien cesse de marcher) |
| `POST /api/admin/new`, `/api/admin/resolve` | création de partie, clôture du tour (en-tête `X-Admin-Key`) |

Ordres: `move{army,x,y}` (d), `claim{army,at?}` (forme proposée par le moteur; `at` choisit le sol si l’armée est à cheval), `build{army,kind}`, `raise{building}`, `flag{army,color}`, `disband{army,on}`. Chaque ordre est vérifié contre le propriétaire du siège à la résolution.

## Limites connues (phase 1)
- La résolution bloque le processus ~10-15 s (pas de worker); les ordres reçus pendant ce temps reçoivent un 503.
- Montagnes et rivières: les rivières sont des obstacles de grille (gués ouverts); les montagnes ne sont **pas** dans le moteur (dessin seulement).
- Terres de départ synthétiques (disque de 5,9 d); pas de brouillard de guerre, pas de Realtime (le client interroge `/api/meta` toutes les 10 s).
- Résolution SQL des ordres, RLS par joueur et auth anonyme Supabase: phase 2 (doc 15).

## Rendu de la carte (v8, handoffs 23–25)
- Fond: pyramide de tuiles WebP cuite hors ligne (`tools/bake_map.py` + `tools/render-bake.js.tpl`, niveaux 5/10/20/40/80 px/d) dans `public/map/{niveau}/{col}_{ligne}.webp` + `manifest.json` (champ `version` = clé de cache `?v=`). Régénérer: `python3 tools/bake_map.py data/world-v8-300.json tools/render-bake.js.tpl out/` (Playwright + Pillow), puis copier dans `public/map/`.
- Client (`public/table.html`, ancienne page): choix du niveau ≥ zoom (tolérance 1,15), tuiles visibles seulement, repli sur un niveau plus grossier, zoom max 80 px/d.
- Pièces (`public/pieces.js`): châteaux (1,5 d) et armées (1 d) en sprites SVG prérendus par teinte et palier de zoom, redimensionnés avec le zoom.
- Table et accessoires (`public/table-props.js`): bois, feuille à bord frangé, 7 accessoires cliquables (rangée fixe).
- Les tuiles sont servies en `immutable` (`server.js`, `vercel.json`).

## Vitesse des tours (`lib/engine.js`)
- **Tous les profils:** le moteur Sandbox 2 tourne dans un contexte `vm` où chaque accès à un nom global (`Math`, `JSON`, `Array`…) est très lent. Le texte du moteur est donc enveloppé dans une fonction qui reçoit ces noms en paramètres (variables locales). `LOCAL_GLOBALS=0` désactive cette enveloppe, pour comparer.
- **Démo et test (`fastTurn: true`):** pas de peinture de la carte côté serveur, et les passes qui nettoient tout le terrain (`absorb`, `absorbSlivers`) sont sautées quand le terrain est tel que la dernière passe l'a laissé (empreinte stockée dans `state.fix`). Le mur du plateau est lu dans `data/wall.gz` (`node tools/bake_wall.js` après tout changement de la mer). `FAST_TURN=0` redonne le moteur complet.
- Après avoir régénéré l'état de démo: `node tools/settle_demo_state.js` (règle le terrain et écrit l'empreinte; sans cela le premier tour est deux fois plus lent).
- Résultat mesuré (démo, même machine): tour complet 21 s, tour rapide environ 0,5 s. États identiques au moteur complet tour par tour. Le jeu réel (profil `game`) n'a que l'enveloppe des noms globaux (environ 20 % plus rapide); le mode rapide n'y est pas activé tant qu'il n'est pas vérifié sur une longue partie avec beaucoup de revendications.

## Profils: démo et test (`lib/profiles.js`)
Un même code, deux déploiements. La variable `PROFILE` choisit le profil:
- `PROFILE=demo` (ou l'ancien `DEMO=1`): ce qu'on montre à un tiers. Écran-titre, zoom d'ouverture, partie `main`, départ `data/demo-state.json`.
- `PROFILE=test`: le banc d'essai. Écran-titre avec un tampon « Test », pas de zoom, tous les ordres ouverts, partie **`test`** (jamais celle de la démo: `GAME_ID` est ignoré, seul `TEST_GAME_ID` la change), départ `data/test-state.json` (sinon `demo-state.json`).
- Ni l'un ni l'autre: une vraie partie (tout ouvert, pas de routes `/api/demo/*`).

Chaque profil dit quelles puces et quels actes sont ouverts (`features`: banner, claim, build, disband, lower, pledge) et ce que montre le tiroir (`props`: `on`, `grey` = pas encore construit, `hidden`). Fermer une fonction (`false`) cache sa puce **et** le serveur refuse l'ordre ou l'acte (403). Le client lit le profil via `GET /api/profile`.

Vercel: *Production* → `PROFILE=demo`; *Preview* → `PROFILE=test` (tous les aperçus jouent alors la partie de test, plus celle de la démo). Une branche `test` donne une adresse fixe d'aperçu.

- **Bouton « Close the turn » en haut à droite** (profil `endButton`, activé dans `test`): dessiné sur la table, remplacé par un petit sablier qui verse puis se retourne pendant que le tour se joue. Le sablier s'affiche dans tous les profils; le bouton du tiroir/sablier reste partout.

## Free play (profile `freePlay`: demo and test)
A second button on the title screen, *Play at your own pace*: each visitor gets a private game (`free-<random>`, its own rows in `games`/`seats`/`orders`), starts from the demo's position as seat U, and closes turns when he likes. No guide; the computer players are in `lib/bots.js`.
- The page address holds the game (`?g=…&seat=U&token=…`): a bookmark brings the player back on any device. The device also remembers its last game, and the title screen offers to continue it.
- Server: `POST /api/free/new`; every other route takes `?g=` and then works on that game only (`lib/router.js`).
- **No vassalage in free play** (`freeProfile` in `lib/profiles.js`): the pledge feature is off (no knight chip, pledge acts refused with 403) and the Vassals book is hidden from the drawer. Alliances only, later.
- **Tilt toward the player** (`lib/bots.js`): no realm is singled out. Each neighbour of Essex (Sussex too) starts with 2 armies instead of 4 (`NEIGHBOUR_ARMIES`), and every bot only reacts to a foreign army within 4.5 d of its castle, and only with armies within 8 d of it; armies on its own land do not alarm it. A bot claims the guest's ground only if the guest attacked it or broke a pact first (`lib/chronicle.js`); an honest player keeps what he wins.
- **Goal** (`lib/goal.js`): grow your territory by 50% (`GOAL_FACTOR`, default 1.5) from the first day's area (Essex: 166 to 249 d²). Shown as a tip at the start, as a Territory row in the Clock sheet, and as a win card when reached. A simple test player (not part of the game) got there in 12 turns.
- **Lords remember** (`lib/chronicle.js`): when a turn has run, the game compares the board before and after and writes what matters in each lord's chronicle (attacks, broken pacts, help, payments, land won and lost), moves his trust in the player (0-100, by character) and marks broken agreements. The model reads it in words; then the lord plans the next turn and writes, so his letter arrives with the events it speaks of. A grave event (attack, broken pact, first trespass, help) calls for a letter: one more try if none comes, then again at the next close; `last` in his memory (row `<game>.letters`, `ai.by`) says whether he wrote, chose silence or the call failed. What stands on the board today is a separate report (`lib/situation.js`): a lord speaks of armies in the present only from it, his chronicle is told in the past, and he notes when the player's men withdraw. Lords also see the claims ordered this turn and meet them with one army if it can arrive in time. Test: `node scripts/test-chronicle.js`.
- **Sworn allies and hired lords** (`lib/alliances.js`): Hwicce and Wiltshire, Sussex and Surrey defend each other, always (the player is not told). When the player's armies enter one's land, the other sends two armies under his banner. Any lord marches for the player against anyone but his ally, for an offensive alliance with 10 écus in it, of any length: two or three armies under the player's banner, on a second front if he lives near the enemy (what they claim is the player's). The hire ends if the player attacks that lord's ally. Everybody starts with four armies; a lord under attack raises one a turn, up to six (`lib/economy.js`). Tests: `node scripts/test-alliances.js`.
- **Land clean-up**: `absorbQuick` (`lib/engine.js`) replaces the engine's whole-map passes with the same result, about eight times faster. `node scripts/test-absorb.js <saved game.json>` compares both.
- **Battlefield styles** (`lib/bots.js`, `STYLES`): the neighbours of Essex that play by these rules (all but Sussex) get turtle, raider, stack (Doom stack) or opportunist from the game's seed, one each. Hidden: they show in how armies move. Bots stay land-only: none goes for a castle on purpose.
- Private games are never deleted (about 0.3 MB each in Supabase).
- **Sussex played by a model** (`lib/ai.js`), only when `ANTHROPIC_API_KEY` is set: messages are on, Sussex opens with a letter written by the model (none if the call fails), answers the player's (`POST /api/ai/answer`) and, when a turn closes, chooses whom to march on or keep peace with; `lib/bots.js` moves its armies. No other realm answers letters. Without the key, or if a call fails, Sussex plays like the others.
  - `ANTHROPIC_API_KEY`: from the Claude Console (billed per use, separate from a claude.ai plan). Set a spend limit there.
  - `AI_MODEL` (default `claude-haiku-5-5`), `AI_DAILY_CALLS` (default 1000, all games together), `AI_API_URL` (tests).
  - At most 5 answers per turn and per game, plus one call when the turn closes.

## Mode démo (présentation à un tiers)
Variables: `DEMO=1` (+ `DEMO_SEAT=U`, siège jouable: royaume côtier entouré de voisins). Pas de connexion: l'écran-titre (lettrine enluminée) appelle `POST /api/demo/start`, qui charge `data/demo-state.json` (partie au tour 12, 52 royaumes, terres étendues jusqu’à remplir l’aire de jeu, terres libres au-delà) si aucune partie n'existe, puis remet un jeton au siège de la démo. Un zoom d'ouverture mène du monde entier au château du joueur.
- Bouton **Clore le tour** (coin haut-droit): envoie les ordres de déplacement du joueur, `POST /api/demo/resolve` donne un pas aléatoire (≤ 2,5 d) à ~75 % des armées des 51 autres royaumes, résout (~35–40 s) et anime les déplacements. Revendications et constructions sont masquées.
- **⟲ recommencer** (haut-gauche): `POST /api/demo/reset` recharge l'état de départ.
- Régénérer l'état: `node tools/gen_demo_state.js 11 /tmp/s.json` (robots sur le vrai moteur, ~6 min) puis `node tools/grow_demo_land.js /tmp/s.json data/demo-state.json 5.5` (remplit l’aire de jeu par croissance bruitée; le 3e argument est la portée en d au-delà des terres de départ).
- Vercel: ajouter `DEMO=1`; les routes `/api/demo/*` n'existent pas sans cette variable. Ne pas laisser `DEMO=1` sur une vraie partie (le reset l'écraserait).
