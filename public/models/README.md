# Modèles 3D (`.glb`) — Zombie Survival

Ce dossier contient les modèles 3D riggés et texturés chargés automatiquement au démarrage du jeu (`src/main.js`) :

- `public/models/zombie.glb` — modèle 3D du zombie (chargé par `src/zombieModel.js`).
- `public/models/characters/<id>.glb` — modèles 3D des 8 personnages jouables (`marc`, `lea`, `karim`, `chloe`, `lucian`, `picsou`, `klukai`, `harry`), chargés par `src/characterModel.js`.

## Fonctionnement

- Préchargés en parallèle au démarrage avant `precompileShaders()`, puis utilisés pour le menu de sélection (`renderPortraits`), le joueur en vue 3e personne (véhicules/tram), les coéquipiers multijoueur et les zombies en jeu.
- Tout `.glb` peut être remplacé à l'identique par un autre modèle humanoïde riggé (squelette Mixamo / standard, face vers `+Z`, Y vers le haut) : la mise à l'échelle, le centrage et la synchronisation des os (A-pose / T-pose) sont automatiques.
- Si un fichier est absent, le jeu bascule automatiquement sur le modèle procédural d'origine (`src/zombieSkin.js` / `src/characters.js`).
