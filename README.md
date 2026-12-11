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

## Profils: démo et test (`lib/profiles.js`)
Un même code, deux déploiements. La variable `PROFILE` choisit le profil:
- `PROFILE=demo` (ou l'ancien `DEMO=1`): ce qu'on montre à un tiers. Écran-titre, zoom d'ouverture, partie `main`, départ `data/demo-state.json`.
- `PROFILE=test`: le banc d'essai. Écran-titre avec un tampon « Test », pas de zoom, tous les ordres ouverts, partie **`test`** (jamais celle de la démo: `GAME_ID` est ignoré, seul `TEST_GAME_ID` la change), départ `data/test-state.json` (sinon `demo-state.json`).
- Ni l'un ni l'autre: une vraie partie (tout ouvert, pas de routes `/api/demo/*`).

Chaque profil dit quelles puces et quels actes sont ouverts (`features`: banner, claim, build, disband, lower, pledge) et ce que montre le tiroir (`props`: `on`, `grey` = pas encore construit, `hidden`). Fermer une fonction (`false`) cache sa puce **et** le serveur refuse l'ordre ou l'acte (403). Le client lit le profil via `GET /api/profile`.

Vercel: *Production* → `PROFILE=demo`; *Preview* → `PROFILE=test` (tous les aperçus jouent alors la partie de test, plus celle de la démo). Une branche `test` donne une adresse fixe d'aperçu.

## Démo guidée (`lib/scenario.js`, `client/src/lib/guide.ts`)
Le profil nomme un scénario (`script: 'essex'`). L'invité est le baron d'Essex (U), seul; seuls marcher, réclamer (claim) et la bannière existent.
L'histoire vit dans l'état de la partie (`state.script`: `phase`, `t` = tours dans la phase, `run`, `cast`), le serveur la fait avancer à chaque résolution:
Un combat d'une armée contre une, puis un allié:
`march` (le guide suit 4 temps: 1. s'exercer à choisir, marcher et désélectionner avec l'armée du sud d'Essex (caméra au sud); 2. carte « Wiltshire arrive », caméra sur l'armée du Wiltshire; 3. caméra sur l'armée d'Essex sur son chemin, l'invité la fait marcher vers l'invasion; 4. fermer le tour, « Montre-moi » ouvre le tiroir. Tour 12: une armée du Wiltshire (V4) près de la frontière marche sur le château d'Essex; une armée d'Essex (U4) est entre les deux, l'invité doit la choisir et la faire marcher pour bloquer; le même tour, une armée du Sussex (c4), à la pointe de sa frontière nord, lève la bannière d'Essex) →
`rescue` (dès le tour 2, que l'invasion ait été arrêtée ou non: l'armée du Sussex (c4), sous la bannière d'Essex, va se placer à côté de l'armée d'Essex, au contact de l'invasion sans la recouvrir (fin du tour 2); au tour 3 elle marche exactement comme l'armée d'Essex, l'invasion est repoussée de ~1 d par tour sans être écrasée; fini quand elle est à 1 d dans ses terres) →
`retreat` (un tour: le Wiltshire se replie vers son château, le Sussex rentre; un ennemi au contact au début du tour casserait une réclamation) → `claim` (l'invité réclame une terre du Wiltshire, 2 tours) → `done` (l'Essex tient ½ d² de l'ancienne terre du Wiltshire).
Parcours simulé: 6 tours (T12 à T17), 4 à 5 minutes. Une armée qui en traverse une autre dont elle n'est pas au contact au départ l'écrase: les placements de `SCRIPTS.essex` (allyAt, flank) sont calculés pour cela.
- Les autres royaumes à moins de 17 d de la scène ne bougent pas; les autres font leur pas au hasard.
- `fresh: true`: l'écran-titre recommence toujours l'histoire; recharger la table la garde. Une seule partie démo pour tous: deux invités en même temps se gêneraient.
- `data/demo-state.json` est « posé » par `node tools/settle_demo_state.js` (à lancer une fois après `gen_demo_state.js`): un tour à vide range les terres que le générateur laisse en vrac. Sans cela le premier tour de l'invité durait deux fois plus que les suivants (98 s contre 45 s mesurés sur une machine lente; ~80 s sur Vercel).
- Tours rapides (profil `fastTurn`, démo et test seulement): le moteur (`lib/engine.js`, option `fast`) saute les passes qui rangent toute la carte (`absorb` ×2, `absorbSlivers`, `buildWall`, ~75 % d'un tour) quand les terres sont exactement celles que ces passes ont laissées au tour précédent (point fixe, empreinte `state.fix` rangée dans la partie; `data/demo-state.json` la porte déjà: `node tools/settle_demo_state.js --prime`). Dès qu'une terre change (une réclamation aboutit), les passes complètes tournent. Mesuré sur la démo: tours de 5 s au lieu de 21 s (14 s quand la réclamation aboutit), états **identiques** au moteur complet à chaque tour (graine fixée). `FAST_TURN=0` rétablit le moteur complet.
- Pendant qu'un tour se joue, un petit sablier animé s'affiche en haut de la table (tous les profils).
- Dans la démo guidée le bouton « Close the turn » est dessiné en haut à droite de l'écran (plus dans le tiroir/sablier, ni sur la carte du guide): il apparaît avec la carte « Close the turn », reste jusqu'à la fin de la démo, et fait place au sablier qui tourne pendant que le tour se joue (le guide descend sous le bouton tant qu'il est là). Le sablier garde le tour, l'échéance et le rejeu.
- Le client lit la phase et ce que l'invité a fait (sélection, ordres) pour choisir la carte du guide; il grise les puces et les accessoires pas encore ouverts.
- Points et seuils du scénario: en haut de `lib/scenario.js` (`SCRIPTS.essex`).

## Mode démo (présentation à un tiers)
Variables: `DEMO=1` (+ `DEMO_SEAT=U`, siège jouable: royaume côtier entouré de voisins). Pas de connexion: l'écran-titre (lettrine enluminée) appelle `POST /api/demo/start`, qui charge `data/demo-state.json` (partie au tour 12, 52 royaumes, terres étendues jusqu’à remplir l’aire de jeu, terres libres au-delà) si aucune partie n'existe, puis remet un jeton au siège de la démo. Un zoom d'ouverture mène du monde entier au château du joueur.
- Bouton **Clore le tour** (coin haut-droit): envoie les ordres de déplacement du joueur, `POST /api/demo/resolve` donne un pas aléatoire (≤ 2,5 d) à ~75 % des armées des 51 autres royaumes, résout (~35–40 s) et anime les déplacements. Revendications et constructions sont masquées.
- **⟲ recommencer** (haut-gauche): `POST /api/demo/reset` recharge l'état de départ.
- Régénérer l'état: `node tools/gen_demo_state.js 11 /tmp/s.json` (robots sur le vrai moteur, ~6 min) puis `node tools/grow_demo_land.js /tmp/s.json data/demo-state.json 5.5` (remplit l’aire de jeu par croissance bruitée; le 3e argument est la portée en d au-delà des terres de départ).
- Vercel: ajouter `DEMO=1`; les routes `/api/demo/*` n'existent pas sans cette variable. Ne pas laisser `DEMO=1` sur une vraie partie (le reset l'écraserait).
