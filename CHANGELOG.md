# Journal des versions

Chaque changement est poussé sur `main` (déploiement Render) avec un nouveau numéro de version et sa description ici.

## v0.130.0 (2026-12-27)
- Suspension par roue avec transfert de charge, butées et réactions aux vibreurs.
- Usure et température des pneus : grip, freinage et direction évoluent ; entretien à la borne, gratuit sur le circuit.
- Les chocs endommagent aussi le moteur, la boîte, la suspension, les freins et la direction, en plus des PV et des déformations.
- Aérodynamisme (traînée, downforce, portance), transmission (embrayage, différentiel) et moteur (charge, chaleur, couple, rupteur) enrichis.
- Usure agrégée et réparations synchronisées en multijoueur ; les vélos conservent leur propulsion humaine.
Vérifié : build Vite, audit complet du circuit, essais headless GT/4x4/moto/vélo, dérive, chocs, boîte manuelle, panne sèche et réparation solo/multijoueur / Non vérifié : longues sessions manuelles et synchronisation détaillée de chaque pneu entre clients.

## v0.129.3 (2026-12-27)
- Le disque du soleil et de la lune est maintenant plus petit et moins éblouissant, avec un halo doux qui ne sature plus l’écran.
- Vérifié : build Vite, audit complet du circuit et captures en regard direct et périphérique / Non vérifié : appréciation visuelle prolongée dans tous les réglages de qualité.

## v0.129.2 (2026-12-27)
- Le circuit Strasbourg Ring est maintenant éclairé en plein jour, avec un ciel plus dégagé, un brouillard plus léger et des lampes atténuées.
- Le soleil et la lune ont un halo plus large et moins éblouissant ; les rayons s’estompent progressivement quand on tourne la caméra au lieu de disparaître brutalement.
- Vérifié : build Vite, audit complet, captures diurnes, transition angulaire, conduite headless, test du shader lunaire et manche Strasbourg / Non vérifié : appréciation visuelle prolongée sur navigateur graphique et dans tous les réglages de qualité.

## v0.129.1 (2026-12-27)
- Le message « Circuit d’essai libre — choisissez un véhicule avec E » ne s’affiche plus en permanence : les invites apparaissent uniquement près d’un véhicule, d’une borne ou en conduite.
- Vérifié : build Vite, audit complet du circuit et tests headless loin des véhicules, près d’une voiture et en conduite / Non vérifié : contrôle manuel prolongé sur navigateur graphique.

## v0.129.0 (2026-12-27)
- Ajout de Strasbourg Ring, un circuit d’essai en libre circulation avec paddock, piste, skidpad, vibreurs et 17 véhicules.
- Conduite solo ou multijoueur avec la physique actuelle, réparation et plein gratuits, et retour automatique des épaves.
- Aucun zombie, aucune arme et aucun timer de course sur ce circuit ; la map Strasbourg survival est conservée.
- Vérifié : build Vite, audit circuit avec captures, conduite headless, réparation/épave, multijoueur et injections réseau zombie, démarrage d’une manche Strasbourg / Non vérifié : test manuel prolongé sur navigateur graphique et équilibrage complet de tous les véhicules.

## v0.128.0 (2026-12-26)
- **Mode Noclip (vol libre)** : permet de traverser murs, plafonds et sols pour explorer librement la carte (réservé au solo et à l'hôte).
- **Activation** : raccourci rapide **`F8`** en jeu ou bouton **`NOCLIP / VOL LIBRE (F8)`** dans le Menu Mods (**`F9`** → onglet `JOUEUR`), avec indicateur **`NOCLIP: ON/OFF`** dans l'en-tête.
- **Contrôles 3D** : déplacement suivant le regard (AZERTY/QWERTY et touches remappées pris en charge), **`Espace`** pour monter, **`Ctrl`/`C`** pour descendre, **`Maj`** pour accélérer (`26 m/s`, `× 2,2` avec Super Vitesse).
- **Sécurité** : désactive gravité, collisions, headbob, bruits de pas et dégâts de chute ; fait descendre proprement du véhicule si activé en conduisant ; replace automatiquement en surface si désactivé sous terre.
- Vérifié : build Vite (`13,50 s`), test headless Chrome (`F8`, montée `y=-0.1 → 4.8`, vol 3D `dz=-10.16 / dy=+6.15`, passage sous terre `-5.37`, retour surface `-0.1`, bouton et pill `NOCLIP: ON` du Menu Mods, `0` erreur console). / Non vérifié : ressenti caméra en partie complète et refus invité en co-op (`/mp`).

## v0.127.0 (2026-12-24)
- **Immeuble pilote aménagé (Marché-Neuf, à 20 m du départ)** : refonte complète de l'intérieur sur 3 niveaux (rez-de-chaussée, 1er et 2e étages) avant déploiement sur le reste de la ville.
- **Rez-de-chaussée — Café alsacien abandonné** : poutres apparentes ancrées sur pilastres en chêne, comptoir en noyer (caisse enregistreuse en laiton, machine à espresso, bouteilles, 3 tabourets de bar), étagère murale garnie, tableau menu, 3 tables bistrot avec chaises, tapis, appliques murales, caisse de soins et sacs de sable près de l'escalier payant.
- **Cage d'escalier retravaillée** : rampes inclinées continues en laiton, barreaux et lisses en fer, limons en chêne foncé, appliques de palier et linteau rouge signalant la porte de l'étage.
- **1er étage — Appartements** : couloir à tapis rouge, portes entrouvertes avec chambranles et poignées laiton, radiateurs et tableaux encadrés. Pièces dédiées : salon (canapé, table basse, bibliothèque, lampadaire), chambre (lit double, chevet, armoire), bureau, cuisine/salle à manger (frigo, étagère à conserves, table) et bibliothèque au fond.
- **2e étage — Dernier carré fortifié** : infirmerie de triage, couchages survivants, couloir à tapis olive et salle de commandement arrière (table tactique avec carte, punaises rouges, radio de campagne, lanterne, chaises, sacs de sable, caisse médicale et étagère de rations).
- **Corrections structurelles** : les meubles intérieurs utilisent un type de collision dédié (`furn`) afin que le système anti-encombrement ne scelle plus la porte d'entrée de l'immeuble ; les ornements de façade mitoyenne (balcons et linteaux qui traversaient les murs) sont désormais retirés à l'intérieur des immeubles fortifiés (`relief.cullInside`).
- Vérifié : build Vite (`10,74 s`), 10 captures intérieures headless (café, escalier, couloirs, salon, chambre, cuisine, dernier carré), `kb 0` actif (`demoted: false`), `spawnCalls: 252`, `triangles: 750 442`, `scenePrograms: 61` (`+3 PMREM`), `heapMB: 389,3`, `updateMedianMs: 0,5 ms`, `0` fuite/contournement/zone ou machine inaccessible/erreur console. / Non vérifié : `calls` rapporté à `371` par `map-audit.mjs` sur sa frame de shadow-refresh forcée (vs `252` en steady-state), FPS GPU réel, partie complète en co-op (`/mp`) et rendu sur Render.

## v0.126.1 (2026-12-22)
- **Refonte solide des hitboxes d'objets et corrections de bugs de gameplay** :
  - **Boîtes de collision solides orientées (`OBB`) dans `src/collision.js`** : `addBox` stocke désormais de vraies boîtes solides (`this.boxes`) en plus des segments de navigation/enjambement (`inBox`). Avant, entrer légèrement dans un coin d'objet (statue, caisse, voiture, chalet) pouvait pousser le joueur ou le zombie **vers l'intérieur** et le coincer ; désormais il est toujours repoussé **vers l'extérieur** (même à l'exact centre, `d2 <= 1e-8`). Les tirs descendants (`rayHit`) touchent aussi réellement le **dessus** des objets circulaires (barils, fontaines, kiosques) et des boîtes (caisses, voitures, comptoirs).
  - **Hitboxes au sol recalées sur les vraies dimensions 3D** (`src/realworld.js`, `src/district/dress.js`) :
    - **Râteliers à vélos** : alignement/rotation corrigé quand `wd.dist >= 5` (les vélos étaient alignés sur un angle et pivotés sur un autre, avec hitbox désaxée).
    - **Chalets du marché de Noël** : ajout du comptoir avant (`3,1 × 0,55 × 1,05 m`, auparavant traversable sur `0,55 m`).
    - **Statues** : socle carré réel `2,2 × 2,2 m` (avant : cercle `r = 1,2`, les 4 coins dépassaient de `0,36 m`).
    - **Voitures épaves** (`4,4 × 1,88`), **sacs de sable** (`2,2 × 0,48 × 0,76`), **jardinières** (`1,68 × 0,88 × 0,95`), **panneaux** (`1,36 × 0,26 × 2,32`), **kiosques** (`r = 1,42`), **poubelles** (`r = 0,28`).
  - **Barils explosifs & tirs** (`src/barrels.js`, `src/player.js`) : les zombies devant un baril bloquent désormais la balle avant qu'elle ne déclenche l'explosion ; les tirs à bout portant sur baril clampent `t2 >= 0` ; le lance-grenades teste désormais les obstacles dynamiques (rames de tram/train) pour placer son point de départ.
  - **Bonus & mouvement** (`src/main.js`, `src/player.js`) : les bonus lâchés (`spawnPowerup`) sont écartés horizontalement des murs/voitures/barils (`r = 0,45 m`) pour rester toujours ramassables, avec contrôle vertical resserré (`2,2 m`) ; correction du bug ligne 608 de `player.js` où `airT`, `jumpSprint` et `vy` étaient commentés par erreur sur le tram/train ; ajout d'un **coyote time** (`0,10 s`) au saut ; remplacement de `THREE.Clock` (déprécié dans Three.js `0.188.0`) par `performance.now()`.
- Vérifié : 6 tests unitaires Node de collision/OBB/top-cap verts ; `npx vite build` propre (`10,29 s`) ; `npm run audit -- --map strasbourg` (code `0`, `0` fuite, `0` contournement, `0` zone/machine inaccessible, `0` erreur, **285 appels**, **930 862 triangles**, **61 shaders de scène + 3 PMREM**, **384,4 Mo de RAM**, **0,5 ms** médiane).
- Non vérifié : session longue interactive sur navigateur réel, multijoueur `/mp` sur Render et sensations manette/souris en partie.

## v0.126.0 (2026-12-22)
- **Migration vers Three.js `0.188.0` et Phase 1 du moteur WebGPU / TSL** (opt-in via `?renderer=webgpu`, avec fallback automatique `WebGL2 · TSL` ; le rendu WebGL2 actuel reste actif par défaut sans régression) :
  - **Architecture lazy-loadée** (`src/webgpu/index.js`, `src/rendererMode.js`, `vite.config.js`) : les modules WebGPU/TSL sont chargés dynamiquement dans des chunks dédiés (`webgpu-engine` 14 Ko, `three-tsl` 25 Ko, `three-webgpu` 441 Ko) uniquement quand `?renderer=webgpu` est présent. Badge discret en bas à gauche affichant `WebGPU` ou `WebGL2 · TSL` et gestion propre de `onDeviceLost` (`&backend=webgl` disponible en secours explicite).
  - **Portage complet des shaders custom en TSL (`NodeMaterial`)** :
    - `src/webgpu/terrainNode.js` : relief `positionNode` remplaçant le patch global `THREE.Material.prototype.onBeforeCompile`.
    - `src/webgpu/skyNode.js` : ciel atmosphérique Rayleigh/Mie, nuages volumétriques à 2 couches auto-ombrés, étoiles masquées par les nuages, lune/soleil, lueur sodium et crête des Vosges.
    - `src/webgpu/groundNode.js` : pavés Poly Haven PBR, AO SDF murs/caniveaux, mousse, taches d'huile, ondes de pluie concentriques animées (`normalMap()`) et flaques miroir Fresnel prêtes pour SSR.
    - `src/webgpu/facadeNode.js` : atlas `DataArrayTexture` (`texture().depth()`), traces d'humidité, vitrages Fresnel et fenêtres émissives HDR.
    - `src/webgpu/miscNodes.js` : feuillage des arbres au vent, assombrissement ambiant des intérieurs et sang procédural des zombies.
  - **Pluie GPU Compute** (`src/webgpu/weatherCompute.js`) : simulation GPU de 12 000 traînées de pluie en boucle autour de la caméra via `instancedArray` + `.compute()`.
  - **Pipeline `THREE.RenderPipeline` natif** (`src/webgpu/postPipeline.js`) : **SSR** (reflets temps réel des bâtiments/fenêtres dans les flaques et l'Ill), **GTAO**, **Bloom HDR physique**, vignettage et micro-grain.
  - **Compatibilité propre** : garde-fous non destructifs dans `terrain.js`, `facadeAtlas.js`, `ground.js`, `trees.js`, `interiors.js`, `zombieSkin.js`, `fx.js`, `gpuOnly.js` et `graphics.js` (environnement équirectangulaire natif en WebGPU) ; `tools/map-audit.mjs` sépare les 3 programmes de pré-calcul `PMREM*` de Three.js `0.188.0` des programmes de scène.
- Vérifié : `npx vite build` réussi (10,49 s, chunks WebGPU/TSL isolés) ; rendu complet **`?map=strasbourg&renderer=webgpu&debug&backend=webgl` (`WebGL2 · TSL`)** vérifié en headless Chrome (`0` erreur, Place Kléber inspectée visuellement : pavés humides, flaques à ondulations concentriques, façades TSL, ciel volumétrique, arbres au vent, bloom HDR) ; démarrage **WebGPU natif** vérifié (`WebGPU`, `hasRain: true`, `hasPost: true`, `hasSSR: true`, `hasGTAO: true`, `0` erreur JS/TSL/SSR/ShaderMaterial) ; audit WebGL2 par défaut sur Strasbourg (`0` erreur, **254 appels**, **828 215 tris**, **61 shaders de scène + 3 PMREM**, **383,7 Mo de RAM**, **0,7 ms** médiane).
- Non vérifié : rendu final **WebGPU natif** sur GPU matériel réel (le pilote logiciel Dawn/SwiftShader de cette VM Linux perd le device Vulkan `Instance dropped in popErrorScope` au premier rendu lourd), fluidité FPS réelle SSR + GTAO + pluie GPU Compute en 1080p/1440p, `map-audit.mjs` non relancé après la mise à jour du compteur `scenePrograms`, et session longue interactive.

## v0.125.0 (2026-12-22)
- Refonte photoréaliste progressive dans Three.js (WebGL2) sans aucun shader programme ni appel de dessin supplémentaire en `Normale` :
  - **Sol et flaques animées** (`src/ground.js`, `src/realworld.js`) : conservation de la vraie `roughnessMap` scannée des pavés Poly Haven, usure des têtes de pavés, assombrissement chromatique humide, occlusion ambiante de contact renforcée (murs, caniveaux, mousse), légers reflets irisés d'huile et **ondes de pluie concentriques animées** orientées en espace caméra (`mat3(viewMatrix)`).
  - **Façades et vitrages Fresnel** (`src/facadeAtlas.js`) : traces d'humidité pluviale verticales, relief normal Sobel renforcé et reflets Fresnel réalistes sur les vitres tout en gardant la pierre mate.
  - **Eau de l'Ill** (`src/realworld.js`) : surface bleu-vert profond à fort reflet miroir Fresnel (`roughness: 0.04`, `metalness: 0.82`, `envMapIntensity: 2.2`).
  - **Ciel atmosphérique** (`src/sky.js`) : diffusion Rayleigh/Mie, nuages volumétriques à 2 couches avec auto-ombrage et liseré lumineux, étoiles scintillantes masquées par les nuages, halo lunaire et solaire affinés et lueur urbaine sodium rasante la nuit.
  - **Reflets d'ambiance PMREM et post-traitement cinéma en `Haute`** (`src/graphics.js`, `src/config.js`) : bande d'horizon urbaine, double lobe solaire/lunaire et nuages dans la PMREM ; **rayons volumétriques (god rays)** masqués par la profondeur vers le soleil/la lune, brume atmosphérique affinée, **aberration chromatique périphérique** subtile (centre net), **gouttes de pluie glissantes en bord de lentille**, micro-grain linéaire anti-banding, vignettage optique et passage au tone mapping **ACES Filmic** calibré (`exposure: 0.94`, bloom/halo adouci).
- Vérifié : `npx vite build` propre (9,95 s, 6 chunks, 0 avertissement) ; `npm run audit -- --map strasbourg` (code `0`, **252 appels**, **667 395 triangles**, **60 programmes**, **381 Mo de RAM**, **0,6 ms** médiane, `0` erreur) ; 6 captures headless Chrome (SwiftShader) inspectées visuellement avant et après calibrage (`Normale` nuit, `Haute` nuit/lune/flaques/jour/aube, `0` erreur JS/WebGL).
- Non vérifié : fluidité FPS réelle sur GPU matériel (notamment `Haute` en plein écran 1080p/1440p), partie longue interactive, mode multijoueur `/mp` sur Render et base Neon réelle.

## v0.124.0 (2026-12-20)
- **Découpage du bundle JS (`vite.config.js`)** : séparation en 6 chunks mis en cache indépendamment (`three-core` `688 Ko`, `three-addons` `76 Ko`, `vendor` `154 Ko`, `vehicles` `82 Ko`, `world-systems` `720 Ko`, et `index` réduit de `2,4 Mo` → **`692 Ko`** / `243 Ko` gzip), zéro avertissement de taille ni de dépendance circulaire au build.
- **Blocage de l'eau dans Krutenau (`src/district/index.js`)** : les polygones d'eau issus des tuiles OSM bloquent désormais la collision et la grille de navigation 1 m (tout en ignorant tout polygone recouvrant un point d'arrivée de pont).
- Vérifié : `npx vite build` sans avertissement (132 modules, 7,9 s) et `npm run audit -- --map strasbourg` (**code `0`**, **252 draw calls ≤ 300**, **667k triangles ≤ 1,5 M**, **60 shaders ≤ 60**, **388,5 Mo heap ≤ 400 Mo**, **0,6 ms médiane**, **0 fuite / 0 contournement / 0 erreur console**). Non vérifié : traversée manuelle des quais de Krutenau dans un navigateur avec rendu matériel.

## v0.123.0 (2026-12-20)
- **Finitions / camouflages d'armes dans l'Atelier `[T]`** (`src/config.js`, `src/weaponDisplay.js`, `src/player.js`, `src/gunsmith.js`) : 7 finitions déblocables par les statistiques de carrière (**Standard**, **Désert**, **Carbone**, **Cobalt**, **Cramoisi**, **Or royal**, **Émeraude** — `0` nouveau shader), prévisualisables au survol sur la platine 3D, appliquées en 1re personne (avec conservation des reflets Pack-a-Punch) et sauvegardées dans le profil / Neon PostgreSQL.
- **10 Succès & Trophées** (`src/config.js`, `src/account.js`, `server/accounts.mjs`) : *Premier sang*, *Chasseur de têtes*, *Survivant*, *Vétéran*, *Increvable*, *Exterminateur*, *Équipe soudée*, *Banquier*, *Armurier* et *Évasion*, avec toast de déblocage en partie, grille dédiée dans `PROFIL & CARRIÈRE` et synchronisation `profile.achievements` / `profile.trophies` sur Neon (fusion par union sans perte).
- **Classement avancé triable** (`server/accounts.mjs`, `src/account.js`) : nouveaux filtres `XP`, `MANCHE MAX`, `ÉLIM.` et `VICTOIRES` dans l'onglet `CLASSEMENT` (`GET /api/account/leaderboard?sort=...`).
- Vérifié : `npx vite build`, tests API `/api/account/*` (`PHASE 3 SERVER API ALL PASS` : sauvegarde camo/succès, tri sur les 4 clés), test E2E headless Chromium (`PHASE 3 E2E ALL PASS` : 7 boutons camo, équipement Cobalt, refus du camo Émeraude verrouillé, grille Succès & Trophées, 4 filtres classement, `0` erreur console/page). Non vérifié : base Neon PostgreSQL distante (`DATABASE_URL`) ni session complète multi-manches manuelle.

## v0.122.0 (2026-12-20)
- **4 variantes visuelles de zombies sur le modèle `.glb`** (`src/zombie.js`, déterministes via `hashId(z.id)` donc synchronisées en co-op sans coût réseau ni nouveau shader) : `civil` (4 teintes distinctes), `sprinter` (plus fin, teinte rougeâtre chaude), `brute` (carrure massive + casque anti-émeute ajusté et partagé en cache), et `hazmat` (olive/jaune contaminé légèrement lumineux, lisible de nuit). Les hitboxes osseuses (`mixamorigHead` / `mixamorigSpine1` / jambes) restent strictement alignées.
- **Audio zombies & impacts enrichis** (`src/audio.js`, `src/main.js`, `public/sfx/LISEZMOI.txt`) : micro-variations de pitch/filtrage sur `hit()` et `kill(head)` (craquement net sur tir à la tête), **4 profils vocaux distincts** pour `groan(volume, variant)` adaptés à chaque variante, et chargeur optionnel de bruitages courts (`sfx.loadSample(name, url)`) avec repli transparent sur la synthèse Web Audio et zéro requête 404.
- Vérifié : `npx vite build`, chargement WebGL headless Chrome de 8 zombies avec contrôle visuel des 4 variantes et du casque `brute` recalé (`zombie_variants.png`, `zombie_helmet_fix.png`), `programs: 60` inchangé et `0` erreur console/page. Non vérifié : écoute audio réelle sur enceintes et partie complète multi-manches.

## v0.121.0 (2026-12-20)
- Optimisation majeure des véhicules (`src/vehicleModels.js`) : ajout de `batchVehicle()` qui fusionne par matériau les maillages statiques à l'intérieur de chaque pivot mobile (`body`, `wheels`, `steer`, `volant`) et désactive les ombres sur les petits éléments (`rayon < 0,28 m`). Les SUV et voitures passent de ~280 à ~49 maillages (motos ~18–20), divisant par deux le nombre d'appels GPU sur la Place Kléber (**551 → 274 draw calls**, sous le budget `≤ 300`).
- Fiabilisation des mesures et hygiène console : `warmUpload` (`src/gpuOnly.js`) préserve les compteurs `renderer.info.render` lors du préchauffage des tuiles en arrière-plan, `tools/map-audit.mjs` mesure une vraie image complète avec ombres, et `index.html` embarque un favicon SVG inline (suppression de l'erreur `404` console).
- Vérifié : `npm run audit -- --map strasbourg` (**code `0`**, **274 draw calls ≤ 300**, **851k triangles ≤ 1,5 M**, **60 shaders ≤ 60**, **379,8 Mo heap ≤ 400 Mo**, **0,5 ms médiane**, **0 fuite / 0 contournement / 0 erreur console**), inspection visuelle de la 3e personne `[P]` (`avatarVisible: true`, `hasCharGlb: true`), hitboxes osseuses `.glb` zombies actives (`mixamorigHead`/`mixamorigSpine1`), API `/api/account/*` (sanitisation Strasbourg-only, trophées, classement) et relais WebSocket `/mp` (`WS RELAY ALL PASS`). Non vérifié : session complète manuelle jusqu'au boss final, base Neon PostgreSQL distante (`DATABASE_URL`) et multi-onglets live sur Render.

## v0.120.3 (2026-12-20)
- Suppression complète de la carte **Citadelle de Besançon / La Boucle** du dépôt (`src/citadelle/`, `public/data/citadelle.json`, `tools/fetch-citadelle.mjs`) et du helper `installCustomTerrain` devenu inutilisé (`src/terrain.js`).
- Nettoyage des restes de sélection multi-cartes dans `src/config.js`, `src/main.js`, `index.html`, `src/account.js`, `server/accounts.mjs`, `tools/map-audit.mjs` et la doc des agents/skills (`AGENTS.md`, `.claude/`).
- Vérifié : `git grep` sans référence résiduelle active à `citadelle` / `besancon` / `doubs`, `node --check` sur `server/accounts.mjs` et `server/rooms.mjs`, et `npx vite build` réussi (132 modules, 0 erreur). Non vérifié : lancement interactif complet dans un navigateur ni tests réseau multijoueur / Neon DB.

## v0.120.2 (2026-12-09)
- Refonte des 9 modèles 3D (`.glb` du zombie et des 8 personnages) : suppression complète des pics aux épaules, des pincements/coupures sous le menton et du halo clair de détourage sur les visages et épaules ; ajout d'un os `Neck` (`Spine1 → Neck → Head`), d'épaules sphériques continues ancrées dans le torse, de mains/bottes sculptées et de cartes normales + rugosité PBR intégrées (~510–625 Ko par modèle).
- Correction d'échelle de Picsou et des variantes de taille (`characterModel.js` normalisé à `1,76 m` avant l'échelle `Avatar.root`) pour que l'arme se place dans les mains et non devant le visage.
- Refonte complète des hitboxes des zombies (`zombie.js`, `zombieSkin.js`, `zombieModel.js`) : `hitHead` (`r = 0,165 m`) et `hitTorso` verrouillés directement sur les os `Head` et `Spine1` du squelette `.glb` (et `hitLegs` séparée, désactivée chez les rampants), suppression de la boîte géante (`1,0 × 1,65 × 0,8 m`) qui bloquait le bas du visage et dépassait dans le vide ; ajustement du rayon en 3e personne (`player.js`, `dist - 0,25 m`) pour toucher à bout portant.
- Vérifié : build `npx vite build`, contrôle visuel WebGL headless Chrome de l'ensemble des 9 modèles en posture de combat + filaire des hitboxes (`v2_inspect.png`) et tests raycast (`headHitHead: true`, `bodyHitIsBody: true`, `sideAirMissed: true`). Non vérifié : session complète interactive en direct dans le navigateur.

## v0.120.1 (2026-12-08)
- Nettoyage : suppression du dossier temporaire de profil navigateur (`http:/...`) inclus par erreur dans la publication précédente, sans impact sur le jeu.
- Vérifié : `git diff` ne contient plus aucun fichier temporaire ni capture d'écran, et `npx vite build` passe sans erreur. Non vérifié : relance interactive du jeu complet.

## v0.120.0 (2026-12-08)
- Vue à la 3e personne à pied : bascule instantanée avec la touche `P` (reconfigurable dans les contrôles) ou via Options → Caméra (`CAMÉRA À PIED : 3E PERSONNE`), avec réglage mémorisé (`thirdPerson`).
- Caméra à l'épaule droite (`+0,42 m`) avec collision multi-rayons contre les murs, le sol et le plafond, rapprochement en visée (clic droit) et retour automatique en vue lunette à la 1re personne avec les optiques complètes (ACOG / ×4 / Sniper).
- Rendu et animation du personnage complet à pied (marche, sprint, accroupi, à terre, enjambement, tir, rechargement, coup de couteau, vision nocturne), viseur central conservé et tirs/mêlée/grenades recalés hors du modèle du joueur.
- Vérifié : build Vite (`npx vite build`), test unitaire Node de `RideCam` (distances 2,15 m / 1,35 m, bornage mural, retour lunette, reset) et capture WebGL headless Chrome de 4 postures (debout, visée ADS, sprint+tir, accroupi+NVG) avec contrôle de `#btnThirdPerson` et de la touche `P`. Non vérifié : partie complète interactive en direct dans le navigateur.

## v0.119.0 (2026-12-08)
- **Nouveaux modèles 3D réalistes (`.glb`) intégrés dans le jeu** : remplacement des silhouettes procédurales par des modèles 3D sculptés, riggés et texturés (`3 442` triangles, `1` seul `SkinnedMesh` / draw call par entité, `~300 Ko` par modèle) pour le **zombie** (`public/models/zombie.glb`) et les **8 personnages jouables** (`public/models/characters/{marc,lea,karim,chloe,lucian,picsou,klukai,harry}.glb`).
- **Chargeurs `GLTFLoader` + synchronisation d'animations** (`src/zombieModel.js`, `src/characterModel.js`, `src/zombie.js`, `src/characters.js`, `src/main.js`) : préchargement parallèle au démarrage avant `precompileShaders()`, normalisation d'échelle/orientation, alignement quaternion exact des bras A-pose/T-pose sur l'IK des armes et les poses zombies (marche, course, rampant, attaque, fenêtre, mort, headshots), rendu des portraits du menu après préchargement (`renderPortraits` avec `ACESFilmicToneMapping` et cadrage adapté à Picsou), et repli automatique sur les modèles procéduraux si un `.glb` est absent.
- Vérifié : build de production (`npx vite build`, `137` modules, `9` fichiers `.glb` présents dans `dist/models/` pour `2,7 Mo` au total), chargement réel via `GLTFLoader` + `SkeletonUtils` et rendu WebGL Three.js headless de tous les 8 personnages jouables (`renderPortraits`) et du zombie sous plusieurs angles (`0` erreur console/exception, inspection visuelle de `glbs_preview_final.png`), et tests unitaires Node de synchronisation des os (`zombieModel.js` et `characterModel.js`). / Non vérifié : session complète multi-manches à Strasbourg sur GPU matériel et partie multijoueur en direct sur le relais Render (le rendu logiciel SwiftShader du monde complet Strasbourg n'a pas été laissé jusqu'au bout du `precompileShaders`).

## v0.118.1 (2026-12-05)
- **Retour exclusif sur Strasbourg** : retrait de l'accès en jeu à la carte Besançon / Citadelle (masquage du sélecteur de carte sur l'écran d'accueil et de la fiche Besançon dans le profil, verrouillage de `resolveCurrentMap()` sur `strasbourg` avec réinitialisation automatique d'un éventuel `localStorage.zombie_map`, et blocage des bascules via URL `?map=citadelle` ou salon multijoueur).
- **Conservation complète dans le dépôt GitHub** : tous les fichiers de Besançon / Citadelle (`src/citadelle/*`, `public/data/citadelle.json`, `tools/fetch-citadelle.mjs`, `CITADELLE_SECTOR` dans `src/config.js`) ainsi que les stats historiques de compte sont conservés intacts dans le dépôt pour une éventuelle réactivation ultérieure.
- Vérifié : build de production (`npx vite build`), démarrage headless sur `/?map=citadelle&debug` avec `localStorage.zombie_map = 'citadelle'` confirmant la redirection immédiate sur `GRANDE ÎLE — STRASBOURG` (`34` zones, `234` draw calls, `mapPicksHidden: true`, `0` bouton Besançon, `0` erreur console/WebGL) et inspection visuelle de la capture d'écran. / Non vérifié : session multijoueur en direct sur le relais Render et partie complète jusqu'au boss final.

## v0.118.0 (2026-12-05)
- **Toute la Boucle de Besançon délimitée par le Doubs et ses 7 ponts** : la carte couvre désormais l'intégralité de la boucle historique (`1,57 km²`, `18 zones` jouables, `4 188` bâtiments dont `4 074` calibrés IGN BD TOPO), naturellement bordée par **le Doubs**, le **Bassin de la Gare d'Eau**, des **parapets de quai en pierre de Besançon** (`1,15 m`, tirs possibles par-dessus) et **7 ponts franchissables jusqu'à leur barrage militaire de quarantaine** (`Pont Battant`, `Pont Robert-Schwint`, `Pont de la République`, `Pont de Bregille`, `Pont de Chardonnet`, `Pont Canot` et `Pont Charles-de-Gaulle`).
- **4 nouveaux secteurs dans la Boucle (18 zones au total)** : `Grande Rue & Place du 8-Septembre`, `Beaux-Arts & Pont Battant` (fontaine de la Place de la Révolution), `Quai Veil-Picard & Pont Canot`, et `Parc de la Gare d'Eau & Chamars` (kiosque et troisième Pack-a-Punch), avec carte tactique `[M]` complète mettant en évidence le Doubs et les 7 ponts.
- **Élimination des murs invisibles** (5 causes corrigées) :
  - `detailCull.addMesh` tient désormais compte de l'altitude réelle `terrainY` : les portes payantes (`gateBatch`), façades basses et intérieurs du centre-ville à `-16 m` ne disparaissent plus du frustum quand on s'en approche.
  - Correction des arbres (`th` au lieu de `h`, + `patchObject` automatique dans `treesApi.setMode` et support du shader de feuillage dans `terrain.js`) : les centaines d'arbres de la Citadelle et de la Boucle sont visibles et posés au sol au lieu de créer des troncs invisibles ou des cimes flottantes.
  - Désactivation du frustum culling CPU obsolète (`y = 0`) sur les machines, stations de munitions, armes murales et décors déplacés à `-16 m`.
  - Suppression du périmètre arbitraire `DOWNTOWN_POLY`, filtrage des bâtiments surélevés/auvents (`roof`, `bridge`, `carport`, `min_height`/`min_level`) et des murets OSM hors Citadelle.
  - Grille de navigation étanche (`NAV_CELL = 1,0 m`, `NAV_MARGIN = 0,56 m`) supprimant les micro-fuites entre cases de murs.
- Vérifié : build de production (`npx vite build`), audit automatisé complet `npm run audit -- --map citadelle --shots` (`code 0`, `18` zones, `30` portes, `0` erreur console/WebGL, `0` fuite, `0` contournement, `0` zone ou machine inaccessible, `0` bâtiment creux non sécurisé, `282` draw calls, `622 170` triangles, `42` shaders, `255 Mo` de heap JS, médiane `game.update` `0,3 ms`), vérification dédiée de la visibilité de chaque porte payante fermée en centre-ville (`y = -16 m`), et inspection visuelle des 8 captures d'écran + carte tactique `[M]`. / Non vérifié : traversée complète à pied de chaque ruelle de la Boucle sur une partie multi-manches manuelle et session multijoueur en direct sur Render.

## v0.117.0 (2026-12-05)
- **Centre-ville historique de Besançon en contrebas (`La Boucle`)** : la carte Citadelle s'étend désormais en contrebas à `-16 m` d'altitude via une descente progressive continue le long de la **rue des Fusillés de la Résistance** (relief réel multi-altitudes, Doubs à `-17,4 m`), avec **4 nouveaux secteurs jouables** (`Montée de la Citadelle`, `Quartier Saint-Jean`, `Porte Noire & Square Castan`, `Place Victor-Hugo & Granvelle`, soit **14 zones** au total) et un second **Pack-a-Punch** sur la Place Granvelle.
- **Monuments et repères bisontins** : **Porte Noire** reconstruite en arc de triomphe gallo-romain traversable sur la rue de la Convention (pilastres corinthiens, clé de voûte, attique et éclairages), **Cathédrale Saint-Jean**, colonnade gallo-romaine du **Square Castan**, fontaine et esplanade de la **Place Granvelle**, et barricades de quarantaine militaires en périphérie.
- **Améliorations de la Citadelle** : percée et encadrement monumental de la **Porte de la Ville** (herse en fer forgé, jambages Vauban et plaque lumineuse) reliant le Front Saint-Étienne à la descente vers la ville, lanternes de belvédère sur les remparts nord-ouest, panneaux directionnels lisibles en français (sans troncature par frustum culling en contrebas) et carte tactique `[M]` étendue à toute la boucle.
- **Données OSM + IGN BD TOPO élargies** (`tools/fetch-citadelle.mjs`) : 1 044 bâtiments (1 017 calibrés IGN), 202 murs/remparts, 43 passages et 897 tronçons de voirie, avec intérieurs visitables sélectionnés sur le plateau plat du centre-ville.
- **Audit QA et performances** : `tools/map-audit.mjs` adapté aux cartes multi-altitudes (8 points de vue Citadelle + centre-ville).
- Vérifié : build de production (`npx vite build`), audit automatisé complet `npm run audit -- --map citadelle --shots` (`0` erreur console/WebGL, `0` fuite de zone, `0` contournement de porte, `0` zone ou machine inaccessible, `0` intérieur creux non sécurisé, `227` draw calls, `309 604` triangles, `42` shaders, `255 Mo` de heap JS, médiane `game.update` `0,3 ms`), inspection visuelle des 8 captures d'écran + carte tactique `[M]`. / Non vérifié : partie complète multi-manches manuelle au clavier/souris et session multijoueur temps réel sur le relais Render.

## v0.116.1 (2026-12-05)
- Suppression de `CLAUDE.md` et centralisation des règles, budgets et directives de rendu dans `AGENTS.md`.
- Attribution d'un modèle optimal par agent selon la tâche : `claude-haiku-4-5` (`flash_lite`/`flash`) pour `explorer` et `map-qa-tester`, `claude-sonnet-5-5` (`flash`) pour `gameplay-coder`, `gui-test-debugger` et `playtest-bug-hunter`, et `claude-opus-5-5` (`pro`) pour `game-designer` et `map-builder`.
- Mise à jour de tous les agents (`.claude/agents/*.md`) et de `tools/perf-probe.js` pour pointer vers `AGENTS.md`.
- Vérifié : `rg` (aucune référence restante à `CLAUDE.md`), `npx vite build`, et publication via `tools/ship.mjs`.
- Non vérifié : exécution d'une partie complète ou invocation directe de chaque sous-agent dans un IDE externe.

## v0.116.0 (2026-12-05)
- Ajout des agents spécialisés `map-builder` et `map-qa-tester`, de la compétence `map-audit` et du script `npm run audit` (`tools/map-audit.mjs`) qui contrôle automatiquement les fuites de zones portes fermées, les contournements de portes payantes, les bâtiments creux sans intérieur, la continuité des escaliers et les budgets GPU/CPU.
- Citadelle — zéro ouverture creuse ni contournement : encadrement en pierre de toutes les brèches de remparts/murs, synthétisation de passages voûtés fermés sous les porteries, chaînage des chemins/tunnels et verrouillage de `chooseDoor` sur les bâtiments traversés par un tunnel (corrige la fuite `Caserne Ouest` et débloque les 8 zones de surface + 2 sous-sols).
- Citadelle — escaliers lisibles & trémies dégagées : marches rainurées antidérapantes à fort contraste giron/contremarche avec nez de marche lumineux ambre, mains courantes fer/néon sur chaque escalier, et soustraction exacte des trémies sur les pelouses et allées.
- Citadelle — décorations historiques Vauban : ajout par batching statique GPU-only des canons en bronze avec boulets, guérites octogonales, fontaines, mâts/drapeaux, abris de commandement, jardinières, bancs et caisses tactiques dans chaque cour.
- Vérifié : `npx vite build`, audit headless `npm run audit -- --map citadelle` (0 fuite, 0 contournement, 0 zone/machine inaccessible, 0 bâtiment creux, 192 draw calls, 143 396 tris, 182.9 MB heap, 0.3 ms update, 0 erreur) avec 5 captures inspectées, et `npm run audit -- --map strasbourg` (0 fuite, 0 contournement, 0 erreur).
- Non vérifié : partie complète manuelle à plusieurs vagues ni test réseau relais sur cette passe ; sur `strasbourg` (carte non modifiée), `perf.calls` brut au spawn debug dépasse le seuil de 300 appels GPU (488).

## v0.115.0 (2026-12-05)
- **Persistance anti-redémarrage Render + Neon PostgreSQL (`server/accounts.mjs`, `render.yaml`, `.env.example`)** :
  - Secret de session dérivé de façon déterministe de `DATABASE_URL` (si `AUTH_SECRET` n'est pas défini manuellement) : les sessions JWT ne sont plus invalidées quand le serveur Render redémarre ou sort de veille.
  - Migration SQL automatique (`ALTER TABLE zombie_accounts ADD COLUMN IF NOT EXISTS profile JSONB`) pour sauvegarder l'intégralité du profil dans Neon : XP, stats globales, **records par carte** (Strasbourg & Besançon), historique (12 parties), personnage préféré, emblème, bio, trophées, réglages (`zombie_settings`) et touches (`zombie_keybinds`).
  - Ajout de `render.yaml` (Blueprint Render prêt à l'emploi avec `DATABASE_URL` Neon + `AUTH_SECRET` + `healthCheckPath: /api/account/health`) et `.env.example`.
- **Sauvegarde résiliente & zéro perte côté client (`src/account.js`, `src/main.js`)** :
  - Double miroir `localStorage` (`zombie_account_v1` + `zombie_account_backup_v2`), synchronisation automatique sur changement d'options (`saveSettings`), changement de manche, passage de niveau, toutes les 45 s si modifié, et flush garanti via `fetch(..., { keepalive: true })` à la fermeture ou au masquage de l'onglet (`pagehide` / `visibilitychange`).
  - Téléchargement & restauration en 1 clic d'un fichier de sauvegarde complet **`.json`** (`⬇ TÉLÉCHARGER (.JSON)` / `⬆ RESTAURER UN FICHIER (.JSON)`) en plus du code portable `ZS1:`, avec fusion intelligente sans perte.
  - Bandeau d'état serveur dans l'onglet *Compte & Sauvegarde* indiquant immédiatement si **⚡ Neon PostgreSQL** est actif ou si le serveur tourne sur le stockage JSON temporaire.
- **Profil enrichi & sécurité** :
  - Personnalisation du profil (**13 emblèmes** + **devise / bio** affichés sur l'accueil, la modale et le classement).
  - Cartes **🗺 Records par carte** (*Strasbourg — Grande Île* & *Besançon — Citadelle Vauban*).
  - Changement de mot de passe (`POST /api/account/password`) directement depuis *Compte & Sauvegarde*.
- Vérifié : build Vite (`npx vite build`, 130 modules, 8,85 s), test d'intégration Node complet de `server/accounts.mjs` (`/health`, `/register`, `/sync` avec `bio`/`emblem`/`mapStats`/`trophies`, `/password`, `/login` nouveau mot de passe, `/leaderboard`), et test Playwright headless Chromium sur l'interface Profil & Compte (création de compte, personnalisation emblème/bio, export/import `.json`, changement de mot de passe, double miroir `localStorage`, inspection visuelle de `profile_modal.png` et `auth_modal.png`, **0 erreur console/page**). Non vérifié : connexion vers une vraie base Neon distante (aucune `DATABASE_URL` dans cette VM) et redémarrage réel sur Render.com.

## v0.114.0 (2026-12-05)
- **Base de données Neon PostgreSQL & Classement global (`server/accounts.mjs`, `src/account.js`)** : intégration officielle de `@neondatabase/serverless` activée automatiquement dès que `DATABASE_URL` (ou `NEON_DATABASE_URL`) est renseignée sur Render (création automatique de la table `zombie_accounts` + index XP, bascule transparente sur `.data/accounts.json` en local), ajout des endpoints `/api/account/health` et `/api/account/leaderboard`, badge `⚡ Neon DB`, suivi de la carte jouée (`⛪ Strasbourg` / `🏰 Besançon`) dans l'historique et nouvel onglet **🏆 Classement** dans la fenêtre Compte.
- **Ambiance & éclairages Néon tactiques sur la Citadelle (`src/citadelle/materials.js`, `src/citadelle/basements.js`, `src/citadelle/index.js`)** :
  - **Sous-sols voûtés néon** : tubes lumineux au plafond et rails de guidage au sol (cyan `#00e5ff` dans les *Casemates*, violet `#b84dff` dans l'*Arsenal* avec pulsation douce), contraste chaud/froid avec les appliques ambre, et **Sanctuaire néon Pack-a-Punch** (estrade en pierre, halo au sol cyan/violet, 4 pylônes lumineux et anneau plafonnier).
  - **Surface & portiques d'escaliers néon** : portiques métalliques illuminés au-dessus des 3 accès souterrains avec marches balisées ambre, panneaux de portes émissifs (`emissiveMap` + bordures néon), barres de verrouillage néon sur les grilles fermées, arches Vauban éclairées et plans 2D `[M]` relookés façon blueprint néon.
- **Refonte PBR Vauban & optimisation GPU-only** : génération procédurale de textures PBR pierre de taille Vauban + normal map Sobel + roughness map pour les remparts, merlons/créneaux, corniches et piliers, dalles humides à reflets spéculaires dans les sous-sols, couvertures militaires (sacs de sable et caisses), recadrage des spawns de la *Cour d'Honneur* loin des garde-corps et fusion de toute la géométrie statique par matériau (`gpuOnly`, `matrixAutoUpdate = false`).
- Vérifié : build Vite (`npx vite build`, 130 modules), test Node des routes `/api/account/health`, `/api/account/register`, `/api/account/me` et `/api/account/leaderboard` (mode fallback JSON, stockage `map: citadelle` validé), exécution Chromium headless sous SwiftShader sur `?map=citadelle&debug` avec inspection visuelle des 3 captures (surface, sanctuaire néon Pack-a-Punch, plan `[M]` souterrain), **0 erreur console/page** et budgets perf améliorés (**193 draw calls** en surface / **207** en sous-sol `≤ 300`, **97k–116k triangles** `≤ 1,5 M`, **41 shaders** `≤ 60`, **128,1 Mo JS Heap** `≤ 400 Mo`, `game.update` **0,4 ms médiane**). Non vérifié : connexion réelle vers une instance Neon PostgreSQL distante (aucune variable `DATABASE_URL` configurée dans la VM de test) et rendu bloom sur GPU matériel.

## v0.113.0 (2026-12-05)
- **Nouvelle carte jouable : Citadelle Vauban de Besançon (`?map=citadelle`)** : reconstitution réelle issue des données OpenStreetMap et IGN BD TOPO (`tools/fetch-citadelle.mjs` → `public/data/citadelle.json`, 191 bâtiments dont 174 calibrés en hauteur IGN, remparts Vauban percés par 20 passages et 5,6 m de trouée piétonne), structurée en 10 zones au rythme nerveux (8 zones de surface du Front Saint-Étienne au Bastion de la Reine + 2 zones souterraines).
- **Sous-sols voûtés de la Citadelle (-4,2 m)** : deux vastes ensembles reliés (*Casemates du Front Royal* et *Souterrains de l'Arsenal*), accessibles par 3 escaliers en pierre creusés dans la cour et une galerie souterraine à débloquer (1 500 pts), éclairés aux torches avec piliers de pierre, voûtes, bornes NVG, caisse à munitions, atouts et **Pack-a-Punch** dans l'Arsenal.
- **Survie classique complète** : portes payantes de surface et souterraines, 3 bâtiments fortifiés visitables multi-étages avec escaliers et barricades de fenêtres, barils explosifs, 10 caisses de munitions, 22 armes murales, 10 emplacements de boîte mystère et les 16 machines d'atouts (100 % compatible en co-op via relais `server/rooms.mjs` avec basculement automatique vers la bonne carte à la jointure d'un salon).
- **Sélecteur de carte sur l'écran titre & carte 2D multi-niveaux** : choix direct entre **⛪ Strasbourg** et **🏰 Besançon** sur l'accueil (mémorisé en `localStorage` et via `?map=`), affichage de la zone souterraine dans le HUD et plan 2D `[M]` commutant automatiquement vers le plan filtré des sous-sols sous `-1,5 m`.
- **Correctifs moteur multi-étages/sous-sols (`src/zombie.js`, `src/hud.js`, `src/main.js`)** : apparition des zombies au niveau du sol souterrain (`-4,2 m`), sélection des spawns au sol en sous-sol sans tentative par les fenêtres de surface, détection de proximité verticale sur les interactions (`≤ 2,4 m`) et séparation surface/sous-sols sur la carte `[M]`.
- Vérifié : génération de `public/data/citadelle.json`, `npx vite build` (129 modules, succès en 9,70 s), exécution réelle headless Chromium (SwiftShader) de Strasbourg (`?map=strasbourg&debug`, 34 zones, 90 portes, 30 keyBuildings, bascule Besançon → Strasbourg fonctionnelle) et de la Citadelle (`?map=citadelle` et `?map=citadelle&debug` : 15 portes, 3 bâtiments clés, 12 barricades, 20 intérieurs, 22 armes murales, Pack-a-Punch en zone 9, descente d'escalier `0 → -4,2 m`, spawn zombie souterrain en région 2 à `y = -6,2`, HUD zone `Souterrains de l'Arsenal`, carte `[M]` filtrée sous-sols, **233 draw calls ≤ 300**, **79 731 triangles ≤ 1,5 M**, **40 shaders ≤ 60**, **128,9 Mo JS Heap ≤ 400 Mo**, **`game.update` médiane 0,3 ms**, **0 erreur console/page**), plus `node tools/make-docs.mjs` et re-build via `tools/ship.mjs`. Non vérifié : session complète de plusieurs manches jouée à la main au clavier/souris avec rendu matériel, multijoueur WebSocket bout-en-bout entre deux clients sur cartes différentes et vérification de `server/rooms.mjs` en partie réseau active.

## v0.112.0 (2026-11-21)
- **Plafonnement FPS et veille CPU/GPU dans les menus** : ajout du bouton `LIMITE FPS` dans les Options (`30 / 60 / 120 / Illimité`, **60 FPS par défaut** pour éviter le rendu 144+ Hz inutile), bridage automatique à **15 FPS** (sans recalcul des ombres) sur l'écran titre, en pause solo et dans l'Atelier `[T]`, et mise en pause complète du rendu quand l'onglet est caché (`document.hidden`).
- **Musiques OGG en streaming `<audio>` (-150 à -250 Mo de RAM)** : les pistes personnalisées (`jeaux_davide.ogg`, `midnight_lurch.ogg`) sont désormais lues via `HTMLAudioElement` + `MediaElementAudioSourceNode` (sonde légère `HEAD`) au lieu d'être entièrement décompressées en PCM float32 via `decodeAudioData`, avec pause automatique si l'onglet est masqué.
- **Réduction massive de la VRAM et du temps de chargement** : atlas façades optimisé en `640×512` (hauteur puissance de 2, **-33 % VRAM** + chargement divisé par deux : 5,9 s → 2,7 s), `pixelRatio` plafonné à `1,5` max en *Haute*, MSAA réduit à `2×` et recalcul des ombres *Haute* 1 image sur 2 (`shadowEvery: 2`).
- **Optimisations CPU par image et discipline permanente** : regroupement hiérarchique des tuiles de relief dans des `THREE.Group` statiques (`warmUpload` compatible parents cachés), `matrixAutoUpdate = false` sur les props statiques, fast-path booléen sur `Material.prototype.onBeforeRender`, garde sur les écritures CSS `vignette`/`nukeflash` dans le HUD, et règles CPU/RAM inscrites de façon permanente dans `AGENTS.md`.
- Vérifié : build Vite (`npx vite build`), profilage `perf-probe` + `perf-breakdown` en `1280×720` sur Grande Île (JS Heap **403 → 354 Mo** après GC, chargement **5,9 s → 2,7 s**, **700k triangles**, **253 draw calls**, **58 shader programs**, **0 erreur console/WebGL**), validation du tampon SSAO en *Haute* (`min 0,118`, `avg 0,896`, `24,7 %` occlus) et inspection visuelle de la capture *Haute*. Non vérifié : mesure RAM totale du processus GPU Chrome et % CPU en temps réel sur le PC de l'utilisateur (audio streaming et limite FPS sur écran 144 Hz).

## v0.111.0 (2026-11-21)
- **Refonte PBR des façades de Strasbourg (0 draw call et 0 shader en plus)** : l'atlas de façades génère désormais des normal maps tangentielles (filtre Sobel 3×3) et une carte PBR rugosité/métal/micro-AO ; toutes les fenêtres deviennent des vitres réfléchissantes à effet Fresnel avec profondeur d'intérieur et embrasures ombrées, tandis que la pierre, le crépi et les colombages gagnent un micro-relief marqué.
- **Sol, pavés et trottoirs plus réalistes** : ajout d'une occlusion ambiante de contact (SDF) au pied de chaque immeuble et dans les caniveaux, micro-normales directionnelles sur les pavés, usure lisse sur les têtes de pavés et reflets Fresnel sur les flaques et pavés humides.
- **Éclairage, tone mapping `AgX` et SSAO WebGL2 (qualité Haute)** : rééquilibrage du contraste soleil/ombres en journée (fini le rendu plat surexposé), passage au tone mapping filmique `AgX`, reflets d'environnement PMREM enrichis (nuages et soleil de jour, sodium la nuit), et ajout en qualité *Haute* d'une passe SSAO demi-résolution depuis le `DepthTexture` natif (0 appel géométrique supplémentaire) avec flou bilatéral respectant les arêtes, perspective atmosphérique lointaine et micro-netteté.
- **Mobilier urbain détaillé & optimisation géométrique (-17 % de triangles)** : voitures avec pare-chocs, calandre, rétroviseurs, vernis et vitres réfléchissantes, grès et béton texturés ; simplification des poubelles (-86 % de triangles) et sacs de sable (-50 %), découpe spatiale (320 m) des props nombreux pour le frustum culling et distance de coupure dédiée (42 m) sur les chaînages d'angle (`relief:quoins` : 118k → 66k triangles).
- Vérifié : build Vite (`npx vite build`), profilage `perf-probe` + `perf-breakdown` en `1280×720` sur Grande Île (844k → 700k triangles, 253 draw calls ≤ 300, 58 shader programs ≤ 60, `game.update` 0,4 ms médian / 3,0–3,6 ms p95, 0 erreur console/WebGL), lecture directe du tampon SSAO en *Haute* (`min 0,118`, `avg 0,896`, `24,7 %` de pixels occlus), et comparaison visuelle avant/après des captures *Normale* et *Haute*. Non vérifié : mesure FPS en temps réel sur GPU matériel (rendu logiciel SwiftShader en headless) et inspection visuelle de nuit ou en intérieur de cathédrale.

## v0.110.0 (2026-11-21)
- **IA des zombies améliorée (train d'intro et ville)** : les zombies du TGV n'apparaissent plus à bout portant devant le joueur (apparition en fond de voiture distante ≥ 12,5 m et course d'approche visible aux fenêtres), suivent dynamiquement les changements de voiture et d'étage sans repartir dans le sens opposé, s'alignent d'abord dans l'allée centrale pour éviter les sièges/cloisons et disposent d'un déblocage progressif anti-coincement ; à pied en ville, l'évitement d'obstacles contourne désormais les murs vers le joueur au lieu d'un côté aléatoire.
- **Rails et trajet du tramway de transfert redressés** : lissage sur tout le tronçon Gare Centrale → centre-ville (suppression du crénelage OSM de 0,1 m qui tordait les rails et faisait zigzaguer la rame ; 0 angle > 2,5° sur les 1 034 m lissés, sans toucher aux rails fixes des quais ni du centre-ville).
- **Détente FRT (tir automatique) pour armes de poing** : nouvel emplacement « Détente / Mécanisme » dans l'Atelier `[T]` débloqué au niveau 5 (1 150 pts, compatible M1911, Arex, Desert Eagle et Magnum), convertissant le pistolet en tir automatique continu (+40 % cadence, léger malus recul/dispersion) avec modèle 3D dédié.
- **Blocage strict à 1 accessoire par emplacement** : impossible d'équiper deux accessoires du même type en même temps (ex. silencieux + compensateur) dans le moteur (`sanitizeAttachmentsBySlot` + emplacements unifiés avec le Pack-a-Punch) et indiqué clairement dans l'Atelier `[T]` (`(1 max)` et boutons `REMPLACER`).
- **Courbe d'XP rallongée** : progression environ 3× plus progressive (`xpBase` 150 → 550, `xpPow` 1,22, gains par élimination/tête/manche rééquilibrés) pour éviter de prendre plusieurs niveaux dès le train d'introduction (~76 % du niveau 1 après ~35 éliminations dans le train).
- Vérifié : build Vite (`npx vite build`), vérification géométrique des rails de transfert sur `public/data/rail.json` (`maxAng = 2,42°`, 0 cassure > 2,5°), test headless Chromium réel sans erreur console/page (Atelier `[T]`, verrouillage niveau 5 de la FRT, remplacement exclusif compensateur/silencieux, 6 tirs automatiques continus maintenus sur M1911 avec FRT, courbe d'XP, capture d'écran inspectée). Non vérifié : traversée complète du trajet Gare → centre-ville et combat complet dans le TGV joués manuellement en temps réel dans un navigateur avec rendu matériel.

## v0.109.0 (2026-11-21)
- **Visée à travers les optiques & zooms différenciés** : chaque type de viseur dispose désormais de sa propre vue optique, de son réticule dédié et d'un grossissement optique réel (avec sensibilité souris automatiquement adaptée au zoom et fondu du réticule au jugé) :
  - **Viseur point rouge (×1,45)** : boîtier Reflex ouvert monté sur le rail, vitre antireflet et point rouge 2 MOA lumineux ; modèle 3D corrigé sans bloc central opaque.
  - **Viseur holographique (×1,75)** : capot EOTech rectangulaire avec réticule holographique 65 MOA (anneau segmenté + 4 repères + point central).
  - **Lunette ACOG (×3)** : visée circulaire plein écran avec chevron Trijicon lumineux et graduations BDC (`2 / 4 / 6`).
  - **Nouvelle Lunette tactique (×4)** : lunette longue avec réticule Mil-Dot fin et micro-point vert central (compatible fusils d'assaut, mitrailleuses et arbalète).
  - **Lunettes sniper de série (×4 SVD / ×5 L96A1 / ×6 Barrett)** : optique de précision duplex avec courbe stadiamétrique.
  - **Lunette balistique (×8)** : optique numérique haute précision avec télémètre laser temps réel (distance en mètres).
- **Fin des accessoires aléatoires gratuits & déblocage par niveau XP** : toutes les armes démarrent désormais sans accessoire aléatoire gratuit ; les 26 accessoires se débloquent progressivement du niveau 1 au niveau 12 en gagnant de l'XP (notification en jeu à chaque niveau) puis s'achètent avec vos points dans l'Atelier d'armes `[T]` (qui affiche votre niveau, les cadenas `🔒 NIV. X` et conserve la prévisualisation 3D/stats au survol).
- Vérifié : build Vite (`npx vite build`), vérification automatisée des 26 accessoires et des 5 paliers optiques, test E2E headless Chromium (0 accessoire gratuit au départ et à l'achat d'arme, blocage d'achat de l'ACOG Niv. 6 au Niv. 1, achat en points du Point rouge Niv. 1, progression stricte du FOV sur les 7 niveaux de zoom `80° → 67,7° → 60,1° → 51,2° → 31,3° → 23,7° → 19,1° → 12°`, télémètre balistique actif, 0 erreur console/page) et inspection visuelle des 5 captures (`Atelier [T]`, `Reflex ×1,45`, `Holo ×1,75`, `ACOG ×3`, `Balistique ×8`). Non vérifié : ressenti de visée en mouvement sur les 23 armes individuellement ni en partie co-op multijoueur.

## v0.108.0 (2026-11-20)
- **8 survivants aux statistiques uniques et de puissance croissante** : chaque personnage possède désormais ses propres bonus réels en jeu (PV max, dégâts, tirs à la tête, cadence, vitesse de déplacement, rechargement, précision, régénération, réserves de munitions, mêlée, grenades et points de départ/bonus), du palier 1 (*Marc*, `⚡ 100`, `100 PV`) jusqu'au palier 8 (*Harry*, `⚡ 290`, `200 PV`, `+55%` dégâts, `+22%` vitesse, `+34%` rechargement, `+70%` régénération, `1 500` pts de départ et `+2` grenades).
- **Déblocage progressif par l'XP** : seul **Marc** est débloqué au niveau 1 ; les 7 autres survivants se débloquent automatiquement en gagnant de l'XP et des niveaux (*Léa* Niv. 2 → *Karim* Niv. 4 → *Chloé* Niv. 6 → *Lucian* Niv. 9 → *Picsou* Niv. 13 → *Klukai* Niv. 18 → *Harry* Niv. 25), avec annonce en partie, récapitulatif de fin de partie et frise `SURVIVANTS DÉBLOQUÉS (X / 8)` dans `PROFIL & CARRIÈRE`.
- **Fiche de stats & aperçu dans le menu** : dans *Préparation & Déploiement*, cliquez sur n'importe quel personnage (même verrouillé) pour consulter toutes ses statistiques et l'XP restant avant son déblocage ; le menu Mods (`F9`) ajoute aussi un bouton de session *Débloquer tous les persos* sans modifier votre XP.
- Vérifié : build Vite (`npx vite build`), vérification automatisée de la croissance stricte des stats sur les 8 paliers, test E2E headless Chromium (1/8 débloqué au Niv. 1, aperçu verrouillé de Harry sans contournement, passage au Niv. 4 débloquant Léa + Karim, vérification en jeu des PV/dégâts/grenades/points de départ/bonus de points + re-verrouillage automatique, 0 erreur console/page) et inspection visuelle des captures (`chars_locked.png` et `chars_profile.png` en 1280×720 sans ascenseur). Non vérifié : équilibrage ressenti sur une partie longue complète jusqu'au niveau 25 ni comportement co-op à plusieurs joueurs simultanés.

## v0.107.0 (2026-11-20)
- **Système de compte hybride (serveur + navigateur)** : créez un compte ou connectez-vous depuis le nouveau bandeau de profil en haut de l'accueil (`📊 PROFIL & STATS` / `🔐 COMPTE`). Les identifiants sont hachés (scrypt + jeton HMAC) côté serveur (`/api/account/*`) et la progression est synchronisée automatiquement avec un miroir local (`localStorage`), une fusion sans perte en cas de redémarrage serveur, et un code de sauvegarde portable (`ZS1:...`) pour transférer sa carrière d'un appareil à l'autre.
- **Expérience (XP), niveaux et 11 grades militaires** : gagnez de l'XP en temps réel (éliminations, bonus tir à la tête, boss, manches franchies, réanimations d'alliés et victoires) avec annonces de montée de niveau en partie, barre de progression jusqu'au niveau 50 (*Recrue* → *Légende de Strasbourg*), et récapitulatif d'XP sur l'écran de fin de partie / victoire.
- **Suivi de carrière et historique** : la fenêtre `PROFIL & CARRIÈRE` suit vos records cumulés (meilleure manche, zombies éliminés, tirs à la tête et pourcentage, réanimations, parties jouées, victoires, temps survécu, record de points) ainsi que le tableau de vos dernières parties.
- Vérifié : build Vite (`npx vite build`), API serveur `/api/account/*` (inscription, doublon 409, mauvais mot de passe 401, session `/me`, synchronisation monotone `/sync`), test E2E headless Chromium (création de compte, synchronisation, gain d'XP/niveau 4 *Soldat*, pilule de fin de partie, export `ZS1:`, fermeture `Échap`, mise en page 1280×720 sans débordement, 0 erreur console/page) et inspection visuelle des 3 captures (accueil, profil/carrière, connexion/inscription). Non vérifié : partie multijoueur co-op réelle à plusieurs joueurs ni persistance inter-redéploiements sur Render avec disque monté (`DATA_DIR`).

## v0.106.0 (2026-11-20)
- **Refonte complète du menu d'accueil en hub tactique à 2 colonnes** (`index.html`, `src/hud.js`, `src/main.js`) :
  - Présentation immersive sur verre dépoli laissant deviner Strasbourg en arrière-plan, badge de zone actif, résumé en direct du survivant (portrait + rôle) et du point de départ sélectionné avec raccourci « MODIFIER ».
  - Bouton d'action directe **▶ LANCER EN SOLO** en 1 clic, accès **⚔ ESCOUADE · CO-OP & DÉPART**, options et lecteur de piste audio.
  - Panneau **Opération Strasbourg** mettant en avant les points forts du jeu (intro TGV 6 km, Cathédrale & Pack-a-Punch, 23 armes & Atelier `[T]`, véhicules, tram & vision nocturne) et les raccourcis essentiels.
- **Écran Préparation & Déploiement réorganisé en 2 colonnes** : choix du pseudo et des 8 survivants en grille 4×2 à gauche, cartes visuelles cliquables pour le point d'insertion (Intro TGV / Gare Centrale / Grande Île), lancement solo, création et code de salon co-op à droite, plus bannière d'alerte dédiée en cas d'erreur réseau.
- **Refonte du menu Options en tableau de bord 2×2 catégorisé** (*Graphismes & Ambiance*, *Caméra, Conduite & Écran*, *Audio & Bande-son*, *Interface & Touches*) : zéro défilement en 720p, boutons-interrupteurs colorés selon l'état actif/inactif, accès direct **⚙ CONFIGURER LES TOUCHES**, nouveau bouton **↺ RÉINITIALISER** par défaut, et menu **Pause** harmonisé.
- Vérifié : `npx vite build`, exécution complète dans Chromium headless (`Total errors: 0`), vérifications interactives du hub d'accueil, du changement de survivant et de départ synchronisé, des bascules d'options + réinitialisation, de l'ouverture/fermeture du menu Touches, du lancement solo rapide (`btnQuickSolo`) et du menu Pause, ainsi qu'inspection visuelle des 4 captures d'écran en 1280×720. / Non vérifié : test manuel à la souris/clavier dans un navigateur utilisateur et création/rejoindre d'un salon co-op en réseau réel.

## v0.105.0 (2026-11-20)
- **Correction des murs invisibles (boîtes mystères inactives)** : les 27 emplacements inactifs de la Boîte Mystère (notamment rue des Orfèvres et place du Marché-Neuf) ne créent plus de collision statique invisible ; seule la Boîte Mystère actuellement active et visible possède une boîte de collision dynamique synchronisée lors de chaque déplacement.
- **Façade occidentale fidèle de la cathédrale Notre-Dame de Strasbourg** (`src/cath/westFacade.js`) : modélisation complète sur l'emprise réelle OSM en grès rose des Vosges :
  - Triple portail gothique ébrasé à voussures profondes garnies de figurines sculptées en niche, statues-colonnes sous dais, tympans à registres sculptés (Passion au centre), grands vantaux rouges aux portails Nord et Sud, vantaux monumentaux en bronze patiné repliés ouverts au portail central (passage jouable dégagé) et grilles basses en fer forgé sur le parvis.
  - Grands gâbles triangulaires élancés à crochets et fleurons (niche de la Vierge et du Trône de Salomon au centre, rosettes ajourées sur les portails latéraux), encadrés de petits gâbles aigus.
  - Résille verticale en « harpe » d'Erwin de Steinbach sur toute la façade, quatre contreforts massifs à niches équestres/royales et pinacles, galeries horizontales ajourées et galerie des Apôtres.
  - Grande rosace extérieure à 16 rayons en pierre, 32 pétales, 4 écoinçons à rosettes et vitrail ancien, encadrée par les deux hautes baies en lancettes des beffrois.
- Vérifié : `npx vite build`, exécution headless Chromium WebGL sans erreur console (`Total errors: 0`), tests automatisés de collision confirmant `disp = 0` sur les emplacements inactifs rue des Orfèvres et Marché-Neuf et `disp = 0.805` sur la boîte active (avant et après déplacement), passage central de la cathédrale dégagé, et inspection visuelle des captures jour/nuit et gros plan portail/rosace. / Non vérifié : test manuel interactif au clavier/souris dans un navigateur utilisateur ni partie multijoueur en réseau.

## v0.104.0 (2026-11-20)
- **Atelier d'armes interactif (`[T]`)** : nouveau menu accessible à pied en appuyant sur `T` (modifiable dans Options > Touches, sans conflit avec la boîte manuelle en véhicule). Il affiche votre arme en main dans une **vue 3D interactive pivotable à la souris** ainsi que ses statistiques détaillées en temps réel (avec prévisualisation des gains/pertes au survol) et des onglets pour passer d'une arme de votre inventaire à l'autre.
- **Accessoires payants à équiper et retirer librement** : chaque accessoire dispose d'un prix en points (500 à 1 450 pts). Une fois acheté (ou obtenu en bonus aléatoire), il reste acquis sur cette arme : vous pouvez le **retirer ou le ré-équiper gratuitement** à tout moment par emplacement (Optique, Bouche/Canon, Chargeur/Munitions, Sous-canon/Tactique) ou via le bouton « Tout retirer », avec mise à jour immédiate en 3D (1re et 3e personne), sur le HUD et en multijoueur.
- **Bonus de statistiques sur les 23 armes** : tous les types d'armes (pistolets, fusils d'assaut, PM, mitrailleuses, snipers, fusils à pompe, Colt Python, arbalète, M79 et Pistolet à rayons) disposent désormais des 4 emplacements d'accessoires compatibles avec de vrais bonus de stats (dégâts, multiplicateur tête, cadence, chargeur, réserve, rechargement, précision, recul, portée, tir au jugé, silencieux, zoom optique), dont de nouveaux accessoires dédiés (Canon lourd renforcé, Lunette balistique ×8, Barillet rapide, Bande renforcée, Pointes renforcées, Bouche haute pression, Barillet 3 coups M79, Bobine survoltée, Cellules plasma XL, Cartouchière de crosse).
- **Vérifié** : `npx vite build`, vérification automatisée des 23 armes (4 emplacements payants compatibles sur chaque arme), exécution headless Chromium (`?debug`, `0` erreur console/page) avec ouverture/fermeture via touche `T`, achat payant + blocage si points insuffisants + retrait/ré-équipement gratuit, et inspection visuelle de 2 captures de l'Atelier `[T]` (avant/après montage 3D sur Pistolet à rayons).
- **Non vérifié** : session multijoueur humaine à plusieurs onglets en direct et rotation tactile sur mobile.

## v0.103.0 (2026-11-19)
- **Personnages et mains en 1re personne refondus** : visages 512×512 plus détaillés, anatomie 3e personne retravaillée (bottes sculptées, vestes à col, poignets, mains articulées et textures tissu/camouflage) et bras/mains articulés en vue 1re personne propres à chacun des 8 personnages (manches, manchettes, gants ou peau, montre/bracelet/boutons de manchette et posture).
- **Armes améliorées, animations synchronisées et accessoires aléatoires** : textures PBR procédurales (métal, polymère, bois), mires tritium lumineuses et pièces mobiles (glissière/culasse, pompe, verrou, chargeur) animées en synchronisation avec les mains du personnage au tir et au rechargement. Chaque arme obtenue (départ, mur, boîte mystère) tire des accessoires aléatoires visibles en 3D (1re et 3e personne) et sur le HUD avec de vrais effets : viseurs (Point rouge, Holo, ACOG), bouches (Silencieux avec son étouffé et flash réduit, Compensateur, Frein de bouche, Choke), chargeurs (Chargeur XL, Chargeur rapide, Tambour, Tube +3) et tactiques (Poignée verticale tenue par la main gauche, Laser, Lampe tactique).
- **Grenades revues et zéro tir allié** : nouveau modèle 3D de grenade à fragmentation (corps cranté texturé, bande jaune, allumeur laiton, cuillère de sûreté, anneau en main, voyant incandescent clignotant), animation de lancer en 1re personne et sons de dégoupillage/rebond. Les grenades des coéquipiers n'infligent plus aucun dégât aux PV des alliés (seul le lanceur peut subir des dégâts propres).
- **Lampe torche renforcée et lunettes de vision nocturne (NVG)** : lampe torche plus puissante et à plus longue portée la nuit, plus 9 bornes tactiques « VISION NOCTURNE » (1 500 pts) réparties sur la Grande Île, la Gare et Krutenau (affichées sur le radar et la carte). Activables à tout moment avec `[L]` (modifiable dans Options > Touches) avec amplification réelle de la lumière nocturne, rendu phosphore vert (Haute, Normale et Rapide) et lunettes 3D abaissées sur les avatars des coéquipiers.
- **Vérifié** : `npx vite build`, `node tools/make-docs.mjs` (9 bornes NVG placées), exécution headless dans Chromium (`?debug`, 0 erreur console/page) avec assertions automatisées (tirage et stats d'accessoires, achat/bascule NVG, 0 dégât de grenade alliée vs auto-dégâts conservés) et inspection visuelle de 4 captures (armes/accessoires/mains de Marc, Chloé et Paul, rechargement, NVG actif, avatar 3e personne avec NVG, borne NVG).
- **Non vérifié** : session multijoueur humaine à plusieurs onglets en direct et écoute audio réelle sur enceintes.

## v0.102.0 (2026-11-17)
- **Grand portail occidental de la cathédrale (`src/cath/ground.js`, `src/props.js`)** : refonte complète de l'entrée avec ébrasements à 3 colonnettes en grès rose et dosserets sombres, 4 voussures en arc brisé, tympan sculpté à rosace/mandorle dorée, grand gâble à crochets avec croix sommitale, pinacles latéraux, perron à 3 marches basses, lanternes en fer forgé et vantaux monumentaux en chêne/fer forgé calibrés sans doublon ni fente.
- **Physique de la cathédrale et combats de boss (`src/cath/spire.js`, `src/cath/upper.js`, `src/realworld.js`, `src/boss.js`, `src/tanner.js`, `src/angel.js`)** : garde-corps des terrasses, rampe et pointe abaissés à `0,98–1,0 m` pour tirer librement au-dessus ; inversion de hauteur corrigée sur les tranches de la flèche en pagode ; dalles de toit ajoutées sur les souches nord/sud ; murs `kCath` et cloisons intérieures ramenés à des hauteurs finies et filtrage de la grille verticale (`h >= 2,6 && y0 < 0`) pour supprimer les murs invisibles en hauteur ; `frustumCulled = false` sur les 3 boss, suivi vertical dynamique de l'Ange jusqu'à la pointe (`TIP + 2,5 m`) et hitbox trompette/ailes/corps élargies.
- **Cinématique finale hélicoptère + explosion nucléaire et fin de partie (`src/summit.js`, `src/finale.js`, `src/player.js`, `src/audio.js`, `src/ui.js`, `src/main.js`)** : à l'allumage du Fanal d'Erwin au sommet, arrivée d'un hélicoptère de secours Sécurité Civile près du balcon, embarquement des avatars de toute l'escouade présente, décollage au-dessus de Strasbourg puis frappe nucléaire (éclair, boule de feu, onde de choc, champignon atomique, ciel/dôme embrasés et grondement audio synthétisé) suivis de l'arrêt de la partie (`VICTOIRE — ÉVACUATION RÉUSSIE`) et du bouton `REJOUER` (synchronisation multijoueur `heli_escape`).
- Vérifié : `npx vite build` OK sans erreur (`123` modules) ; en jeu sous Chromium headless SwiftShader (`verify_batch_c.mjs`, `0` erreur console/page) : captures du portail extérieur et intérieur, audit physique 3D (`1678` segments vérifiés, `0` tranche pagode inversée, `0` mur `Infinity` en altitude dans la nef, tirs libres au-dessus des garde-corps `67,5 / 104 / 128 m`, impacts voûte `30,03 m`, claire-voie `8,63 m` et toit `STUB` `3,52 m`, `0` maillage boss cullé, montée dynamique de l'Ange `106 m -> 122,8 m`), captures d'embarquement hélicoptère (`3` joueurs en escouade simulée), d'explosion nucléaire et d'écran `VICTOIRE — ÉVACUATION RÉUSSIE`, plus réinitialisation propre via `REJOUER`. Non vérifié : session multijoueur temps réel à deux clients sur la réplication `heli_escape` et combat complet de l'Ange jusqu'au Fanal en partie continue sans commandes debug.

## v0.101.0 (2026-11-17)
- **Zombies dans le train TGV d'intro** : correction des blocages et hésitations dans les escaliers et salles basses des rames Duplex grâce à des points de passage adaptés par niveau, des boîtes de collision recalées sur le plancher et un seuil de pont relevé à `1,45 m`.
- **Passage souterrain de la gare** : ajout d'un tunnel piéton à `-3,8 m` reliant directement le Quai 1 aux quais arrière (`Quais 2 · 3`, `4 · 5 · 30`, `6 · 7`, `8 · 9`) sous les voies et le train garé, avec escaliers, balustrades, signalétique lumineuse, liens de navigation zombie/joueur et spawns sur les quais arrière. Correction d'un recouvrement du sol d'approche (`ride:ground` / `ride:field` / eau) qui traversait le souterrain.
- Vérifié : `npx vite build`, inspection visuelle headless dans le tunnel et sur `Quais 8 · 9` (`harness.mjs`, 0 erreur console/page, connectivité `levels.hopDistance` de `8,63 m` vers le souterrain) / Non vérifié : traversée complète d'une vague multi-joueurs en direct dans le train d'intro.

## v0.100.2 (2026-11-16)
- Voitures conduisibles sans gel ni blocage à la montée/descente (phares sur le pool dynamique de lumières, aucune création/suppression de SpotLight en jeu).
- Tram de liaison du parvis : approche en 5 s, portes ouvertes ~18 s au départ (24 s au total) et 20 s à l'arrivée pour laisser le temps de monter.
- Rails d'approche lissés sans zigzags et alignés le long du quai 1 ; retrait du roulis latéral exagéré en approche.
- Bonus au sol dotés chacun d'un modèle 3D distinct (crâne + os pour Mort instantanée, médaillon doré « ×2 » pour Double points, ogive nucléaire inclinée pour Bombe atomique, caisse de munitions verte + balles pour Munitions max).
- Passage automatique vers une autre arme possédant encore des munitions lorsque l'arme en main est à sec.
- À terre, le joueur conserve son arme en main (seuls les atouts sont perdus) et peut ramper lentement vers ses coéquipiers.
- Vérifié : `node tools/make-docs.mjs` et `npx vite build` sans erreur ; en jeu sous Chromium headless SwiftShader : conduite voiture (`speedDuring 11.21`, `avgFrameMs 10.7`, sortie propre, capture vérifiée), modèles 3D des 4 bonus vérifiés visuellement par capture, changement d'arme auto à vide vérifié, conservation de l'arme et rampement à terre (`0,52 m / 0,5 s`) vérifiés, géométrie des rails vérifiée en Node (`maxCarDiff 0,728°`). Non vérifié : session multijoueur complète client-hôte sur le rampement répliqué ni trajet complet du tram C en jeu en temps réel.

## v0.100.1 (2026-11-15)
- **Correctifs du TGV M et du trajet d'introduction (`src/trainModel.js`, `src/config.js`, `src/audio.js`, `src/intro.js`) :**
  - **Bogies abaissés sous les planchers** : compactage des bogies moteurs (hauteur max `0,711 m`) et porteurs/Jacobs (`0,675 m`), empattement `2,35 m`, et recul des bogies d'extrémité R1/R8 (`coachOuterBogie: 1,55 m`) strictement sous les dalles de vestibule et d'intercirculation (`0,80..0,88 m`) pour éliminer toute pénétration dans les sols et escaliers.
  - **Fenêtres transparentes dans toutes les voitures (y compris R4 Bistro et R5–R8)** : largeur de baie portée à `1,22 m` pour supprimer les trous adjacents jointifs qui faisaient trianguler le revêtement blanc dans les vitres de 2nde classe, marge inférieure de `10 cm` sur le doublage intérieur, ouverture de 2 fenêtres dégagées en salle basse du Bistro R4 (`u = 0,60` et `2,20`) et matériau vitré adouci (`opacity: 0,13`, `envMapIntensity: 0,22`) sans voile blanc sous la lampe torche.
  - **Rythme de l'intro, attaque de zombies et annonces haut-parleur** : trajet condensé à `135 s` (`2 min 15 s`, `2 270,6 m`) avec assaut continu dès `14 s` (rails `14 s`, ralentissement à `15 km/h` + attaque des vitres `40–84 s`, hauteur d'accroche alignée à `hangY: 0,14 m`, bruits sur le toit et porte arrière forcée dès `82 s`, quai 1 à `135 s`), bandeau « HAUT-PARLEUR TGV » enrichi et annonces vocales françaises Web Speech API + clic/souffle micro (`sfx.paSpeak` / `sfx.stopVoices`), et maintien prolongé de la touche pour passer (`2,2 s`).
  - Vérifié : `node tools/make-docs.mjs` et `npx vite build` (`4,44 s`, 123 modules) sans erreur ; sonde géométrique Node (`0` dépassement de bogie sur les 10 caisses, `0/324` rayons bloqués sur les parois de fenêtres des 4 modèles de voitures, profil `135 s / 2 270,6 m`) ; exécution headless Chromium WebGL/SwiftShader (`localhost:5173/?debug&intro`, `0` erreur console/exception) sur tout le trajet (`τ = 6,5 s → 140 s`, Transition Manche 1) avec inspection visuelle de captures d'écran (vitres R4 Bistro & R5 transparentes, planchers R1/R5/M1 sans bogies apparents, bandeau haut-parleur et zombies sur le radar).
  - Non vérifié : écoute humaine réelle de `window.speechSynthesis` en navigateur desktop et session multijoueur temps réel à plusieurs pairs.

## v0.100.0 (2026-11-15)
- **TGV M inOui à deux étages, accroupissement, nouveau cockpit de tram, parvis de la Gare enrichi et correctifs multijoueur / tirs.**
  - **TGV M / Avelia Horizon (`src/train.js`, `src/trainModel.js`, `src/tramInterior.js`, `src/rideZombies.js`)** : rame complète à 10 véhicules (`177,76 m`, M1 + R1..R3 + voiture Bar Bistro R4 + R5..R8 + M2), deux niveaux reliés par escaliers dans les vestibules (collision par étage selon l'altitude `O.y`), cabines de conduite accessibles, avertisseur deux tons (`trainHorn`), assaut de zombies intensifié aux fenêtres et dans les escaliers.
  - **Accroupissement (`src/player.js`, `src/keybinds.js`, `src/remote.js`)** : touche dédiée pour se baisser (`crouchEye: 1,02 m`, vitesse réduite, bruit de pas diminué, synchronisé en multijoueur).
  - **Tramway de Strasbourg (`src/vehicles.js`)** : refonte complète de la cabine de conduite, du pare-brise et des flancs vitrés pour supprimer les trous de géométrie.
  - **Parvis de la Place de la Gare (`src/gare/build.js`, `src/gare/plan.js`, `src/gare/index.js`)** : dallages en pierre, 4 passages piétons + bandes podotactiles, entrées souterraines Tram A/D et ascenseur PMR, place centrale de la fontaine, station Vélhop, auvent Taxis, abribus, kiosques, pergola café, mobilier urbain enjambable (`vault`), point d'évacuation et repères sur la mini-carte.
  - **Multijoueur & stabilité (`src/main.js`, `src/hud.js`, `src/ui.js`, `server/rooms.mjs`)** : migration d'hôte, retour propre au menu, réinitialisation complète lors du rejeu, index spatial `flatbush` et optimisation `meshoptimizer`.
  - **Fusion avec `main` (`src/collision.js`, `src/main.js`, `src/gare/build.js`)** : conservation des correctifs de `main` — occlusion des tirs et explosions par les murs et carrosseries (`Collision._rayDyn` adapté pour laisser passer les tirs tirés depuis l'intérieur à travers intercirculations et fenêtres, `blastExposed`), boiserie/soubassement des portes de la gare arrêtés aux ouvertures, et outil `tools/rail-clear-scan.mjs`.
  - Vérifié : `node tools/make-docs.mjs` et `npx vite build` (`4,88 s`, 123 modules) OK sans erreur ; vérification Node sans navigateur du parvis de la Gare (`34/34` points d'apparition accessibles sur `NavGrid`, `89` obstacles enjambables, `0/3` objets bloqués), de l'instanciation complète `Train` (`10` caisses, `177,76 m`, escaliers et planchers `0,30 / 0,80 / 1,55 / 2,76 m`) et de `Collision.rayHit(..., true)` (tir extérieur bloqué à `3,18 m`, tirs intérieurs libres sur `25 m` à travers les intercirculations).
  - Non vérifié : session Playwright WebGL/navigateur en direct, rendu visuel en jeu et test multijoueur WebSocket multi-onglets sur la version fusionnée.

## v0.99.0 (2026-11-14)
- **Un TGV Duplex à deux étages remplace le train régional : 2 motrices et 8 voitures, 198 m, nez pointu façon TGV POS, livrée neutre sans logo ni texte.**
  - Modèle (`src/trainModel.js`) : deux niveaux dans chaque voiture, rangées de sièges instanciées, porte-bagages, bandeaux LED, escaliers dans les vestibules, soufflets de caoutchouc entre les voitures. Seulement 2 lumières, qui suivent la voiture la plus proche.
  - À bord : on parcourt les deux étages des 8 voitures par les escaliers ; les zombies montent à bord et grimpent les escaliers pour atteindre un joueur à l'étage. Les balles tirées de l'extérieur sont arrêtées par la carrosserie (`Train.rayHit`). Seules les 5 portes qui donnent sur le quai jouable s'ouvrent (la queue de 198 m reste dans le goulot).
  - Voies dégagées : nouvel outil `tools/rail-clear-scan.mjs`. Sur le trajet de l'intro : 1 collision, 51 touches de maillage et 1 instance sur le gabarit avant, 0 / 2 / 0 après (les 2 restantes sont les planches du passage à niveau, devant le nez). Corrections : bâtiments du décor d'approche testés sur leur emprise, signaux à 3,2 m des voies voisines, un seul passage à niveau (il tombait au milieu de la rame), trajet qui s'arrête avant le mur de l'arche. Le point d'arrêt du quai 1 est inchangé.
  - Textes de l'intro reformulés (« rapide », « grande vitesse » au lieu de « régional »). Docs : `docs/ARCHITECTURE.md` et la référence de config.
  - Vérifié : build OK ; l'intro complète s'arrête pile sur la marque (d = 0) et les portes s'ouvrent ; marche scriptée étage bas → étage haut → étage bas ; 3 zombies poursuivent un joueur à l'étage ; tirs bloqués de l'extérieur, libres de l'intérieur ; `tools/mp-smoke.mjs` 30/30 ; budgets (avant → après) : gare 170 appels / 679 k triangles → 165 / 659 k ; intro 100 / 551 k → 121 / 677 k ; vue la plus lourde mesurée, dans l'étage bas, 169 appels / 727 k ; 58 programmes ; tas 391 Mo ; capture du quai regardée (flanc à deux étages, fenêtres hautes et basses).
  - Non vérifié : le nez vu de près (seulement à moyenne distance, sombre sous la halle) ; grenades dans le train (pas de notion d'étage) ; les autres voies de la gare croisent encore des bâtiments (environ 90 collisions et 1 050 touches de maillage, pour l'essentiel de vraies voies sous des bâtiments), seulement signalées ; chiffres de la graine de l'île non recalculés (aucun code de l'île modifié) ; le TGV POS réel est à un niveau, c'est un Duplex avec un nez POS.

## v0.98.2 (2026-11-14)
- **On ne peut plus tirer à travers les trains, ni blesser à travers les murs ; les premières portes de la gare s'ouvrent jusqu'au sol.**
  - Tirs : `Collision.rayHit` ne testait jamais les boîtes dynamiques (trains, trams), donc les balles les traversaient. Les tirs, les cartouches et les explosions les testent maintenant (option `withDyn`). Le rayon de la caméra et la construction du monde les ignorent toujours. Un tireur à l'intérieur d'une voiture tire toujours vers l'extérieur ; un zombie dans un train ne peut plus être touché de l'extérieur.
  - Explosions : grenades et obus blessaient les zombies et le lanceur à travers les murs, les sols et les carrosseries (aucune occlusion). Nouvelle fonction `blastExposed` (`src/main.js`), réglages dans `CONFIG.blast`. Une explosion collée à un mur touche toujours les zombies du même côté.
  - Portes de la gare : la boiserie du hall (1,3 m), le soubassement et le rebord de la verrière traversaient les ouvertures (visuel seulement, on passait au travers). Ils s'arrêtent maintenant aux ouvertures (`src/gare/build.js`).
  - Vérifié : build OK ; zombie derrière un train, tirs à travers : 9 sur 9 passaient avant, 0 sur 9 après ; grenade derrière un mur : 120 sur 120 touchaient avant, 0 sur 120 après ; échantillon de 400 murs de façades et 150 sols de l'île sans fuite ; `stuck-scan` île et gare : 0 poche piège ; chiffres de la graine de l'île inchangés ; `tools/mp-smoke.mjs` 30/30.
  - Non vérifié : les véhicules (moto, voiture) n'arrêtent toujours pas les balles ; un vrai client multijoueur qui tire sur un train (le test 30/30 ne le couvre pas) ; la capture de la porte 56 faite par l'agent avant/après, je ne l'ai pas revue moi-même.

## v0.98.1 (2026-11-14)
- **Correctifs : joueur inactif, fausse « poche piégeuse », mesure du p95.**
  - Un joueur qui ne bouge pas mourait 0,2 s après le début de la manche 1 (le plancher de PV de l'intro s'arrêtait à l'arrêt du train, avec une dizaine de zombies dessus). Nouveau `CONFIG.intro.graceAfter` (10 s) : le plancher de PV est maintenu 10 s après le début de la manche 1 (`src/intro.js`, `hurt()` dans `src/player.js`). Un joueur inactif meurt maintenant exactement 10 s après le début de la manche.
  - La « poche piégeuse » en (-414,6 ; 74,9) était un faux positif de `tools/stuck-scan.mjs` : le point de départ du test tombait dans une salle fermée, à 5 cm du mur ; l'outil exige maintenant que la case de départ soit dans la zone principale. Aucun code de jeu modifié.
  - `game.update` p95 : sous 4 ms dans tous les cas mesurés (départ de l'île 1,6 ms sur 600 pas, 30 zombies 1,9–2,3 ms). La sonde `tools/perf-probe.js` passe de 60 à 300 pas parce qu'un seul ramasse-miettes décidait du p95 (lectures de 2,8 à 5,6 ms avant).
  - Vérifié : build OK ; joueur inactif scripté (mort à t = 282,0 s) ; `stuck-scan` : 0 poche piégeuse ; île 245 appels, 1,35 M triangles ; p95 de la sonde 2,8 ms de mon côté, aucune erreur console.
  - Non vérifié : la grâce en multijoueur ; `tiles.mjs --verify` et les étapes « murs invisibles » du `stuck-scan` non relancés (aucun code de monde modifié).

## v0.98.0 (2026-11-14)
- **Multijoueur : vrai test hôte + 2 clients, et un bug de relais corrigé.**
  - `tools/mp-smoke.mjs` réécrit (Playwright, trois navigateurs via le vrai relais WebSocket) : création de salle, deux arrivées, départ de l'hôte et passage de l'intro, positions vues par chacun, coup de zombie d'un client (`z_hit`) appliqué par l'hôte, achat de porte synchronisé, manche / points / kills identiques chez les trois, traversée du pont de Krutenau, aucune erreur console. Lancement : `node tools/mp-smoke.mjs http://localhost:5173/` (serveur de dev).
  - **Bug corrigé dans `server/rooms.mjs`** : le relais prenait toute valeur non nulle de `to` pour l'identifiant d'un joueur ; le message `br_x` porte `to: 'krutenau'` (la zone d'arrivée) et était donc perdu, si bien que l'hôte ne ramenait jamais les zombies de Krutenau sur l'île quand le dernier joueur repartait. Désormais seules les valeurs numériques adressent un joueur.
  - Vérifié : 30/30 contrôles passés (deux fois par l'agent, une fois par moi) ; sans le correctif le contrôle du retour des zombies échoue.
  - Non vérifié : le mode sans argument (qui lance `server/prod.mjs` sur `dist/`) ; une erreur isolée « game is not defined » vue une fois au premier lancement, non reproduite ; test avec un vrai rendu (le rendu est neutralisé pour la vitesse) et avec la latence d'un vrai réseau.

## v0.97.1 (2026-11-13)
- **Perf : mémoire de Krutenau et construction des tuiles plus douce.**
  - Une tuile terminée envoie maintenant ses maillages et son proxy d'ombre au GPU d'un coup : les tuiles masquées par le culling libèrent leurs tableaux CPU au lieu de les garder jusqu'à ce que la caméra s'approche (`warmTiles`, `warmUpload`).
  - Les étapes de construction (`buildSurfacesSteps`, `flushTileSteps`) sont découpées : la pire étape mesurée passe de 8,8 ms à 5,6 ms, géométrie et empreintes de tuiles identiques.
  - Mesure fine du tas (la lecture par défaut de `performance.memory` est arrondie par paliers et affichait 415 Mo, ce qui était trompeur) : quartier 393,3 → 388,7 Mo, départ de l'île 386,8 Mo (inchangé), retour sur l'île avec les 4 tuiles déchargées 387,9 Mo.
  - Vérifié : build OK, `tools/tiles.mjs --verify` OK, aucune erreur console ; après fusion : île 251 appels / 1,35 M triangles / 58 programmes, quartier 117 appels / 0,61 M triangles ; une capture du quartier regardée par l'agent.
  - Non vérifié : l'empreinte déterministe de l'île n'a pas été rejouée (code de l'île intact) ; les pics de 28–77 ms ne se sont pas reproduits, un seul gros bâtiment peut encore dépasser une tranche ; multijoueur.

## v0.97.0 (2026-11-13)
- **Krutenau : routes, décor, carte, nuit, second pont.**
  - Vraies routes, trottoirs, passages piétons, parcs et eau d'OpenStreetMap, dessinés en 2 maillages fusionnés par tuile (`src/surfaces.js`) ; l'Ill et les bassins des tuiles sont de l'eau avec un bord en pierre.
  - Décor : 8 épaves le long des trottoirs, une barricade au point d'arrivée du pont, 26 lampadaires générés (les tuiles n'en avaient que 5 : les rues étaient noires la nuit) qui n'éclairent que les 8 sources les plus proches, comme sur l'île.
  - La carte M montre un plan propre au quartier (routes, parcs, zones, point de retour du pont).
  - Un second passage payant à 1 800 points, en (567, -23) sur l'île, qui arrive en (1087, 329) ; le premier reste à 3 000.
  - Vérifié : build OK ; empreinte déterministe de l'île et identifiants de portes identiques ; départ de l'île 244 appels, 1,35 M triangles, 58 programmes, tas 391 Mo ; dans le quartier 132–142 appels, 0,68–0,80 M triangles, 58 programmes ; `stuck-scan` Krutenau : 0 poche piégeuse ; traversée des deux ponts, retour, un zombie touche le joueur (100 → 80 PV) ; captures de l'entrée, d'une rue, de la nuit et de la carte regardées par l'agent, captures d'entrée et de rue regardées aussi par moi ; aucune erreur console.
  - **Non conforme au budget** : le tas JS dans le quartier est de 415 Mo (budget 400 Mo) ; à traiter dans la foulée. Non vérifié : multijoueur, déplacement réel au clavier (rendu logiciel trop lent), passages piétons et zébras purement visuels.

## v0.96.0 (2026-11-13)
- **Sons : toute la liste « À faire » de `docs/AUDIO.md` est câblée.** Tout est synthétisé (WebAudio, aucun fichier).
  - Pas selon la surface (pierre, bois en intérieur, sol métallique, quai/béton), ambiance de la ville de jour et de nuit (vent, cloches, chiens lointains, insectes), ambiance de la gare (écho du hall, murmure d'annonces, pigeons) avec fondu enchaîné ville ↔ gare, cloche et bips de portes du tram de transfert, vent du train aux vitres cassées retravaillé, cloche du passage à niveau avec effet Doppler et grondement du pont dans l'intro.
  - Nouveaux fichiers : `src/audioAmbience.js`, `src/ambience.js`, `tools/audio-render.js` ; constantes dans `CONFIG.audio`.
  - Vérifié : build OK ; test de sons (51 sons) sans erreur ; aucune fuite sur 5 cycles départ/arrêt (33 nœuds par cycle ville, 37 gare) ; rendu hors ligne : crête 0,73, pas de saturation ; Doppler 1281 / 1082 Hz ; en jeu 11 pas en 4 s de marche, 15 en sprint, surfaces pierre/bois/béton correctes ; coût du mixeur ~0,005 ms par image ; île 244 appels, gare 169, intro 119, 58 programmes, aucune erreur console.
  - Non vérifié : comment ça SONNE (impossible d'écouter ici, le contexte audio reste suspendu en mode sans écran) ; sols métalliques du train et bois des bâtiments clés non parcourus ; joueurs distants et zombies silencieux.

## v0.95.1 (2026-11-13)
- **Nettoyage : fichiers d'instructions Gemini supprimés** (`GEMINI.md`, `.gemini/`), et les règles de propriété « Gemini = son » retirées de `CLAUDE.md`, `AGENTS.md`, `README.md`, `docs/AUDIO.md` et du skill `ship`. Le son (`audio.js`, `music.js`, `docs/AUDIO.md`) s'édite désormais comme le reste du code ; la liste « Requests » de `docs/AUDIO.md` devient une liste de choses à faire.
  - Vérifié : build OK ; plus aucune référence à Gemini dans les fichiers d'instructions (restent seulement le brief AI Studio, la note de la vidéo et les anciennes entrées du CHANGELOG). Non vérifié : aucun changement de code du jeu, donc pas de test en jeu.

## v0.95.0 (2026-11-13)
- **Monde par tuiles, étape 2 : Krutenau jouable (B).** Premier quartier hors de l'île, à l'est, bâti à partir des tuiles OpenStreetMap.
  - Krutenau est une zone séparée, comme la gare (l'île n'a aucune case marchable au-delà de x ≈ 616, la navigation ne peut pas être continue). Code : `src/district/index.js`, `src/district/bridge.js`, `CONFIG.districts.krutenau`.
  - Un passage sur le bord est de l'île coûte 3 000 points et ouvre les 4 zones (Quai des Bateliers, Saint-Guillaume, Place de Zurich, Manufacture des Tabacs, ajoutées après les zones existantes : la graine de l'île ne change pas). Une fois acheté, la touche Interagir traverse le pont ; un point de retour ramène sur l'île. L'hôte déplace les zombies de la zone quittée (`br_x`).
  - Collision depuis les empreintes des bâtiments, navigation propre, zombies qui poursuivent, sol propre au quartier (même matériau que l'île).
  - Vérifié : empreinte déterministe de l'île identique ; achat du passage, traversée, marche, un zombie touche le joueur (100 → 80 PV), retour et nouvelle entrée sans erreur ; `stuck-scan` sur Krutenau : 0 poche piégeuse, 0 objet inatteignable ; captures 640x360 de l'entrée, d'un centre de zone et d'une rue avec sol pavé et façades ; départ de l'île inchangé ; dans Krutenau 112 appels, 0,58 M triangles, 58 programmes, tas 379 Mo ; build OK ; aucune erreur console. Un premier jet sans sol (façades dans le vide) a été détecté en captures et corrigé avant publication.
  - Non vérifié / limites : multijoueur réel à deux navigateurs, rendu de nuit, routes et trottoirs (les tuiles n'ont pas de routes OSM), décor, carte M (montre encore l'île). Pas de passages par pont individuels : un seul portail.

## v0.94.0 (2026-11-13)
- **Monde par tuiles, étape 1 : infrastructure (B).** L'île reste figée et identique ; tout ce qui est au-delà peut maintenant être construit par tuiles de 480 m, chargées quand le joueur approche et libérées quand il s'éloigne.
  - Nouveaux : `src/rng.js` (graines par tuile), `src/tiles.js` (streamer, construction découpée en tranches, libération complète), `tools/tiles.mjs` (`--fetch`, `--build`, `--verify`), chemin « streamé » dans `src/architecture.js` (réutilise l'atlas de façades du cœur), `addSet`/`removeSet` pour les arbres, `CONFIG.world`.
  - Données : 4 tuiles réelles OpenStreetMap à l'est de l'île (x 480..1440, z -480..480 : 514 bâtiments, 1 057 arbres, 71 lampadaires). Hauteurs : tag `height`, sinon `building:levels`, sinon 5 étages (pas de données IGN ici). L'eau hors cœur n'est pas dessinée.
  - Libération des trois masques de zones après construction : environ -10 Mo de tas.
  - Vérifié : empreinte déterministe du cœur (stations, armes murales, machines, caisses, cellules de portes, point de départ, flux aléatoire) identique avant/après ; balayage de tuiles 5 fois aller-retour : géométries 4072 → 4084 → 4072, +0,1 Mo par cycle, annulation en cours de construction sans résidu ; après fusion avec A4 : 58 programmes, vue sur les tuiles 154 appels / 0,87 M triangles, départ de l'île 238–245 appels, tas 391 Mo ; build OK ; capture de façades streamées OK ; aucune erreur console.
  - Non vérifié / limites : les tuiles sont visuelles seulement (pas de collision, de navigation ni de zones : on ne peut pas encore y marcher) ; une étape de construction peut durer 8–77 ms pour la plus grosse tuile (la tranche de 2,5 ms n'est pas stricte) ; multijoueur non testé. L'étape 2 (Krutenau jouable) est à faire.

## v0.93.1 (2026-11-13)
- **Performance A4 : programmes shader 85 → 58 (budget ≤ 60).**
  - Tout le code de relief du terrain est maintenant porté par tous les matériaux standard/basic, activé par un uniform `uTerrainK` : le décor déformé et ses jumeaux dynamiques partagent le même programme (85 → 71).
  - Nouveau `src/programShare.js` : les matériaux sans texture reçoivent une carte blanche partagée et réutilisent le programme de leur jumeau texturé ; les matériaux transparents double face se dessinent en une seule passe (71 → 58).
  - Le matériau du proxy d'ombre est un MeshStandardMaterial qui réutilise un programme existant.
  - Vérifié : build OK ; au départ de l'île 240 appels, 1,15 M triangles, tas 391 Mo, 58 programmes (identique à l'île, la gare et l'intro, car tout est précompilé au chargement) ; captures 640x360 avant/après (île, cathédrale, gare, train d'intro, nuit) quasi identiques ; après toutes les armes à 2 niveaux d'amélioration, tous les atouts, 12 zombies et bonus : toujours 58 programmes, aucune erreur console ; achat d'un atout, de la boîte et du Pack-a-Punch OK.
  - Non vérifié : véhicules en mouvement, multijoueur, vitres vues de près depuis l'intérieur du train.

## v0.93.0 (2026-11-13)
**Façades de Strasbourg : chaque bâtiment a maintenant un style fidèle à son quartier.**
- **Classement** (`archStyle.js`) : chaque bâtiment reçoit un style, toujours le même, d'après ses données OpenStreetMap et son quartier : colombage, enduit, hôtel classique du XVIIIᵉ, grès rose civil, Neustadt (1871-1918) ou moderne. `tools/arch-stats.mjs` donne le décompte par style et par quartier.
- **Colombages** (Petite France, cathédrale) : étages en encorbellement, poutres, croix de Saint-André, toits à 55-60°, rangées de lucarnes.
- **Hôtels classiques** : toits mansardés, fenêtres alignées avec les lucarnes, portes cochères.
- **Neustadt** : oriels, tourelles d'angle ; grès rose : pignons à gradins.
- **Façades** : toutes les textures de façade sont réunies dans une seule texture à couches (`facadeAtlas.js`, `facadeLayers.js`, `facadeDraw.js`).
- **Rien ne bouge en jeu** : les objets, machines, boîtes et points d'apparition restent exactement à la même place (l'état du tirage aléatoire après les bâtiments est identique). Les collisions et la navigation ne changent pas.
- **Perf** : départ île à 238 appels de rendu (279 avant les façades), 1,18 M triangles, 391 Mo ; gare 177 appels ; intro 122 appels. Shaders : 85, toujours au-dessus du budget de 60.
- **Vérifié** :
  - le build passe aux deux étapes ;
  - 0 paire de faces qui se chevauchent aux 5 endroits scannés ;
  - captures regardées : Petite France (colombages), place Kléber (lucarnes, encadrements), Petite France de nuit (sombre, comme avant) ;
  - aucune erreur console.
- **Non vérifié** :
  - les oriels et les tourelles : aucun des points de vue pris ne les montre clairement (le bord nord est sur l'eau) ;
  - la rue des Juifs avant/après ;
  - le multijoueur ;
  - le scan complet des blocages.
- **Pas fait** : cadres de lucarnes en relief, enduit rugueux Heimatstil, rugosité par couche.
- **Outils** : le scan de chevauchement a besoin de `?keepgeom` dans l'URL (il lit des données que le jeu libère normalement) ; `tools/stuck-scan.mjs` accepte `AT=x,z` et `ZF_PREFIX`.

## v0.92.0 (2026-11-13)
**Défense : immeubles fortifiés, fenêtres barricadées, point de repli.**
- **30 immeubles fortifiés** (1 à 2 par zone, choisis de façon déterministe) ont un ou deux étages avec escalier à demi-paliers, couloir et pièces (`keyBuildings.js`). Les zombies montent les escaliers : un zombie placé à 4 m du pied de l'escalier atteint l'étage en 11 à 25 s dans 10 immeubles sur 10 testés.
- **Fenêtres barricadées** (`barricades.js`) : trois par immeuble. Les zombies arrachent les 6 planches une par une (environ 8 s en manche 5). On les recloue en maintenant **E** (+10 points par planche, plafonné à 500 points par manche). Le serveur de l'hôte décide et les clients reçoivent l'état par lots.
- **Porte de l'escalier payante** (500 à 1 250 points selon la zone) : tant qu'elle est fermée, les zombies ne peuvent pas monter.
- **Point de repli** au dernier étage : une salle avec sa porte barricadée et une caisse de munitions (une recharge par manche et par joueur).
- **Barricade de fortune** : achetée au poste de munitions, une par joueur et quatre au total. Elle ne coupe jamais le chemin des zombies.
- **Tonneaux explosifs** : 2 par immeuble fortifié.
- **Réglages** : `keyBuildings`, `barricades`, `barrels` dans `src/config.js`.
- **Perf** : départ île à 273 appels, 1,14 M triangles, 391 Mo (le budget de mémoire est de 400 Mo) ; gare 200 appels ; intro 123 appels. Dans un immeuble fortifié, l'agent a mesuré 287 appels (budget 300).
- **Vérifié** :
  - le build passe aux 3 étapes ;
  - itinéraires d'escalier finis pour les 30 immeubles ;
  - 12 077 cellules d'étage valides ;
  - marche du joueur sur 28 escaliers sans saut ni blocage ;
  - réparation (+10, plafond 500) et arrachage des planches ;
  - porte d'escalier fermée → chemin infini, ouverte → 25,8 ;
  - barricade de fortune dans un couloir : chemin toujours fini ;
  - un tir fait exploser un tonneau et tue les zombies proches ;
  - l'outil de recherche de blocages (`stuck-scan`) : 0 joueur bloqué ;
  - capture regardée : fenêtres barricadées et porte à 500 points visibles dans la rue.
- **Non vérifié** :
  - multijoueur réel : les messages hôte/client sont testés en appelant les fonctions directement, sans deux navigateurs ;
  - un étage vu de l'intérieur, la caisse de munitions et la porte d'escalier de près ;
  - l'apparition des zombies à l'extérieur quand on est dans un immeuble ;
  - `game.update` : p95 de 3,7 à 5,3 ms mesuré par l'agent sur l'ancienne base, donc possiblement au-dessus du budget de 4 ms, à remesurer sur une machine au calme.
- **Écarts avec le plan** : un immeuble appartient à la zone de sa porte sur la rue ; la barricade de fortune est payée à l'achat et non à la pose ; les dégâts d'un tonneau sont de 1 000 (au lieu de 600) ; la touche de réparation est E (au lieu de F).
- **Piège déjà connu** : le scan des blocages signale une poche à (-414,6 ; 74,9), à 36 m de tout immeuble fortifié ; elle est au même endroit avant et après cette étape.

## v0.91.0 (2026-11-13)
**Nouvelle intro : 4 min 27 s de train sur 6 km de la vraie ligne.**
- **Train** : une rame de type Régiolis à 4 caisses articulées, refaite de zéro : nez arrondi avec pare-brise incliné, plancher bas au milieu et relevé aux extrémités, marches, rangées de sièges, porte-bagages, cloisons, soufflets. Livrée neutre : aucun logo SNCF/TER. L'intérieur suit la hauteur du plancher (`train.floorAt`), et les zombies du trajet, le tram et les grenades l'utilisent.
- **Trajet** : 6 km en arrivant du sud-ouest par la ligne de Molsheim (l'outil `tools/fetch-ride.mjs` complète `rail.json` avec 4,7 km de voie réelle). Le trajet dure 267 s : 100 km/h en rase campagne, 80 km/h aux abords de la ville, puis ralentissement, passage d'un obstacle et arrêt à quai.
- **Paysage** : le vrai paysage le long de la voie (`rideLand.js`) : maisons à colombages, clochers, champs, haies, peupliers, passages à niveau avec feux clignotants, remblai et ponts (décor seulement : la voie reste plate). Passage de la nuit à l'aube, brouillon plus léger, ligne des Vosges dans le ciel.
- **Protection pendant le trajet** : les zombies du train blessent mais ne peuvent plus tuer avant l'arrivée (réglage `intro.rideMinHealth` = 15 PV). Sans elle, un joueur immobile mourait avant la manche 1 sur ce trajet plus long. Passer l'intro reste possible en maintenant Espace.
- **Perf** : intro à 118 appels et 0,60 M triangles ; départ île à 279 appels, 1,10 M triangles, 368 Mo.
- **Vérifié** :
  - le build passe ;
  - trajet complet en headless jusqu'à la manche 1, sans erreur console ;
  - passage de l'intro depuis τ = 230 ;
  - marche d'un wagon à l'autre sans blocage ;
  - captures de l'intérieur, du nez et du paysage à la fenêtre ;
  - une capture à 2 minutes de trajet regardée : le paysage de nuit, le plan de la fenêtre et le faisceau de la lampe sont corrects.
- **Non vérifié** :
  - multijoueur et joueur qui rejoint en cours de trajet ;
  - passages à niveau, ponts et arrivée dans le faisceau de voies de la gare, regardés de près ;
  - le rendu de jour.
- **Sons manquants** : cloche de passage à niveau, grondement de pont (à ajouter côté audio).

## v0.90.0 (2026-11-13)
**Optimisation (étapes A2 + A3) : moitié moins de triangles et de mémoire.**
- Au départ (Marché-Neuf) :
  - triangles : 1,97 M → 0,92 M (budget 1,5 M) ;
  - mémoire JS : environ 800 Mo → 347 Mo (budget 400) ;
  - appels de rendu : 239 (budget 300).
  - La gare (185 appels, 0,64 M triangles) et l'intro (96 appels, 0,51 M triangles) ne changent pas.
- **Sol** : découpé en morceaux que la caméra ne dessine que s'ils sont dans le champ (`groundChunks.js`, réglage `graphics.groundChunk`).
- **Arbres** : seuls ceux à portée de la caméra sont dessinés, ombres comprises (réglage `graphics.trees.range`). La liste est recalculée quand la caméra a bougé.
- **Géométrie statique** (façades, intérieurs, reliefs, gare, rails, sol) : sa copie en mémoire JS est libérée une fois envoyée à la carte graphique (`gpuOnly.js`). Si le navigateur perd le contexte WebGL, la page se recharge.
- **Outils** : `tools/perf-probe.js` mesure maintenant la mémoire après un ramasse-miettes forcé, donc les anciens chiffres de mémoire ne sont pas directement comparables.
- **Pas atteint** : le budget de 60 shaders (85 aujourd'hui). Ce sont tous des combinaisons de matériaux différentes ; il faudra revoir les matériaux, sans doute avec les façades (étape C).
- **Vérifié** :
  - le build passe ;
  - mesures chiffrées au départ, à la gare et dans l'intro ;
  - captures regardées : départ et un intérieur de magasins (rendu correct) ; l'agent a aussi comparé départ, cathédrale et gare avant/après, sans différence ;
  - l'agent a testé en jeu les achats (porte, atout, boîte, Pack-a-Punch) et le passage île ↔ gare, sans erreur console.
- **Non vérifié** :
  - le coût de `game.update` : la mesure est faussée par la machine surchargée pendant le test (trois navigateurs en parallèle) ;
  - la croissance de la mémoire sur 10 minutes ;
  - le multijoueur ;
  - la perte réelle du contexte WebGL.

## v0.89.0 (2026-11-12)
**Optimisation (étape A1) : 3 fois moins d'appels de rendu.**
- Au départ (Marché-Neuf), le jeu passe de 858 à 271 appels de rendu par image le jour, et 253 la nuit. À la gare (quai 1), il passe de 319 à 185. Dans l'intro en train, il passe de 110 à 96. Toutes ces vues sont maintenant sous le budget de 300.
- **Ombres** : seuls les gros objets proches projettent une ombre. Les bâtiments utilisent un modèle simplifié pour l'ombre (`shadowProxy.js`).
- **Machines, accessoires et viewmodel** : les machines (atouts, munitions, boîte mystère, Pack-a-Punch), les accessoires et l'arme en main sont fusionnés par matériau (`bake.js`). Les pièces animées restent séparées (couvercle de la boîte, engrenages du PaP).
- **Barricades des portes payantes** : elles sont regroupées par morceau de carte (`gateBatch.js`). Le morceau est reconstruit quand une porte s'ouvre.
- **Petits détails** : ils sont masqués au-delà d'environ 90 m (`detailCull.js`).
- **Tuiles de façades** : elles passent de 160 à 240 m. Les nouveaux réglages sont `graphics.detailCull`, `cityTile` et `propShadows`.
- **Pas encore fait** : les triangles restent à 1,97 M au départ (budget 1,5 M) et la mémoire à environ 800 Mo (budget 400). Ce seront les étapes A2 (façades lointaines simplifiées) et A3 (mémoire).
- **Vérifié** :
  - le build passe ;
  - mesures chiffrées au départ (jour et nuit), à la gare et dans l'intro ;
  - captures avant/après regardées (départ, machine d'atout, munitions, AK amélioré en main, barricade, gare, départ de nuit) : rendu identique ;
  - achats testés en jeu (atout, munitions, arme murale, boîte mystère, Pack-a-Punch) ;
  - passage île ↔ gare ;
  - ouverture des 58 portes d'un coup, comme pour un joueur qui rejoint en cours de partie : 48 ms, aucune erreur.
- **Non vérifié** :
  - partie multijoueur réelle : l'ancien test `tools/mp-smoke.mjs` ne fonctionne plus depuis l'arrivée de l'intro et du lobby, mais les clients passent par le même code d'ouverture de porte ;
  - portes du portail de la cathédrale ;
  - fluidité sur un vrai GPU.

## v0.88.1 (2026-11-12)
- Retour aux sons d'avant Gemini, à ta demande : les voix françaises (annonces du train et du tram, narrateur, survivant), les cris de zombies, les bruits de pas et les ambiances de la gare et de la ville ajoutés en v0.86.0 et v0.87.0 sont retirés (77 fichiers sons, leur code et leurs appels dans le jeu). Les sons de synthèse d'avant et tes musiques (`public/music/`, inchangées) restent.
- Conservé : le pistolet de départ au hasard, le passage entre les wagons réparé, la documentation et les outils ajoutés depuis.
- Vérifié : build ; intro jouée 30 s et départ sur l'île sans erreur ; les 46 sons d'avant appelés un par un sans erreur. Non vérifié : écoute réelle.

## v0.88.0 (2026-11-12)
- Mémoire technique du projet : nouveau `docs/ARCHITECTURE.md` (conventions de code, chaîne de rendu, mécanismes de performance et budgets, génération des bâtiments et des intérieurs, déterminisme, systèmes de progression, limites pour étendre la carte à toute la ville). README, `AGENTS.md` et `CLAUDE.md` mis à jour et renvoient vers ce document.
- Documentation officielle téléchargée dans la branche `reference-docs` (three.js r170, Vite 6.4.3, ws 8.22.0, Playwright 1.63.0, MDN : Web Audio, WebGL, WebSocket), aux versions utilisées par le jeu ; `tools/fetch-reference-docs.sh` la régénère.
- Nouvel outil de mesure `tools/perf-probe.js` et skill `perf-check` (appels de dessin, triangles, objets, mémoire, coût de la simulation). Premières mesures : départ sur l'île 858 appels de dessin et 2,29 M de triangles (budget 300 et 1,5 M), 756 Mo de mémoire ; gare 319 appels ; intro 110 appels.
- Aucun changement de jeu (un commentaire de code corrigé). Vérifié : build ; outil de mesure lancé sur l'île, la gare et l'intro ; branche de docs poussée (509 fichiers). Non vérifié : performances sur une vraie carte graphique.

## v0.87.1 (2026-11-12)
- Nouveau dossier pour faire l'intro vidéo avec Google AI Studio (`docs/AI_STUDIO_VIDEO.md`) : une vidéo d'environ 56 s en 7 plans de 8 s (train de nuit, couloir, zombie à la vitre, zombie dans l'allée, arrivée à l'aube sous la verrière, quai, façade de la gare), avec pour chaque plan l'image de départ, le texte à donner à Veo, le bloc de style commun, les voix et sons à placer au montage, des plans de remplacement et la marche à suivre pour assembler.
- Les 14 images de référence sont de vraies captures du jeu (sans interface), prises à l'aube, au crépuscule et de nuit ; elles sont fournies à part dans un dossier à télécharger, pas dans le dépôt.
- Aucun changement de jeu. Vérifié : images regardées une à une sur planches ; le test de capture (caméra libre, interface masquée) tourne sans erreur. Non vérifié : le résultat de Veo (pas encore essayé).

## v0.87.0 (2026-11-12)
- **Partie A du brief audio (`docs/AI_STUDIO_BRIEF.md`)** : régénération des 28 voix françaises avec découpage prosodique par proposition, respirations naturelles, chuchotement spectral (`intro_roof`), panique montante (`intro_pa_panic`), grognement de douleur réel (`char_hurt_1`) et résonance grave du narrateur.
- **Partie B du brief audio (20 nouveaux sons)** : génération et intégration en jeu des 6 râles de zombies (`zombie_groan_a..f`), 3 cris d'attaque (`zombie_attack_a..c`), 3 râles d'agonie (`zombie_die_a..c`), prise de fenêtre étouffée par la vitre (`zombie_window_grab`), 4 cris courts de douleur homme/femme (`player_hurt_a..d`), mise à terre (`player_down`), réanimation (`player_revive`) et annonce PA interrompue par les grésillements et les cris (`pa_cut`), accompagnés de `manifest.json`.
- *Vérifié : `npx vite build` OK, 48 fichiers WAV (48 kHz, 16 bits, mono, crête -3,0 dBFS) générés dans `/home/david/Téléchargements/ai_studio_audio/` + 48 fichiers `.ogg` dans `public/sfx/` + `manifest.json`, 57 méthodes `Sfx` testées sans erreur / Non vérifié : sons non écoutés.*

## v0.86.2 (2026-11-10)
- Le dossier de commande pour Google AI Studio (`docs/AI_STUDIO_BRIEF.md`) est refait autour des 28 voix déjà en jeu (annonces du train et du tram, narrateur, voix du survivant) : mêmes noms de fichiers, textes exacts, locuteur et ton de chaque réplique, format demandé. Les fichiers rapportés remplacent les voix de synthèse actuelles sans changer le code. Les nouveaux sons (zombies, joueur) sont en option, en seconde partie.
- Aucun changement de jeu. Vérifié : le jeu fusionné avec le travail de Gemini démarre avec un seul pistolet, les 53 sons passent le test sans erreur ; la liste des 28 fichiers vient du script de génération. Non vérifié : le résultat d'AI Studio (pas encore reçu) et la conversion des fichiers rapportés.

## v0.86.1 (2026-11-10)
- On démarre maintenant avec un seul pistolet de base, tiré au hasard pour chaque joueur parmi le Colt M1911 et l'AREX ZERO 1 (plus de M4A1 au départ) ; les autres armes s'achètent au mur ou se trouvent dans la boîte mystère. La liste est dans `startPistols` (config).
- Train de l'intro : les portes entre les voitures étaient en partie bouchées par une plaque beige à bord diagonal (un habillage mal découpé) ; l'ouverture est maintenant dégagée entre chaque voiture.
- Nouveau dossier de commande pour les voix et les sons (`docs/AI_STUDIO_BRIEF.md`) : un seul fichier à envoyer dans Google AI Studio, avec les annonces (train, tram), les voix de zombies et de joueurs, les ambiances, les pas et les petits bruitages à produire, leur format et le nom de chaque fichier.
- Vérifié : build ; démarrage en jeu avec un seul pistolet (M1911 obtenu), aucune erreur ; lancer de rayons à travers l'ouverture entre deux voitures (la plaque a disparu, seul reste le haut du mur) ; capture de l'ouverture regardée. Non vérifié : tirage de l'AREX au démarrage (même code), les portes dans le train en marche à la nuit tombée, la sauvegarde des voix.

## v0.86.0 (2026-11-09)
- **Bruits de pas selon la surface** : pas distincts sur pierre/asphalte (`stone`), plancher bois (`wood`), grilles/passerelles métalliques (`metal`) et quais de gare/tram (`platform`), avec cadence et impact renforcés au sprint et à l'atterrissage.
- **Audio du tram et du train d'intro** : cloche d'avertissement (`tramBell`), pneumatique et glissement des portes (`tramDoors`), moteur de tramway enrichi (onduleur PWM, harmonique de traction, crissement de bride en courbe, joints de rail) et sifflement d'air dans les vitres brisées du train d'intro.
- **Armes et véhicules améliorés** : sous-basse punchy, claquement mécanique de culasse, queue de réverbération urbaine et tintement de douille/cartouche au sol pour les armes à feu ; formant d'échappement, bruit de roulement des pneus et pétarades à la décélération pour les véhicules.
- **Ambiances sonores de station et de ville** : boucles d'ambiance dédiées pour l'intérieur de la gare/métro (grondement de ventilation, bourdonnement des néons, gouttes d'eau, grondement lointain) et l'extérieur urbain (vent dans les ruelles, bourdonnement électrique, sirène lointaine, tôle au vent), en complément de la musique existante.
- **Voix françaises du narrateur, de l'interphone et des personnages** : annonces vocales de l'intro dans le train (interphone RATP et narrateur), annonces des trams de transfert entre la Gare Centrale et les Hauts-de-France, voix du narrateur pour les manches et bonus, et répliques vocales partagées pour tous les personnages (rechargement, chargeur vide, blessure, mise à terre, réanimation, tir dans la tête, achat d'arme).
- *Vérifié : `npx vite build` OK, 28 fichiers vocaux `.ogg` générés dans `public/sfx/`, 53 méthodes et boucles `Sfx` testées sans erreur / Non vérifié : Playwright absent sur la machine hôte, sons non écoutés.*

## v0.85.0 (2026-11-09)
- Nouvel outil `tools/token-meter.mjs` : compteur de jetons à partir des vraies données enregistrées par Claude Code (conversation principale et sous-agents) : jetons écrits, entrée, cache écrit, cache lu ; depuis le dernier appel, depuis le démarrage du compteur, pour toute la session, et sur 7 jours par modèle (`--week`). Claude l'affiche à la fin de ses réponses.
- Constat du premier relevé sur 7 jours : 1,66 M de jetons écrits, dont 87 % par Opus et 72 % par les sous-agents, d'où le passage de `gameplay-coder` sur Sonnet.
- Aucun changement de jeu. Vérifié : le compteur tourne sur la session en cours (totaux, 7 jours, remise à zéro). Non vérifié : correspondance exacte avec le pourcentage de la limite hebdomadaire (formule non publique ; `/usage` donne le chiffre réel).

## v0.84.1 (2026-11-09)
- L'agent de développement `gameplay-coder` passe de Opus 5.5 à Sonnet 5.5 (effort élevé) pour réduire la consommation hebdomadaire ; seul `game-designer` reste sur Opus 5.5.
- Aucun changement de jeu. Vérifié : réglage de l'agent et des consignes relus. Non vérifié : qualité du code produit par l'agent sur Sonnet à l'usage.

## v0.84.0 (2026-11-09)
- Préparation du travail en parallèle avec Gemini sur tout ce qui est sonore : Gemini est responsable de `src/audio.js`, `src/music.js`, `public/music/`, `public/sfx/` ; Claude du reste. Nouveaux fichiers `GEMINI.md`, `AGENTS.md` (règles communes et répartition), `docs/AUDIO.md` (fonctionnement du son, règles, liste de demandes entre les deux : ambiance de la gare, bruits de pas, cloche du tram, ambiance de la ville) et `.gemini/styleguide.md` (relecture des PR de Gemini).
- Nouvel outil `tools/ship.mjs` : une seule commande pour publier (rebase sur `main`, prochain numéro de version libre, entrée du journal, docs, build, commit, push de la branche et de `main`) ; deux agents peuvent publier chacun de leur côté sans conflit de version. `tools/scopes.json` limite Gemini à ses fichiers sonores.
- Nouvel outil `tools/audio-smoke.js` : appelle chacun des 46 sons du jeu et signale ceux qui plantent (aucun ne plante).
- Économie de jetons : règles dans `CLAUDE.md` (modèle par défaut, ne pas lire les gros fichiers, rapports courts), rapports des sous-agents limités à 200 mots, lecture des données volumineuses interdite dans `.claude/settings.json`, captures plus petites dans la skill play-test, skill ship réduite à une commande.
- Aucun changement de jeu. Vérifié : le script de test sonore tourne sur le jeu (46 sons, 0 erreur) ; la publication elle-même est faite avec le nouveau script. Non vérifié : un vrai travail de Gemini sur la branche `gemini/audio`, le script avec deux agents en même temps.

## v0.83.1 (2026-11-08)
- Plus de texte « ZQSD : marcher · train en marche… » pendant le trajet en train (intro) ni pendant le trajet en tram de transfert : l'écran reste dégagé. Les annonces, l'indication pour passer l'intro, le compte à rebours du tram et le texte de descente à quai restent.
- Vérifié : build ; intro lancée (aucun texte à τ = 10 s, annonce affichée, capture regardée) ; après le passage de l'intro, le texte de descente à quai réapparaît ; aucune erreur. Non vérifié : trajet en tram rejoué (même changement, une ligne).

## v0.83.0 (2026-11-08)
- Le tram de transfert roule vraiment : le trajet Gare Centrale ↔ Homme de Fer suit le vrai tracé de la ligne C (données OpenStreetMap) : départ du parvis, rue du Faubourg de Saverne (l'arrêt est passé au ralenti), pont sur l'Ill, arrivée à l'Homme de Fer. Fini l'écran noir de la v0.79.
- On voyage debout dans la rame : on peut y marcher et tourner, les portes restent verrouillées jusqu'à l'arrêt. Annonces « Tram C — direction … » et « Prochain arrêt : … », titre à l'arrivée.
- Le trajet dure environ 35 s, avec deux courts fondus au noir (~1 s) qui raccourcissent le kilomètre réel et cachent le passage gare ↔ île.
- Pendant le trajet, aucun zombie ne vous poursuit ni ne vous blesse ; à l'arrivée, les portes s'ouvrent côté quai et la zone d'arrivée s'ouvre comme avant.
- Nouveau décor entre la gare et l'île : rails et caténaire de la ligne C, pont en grès sur l'Ill, quai de Faubourg de Saverne.
- En coop, tout le monde voit la même rame avec les coéquipiers debout dedans ; ceux qui restent à quai ne sont pas concernés.
- Note : la vraie ligne C ne passe pas par Alt Winmärik (c'est la ligne B/F) ; le trajet suit le tracé réel.
- Vérifié : build ; trajet gare → Homme de Fer lancé dans le jeu (arrivée sur l'île, zone Homme de Fer, PV restés à 100, aucune erreur) ; captures regardées (pont de jour, rue de nuit, arrivée). Selon le développeur : aller et retour en marchant dans la rame sans en sortir, de jour et de nuit ; aucun zombie dans la rame ; deux onglets (départ groupé, et un passager pendant que l'autre reste) ; intro, départ gare et départ classique sans erreur ; 187 à 249 appels de dessin côté gare.
- Non vérifié : retour de nuit, vraie latence réseau, arrivée en cours de trajet, vraie carte graphique.
- Limites : un joueur resté à quai voit la rame apparaître/disparaître aux coupes ; la rame peut traverser le tram conductible s'il est sur la voie B/C/F ; si le tram conductible occupe le quai, la rame s'arrête 36 m plus loin ; sur l'île, certaines vues du trajet (pont) dépassent déjà le budget d'appels de dessin (coût de l'île, pas du tram).

## v0.82.0 (2026-11-08)
- Les zombies attaquent le train. Pendant le trajet, des zombies longent la voie : abattez-les par les fenêtres. Ceux qui restent sur la voie sont percutés par la locomotive (choc, sang sur le pare-brise, 0 point).
- Au ralentissement près des wagons déraillés : « Ils s'accrochent aux fenêtres ! ». Des zombies courent le long du train, s'agrippent à une fenêtre, la vitre se fend puis vole en éclats (elle reste cassée, le vent s'engouffre), ils grimpent à l'intérieur et vous poursuivent dans l'allée. Au plus 4 accrochés à la fois (8 à quatre joueurs) ; on peut les abattre à la fenêtre.
- Des pas sur le toit, puis la porte arrière de la dernière voiture est forcée : des zombies arrivent par l'intercirculation.
- À l'arrivée, les zombies encore à bord descendent sur le quai et quelques-uns sortent du ballast ; la manche 1 commence comme d'habitude. Passer l'intro fait disparaître les zombies du trajet.
- Coop : l'hôte décide de tout, les zombies du trajet suivent le train chez chacun, chaque joueur reçoit ses propres points.
- Vérifié : build ; intro déroulée jusqu'au ralentissement sans erreur (9 zombies autour du train, 144 appels de dessin) ; captures regardées (zombie accroché à une vitre fendue, zombie dans l'allée, intérieur au ralentissement). Selon le développeur : trajet solo complet pas à pas (21 zombies, 19 éliminés par un tireur automatique, 2 percutés), plafond des zombies accrochés respecté, aucun zombie hors de la caisse en marche ou au freinage, joueur immobile blessé puis à terre, arrivée, saut de l'intro, manche 1 terminée, deux onglets hôte + client (zombies attachés au train chez le client, points du client crédités au client, mêmes fenêtres cassées), départs classique et gare et tram vers Homme de Fer sans erreur.
- Non vérifié : jeu en temps réel à la souris, sons, 3 ou 4 joueurs, arrivée en cours de trajet, coéquipier à terre dans le train en marche, coup de couteau sur un zombie accroché.
- À surveiller : un tireur parfait gagne ~1 560 pts pendant le trajet (objectif ~1 000) ; les balles traversent le bas des parois ; les fenêtres restent cassées après un saut de l'intro ; l'intro démarre toujours avec le M4A1 en main.

## v0.81.0 (2026-11-07)
- L'intro en train : la partie commence désormais dans le train régional 17412 qui arrive de nuit en gare de Strasbourg (~95 s) : carton « TRAIN RÉGIONAL 17412 — DIRECTION STRASBOURG », annonces à bord, 80 km/h, « RALENTISSEMENT — Obstacle sur la voie » à 15 km/h devant des wagons déraillés, 50 km/h, arrêt au quai 1 sous la halle.
- On marche dans les voitures et les intercirculations pendant que le train roule (portes verrouillées), avec un léger roulis et les secousses des joints de rail ; les grenades restent dans la voiture même au freinage ; on peut tirer par les fenêtres.
- À l'arrêt : « STRASBOURG — Terminus. Tout le monde descend. », portes ouvertes, puis la manche 1 commence 5 s plus tard (zone Quais).
- Maintenir [Espace] 1,5 s pour passer l'introduction (en coop : l'hôte seulement).
- Décor le long de la voie : clôtures, arbres, entrepôts, immeubles et maisons aux fenêtres éclairées, lampadaires, signaux ; sol sombre jusqu'à l'horizon.
- Sons : roulement, joints de rail, crissement des freins, carillon, porte-voix qui grésille, portes.
- Menu « Départ » : Train régional (par défaut), Gare Centrale, Classique (Grande Île au hasard). `?debug&intro` lance l'intro ; `?debug` seul garde le départ classique.
- Coop : l'hôte donne le tempo du train, un joueur qui arrive pendant le trajet monte en voiture 3.
- Vérifié : build ; intro lancée et déroulée jusqu'à τ = 50 sans erreur (train en route, nuit, 142 appels de dessin) ; départ classique sur l'île sans erreur ; captures regardées (intérieur en marche, ralentissement, arrivée « Terminus »). Selon le développeur : trajet complet pas à pas en marchant dans les 3 voitures et les intercirculations à 80 km/h et au freinage sans jamais sortir du train, portes fermées infranchissables, arrêt exact, manche 1 en zone Quais, passage de l'intro, recommencer, départs classique et gare, grenades et tirs dans le train qui roule, 147 à 164 appels de dessin pendant le trajet, test à deux onglets (départ du salon, arrivée en cours de route, avatars dans le train, passage synchronisé).
- Non vérifié : le son à l'oreille, le ressenti sur un vrai GPU, le multijoueur sur un vrai réseau (l'écart de position du train entre deux joueurs n'a pas pu être mesuré proprement en dessous de 0,5 m dans le banc de test), le bouton REJOUER cliqué.
- Limites : pas encore de zombies pendant le trajet (phase 4) ; de nuit le décor se lit surtout par les fenêtres éclairées ; le HUD affiche « MANCHE 1 » pendant le trajet ; un joueur qui arrive après l'arrêt apparaît au départ de la gare.

## v0.80.0 (2026-11-07)
- Gare : un train régional (locomotive « 17412 » sans marque + 3 voitures) attend au quai 1, portes ouvertes. On y monte depuis le quai, on parcourt les trois voitures (sièges 2+2, porte-bagages, bandeaux LED dont certains clignotent ou sont morts, écrans « Prochain arrêt : Strasbourg », vestibules, WC, sang) et les intercirculations ; la cabine est verrouillée.
- On tire à travers les fenêtres ; les grenades lancées à l'intérieur rebondissent sur les parois et restent dans la voiture.
- Les zombies de la gare montent par les portes et suivent l'allée jusqu'au joueur ; ils redescendent quand il est sorti.
- Voies SNCF redessinées (rails profilés, traverses, ballast en relief) et voie d'approche du sud-ouest (2,1 km) avec sa caténaire : préparation de l'arrivée en train. Passerelles du quai 1 écartées ; la rame morte de la voie 2 est retirée.
- Moins d'appels de dessin à la gare : machines, armes au mur et grilles à plus de 60 m ne sont plus dessinées (pire vue 395 → 382 avec ombres).
- `?debug&gare&train` démarre debout dans le train.
- Vérifié : build ; partie lancée dans le train et sur l'île sans erreur ; captures regardées (intérieur, train à quai, voie d'approche). Selon le développeur : montée, parcours des 3 voitures et des intercirculations, descente, sans blocage ; 7 zombies montés à bord qui frappent le joueur, sortis en ~8 s ; 5 grenades à l'intérieur ; tir par les fenêtres ; à deux joueurs, l'avatar du coéquipier suit le train ; recherche de pièges dans la gare : 0 ; tram de l'île inchangé.
- Non vérifié : aspect de nuit, test à trois joueurs, vraie carte graphique, partie complète.
- Limites connues : 6 vues de la gare sur 8 dépassent encore 300 appels de dessin ; les balles traversent toute la caisse ; une grenade lancée du quai rebondit sur le train ; les objets de la gare apparaissent d'un coup à 60 m ; au loin, la voie d'approche n'a qu'une bande de sol de ±24 m (vide au-delà, visible de jour) : à compléter pour l'intro en mouvement.

## v0.79.1 (2026-11-07)
- OpenStreetMap recontacté : le serveur Overpass coupe toujours la connexion et ses deux miroirs ne répondent pas, mais l'API officielle d'OSM répond. La zone de la gare y a été retéléchargée (8 388 éléments) et comparée à l'extraction du 24/10 utilisée par le jeu : bâtiments, quais et voies inchangés (seuls des lignes de bus/train, plaques commémoratives et toilettes ont été modifiés). Les données du jeu restent donc à jour.
- L'arrêt de tram « Gare Centrale » du jeu, déduit des rails de l'IGN, est à 2,3 m du vrai arrêt OSM.
- Outil `tools/fetch-rail.mjs --osm` : passe à l'API OSM quand Overpass ne répond pas, et ne sert plus qu'à vérifier la position de l'arrêt (avant, s'il avait réussi, il aurait placé un arrêt sans voie en tête de liste et cassé le tram de la gare).
- Aucun changement de jeu. Vérifié : outil lancé avec `--bdtopo --osm` vers des fichiers d'essai (bascule sur l'API OSM, 4 arrêts trouvés, écart 2,3 m) ; données du jeu non régénérées.

## v0.79.0 (2026-11-07)
- Gare de Strasbourg : nouvelle zone jouable séparée, placée à ses vraies coordonnées et construite d'après les vrais contours (bâtiment de 1883, verrière de 2007 sur sa vraie courbe, halle à deux nefs, hall, quais posés sur les voies SNCF réelles, rame à l'arrêt, passerelles, place de la Gare avec l'arrêt de tram « Gare Centrale »).
- 3 zones à ouvrir : Quais, Hall de la Gare (porte 750 pts), Place de la Gare (1 000 pts), avec leur propre grille de navigation pour les zombies, armes au mur et points d'apparition.
- Tram de transfert : bornes à Gare Centrale et à Homme de Fer (quais B, C, F). [E] appelle le tram (départ dans 8 s), les joueurs à bord partent ensemble : trajet animé de 7 s, fondu au noir, arrivée à l'autre arrêt. En multijoueur, c'est l'hôte qui décide qui monte.
- Menu : nouvelle option « Départ : Gare Centrale » ; `?debug&gare` démarre à la gare.
- Données : outil `tools/fetch-rail.mjs` (voies SNCF Réseau, contours OSM, altitude IGN), fichiers `public/data/gare.json` et `rail.json`.
- Vérifié : build ; partie lancée à la gare sans erreur ; captures regardées (quais, place de la Gare, verrière, intérieur du tram) ; aller gare → Homme de Fer en solo (arrivée sur l'île, zone Homme de Fer, sans erreur). Selon le développeur : aller-retour à deux joueurs testé.
- Limites connues : le serveur Overpass (OSM) n'était pas joignable, les contours OSM viennent d'une extraction déjà présente dans le dépôt ; deux vues de la gare dépassent le budget d'appels de dessin (342 à 392 au lieu de 300) ; un joueur qui rejoint en cours de partie apparaît au départ choisi ; les zombies de la gare n'enjambent pas les fenêtres. Non vérifié : performances sur une vraie carte graphique, partie complète.

## v0.78.3 (2026-11-07)
- Conception de l'intro en train et de la gare de Strasbourg : spécification complète dans `docs/TRAIN_INTRO_SPEC.md` (train qui suit les vraies voies SNCF, gare modélisée fidèlement, liaison gare–ville par le tram avec animation, combat en mouvement, plan en 8 étapes).
- Sources de données identifiées et testées : voies SNCF Réseau (data.gouv.fr / ressources.data.sncf.com), altitude réelle IGN RGE ALTI, maquette 3D et LiDAR de l'Eurométropole de Strasbourg.
- Aucun changement de jeu.

## v0.78.2 (2026-11-07)
- Murs invisibles : nouveau scan « à pied » (4 000 marches avec la vraie collision du joueur, contrôle visuel à 3 hauteurs) puis vérification sur place de chaque cas. Sur 59 cas, 39 étaient du décor simplement chargé de près ; les autres étaient des bancs, barrières, étagères et angles de porte bien visibles, sauf les pièces envahies par du décor de rue (voiture garée, mobilier qui déborde dans la pièce). Ces pièces sont maintenant fermées par une vraie porte : 19 pièces fermées au total, aucune pièce isolée des zombies.
- Intérieurs : correctif des taches noires du parquet (texture mal remplie), plancher découpé pour suivre le relief, pièces plus sombres le jour (la lumière du ciel n'entre que par la porte), plafonniers moins éblouissants.
- Vérifié : build ; 1 135 pièces entièrement reliées à leur rue, aucune isolée ; captures de pièces et des cas suspects. Non vérifié : performances, multijoueur, partie complète.

## v0.78.1 (2026-11-07)
- Une seule carte : la Grande Île de Strasbourg. Le circuit d'essais véhicules et l'arène de test sont supprimés (fichiers, menus, boutons de changement de carte, menu Mod) : jeu plus léger.
- Hélicoptère retiré du jeu (trop instable) : modèle, pilotage, mitrailleuse, tableau de bord, caméra, son et emplacement de la place Kléber. Le 4x4 reste place Kléber.
- Correctif son : depuis la v0.70.0 la pulsation du moteur des motos et voitures était coupée (ligne tombée dans un commentaire) et l'arrêt d'un moteur levait une erreur ; rétabli.
- Vérifié : build ; partie chargée sans erreur (Strasbourg, 1 287 pièces, véhicules moto, voiture, grosse moto, 4x4, vélo) ; voiture et 4x4 conduits en simulation ; place Kléber regardée en capture. Non vérifié : multijoueur, son à l'oreille.

## v0.78.0 (2026-11-06)
- Intérieurs des rez-de-chaussée : 1 287 bâtiments ont maintenant une pièce praticable, ouverte sur la rue par une porte de 2,4 m (sol en parquet ou carrelage, murs avec soubassement, cimaise et plinthe, plafond, plafonnier allumé, étagères garnies). Les ouvertures de façade donnent sur une vraie pièce au lieu du vide.
- Zombies : les pièces font partie de la grille de navigation (les zombies entrent par la porte), aucun zombie n'apparaît au sol à l'intérieur ni par une fenêtre de la pièce où se trouve le joueur, chaque pièce prend la zone de sa rue.
- 12 pièces dont la porte était bouchée côté rue par du décor sont fermées par une vraie porte en bois (pas de cachette hors d'atteinte des zombies).
- Outil : nouvelle étape « walk » de `tools/stuck-scan.mjs` qui cherche les obstacles invisibles en marchant (0,3 / 0,9 / 1,6 m).
- Vérifié : build ; 1 138 pièces entièrement reliées à leur rue, 137 avec des recoins inaccessibles (derrière les étagères), aucune isolée ; un zombie lâché dans la rue a rejoint le joueur au fond d'une pièce en 7,2 s ; captures intérieur et extérieur, aucune erreur. Non vérifié : performances, multijoueur, partie complète.

## v0.77.0 (2026-11-06)
- Outils de développement passés à Claude Code : `CLAUDE.md` (règles et carte du code), 5 sous-agents dans `.claude/agents/` (game-designer et gameplay-coder sur Opus 5.5, explorer, playtest-bug-hunter et gui-test-debugger sur Sonnet 5.5, effort élevé), 4 skills dans `.claude/skills/` (play-test avec un harnais de test réutilisable, map-scan, weapon-sheet, ship), suppression de l'ancien format Gemini (`GEMINI.md`, `.agents/`).
- `.claude/settings.json` : commandes courantes autorisées sans confirmation ; hook de démarrage des sessions cloud qui installe les dépendances npm (sauté si rien n'a changé).
- Règle de travail : chaque changement part sur `main` avec un nouveau numéro de version et une entrée dans ce journal.
- Aucun changement de jeu. Vérifié : build, hook (installation, saut, réinstallation après changement), harnais (partie chargée, aucune erreur).

## v0.76.0 (2026-11-03)
- Collisions réalistes des voitures : carrosserie à trois cercles, rebond, glissement le long des murs, rotation sur un choc excentré ; dégâts selon la vitesse de l'impact (≈ 2 % des PV à 10 m/s, 21 % à 20 m/s, 53 % à 30 m/s de face).
- Dégâts extérieurs : bosses réelles dans la carrosserie, vitres fendues, étincelles, éclats ; voiture qui tire de travers si l'avant est abîmé ; carrosserie remise à neuf à la réparation.
- Correctif du relief : voitures et motos suivent maintenant le terrain.
- Vérifié : simulation contre un mur plan, captures après un choc. Non vérifié : conduite au clavier, multijoueur, visibilité des bosses selon l'angle.

## v0.75.0 (2026-11-03)
- Les 23 armes redessinées : silhouettes profilées (crosses, poignées, chargeurs courbes, pontets creux), canons tournés avec freins de bouche, rails et évents, à la place des blocs.
- Page d'outil `tools/weapon-sheet.html` pour voir toutes les armes.
- Vérifié : planche des 23 armes, M4, AK-47 et M4 Pack-a-Punch III en vue à la première personne.

## v0.74.0 (2026-11-02)
- Relief du terrain : ondulation douce des rues (±0,3 m), berges qui descendent vers l'eau (0,6 m), parvis de la cathédrale surélevé (0,4 m). Tout le décor, le joueur, les zombies et les tirs suivent la même hauteur.
- Vérifié : 80 bots sans blocage, aucune poche piégeante, captures.

## v0.73.0 (2026-11-02)
- Chaînages d'angle en pierre sur les bâtiments (hors colombages), sur toute la carte.

## v0.72.0 (2026-11-02)
- Correctif : deux points de départ du mode aléatoire (Temple-Neuf, Saint-Thomas) étaient dans un mur ; déplacés, plus un garde-fou qui ramène un départ bloqué sur une case libre.
- Façades : bandeaux d'étage, soubassements de pierre, relief des textures renforcé.

## v0.71.0 (2026-11-01)
- Cycle jour / nuit (Auto, Toujours nuit, Toujours jour), horloge sous le radar, zombies +10 % de vie la nuit.
- 9 nouveaux atouts (Œil-de-lynx, Cerise-foudre, Veuve noire, Vautour, Pierre tombale, Ultime Volonté, Bastion, Sixième sens, Cartouchière), 4 atouts portés au plus.
- Suppression de toute mention du portage Godot.
