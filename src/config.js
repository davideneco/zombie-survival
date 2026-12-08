// Tous les réglages du jeu au même endroit : modifie-les pour équilibrer la difficulté.
// Pack-a-Punch à 3 niveaux (w.pap = 0 à 3). Chaque niveau coûte son prix, payé par le joueur avec ses propres points, et améliore l'arme
// DÉJÀ améliorée (I -> II -> III). Multiplicateurs sur les stats de base de l'arme (les atouts s'appliquent ensuite) :
//  price : prix du niveau ; color : reflet de l'arme (émissif ; le niveau III pulse à pulseHz) ; tracer / flash : couleurs de tir
//  dmg : dégâts (ray : pistolet à rayons) ; head : multiplicateur de tête ; pierce : zombies traversés en plus ; mag : chargeur ;
//  magX : coefficient de chargeur en plus (accessoire : chargeur allongé, tambour) ; reserve : réserve max ; reload : durée de rechargement ;
//  spread : dispersion ; ammo : coefficient du prix des munitions au mur.
export const PAP_LEVELS = [
  null,
  { roman: 'I', price: 5000, color: 0x6a22b8, tracer: 0xc070ff, flash: 0xd28cff, dmg: 2.5, ray: 1.6, head: 1.2, pierce: 2, mag: 1.5, magX: 1, reserve: 1.5, reload: 1, spread: 1, ammo: 3 },
  { roman: 'II', price: 10000, color: 0x1a6cff, tracer: 0x5aa0ff, flash: 0x8cc0ff, dmg: 3.5, ray: 2.2, head: 1.3, pierce: 3, mag: 1.5, magX: 1.33, reserve: 2, reload: 0.85, spread: 0.85, ammo: 4 },
  { roman: 'III', price: 20000, color: 0xff6a10, tracer: 0xff8a30, flash: 0xffb060, dmg: 5, ray: 3, head: 1.4, pierce: 4, mag: 1.5, magX: 1.33, reserve: 2.5, reload: 0.75, spread: 0.7, ammo: 5, pulseHz: 2 },
];

export const MAPS = {
  strasbourg: {
    id: 'strasbourg',
    name: 'Strasbourg — Grande Île',
    short: 'Grande Île, Strasbourg',
    badge: 'GRANDE MAP',
    desc: '27 quartiers, tramway, TGV, cathédrale & boss final',
  },
  citadelle: {
    id: 'citadelle',
    hidden: true,
    name: 'Besançon — Citadelle & La Boucle',
    short: 'Citadelle & La Boucle',
    badge: 'BOUCLE COMPLÈTE',
    desc: 'Citadelle Vauban, sous-sols & toute la Boucle du Doubs (18 zones : Cathédrale, Porte Noire, Granvelle, Beaux-Arts, Gare d’Eau & ponts du Doubs)',
  },
};

function resolveCurrentMap() {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem('zombie_map');
      if (saved && saved !== 'strasbourg') localStorage.setItem('zombie_map', 'strasbourg');
    }
  } catch {}
  return 'strasbourg';
}

export const CURRENT_MAP = resolveCurrentMap();

export const CITADELLE_SECTOR = {
  maxDist: 105,
  basePrice: 750,
  priceStep: 250,
  zones: [
    // Zone 0 : départ devant le Pavillon du Front Saint-Étienne
    { name: 'Front Saint-Étienne', start: true, seed: { x: -120, z: -195 }, items: ['station', 'wall:m1911', 'wall:shotgun', 'wall:smg', 'perk:quickrevive', 'box', 'nvg'] },
    // Zone 1 : aile ouest & Caserne
    { name: 'Caserne Ouest', seed: { x: -115, z: -110 }, doorPrice: 750, items: ['station', 'wall:mp5', 'wall:arex', 'perk:staminup', 'box'] },
    // Zone 2 : grande esplanade ouverte devant le Front Royal
    { name: 'Esplanade du Front Royal', seed: { x: -30, z: -90 }, doorPrice: 750, items: ['station', 'wall:famas', 'wall:shotgun', 'perk:speedcola', 'perk:deadshot', 'box'] },
    // Zone 3 : porte fortifiée & fossé du Front Royal
    { name: 'Front Royal', seed: { x: 45, z: -15 }, doorPrice: 1000, items: ['station', 'wall:ak47', 'wall:p90', 'perk:doubletap', 'perk:bandolier', 'box', 'nvg'] },
    // Zone 4 : Cour d'Honneur Nord (Cadets & Poudrière)
    { name: "Cour d'Honneur Nord", seed: { x: 80, z: 48 }, doorPrice: 1250, items: ['station', 'wall:rifle', 'wall:scar', 'perk:juggernog', 'perk:mulekick', 'box'] },
    // Zone 5 : Cour d'Honneur Sud (Grand Puits & Chapelle Saint-Étienne)
    { name: "Cour d'Honneur Sud", seed: { x: 64, z: 98 }, doorPrice: 1250, items: ['station', 'wall:lmg', 'wall:saiga', 'perk:phdflopper', 'perk:electriccherry', 'box'] },
    // Zone 6 : Front de Secours & Bastion du Roi
    { name: 'Front de Secours', seed: { x: 135, z: 180 }, doorPrice: 1500, items: ['station', 'wall:m249', 'wall:svd', 'perk:stronghold', 'perk:widowswine', 'box', 'nvg'] },
    // Zone 7 : Jardins & Bastion de la Reine
    { name: 'Bastion de la Reine', seed: { x: 105, z: 210 }, doorPrice: 1500, items: ['station', 'wall:deagle', 'wall:barrett', 'wall:mg42', 'perk:dyingwish', 'perk:vultureaid', 'box'] },
    // Zones 8 & 9 : Sous-sols voûtés de la Citadelle (y = -4.2 m)
    { name: 'Casemates du Front Royal', pocket: 'basement', isolatedRnd: true, doorPrice: 1250, items: ['station', 'wall:crossbow', 'wall:m79', 'perk:tombstone', 'box', 'nvg'] },
    { name: "Souterrains de l'Arsenal", pocket: 'basement', isolatedRnd: true, doorPrice: 1500, items: ['pap', 'station', 'wall:magnum', 'wall:sniper', 'perk:deathperception', 'box'] },
    // Zones 10–17 : Toute la Boucle historique de Besançon en contrebas (y = 0 -> -16 m, délimitée par le Doubs & ses ponts)
    { name: 'Montée de la Citadelle', downtown: true, seed: { x: -153, z: -295 }, doorPrice: 1000, items: ['station', 'wall:mp5', 'wall:famas', 'perk:staminup'] },
    { name: 'Quartier Saint-Jean & Rivotte', downtown: true, seed: { x: -180, z: -409 }, doorPrice: 1250, items: ['station', 'wall:ak47', 'wall:saiga', 'perk:juggernog', 'perk:speedcola', 'box'] },
    { name: 'Porte Noire & Square Castan', downtown: true, seed: { x: -268, z: -486 }, doorPrice: 1500, items: ['station', 'wall:scar', 'wall:p90', 'perk:doubletap', 'perk:electriccherry', 'box', 'nvg'] },
    { name: 'Place Granvelle & Musée du Temps', downtown: true, seed: { x: -542, z: -585 }, doorPrice: 1500, items: ['pap', 'station', 'wall:m249', 'wall:barrett', 'perk:dyingwish', 'perk:phdflopper', 'box'] },
    { name: 'Grande Rue & Place du 8-Septembre', downtown: true, seed: { x: -710, z: -840 }, doorPrice: 1750, items: ['station', 'wall:rifle', 'wall:svd', 'perk:bandolier', 'perk:stronghold', 'box'] },
    { name: 'Beaux-Arts & Pont Battant', downtown: true, seed: { x: -830, z: -1080 }, doorPrice: 1750, items: ['station', 'wall:magnum', 'wall:mg42', 'perk:deadshot', 'perk:mulekick', 'box', 'nvg'] },
    { name: 'Quai Veil-Picard & Pont Canot', downtown: true, seed: { x: -1040, z: -640 }, doorPrice: 1750, items: ['station', 'wall:deagle', 'wall:lmg', 'perk:quickrevive', 'perk:widowswine', 'box'] },
    { name: "Parc de la Gare d'Eau & Chamars", downtown: true, seed: { x: -1080, z: -340 }, doorPrice: 2000, items: ['pap', 'station', 'wall:crossbow', 'wall:m79', 'perk:vultureaid', 'perk:tombstone', 'box'] },
  ],
};

export const STRASBOURG_SECTOR = {
  maxDist: 95,        // rayon d'une zone d'origine (m, en distance de marche) ; les zones `outer` n'ont pas de limite
  basePrice: 750,     // (repli) prix d'une porte vers une zone sans doorPrice : de la place de départ
  priceStep: 250,     // (repli) supplément par zone plus éloignée
  // Décor des zones `outer`, proportionnel à leur surface (une voiture / un objet de barricade par tant de m²) ; le décor des zones
  // d'origine garde son tirage et ses plafonds propres (14 voitures, 47 objets de barricade)
  outerDecor: { carArea: 6000, junkArea: 2500, bikeMax: 30, chaletRadius: 40 },
  zones: [
    { name: 'Marché-Neuf', start: true, items: ['station', 'wall:m1911', 'wall:shotgun', 'wall:smg', 'perk:quickrevive', 'box', 'nvg'] },
    { name: 'Temple-Neuf', seed: { x: -35, z: -95 }, doorPrice: 750, items: ['station', 'wall:arex', 'wall:mp5', 'wall:famas', 'perk:staminup', 'perk:bandolier', 'box'] },
    { name: 'Rue des Orfèvres', seed: { x: 40, z: -70 }, doorPrice: 750, items: ['station', 'wall:famas', 'wall:smg', 'perk:speedcola', 'perk:deadshot', 'box'] },
    { name: 'Rue du Dôme', seed: { x: 110, z: -111 }, doorPrice: 1000, items: ['station', 'wall:sniper', 'wall:svd', 'wall:arex', 'box'] },
    { name: 'Grandes Arcades', seed: { x: -110, z: -45 }, doorPrice: 1000, items: ['station', 'wall:ak47', 'wall:p90', 'wall:shotgun', 'perk:mulekick', 'perk:deathperception', 'box'] },
    { name: 'Place Kléber', seed: { x: -199, z: -145 }, doorPrice: 1250, items: ['station', 'wall:rifle', 'wall:lmg', 'wall:m249', 'perk:juggernog', 'perk:stronghold', 'box', 'nvg'] },
    { name: 'Place Gutenberg', seed: { x: -20, z: 90 }, doorPrice: 1250, items: ['station', 'wall:shotgun', 'wall:scar', 'wall:pkm', 'perk:doubletap', 'perk:electriccherry', 'box', 'nvg'] },
    { name: 'Cathédrale', seed: { x: 103, z: 33 }, doorPrice: 1000, items: ['station', 'wall:deagle', 'wall:rifle', 'wall:magnum', 'box', 'nvg'] },
    // fin de partie : l'intérieur de la cathédrale, derrière le grand portail (porte la plus chère)
    { name: 'Intérieur de la Cathédrale', seed: 'cathedral', portal: true, doorPrice: 5000, items: ['pap', 'clock', 'station', 'box', 'wall:barrett'] },
    // place de l'Homme de Fer (rotonde du tram), derrière la place Kléber : profondeur 4, donc 1500 pts calculés. Ajoutée en dernier :
    // le tirage des emplacements des autres zones ne change pas.
    // isolatedRnd : ses emplacements (et son décor) ne consomment pas le tirage commun aux autres zones
    { name: 'Homme de Fer', seed: { x: -290, z: -203 }, isolatedRnd: true, doorPrice: 1500, items: ['station', 'wall:p90', 'wall:crossbow', 'wall:m79', 'perk:phdflopper', 'box', 'nvg'] },
    // ---- le reste de la Grande Île (v0.27.0) : zones `outer`, dans cet ordre (le tirage des zones d'origine ne bouge pas :
    // les zones `outer` ont leur propre générateur). Noms tirés des monuments OpenStreetMap ; « Grand'Rue » et « Quai Schoepflin »
    // sont des noms déduits du plan (à confirmer). Armes premium au mur (v0.28.0) : magnum 2000, saiga 3000, mg42 4000, barrett 5000.
    // palier A : 1500
    { name: 'Saint-Pierre-le-Jeune', outer: true, seed: { x: -140, z: -340 }, doorPrice: 1500, items: ['station', 'wall:magnum', 'wall:mp5', 'perk:staminup', 'perk:vultureaid', 'box'] },
    { name: "Grand'Rue", outer: true, seed: { x: -400, z: 10 }, doorPrice: 1500, items: ['station', 'wall:mp5', 'wall:shotgun', 'perk:speedcola', 'box'] },
    { name: 'Grand Séminaire', outer: true, seed: { x: 300, z: -60 }, doorPrice: 1500, items: ['station', 'wall:shotgun', 'wall:rifle', 'perk:quickrevive', 'box'] },
    { name: 'Palais Rohan', outer: true, seed: { x: 260, z: 140 }, doorPrice: 1500, items: ['station', 'wall:ak47', 'wall:arex', 'perk:doubletap', 'perk:tombstone', 'box'] },
    { name: 'Musée historique', outer: true, seed: { x: 200, z: 215 }, doorPrice: 1500, items: ['station', 'wall:arex', 'wall:scar', 'wall:smg', 'box'] },
    // palier B : 2000
    { name: 'Place Broglie', outer: true, seed: { x: 150, z: -345 }, doorPrice: 2000, chalets: 4, items: ['station', 'wall:smg', 'wall:famas', 'wall:lmg', 'perk:juggernog', 'box', 'nvg'] },
    { name: 'Quai Schoepflin', outer: true, seed: { x: -20, z: -470 }, doorPrice: 2000, items: ['station', 'wall:svd', 'wall:mp5', 'box'] },
    { name: 'Hôtel de Neuwiller', outer: true, seed: { x: -450, z: -250 }, doorPrice: 2000, items: ['station', 'wall:famas', 'wall:saiga', 'box'] },
    { name: 'Monument Stoeber', outer: true, seed: { x: -490, z: -150 }, doorPrice: 2000, items: ['station', 'wall:scar', 'wall:p90', 'box'] },
    { name: 'Ancienne Douane', outer: true, seed: { x: 30, z: 330 }, doorPrice: 2000, items: ['station', 'wall:sniper', 'wall:shotgun', 'perk:phdflopper', 'perk:widowswine', 'box'] },
    { name: 'Saint-Thomas', outer: true, seed: { x: -230, z: 250 }, doorPrice: 2000, items: ['station', 'wall:saiga', 'wall:rifle', 'perk:mulekick', 'box'] },
    { name: 'Église Réformée', outer: true, seed: { x: -330, z: 170 }, doorPrice: 2000, items: ['station', 'wall:smg', 'wall:ak47', 'box'] },
    // palier C : 2500
    { name: 'Opéra', outer: true, seed: { x: 250, z: -450 }, doorPrice: 2500, items: ['station', 'wall:deagle', 'wall:mg42', 'perk:speedcola', 'perk:dyingwish', 'box'] },
    { name: 'Préfecture', outer: true, seed: { x: 400, z: -340 }, doorPrice: 2500, items: ['station', 'wall:pkm', 'wall:rifle', 'box'] },
    { name: 'Saint-Étienne', outer: true, seed: { x: 540, z: -90 }, doorPrice: 2500, items: ['station', 'wall:m249', 'wall:scar', 'perk:staminup', 'box'] },
    { name: 'Saint-Pierre-le-Vieux', outer: true, seed: { x: -620, z: -60 }, doorPrice: 2500, items: ['station', 'wall:deagle', 'wall:shotgun', 'perk:quickrevive', 'box'] },
    { name: 'Petite France', outer: true, seed: { x: -660, z: 150 }, doorPrice: 2500, items: ['station', 'wall:barrett', 'wall:saiga', 'wall:mp5', 'perk:juggernog', 'box', 'nvg'] },
    // ---- Gare de Strasbourg (v0.79.0, src/gare/) : zones d'une aire séparée (pocket: 'gare'), reliée à l'île par le tram (src/transfer.js).
    // Ajoutées en dernier, sans `seed` : les zones de l'île, leurs portes et leurs tirages ne changent pas. Emplacements fixes (src/gare/plan.js).
    { name: 'Quais', pocket: 'gare', isolatedRnd: true, doorPrice: 750, items: ['station', 'wall:m1911', 'wall:shotgun'] },
    { name: 'Hall de la Gare', pocket: 'gare', isolatedRnd: true, doorPrice: 750, items: ['station', 'wall:mp5', 'perk:quickrevive', 'box', 'nvg'] },
    { name: 'Place de la Gare', pocket: 'gare', isolatedRnd: true, doorPrice: 1000, items: ['station', 'wall:famas', 'perk:staminup'] },
    // ---- Krutenau (step B chunk 2, src/district/): zones of a walkable district outside the island core, entered through ONE gate (CONFIG.districts.krutenau.gatePrice) that opens
    // all of them. Appended after the station's and without `seed`: the island loops skip them. `site` = where the zone starts (walking-distance flood fill); spots are found by
    // scanning the data (deterministic, no `rnd`).
    { name: 'Quai des Bateliers', pocket: 'krutenau', isolatedRnd: true, site: { x: 900, z: 160 }, items: ['station', 'wall:mp5', 'wall:ak47', 'nvg'] },
    { name: 'Saint-Guillaume', pocket: 'krutenau', isolatedRnd: true, site: { x: 1040, z: 170 }, items: ['station', 'wall:scar', 'perk:doubletap'] },
    { name: 'Place de Zurich', pocket: 'krutenau', isolatedRnd: true, site: { x: 900, z: 340 }, items: ['station', 'wall:famas', 'wall:saiga'] },
    { name: 'Manufacture des Tabacs', pocket: 'krutenau', isolatedRnd: true, site: { x: 1040, z: 340 }, items: ['station', 'wall:mg42', 'perk:juggernog'] },
  ],
};

export const CONFIG = {
  map: CURRENT_MAP,
  startHint: CURRENT_MAP === 'citadelle' ? { x: -120, z: -195 } : { x: 4.3, z: -35.7 },

  // Strasbourg facade grammar (archStyle.js classifies each building, architecture.js builds the style). Purely visual: collision, nav, zones and
  // items stay on the footprints, and the world `rnd` stream is replayed exactly (architecture.js legacyDraws), so nothing placed after the buildings moves.
  architecture: {
    seed: 9137,
    // depth bias of one `aFac.y` step in clip space (facadeAtlas.js): replaces the old per-material polygonOffset. ~1 LSB of a 24-bit depth buffer (1.2e-7) per step
    depthBias: 1.5e-7,
    // districts (local metres), first match wins: weights of the style draw. `seg: [x0, z0, x1, z1]` + `w` = a corridor around a segment; `island` filters on the island mask
    districts: [
      { id: 'petiteFrance', x: -640, z: 170, r: 190, mix: { timber: 0.7, plaster: 0.25, civic: 0.05 } },
      { id: 'cathedral', x: 150, z: 30, r: 170, mix: { timber: 0.45, plaster: 0.4, classical: 0.1, civic: 0.05 } },
      { id: 'broglie', x: 230, z: -360, r: 170, mix: { classical: 0.6, plaster: 0.3, neustadt: 0.1 } },
      { id: 'percee', seg: [-210, -150, -430, -180], w: 30, mix: { neustadt: 0.7, modern: 0.3 }, heimat: true },
      { id: 'island', island: true, mix: { plaster: 0.45, timber: 0.22, classical: 0.23, modern: 0.05, civic: 0.05 } },
      { id: 'offN', island: false, zMax: -300, mix: { neustadt: 0.75, plaster: 0.15, modern: 0.1 } },
      { id: 'off', island: false, mix: { plaster: 0.5, classical: 0.2, neustadt: 0.15, modern: 0.15 } },
    ],
    // per style: floorH = upper storey height (timber.corbel = spacing (m) of the oak corbels under an overhang) (m; the ground floor stays GF_H = 4.2), bay = window bay width (m), pitch = roof pitch range (degrees)
    timber: { floorH: 2.85, bay: 4, overhang: 0.22, overhangMax: 3, pitch: [55, 60], dormerRows: [1, 4], dormerStep: 1.9, dormerShrink: 0.82, corbel: 1.2, maxArea: 320, maxLevels: 5, maxFront: 12, gallery: 0.4, slats: 0.6 },
    plaster: { floorH: 3.1, bay: 4, pitch: [45, 52], dormerRows: [0, 2], desaturate: 0.15 },
    classical: { floorH: 3.5, bay: 3.2, brisis: 70, mansardH: 0.9, cochere: 0.7, cochereW: 3.2 },
    civic: { floorH: 4.2, bay: 4.5, pitch: [42, 48], steppedGable: 0.35 },
    neustadt: { floorH: 3.6, bay: 3.6, pitch: [50, 58], oriel: { minWall: 14, every: 12, w: 2.6, d: 0.8, floors: [1, 3] }, turret: { chance: 0.4, r: 1.6, sides: 10, minLevels: 4 } },
    modern: { floorH: 3.0, bay: 4 },
    // dormers: maxPerRoof caps the triangles per roof; lit = share of glowing dormers; dormerDepth = how far the dormer body stands out of the slope (m)
    dormers: { maxPerRoof: 24, lit: 0.12, dormerDepth: 0.9, mansardW: 1.0 },
  },
  spawnPoints: CURRENT_MAP === 'citadelle' ? [
    { x: -120.0, z: -195.0, yaw: -2.8, name: 'Parvis Front Saint-Étienne', zone: 'Front Saint-Étienne' },
    { x: -30.0, z: -90.0, yaw: -2.5, name: 'Esplanade du Front Royal', zone: 'Esplanade du Front Royal' },
    { x: 76.0, z: 48.0, yaw: -1.4, name: "Cour d'Honneur Nord", zone: "Cour d'Honneur Nord" },
    { x: 64.0, z: 92.0, yaw: -2.4, name: "Cour d'Honneur Sud", zone: "Cour d'Honneur Sud" },
    { x: -180.0, z: -409.0, yaw: 1.5, name: 'Cathédrale Saint-Jean (Centre-Ville)', zone: 'Quartier Saint-Jean' },
    { x: -542.0, z: -585.0, yaw: -0.9, name: 'Place Granvelle (Centre-Ville)', zone: 'Place Victor-Hugo & Granvelle' },
  ] : [
    { x: -0.6, z: -30.9, yaw: 0, name: 'Place du Marché-Neuf', zone: 'Marché-Neuf' },
    { x: -195.0, z: -142.0, yaw: 1.57, name: 'Place Kléber', zone: 'Place Kléber' },
    { x: -22.0, z: 72.0, yaw: 0, name: 'Place Gutenberg', zone: 'Place Gutenberg' },
    { x: 160.0, z: -345.0, yaw: 0, name: 'Place Broglie', zone: 'Place Broglie' },
    { x: -285.0, z: -202.0, yaw: -1.57, name: "Place de l'Homme de Fer", zone: 'Homme de Fer' },
    { x: 105.0, z: 35.0, yaw: -1.2, name: 'Parvis de la Cathédrale', zone: 'Cathédrale' },
    { x: -31.5, z: -95.5, yaw: -1.2, name: 'Temple-Neuf', zone: 'Temple-Neuf' },
    { x: -229.5, z: 250.5, yaw: 0, name: 'Place Saint-Thomas', zone: 'Saint-Thomas' },
  ],
  // départ « Gare Centrale » (option du menu, ?debug&gare) : quai 1, devant la sortie du hall ; position calculée par src/gare/plan.js
  gareSpawn: { name: 'Gare Centrale — Quai 1', zone: 'Quais', area: 'gare' },
  // Default start (v0.81.0, lobby option « Départ ») : 'intro' (the train ride into the station, src/intro.js), 'gare' (quai 1 directly) or
  // 'classic' (a random spot of the Grande Île). The player's last choice is remembered locally ; ?debug alone keeps the classic start.
  start: CURRENT_MAP === 'citadelle' ? 'classic' : 'intro',
  cityHint: CURRENT_MAP === 'citadelle' ? { x: 90, z: 45 } : { x: -199, z: -145 },
  breaches: 3,
  sector: CURRENT_MAP === 'citadelle' ? CITADELLE_SECTOR : STRASBOURG_SECTOR,
  citadelle: {
    dataUrl: '/data/citadelle.json',
    basementY: -4.2,
    ceilY: -0.45,
    stairWidth: 3.4,
    rampartH: 7.5,
    downtownY: -16.0,
    waterY: -17.4,
  },


  player: {
    radius: 0.4,
    eye: 1.7,
    crouchEye: 1.02,
    walkSpeed: 5,
    crouchSpeed: 2.8,
    sprintSpeed: 8,
    jumpSpeed: 6.5,
    gravity: 20,
    maxHealth: 100,
    regenDelay: 5,   // secondes sans dégâts avant de se soigner
    regenRate: 25,   // PV / seconde
    startPoints: 500,
    // Vue à la troisième personne à pied (touche P par défaut ou Options, réglage `thirdPerson` mémorisé).
    tpCam: {
      arm: 2.15, aimArm: 1.35, pivotUp: 0.16, pivotRight: 0.42,
      follow: 16, aimLerp: 14, rayOffset: 0.22, margin: 0.28, minArm: 0.55, retreat: 5,
      ceilingMargin: 0.35, floorMargin: 0.45, enterTime: 0.25, leaveTime: 0.2,
      avatarMin: 0.65, viewmodelMax: 0.3,
    },
  },

  // Armes. type : 'auto' (rafale tant qu'on tire), 'semi' (une balle par clic ; fireRate = plafond), 'shotgun' (plombs).
  // cat : catégorie (pistol, ar, smg, mg, sniper, shotgun, special). pierce : zombies traversés. adsFov : lunette.
  // cal : clé du calibre (voir `calibers` plus bas) ; mod : coefficient sur les dégâts de base du calibre (arme plus ou moins
  // puissante que la moyenne de son calibre). damage / headMult / pierce / falloff* : surcharges facultatives, qui l'emportent
  // sur le calibre. Les dégâts sont ceux d'un tir de près (voir falloffMult) ; pour le fusil à pompe, par plomb.
  weapons: {
    // ---- pistolets
    m1911: { id: 'm1911', cat: 'pistol', name: 'COLT M1911', cal: '45acp', type: 'semi', magSize: 7, startReserve: 42, maxReserve: 84, fireRate: 5.5, reloadTime: 1.5, spread: 0.01, range: 50, price: 400, ammoPrice: 150 },
    arex: { id: 'arex', cat: 'pistol', name: 'AREX ZERO 1', cal: '9mm', mod: 1.1, type: 'semi', magSize: 17, startReserve: 68, maxReserve: 136, fireRate: 7.5, reloadTime: 1.4, spread: 0.009, range: 55, price: 700, ammoPrice: 250 },
    deagle: { id: 'deagle', cat: 'pistol', name: 'DESERT EAGLE', cal: '50ae', type: 'semi', magSize: 7, startReserve: 35, maxReserve: 56, fireRate: 2.4, reloadTime: 1.9, spread: 0.011, range: 70, price: 1500, ammoPrice: 600 },
    magnum: { id: 'magnum', cat: 'pistol', name: 'COLT PYTHON .357', cal: '357', mod: 1.1, type: 'semi', magSize: 6, startReserve: 48, maxReserve: 72, fireRate: 3.2, reloadTime: 2.2, spread: 0.006, range: 80, price: 2000, ammoPrice: 500 },
    // ---- fusils d'assaut
    rifle: { id: 'rifle', cat: 'ar', name: 'M4A1', cal: '556', mod: 0.9, type: 'auto', magSize: 30, startReserve: 120, maxReserve: 180, fireRate: 12.5, reloadTime: 1.8, spread: 0.012, range: 90, price: 1200, ammoPrice: 300 },
    ak47: { id: 'ak47', cat: 'ar', name: 'AK-47', cal: '762x39', type: 'auto', magSize: 30, startReserve: 120, maxReserve: 210, fireRate: 10, reloadTime: 2.4, spread: 0.017, range: 90, price: 1600, ammoPrice: 600 },
    famas: { id: 'famas', cat: 'ar', name: 'FAMAS F1', cal: '556', type: 'auto', magSize: 25, startReserve: 125, maxReserve: 225, fireRate: 15, reloadTime: 2.2, spread: 0.014, range: 85, price: 1300, ammoPrice: 500 },
    scar: { id: 'scar', cat: 'ar', name: 'SCAR-H', cal: '762x51', type: 'auto', magSize: 20, startReserve: 100, maxReserve: 180, fireRate: 10, reloadTime: 2.3, spread: 0.018, range: 100, price: 2500, ammoPrice: 800 },
    // ---- pistolets-mitrailleurs
    smg: { id: 'smg', cat: 'smg', name: 'MP40', cal: '9mm', mod: 1.15, type: 'auto', magSize: 32, startReserve: 128, maxReserve: 224, fireRate: 8.3, reloadTime: 1.5, spread: 0.022, range: 65, price: 800, ammoPrice: 500 },
    mp5: { id: 'mp5', cat: 'smg', name: 'MP5', cal: '9mm', type: 'auto', magSize: 30, startReserve: 150, maxReserve: 270, fireRate: 13, reloadTime: 1.8, spread: 0.017, range: 65, price: 1200, ammoPrice: 500 },
    p90: { id: 'p90', cat: 'smg', name: 'FN P90', cal: '57x28', type: 'auto', magSize: 50, startReserve: 200, maxReserve: 350, fireRate: 15, reloadTime: 2.6, spread: 0.02, range: 70, price: 1800, ammoPrice: 700 },
    // ---- mitrailleuses
    lmg: { id: 'lmg', cat: 'mg', name: 'RPK', cal: '762x39', mod: 0.95, headMult: 2, type: 'auto', magSize: 75, startReserve: 300, maxReserve: 450, fireRate: 10, reloadTime: 3.6, spread: 0.028, range: 90, price: 2500, ammoPrice: 1000 },
    m249: { id: 'm249', cat: 'mg', name: 'M249 SAW', cal: '556', headMult: 2, type: 'auto', magSize: 100, startReserve: 300, maxReserve: 500, fireRate: 12.5, reloadTime: 4.2, spread: 0.032, range: 90, price: 3000, ammoPrice: 1200 },
    mg42: { id: 'mg42', cat: 'mg', name: 'MG42', cal: '792x57', mod: 0.8, headMult: 2, type: 'auto', magSize: 50, startReserve: 250, maxReserve: 450, fireRate: 20, reloadTime: 5, spread: 0.04, range: 90, price: 4000, ammoPrice: 1200 },
    pkm: { id: 'pkm', cat: 'mg', name: 'PKM', cal: '762x54r', mod: 0.8, headMult: 2, type: 'auto', magSize: 100, startReserve: 300, maxReserve: 500, fireRate: 10.5, reloadTime: 4.8, spread: 0.03, range: 100, price: 3200, ammoPrice: 1300 },
    // ---- fusils de précision
    sniper: { id: 'sniper', cat: 'sniper', name: 'L96A1', cal: '762match', type: 'semi', magSize: 5, startReserve: 30, maxReserve: 45, fireRate: 1.1, reloadTime: 2.8, spread: 0.0015, range: 200, adsFov: 25, zoomMult: 5.0, price: 1750, ammoPrice: 700 },
    svd: { id: 'svd', cat: 'sniper', name: 'DRAGUNOV SVD', cal: '762x54r7n1', type: 'semi', magSize: 10, startReserve: 40, maxReserve: 70, fireRate: 3, reloadTime: 2.6, spread: 0.004, range: 180, adsFov: 28, zoomMult: 4.0, price: 2000, ammoPrice: 800 },
    barrett: { id: 'barrett', cat: 'sniper', name: 'BARRETT M82', cal: '50bmg', type: 'semi', magSize: 10, startReserve: 30, maxReserve: 50, fireRate: 1.2, reloadTime: 3.4, spread: 0.002, range: 220, adsFov: 20, zoomMult: 6.0, price: 5000, ammoPrice: 1500 },
    // ---- fusil à pompe et arme spéciale
    shotgun: { id: 'shotgun', cat: 'shotgun', name: 'REMINGTON 870', cal: '12ga', type: 'shotgun', pellets: 8, magSize: 6, startReserve: 30, maxReserve: 48, fireRate: 1.3, reloadTime: 2.4, spread: 0.046, range: 35, price: 750, ammoPrice: 350 },
    // fusil semi-automatique à pompe de salon : une salve de 8 plombs par clic ; au mur de Saint-Thomas (3000 pts) et dans la boîte mystère
    saiga: { id: 'saiga', cat: 'shotgun', name: 'SAIGA-12', cal: '12ga', mod: 0.9, type: 'semi', pellets: 8, magSize: 8, startReserve: 32, maxReserve: 64, fireRate: 3.5, reloadTime: 2.6, spread: 0.05, range: 35, price: 3000, ammoPrice: 700 },
    // arbalète : tir instantané (comme une balle), perce 6 zombies, silencieuse ; recharge seule après chaque tir (autoReload)
    // Pack-a-Punch : carreau explosif (papSplash, copié dans `splash` des stats améliorées)
    crossbow: { id: 'crossbow', cat: 'special', name: 'ARBALÈTE', cal: 'bolt', type: 'semi', magSize: 1, startReserve: 20, maxReserve: 40, fireRate: 1, reloadTime: 1.7, spread: 0.003, range: 80, tracer: 0xb08850, flash: false, autoReload: true, papSplash: { radius: 2.5, damage: 700, color: 0xff9a3a }, price: 2000, ammoPrice: 700 },
    // lance-grenades : vrai projectile (proj : vitesse m/s, gravité m/s², armement en m, durée de vie en s). Explose à l'impact ou en
    // fin de course ; avant l'armement : 150 dégâts directs sans explosion. blast.self : dégâts max au seul tireur.
    m79: { id: 'm79', cat: 'special', name: 'M79', cal: '40mm', type: 'launcher', damage: 150, headMult: 1, magSize: 1, startReserve: 11, maxReserve: 24, fireRate: 1, reloadTime: 2.2, spread: 0.004, range: 150, autoReload: true, proj: { speed: 60, gravity: 6, arm: 4, fuse: 3 }, blast: { radius: 5, damage: 1200, self: 75, color: 0xff8a2a }, price: 2500, ammoPrice: 1500 },
    // énergie : pas de chute des dégâts ; le tir direct et la zone (splash) sont propres à l'arme
    raygun: { id: 'raygun', cat: 'special', name: 'PISTOLET À RAYONS', cal: 'energy', type: 'semi', damage: 1000, headMult: 1.5, magSize: 24, startReserve: 168, maxReserve: 240, fireRate: 4.2, reloadTime: 2.6, spread: 0.008, range: 100, splash: { radius: 3.5, damage: 900 }, tracer: 0x33ff55, boxOnly: true, ammoPrice: 1500 },
  },
  // Calibres : dégâts de base d'un tir de près, multiplicateur de tête, zombies traversés et chute des dégâts avec la distance.
  // Le multiplicateur vaut 1 jusqu'à falloffStart (m), baisse linéairement jusqu'à minMult à falloffEnd (m), puis reste à minMult.
  // base = dégâts d'un projectile (par plomb pour le calibre 12 ga). pierce : seulement s'il dépasse 1.
  // Les clés sont résolues dans chaque arme une seule fois, en bas de ce fichier.
  calibers: {
    '57x28': { name: '5,7×28 mm', base: 22, head: 2.0, pierce: 2, falloffStart: 12, falloffEnd: 40, minMult: 0.55 },
    '9mm': { name: '9 mm', base: 26, head: 2.2, pierce: 1, falloffStart: 12, falloffEnd: 35, minMult: 0.5 },
    '556': { name: '5,56 mm', base: 40, head: 2.4, pierce: 1, falloffStart: 25, falloffEnd: 70, minMult: 0.7 },
    '45acp': { name: '.45 ACP', base: 50, head: 2.6, pierce: 1, falloffStart: 10, falloffEnd: 35, minMult: 0.5 },
    '762x39': { name: '7,62×39 mm', base: 54, head: 2.3, pierce: 1, falloffStart: 22, falloffEnd: 65, minMult: 0.65 },
    '762x51': { name: '7,62×51 mm', base: 78, head: 2.5, pierce: 2, falloffStart: 35, falloffEnd: 90, minMult: 0.8 },
    '762x54r': { name: '7,62×54R', base: 80, head: 2.5, pierce: 2, falloffStart: 35, falloffEnd: 90, minMult: 0.8 },
    '792x57': { name: '7,92×57 mm', base: 80, head: 2.2, pierce: 2, falloffStart: 30, falloffEnd: 90, minMult: 0.75 },
    '357': { name: '.357 Magnum', base: 130, head: 3.0, pierce: 2, falloffStart: 15, falloffEnd: 50, minMult: 0.6 },
    '50ae': { name: '.50 AE', base: 160, head: 3.0, pierce: 2, falloffStart: 18, falloffEnd: 55, minMult: 0.6 },
    '12ga': { name: '12 ga', base: 30, head: 1.8, pierce: 1, falloffStart: 6, falloffEnd: 25, minMult: 0.25 },
    '762match': { name: '7,62×51 mm Match', base: 340, head: 3.5, pierce: 4, falloffStart: 80, falloffEnd: 200, minMult: 0.9 },
    '762x54r7n1': { name: '7,62×54R 7N1', base: 230, head: 3.0, pierce: 3, falloffStart: 80, falloffEnd: 200, minMult: 0.9 },
    '50bmg': { name: '.50 BMG', base: 700, head: 3.0, pierce: 6, falloffStart: 100, falloffEnd: 220, minMult: 0.95 },
    bolt: { name: 'carreau 20″', base: 420, head: 3.0, pierce: 6, falloffStart: 30, falloffEnd: 70, minMult: 0.7 },
    '40mm': { name: '40×46 mm' }, // pas de base : l'arme fixe ses dégâts
    energy: { name: 'énergie' }, // pas de base ni de chute : le pistolet à rayons règle ses propres dégâts
  },
  // Arme au départ : un seul pistolet de base, tiré au hasard dans cette liste pour chaque joueur (v0.85.1)
  startPistols: ['m1911', 'arex'],

  // Accessoires d'armes (atelier [T]) : débloqués selon le niveau XP du joueur et achetables en points dans l'atelier [T].
  // Aucun accessoire aléatoire gratuit par défaut (roll.enabled = false) ; compatibles avec les 23 armes (optic, muzzle, mag, under).
  attachments: {
    roll: {
      enabled: false,
      start: { min: 0, max: 0, slotChance: 0 },
      wall:  { min: 0, max: 0, slotChance: 0 },
      box:   { min: 0, max: 0, slotChance: 0 },
    },
    slots: ['optic', 'muzzle', 'mag', 'under', 'trigger'],
    slotLabels: {
      optic:   'VISEUR / OPTIQUE',
      muzzle:  'BOUCHE / CANON',
      mag:     'CHARGEUR / MUNITIONS',
      under:   'SOUS-CANON / TACTIQUE',
      trigger: 'DÉTENTE / MÉCANISME',
    },
    defs: {
      // ---- viseurs / optiques (chaque optique a sa propre visée et son niveau de zoom)
      redDot:      { slot: 'optic',  unlockLevel: 1,  price: 500,  name: 'Viseur point rouge ×1,45', short: 'POINT ROUGE',   sightType: 'redDot',  zoomMult: 1.45, spreadMult: 0.86, headMult: 1.06, cats: ['pistol', 'ar', 'smg', 'mg', 'shotgun', 'special'] },
      holo:        { slot: 'optic',  unlockLevel: 3,  price: 750,  name: 'Viseur holographique ×1,75', short: 'HOLO ×1,75',  sightType: 'holo',    zoomMult: 1.75, spreadMult: 0.80, recoilMult: 0.90, headMult: 1.10, cats: ['ar', 'smg', 'mg', 'shotgun', 'special'], ids: ['rifle', 'ak47', 'famas', 'scar', 'smg', 'mp5', 'p90', 'lmg', 'm249', 'mg42', 'pkm', 'shotgun', 'saiga', 'crossbow', 'm79', 'raygun', 'deagle'] },
      acog:        { slot: 'optic',  unlockLevel: 6,  price: 1100, name: 'Lunette ACOG ×3',          short: 'ACOG ×3',       sightType: 'acog',    zoomMult: 3.0,  spreadMult: 0.72, rangeMult: 1.18, headMult: 1.16, damageMult: 1.05, ids: ['rifle', 'ak47', 'famas', 'scar', 'mp5', 'p90', 'lmg', 'm249', 'mg42', 'pkm', 'crossbow'] },
      scope4x:     { slot: 'optic',  unlockLevel: 8,  price: 1250, name: 'Lunette tactique ×4',      short: 'LUNETTE ×4',    sightType: 'scope4x', zoomMult: 4.0,  spreadMult: 0.66, rangeMult: 1.25, headMult: 1.22, damageMult: 1.08, ids: ['rifle', 'ak47', 'famas', 'scar', 'lmg', 'm249', 'mg42', 'pkm', 'crossbow'] },
      thermal:     { slot: 'optic',  unlockLevel: 10, price: 1400, name: 'Lunette balistique ×8',    short: 'BALIST. ×8',    sightType: 'thermal', zoomMult: 8.0,  spreadMult: 0.64, rangeMult: 1.30, headMult: 1.28, damageMult: 1.10, cats: ['sniper'] },
      // ---- bouche / canon
      compensator: { slot: 'muzzle', unlockLevel: 1,  price: 650,  name: 'Compensateur',          short: 'COMPENSATEUR',  recoilMult: 0.74, spreadMult: 0.86, fireRateMult: 1.06, cats: ['pistol', 'ar', 'smg', 'mg'] },
      choke:       { slot: 'muzzle', unlockLevel: 2,  price: 750,  name: 'Choke tactique',        short: 'CHOKE',         spreadMult: 0.74, rangeMult: 1.22, damageMult: 1.12, cats: ['shotgun'] },
      muzzleBrake: { slot: 'muzzle', unlockLevel: 4,  price: 800,  name: 'Frein de bouche',       short: 'FREIN BOUCHE',  recoilMult: 0.70, rangeMult: 1.12, damageMult: 1.06, cats: ['ar', 'mg', 'sniper'] },
      suppressor:  { slot: 'muzzle', unlockLevel: 5,  price: 850,  name: 'Silencieux tactique',   short: 'SILENCIEUX',    silenced: true, recoilMult: 0.80, spreadMult: 0.88, headMult: 1.08, cats: ['pistol', 'ar', 'smg', 'sniper'], exclude: ['magnum'] },
      warhead:     { slot: 'muzzle', unlockLevel: 6,  price: 1100, name: 'Pointes renforcées',    short: 'POINTES +',     damageMult: 1.25, rangeMult: 1.20, headMult: 1.15, ids: ['crossbow'] },
      bigMuzzle:   { slot: 'muzzle', unlockLevel: 8,  price: 1200, name: 'Bouche haute pression', short: 'HAUTE PRESS.',  damageMult: 1.24, rangeMult: 1.20, recoilMult: 0.85, ids: ['m79'] },
      heavyBarrel: { slot: 'muzzle', unlockLevel: 9,  price: 1200, name: 'Canon lourd renforcé',  short: 'CANON LOURD',   damageMult: 1.16, rangeMult: 1.20, recoilMult: 0.88, spreadMult: 0.90, cats: ['pistol', 'ar', 'smg', 'mg', 'sniper'] },
      coil:        { slot: 'muzzle', unlockLevel: 12, price: 1400, name: 'Bobine survoltée',      short: 'BOBINE +',      damageMult: 1.22, fireRateMult: 1.15, rangeMult: 1.15, ids: ['raygun'] },
      // ---- chargeurs / munitions
      fastMag:     { slot: 'mag',    unlockLevel: 2,  price: 650,  name: 'Chargeur rapide',       short: 'CHARG. RAPIDE', magMult: 1.15, reloadMult: 0.72, fireRateMult: 1.05, cats: ['pistol', 'ar', 'smg', 'sniper'], exclude: ['magnum', 'p90'] },
      extMag:      { slot: 'mag',    unlockLevel: 3,  price: 700,  name: 'Chargeur grande capacité', short: 'CHARGEUR XL', magMult: 1.45, reserveMult: 1.30, reloadMult: 1.05, cats: ['pistol', 'ar', 'smg', 'sniper'], exclude: ['magnum'] },
      tubeExt:     { slot: 'mag',    unlockLevel: 4,  price: 850,  name: 'Tube-magasin allongé',  short: 'TUBE +3',       magMult: 1.50, reserveMult: 1.30, reloadMult: 0.90, ids: ['shotgun'] },
      speedloader: { slot: 'mag',    unlockLevel: 4,  price: 850,  name: 'Barillet rapide',       short: 'SPEEDLOADER',   magMult: 1.33, reserveMult: 1.25, reloadMult: 0.65, fireRateMult: 1.10, ids: ['magnum'] },
      quiver:      { slot: 'mag',    unlockLevel: 5,  price: 950,  name: 'Carquois tactique',     short: 'CARQUOIS',      magMult: 2.0,  reserveMult: 1.45, reloadMult: 0.72, ids: ['crossbow'] },
      drum:        { slot: 'mag',    unlockLevel: 8,  price: 1250, name: 'Chargeur tambour',      short: 'TAMBOUR',       magMult: 1.80, reserveMult: 1.40, reloadMult: 1.12, ids: ['rifle', 'ak47', 'famas', 'scar', 'smg', 'mp5', 'saiga', 'lmg'] },
      belt:        { slot: 'mag',    unlockLevel: 9,  price: 1300, name: 'Bande renforcée',       short: 'BANDE XL',      magMult: 1.45, reserveMult: 1.35, damageMult: 1.06, ids: ['m249', 'mg42', 'pkm'] },
      twinBulb:    { slot: 'mag',    unlockLevel: 11, price: 1300, name: 'Cellules plasma XL',    short: 'PLASMA XL',     magMult: 1.50, reserveMult: 1.35, reloadMult: 0.82, ids: ['raygun'] },
      m79Drum:     { slot: 'mag',    unlockLevel: 12, price: 1450, name: 'Barillet 3 coups',      short: 'BARILLET ×3',   magMult: 3.0,  reserveMult: 1.40, fireRateMult: 1.25, ids: ['m79'] },
      // ---- sous-canon / tactique
      tacLight:    { slot: 'under',  unlockLevel: 1,  price: 550,  name: 'Lampe tactique',        short: 'LAMPE TAC.',    hipSpreadMult: 0.78, recoilMult: 0.88, reloadMult: 0.92, ids: ['shotgun', 'saiga', 'rifle', 'ak47', 'scar', 'mp5', 'p90', 'm1911', 'arex', 'deagle', 'magnum', 'crossbow', 'm79', 'raygun'] },
      laser:       { slot: 'under',  unlockLevel: 2,  price: 600,  name: 'Pointeur laser',        short: 'LASER',         hipSpreadMult: 0.58, spreadMult: 0.92, headMult: 1.08, cats: ['pistol', 'ar', 'smg', 'mg', 'sniper', 'shotgun', 'special'] },
      foregrip:    { slot: 'under',  unlockLevel: 4,  price: 650,  name: 'Poignée verticale',     short: 'POIGNÉE',       recoilMult: 0.72, spreadMult: 0.84, fireRateMult: 1.05, cats: ['ar', 'smg', 'mg'] },
      shells:      { slot: 'under',  unlockLevel: 7,  price: 900,  name: 'Cartouchière de crosse', short: 'CARTOUCHIÈRE', reloadMult: 0.74, reserveMult: 1.25, damageMult: 1.06, ids: ['shotgun', 'saiga', 'sniper', 'svd', 'barrett'] },
      // ---- détente / mécanisme
      frt:         { slot: 'trigger', unlockLevel: 5, price: 1150, name: 'Détente FRT (Auto)',    short: 'FRT AUTO',      fullAuto: true, fireRateMult: 1.40, recoilMult: 1.15, spreadMult: 1.10, cats: ['pistol'] },
    },
  },

  // Noms des armes améliorées au Pack-a-Punch
  papNames: {
    m1911: 'MUSTANG & SALLY', arex: 'ZÉRO ABSOLU', deagle: 'L\'AIGLE NOIR', magnum: 'LE VENGEUR', rifle: 'M4 ÉCLIPSE', ak47: 'AK-ENFER', famas: 'LE CLAIRON MAUDIT',
    scar: 'LE BALAFRÉ', smg: 'PM INFERNAL', mp5: 'MP-115', p90: 'LE FRELON', lmg: 'RPK DÉVASTATEUR', m249: 'LA FAUCHEUSE', mg42: 'LA SCIE D\'HITLER… BRISÉE',
    pkm: 'LE BULLDOZER', sniper: 'ŒIL DU DÉMON', svd: 'LA TSARINE', barrett: 'LE MARTEAU DE THOR', shotgun: 'LE BROYEUR', raygun: 'PORTE-TONNERRE',
    saiga: 'LE HACHOIR', crossbow: 'LE CARREAU DE FER', m79: 'LE BOUTEFEU',
  },

  // Pack-a-Punch : durées de l'animation (s) ; l'arme améliorée attend offerTime secondes avant d'être rendue d'office
  pap: { inTime: 0.9, workTime: 4.4, outTime: 0.9, offerTime: 15 },

  // Boîte mystère : une seule boîte, qui change d'emplacement après un nombre aléatoire de tirages (1 à maxUses)
  box: {
    price: 950, spin: 4.4, offerTime: 10, maxUses: 30, // spin : durée du défilement des armes ; offerTime : temps pour prendre l'arme proposée
    pool: { m1911: 2, arex: 3, deagle: 2, magnum: 2, rifle: 2, ak47: 3, famas: 3, scar: 2, smg: 2, mp5: 3, p90: 2, lmg: 2, m249: 2, mg42: 2, pkm: 2, sniper: 2, svd: 2, barrett: 1, shotgun: 3, raygun: 1, saiga: 3, crossbow: 2, m79: 1 },
  },

  // Atouts (machines) : prix et effet décrit dans le jeu
  perks: {
    juggernog: { name: 'MASTODONTE', desc: 'Santé max 250', price: 2500, color: '#d0242c', letter: 'M' },
    speedcola: { name: 'SPEED COLA', desc: 'Rechargement 2x plus rapide', price: 3000, color: '#2db34a', letter: 'S' },
    doubletap: { name: 'DOUBLE TAP', desc: 'Cadence +33 %, dégâts +25 %', price: 2000, color: '#e0a21a', letter: 'D' },
    quickrevive: { name: 'RÉANIMATION RAPIDE', desc: 'Solo : se relève seul · Co-op : réanime 2x plus vite', price: 1500, soloPrice: 500, color: '#3aa6ff', letter: 'R' },
    mulekick: { name: 'MULE KICK', desc: 'Porter 3 armes', price: 4000, color: '#3f7d3a', letter: 'K' },
    staminup: { name: 'STAMIN-UP', desc: 'Course plus rapide', price: 2000, color: '#e8d24a', letter: 'E' },
    phdflopper: { name: 'PHD FLOPPER', desc: 'Immunisé aux explosions et aux chocs · saut en sprint : onde explosive', price: 2000, color: '#8d3fd1', letter: 'P' },
    // v0.71.0 : neuf atouts supplémentaires (effets : perkFx.js, réglages : CONFIG.perkFx)
    deadshot: { name: 'ŒIL-DE-LYNX', desc: 'Tirs à la tête +50 % · dispersion -35 %', price: 1500, color: '#6e1f2a', letter: 'L' },
    electriccherry: { name: 'CERISE-FOUDRE', desc: 'Recharger libère une décharge électrique (chargeur vide : plus forte)', price: 2000, color: '#ff4f8b', letter: 'F' },
    widowswine: { name: 'VEUVE NOIRE', desc: 'Frappé : une toile englue les zombies proches · couteau collant', price: 4000, color: '#3a1846', letter: 'N' },
    vultureaid: { name: 'VAUTOUR', desc: 'Les zombies lâchent parfois des munitions ou des points', price: 3000, color: '#7a8b2a', letter: 'V' },
    tombstone: { name: 'PIERRE TOMBALE', desc: 'À terre : vos atouts restent dans une tombe à récupérer', price: 2000, color: '#5f6368', letter: 'T' },
    dyingwish: { name: 'ULTIME VOLONTÉ', desc: 'Un coup fatal vous laisse debout, invulnérable 4 s (recharge 150 s)', price: 4000, color: '#d9d4c5', letter: 'U' },
    stronghold: { name: 'BASTION', desc: 'Immobile (3 m) : -30 % de dégâts reçus', price: 2500, color: '#2c4f7c', letter: 'B' },
    deathperception: { name: 'SIXIÈME SENS', desc: 'Radar élargi · 10 % de coups critiques (dégâts x2)', price: 2000, color: '#1fb5a3', letter: '6' },
    bandolier: { name: 'CARTOUCHIÈRE', desc: 'Réserve de munitions +50 %', price: 1500, color: '#9a5b25', letter: 'C' },
  },
  // Réglages des neuf nouveaux atouts. slots : atouts portés au plus (la Bénédiction de l'Aube et le menu Mod lèvent la limite).
  perkFx: {
    slots: 4,
    deadshot: { headMult: 1.5, spreadMult: 0.65 },
    bandolier: { reserveMult: 1.5 },
    electriccherry: { radius: 2.5, radiusEmpty: 2.0, healthFrac: 1.25, minEmpty: 0.15, cooldown: 2.5 },     // dégâts = vie d'un zombie de la manche x healthFrac x (chargeur vide : 0..1)
    widowswine: { radius: 5.0, slow: 0.35, time: 6.0, cooldown: 20.0, knifeSlow: 0.5, knifeTime: 3.0 },
    vultureaid: { chance: 0.12, ammoShare: 0.6, ammoFrac: 0.2, points: 50, life: 20.0, pickup: 1.6 },
    tombstone: { life: 90.0, pickup: 1.8, arm: 5.0 },
    dyingwish: { invuln: 4.0, cooldown: 150.0 },
    stronghold: { radius: 3.0, settle: 1.5, damageMult: 0.7 },
    deathperception: { critChance: 0.10, critMult: 2.0, radarMult: 1.6 },
  },
  // Intérieurs des rez-de-chaussée (v0.78.0, interiors.js) : bâtiments ordinaires d'aire minArea..maxArea m², porte de `door` m sur une façade qui
  // donne sur la rue (hauteur doorHeight, celle des passages sous immeubles), murs intérieurs à `wall` m de la façade, plafond à `height` m.
  // shelfChance : part des murs pleins garnis d'étagères ; plafonnier : lightColor / lightIntensity / lightDist ; range : distance d'affichage (m).
  interiors: { enabled: true, minArea: 25, maxArea: 3000, minHeight: 4, door: 2.4, doorHeight: 3.6, height: 3.6, wall: 0.22, floorY: 0.08,
    shelfChance: 0.5, lightColor: 0xffc890, lightIntensity: 7, lightDist: 9, range: 70, ambientDay: 0.35 }, // ambientDay : part de la lumière du ciel à l'intérieur en plein jour
  // Key buildings ("Immeuble fortifié", keyBuildings.js): 1-2 per zone, a ground-floor room (interiors.js) plus 1-2 upper floors reached by a dog-leg
  // stair, a central corridor, rooms and (top floor) a dead-end "last stand" room. Metres. Picked deterministically (no rnd): the best-fitting
  // building within pickRadius of the zone seed, at least minSpacing from the others. Footprint limits apply to the inset outline / oriented box.
  keyBuildings: {
    perZone: 1, twoIn: ['Place Kléber', 'Place Gutenberg', 'Grandes Arcades', 'Petite France', "Grand'Rue", 'Ancienne Douane', 'Temple-Neuf', "Cour d'Honneur Nord", "Cour d'Honneur Sud"], // zones that get a second key building
    exclude: ['Intérieur de la Cathédrale'],  // zone names without key building (every `pocket` zone is skipped as well)
    pickRadius: 70, minSpacing: CURRENT_MAP === 'citadelle' ? 32 : 40,
    minArea: 100, maxArea: CURRENT_MAP === 'citadelle' ? 850 : 700, targetArea: 380, minWidth: 8.5, minLength: 15, minRect: 0.7, // area fit score peaks at targetArea
    maxUpper: 2, groundStorey: 4.2, storey: 3.25, ceiling: 3.0, // floor k is at groundStorey + storey * (k - 1); matches the facade storeys
    // Dog-leg stair: two lanes of `lane` m with a `divider` wall between them, a landing of `landing` m at the turn, flights of `run` m, an access
    // strip of `strip` m (floor level, in front of the flights). The corridor has the width of the shaft (2 x lane + divider).
    stair: { lane: 1.1, divider: 0.2, landing: 1.2, run: 4.2, strip: 1.2, tread: 0.18, clearance: 0.2 },
    room: { door: 1.3, minLen: 4, maxLen: 6.5, lastDepth: 5, minCorridor: 9, wall: 0.14 }, // door : doorway width; lastDepth : last stand room depth
    nav: { cell: 0.4, margin: 0.35 },          // nav grid of an upper floor (finer than the street: 1.3 m doorways)
    ceilingLamp: { color: 0xffc890, intensity: 6, dist: 8 },
    minConnected: 0.8,                         // a floor whose largest connected part is below this share of its free cells drops the building (pockets of an odd outline are harmless)
    // Stair door: a buyable door at the foot of the first flight (a normal `doors` entry, interior, opens no zone). Price = max(min, round to `step` of
    // k x the doorPrice of the building's zone). Closed: zombies do not use the stair (the link is closed) and bodies cannot enter it.
    stairDoor: { k: 0.5, min: 500, step: 250 },
    visiblePad: 1,                             // m: upper floors are drawn while the camera is inside the footprint + this margin
  },
  // Window barricades (barricades.js, step D): each key building has `perBuilding` ground-floor windows (width, sill and top heights in m, at least
  // minGap m from the door and from each other) closed by `planks.window` planks. Zombies tear one plank every tear time (base - perRound x round,
  // never below min; at most maxPerBarricade zombies per barricade, within `reach` m of it); a player holds F to nail one plank back every
  // repair.time s (speedColaMult x that with Speed Cola; reach m; `points` per plank, at most capPerRound points per player and round). A boarded
  // window costs navCost in the flow field (a free cell is 10, a vaultable one 40). Planks are synced by the host every `sync` s.
  barricades: {
    windows: { perBuilding: 3, width: 1.3, sill: 0.9, top: 2.5, minGap: 3 },
    planks: { window: 6, door: 6, deploy: 4 }, // door : the last stand doorway ; deploy : the "Barricade de fortune" 
    tear: { base: 1.6, perRound: 0.06, min: 0.7, maxPerBarricade: 2, reach: 1.0 },
    repair: { time: 0.75, reach: 1.8, points: 10, capPerRound: 500, speedColaMult: 0.5 },
    navCost: 60,
    sync: 0.2,
    // Last stand doorway (top floor, `planks.door` planks: torn = simply open). Ammo crate in the room: refills the reserve of the weapon in hand, `usesPerRound` times
    // per round and player, within `reach` m. Deployable barricade ("Barricade de fortune", key `deploy`): bought at an ammo station for `price`, placed `place` m
    // ahead of the player; the host refuses it closer than clearDoor m to a door, clearItem m to a station / machine / wall weapon, on an obstacle, beyond
    // maxTotal on the map or maxPerPlayer per owner; `width` m wide, torn away (removed) after its planks.
    crate: { usesPerRound: 1, reach: 2.2 },
    deploy: { price: 750, maxPerPlayer: 1, maxTotal: 4, width: 2.0, clearDoor: 3, clearItem: 2.5, place: 2.2 },
  },
  // Explosive barrels (barrels.js): `perKeyBuilding` red barrels next to the windows of every key building, a solid obstacle (zombies path around it); a shot
  // sets one off: blast of `radius` m, `damage` to zombies (falls off with distance), `playerDamage` to players (also falls off), other barrels in range
  // go off `chainDelay` s later when `chain`. They come back every round.
  barrels: { perKeyBuilding: 2, r: 0.32, h: 0.95, radius: 5, damage: 1000, playerDamage: 40, chain: true, chainDelay: 0.25 },
  // Relief du terrain (v0.74.0, terrain.js). Mètres. undulation : amplitude de l'ondulation douce des rues et places (échelles wave1 / wave2 en m) ;
  // bank : profondeur des berges à l'eau (l'eau est posée à -bank) sur bankReach m ; parvis : surélévation de la place devant la cathédrale.
  terrain: { enabled: CURRENT_MAP === 'strasbourg', undulation: 0.3, wave1: 90, wave2: 35, bank: 0.6, bankReach: 10, parvis: { x: 110, z: 36, h: 0.4, r: 22, edge: 12 }, groundEdge: 5 },
  // Cycle jour / nuit (v0.71.0 ; summit.js). Réglage du joueur : Options > « Cycle jour / nuit » (auto, toujours nuit, toujours jour).
  // En auto la nuit (ciel k sous nightBelowK) les zombies ont nightZombieHealth x de vie à leur apparition. L'Aube de la finale reprend la main sur le ciel ;
  // ensuite la Nuit éternelle fige la nuit.
  dayNight: {
    dayMinutes: 14,          // minutes réelles pour 24 h de jeu
    startHour: 9,            // heure au début d'une partie (auto)
    sunrise: 6, sunset: 18,
    sunMaxElev: 58,          // degrés à midi
    sunAzimuthRise: 20,      // degrés au lever (+180 au coucher)
    fixedDayHour: 10,        // « toujours jour »
    nightZombieHealth: 1.1,
    nightBelowK: 0.3,
    easeRate: 0.35,          // variation maximale du ciel par seconde (changement de réglage)
    clockMinutes: 15,        // l'horloge du HUD avance par pas de 15 minutes de jeu
  },
  // PHD Flopper : immunité totale aux dégâts 'blast' (grenades, M79, pestiférés) et 'crash' (choc de moto), pas aux coups de zombie ni
  // du Bourreau. Plongeon : sauter pendant un sprint, ou tomber de fallHeight m ou plus, au moins minAir s en l'air -> à l'atterrissage,
  // onde explosive de rayon `radius` aux pieds (dégâts = base + perRound x manche, aux zombies seulement), puis `cooldown` s de recharge.
  phd: { radius: 4.5, base: 1500, perRound: 100, cooldown: 5, minAir: 0.35, fallHeight: 2.5, color: 0xb06cff },
  papPrice: PAP_LEVELS[1].price, // prix du niveau I ; voir PAP_LEVELS pour II et III
  papLevels: PAP_LEVELS,

  // Fin de partie : « L'Heure du Jugement », déclenchée à l'horloge astronomique de la cathédrale.
  // Quatre actes : trois vagues (crypte, galeries, portes) -> le Bourreau dans la nef -> ascension de la tour sud
  // (330 marches) -> combat final sur la plateforme à 67 m. Les zombies n'apparaissent pas comme dans une manche
  // classique : ils sortent de la crypte, des galeries du triforium, des portes du parvis.
  finale: {
    price: 0,             // prix pour lancer l'événement
    minRound: 12,         // manche minimale
    minZones: 18,         // zones ouvertes au moins (les 10 zones d'origine + 8 zones extérieures) : « 14/18 quartiers »
    maxAlive: 28,         // zombies simultanés pendant une vague
    bossHealth: 350000,   // santé du Bourreau (joueur seul) ; +70 % par joueur supplémentaire (v0.36.1 : 200 000 -> 350 000, combat mesuré trop court)
    bossDamage: 45,       // coup de hache
    chargeDamage: 55,     // ruée
    slamDamage: 40,       // onde de choc (on l'évite en sautant)
    // Le Bourreau en quatre phases (v0.36.0), séparées par les seuils de santé `thresholds` (fractions de la santé maximale) :
    //   I (100 -> 70 %) la nef : hache, ruée, onde de choc et Chaînes ; transition 70 % : le Glas (invulnérable, renforts)
    //   II (70 -> 45 %) la Sentence, renforts réguliers ; à 45 % il bondit vers la tour (acte III, l'escalier), invulnérable
    //   III (45 -> 20 %) la plateforme : Couperet (hache lancée), ruée fréquente ; à 20 %, rugissement invulnérable
    //   IV (20 -> 0 %) le Jugement : rage, Bûcher (cercles de feu), Glas régulier ; après `enrageAfter` s de combat, dégâts x `enrageMult`.
    // sens : multiplicateurs des dégâts reçus (face, tête comprise ; dos = lanterne-cœur, plus fort encore sur les joueurs que la Sentence ne
    // vise pas ; zone = explosions et éclaboussures ; ray = tir direct du pistolet à rayons ; stun = étourdi). Le dos se décide par le produit
    // scalaire (direction du boss vers le point d'impact, cap du boss) < backCos. Le couteau garde ses propres dégâts de base (knife.boss).
    boss: {
      thresholds: [0.7, 0.45, 0.2],
      names: ['LE BOURREAU', 'LA SENTENCE', 'SUR LE TOIT', 'LE JUGEMENT'],
      speed: [2.2, 2.4, 2.7, 3.3],         // vitesse de marche par phase (m/s)
      sens: { front: 0.75, back: 2, backSentence: 2.5, zone: 0.25, ray: 0.35, stun: 1.5, backCos: -0.3 },
      // recharges (s) par phase : [I, II, III, IV] ; 0 = attaque absente de la phase
      cd: { charge: [8, 7, 5, 4], slam: [9, 8, 9, 7], chain: [10, 10, 10, 10], sentence: [0, 20, 0, 0], summon: [0, 20, 0, 0], axe: [0, 0, 9, 8], fire: [0, 0, 0, 14], toll: [0, 0, 0, 25] },
      gap: 1.3,                            // pause minimale entre deux attaques (s)
      chain: { tel: 0.9, damage: 25, pull: 5, minDist: 8, maxDist: 24, width: 1.3 }, // Chaînes : annoncées, lancées vers le joueur le plus loin, l'attirent de `pull` m
      glas: { invuln: 10, waves: 3, interval: 1.2, damage: 35, knights: 2, zombies: 4, perPlayer: 2, wavesLive: 3 }, // Le Glas : transition invulnérable (renforts), puis phase IV sans
      sentence: { tel: 0.9, duration: 8, mult: 1.5, speed: 3.0 }, // Sentence : joueur marqué (couronne), dégâts reçus x mult, seul poursuivi à `speed`
      couperet: { tel: 1.2, damage: 50, length: 18, width: 1.5, flight: 0.45 },  // hache lancée aller-retour, couloir length x width
      pyre: { circles: 3, perPlayer: 1, radius: 2.5, tel: 1.5, dps: 15, duration: 6, tick: 0.25 }, // Bûcher : cercles de feu
      rage: { roar: 2 },                   // rugissement invulnérable à 20 %
      enrageAfter: 600, enrageMult: 1.5,   // après 10 min de combat, tous ses coups x 1,5
      reward: { points: 10000 },           // + la Hache du Bourreau (knife.axe)
    },
    breather: 8,          // secondes de répit entre deux vagues
    waves: [
      { name: 'La crypte s\'ouvre', where: 'crypt', count: 16, perPlayer: 4, kinds: { normal: 0.75, bloat: 0.15, crawler: 0.1 } },
      { name: 'Les galeries', where: 'galleries', count: 20, perPlayer: 5, kinds: { normal: 0.4, runner: 0.3, crawler: 0.1, armored: 0.2 } },
      { name: 'Les portes de la ville', where: 'portal', count: 24, perPlayer: 6, kinds: { normal: 0.3, runner: 0.25, armored: 0.25, bloat: 0.2 } },
    ],
    kindHealth: { normal: 1, runner: 0.8, crawler: 0.8, armored: 3, bloat: 1.6, gargoyle: 1.2 },
  },

  // Acte V « L'Aube » (v0.37.0, summit.js / angel.js / finale.js) : après la victoire sur le Bourreau, la flèche de la cathédrale s'illumine
  // d'un faisceau ; il faut monter (plateforme 67,5 m -> escalier 104 m -> rampe 128 m) et allumer le Fanal d'Erwin à la pointe.
  // Étapes (états `summit_*` de finale.js) : 1 gargouilles sur la terrasse, 2 l'Ange du Jugement, 3 la rampe (rafales + gargouilles qui montent),
  // 4 le Fanal (chaque joueur debout le maintient `fanal.hold` s : progression commune), 5 l'Aube. Ensuite : la « Nuit éternelle ».
  summit: {
    beamFit: 150,                    // distance maximale (m) de la pointe du faisceau à la caméra : au-delà il est réduit vers la caméra (visible de toute la ville)
    // gargouilles : zombies de pierre (variante `gargoyle`, coureurs) qui surgissent des parapets de la terrasse
    gargoyles: {
      count: 24, perPlayer: 6,       // total de l'étape 1 (+ par joueur en plus)
      maxAlive: 10, interval: 1.1,   // simultanées, délai entre deux apparitions (s)
      speed: 1.5,                    // multiple de la vitesse des zombies de la manche
      appear: 0.7,                   // durée de l'apparition sur le parapet (s)
      minDist: 5,                    // distance minimale d'apparition à un joueur (m)
    },
    // L'Ange du Jugement : boss secret qui tourne hors de la tour (cercle de `radius` m autour de l'axe, à `height` m), scripté.
    // Point faible : la trompette (dégâts x weak). Attaques : Trompette (cône annoncé), Plumes (éventail de projectiles), Jugement (marque).
    angel: {
      health: 40000, perPlayer: 0.7, // PV (+70 % par joueur en plus)
      radius: 14, height: 106, omega: 10, bob: 0.4, scale: 2.6, // cercle (m), altitude (m), vitesse angulaire (degrés/s), flottement (m), taille du modèle
      weak: 2,                       // trompette : dégâts x2 (quelle que soit l'arme)
      gap: 2.2, first: 3,            // pause minimale entre deux attaques (s), délai de la première
      trumpet: { tel: 1, damage: 40, range: 10, angle: 20, cooldown: 7, dur: 0.6 },   // cône de `range` m, demi-angle en degrés, annoncé `tel` s
      plumes: { tel: 0.7, count: 5, damage: 15, speed: 16, spread: 12, cooldown: 5, life: 2, radius: 0.75 }, // éventail de `count` plumes, `spread` degrés d'écart
      judgment: { tel: 3, damage: 70, cooldown: 16, fromHealth: 0.6 }, // un joueur est marqué `tel` s puis frappé d'un rayon, sauf s'il se cache derrière la flèche
      reward: 5000,                  // points par joueur
    },
    // rampe : une rafale toute les `interval` s pousse le joueur de `push` m/s pendant `duration` s (les garde-corps le retiennent) ;
    // des gargouilles montent depuis le bas de la rampe
    ramp: { interval: 6, push: 2.5, duration: 1, outward: 0.6, gargoyles: { every: 7, count: 2, maxAlive: 6, behind: 24 } }, // behind : distance (m de rampe) sous le joueur le plus haut où surgissent les gargouilles qui montent
    // Fanal d'Erwin (balcon de la pointe) : chaque joueur debout le maintient `hold` s à moins de `range` m ; progression commune
    // (chaque tenant fait avancer la jauge de 1/hold par seconde, divisé par le nombre de joueurs debout)
    fanal: { hold: 6, range: 3.2, decay: 0.5 }, // decay : la jauge retombe à decay/hold par seconde quand personne ne maintient la touche
    // l'Aube : le ciel passe de la nuit au jour en `sky` s, vue orbitale `orbit` s (Échap la passe), cendres des zombies ; la Bénédiction de l'Aube
    // donne tous les atouts (gardés à terre) et rend les portes gratuites
    dawn: { sky: 30, orbit: 12, ash: 1.6, orbitRadius: [30, 22], orbitHeight: [132, 146] },
    // Nuit éternelle : le jour dure `day` s puis la nuit retombe en `dusk` s ; les zombies ont `healthMult` x plus de vie dès la manche suivante
    eternal: { day: 60, dusk: 20, healthMult: 1.3 },
  },

  // Enjambement (Espace devant un obstacle enjambable de moins de 1,15 m : banc, poubelle, jardinière, caisse, borne, vélos si profondeur <= 1,3 m,
  // sacs de sable, barrière de foule, bloc béton ; voir Collision.findVault) : reach = distance maximale à l'obstacle (m), maxAngle = écart de
  // face (degrés), maxDepth = profondeur traversée maximale (m), clearance = distance d'arrivée derrière l'obstacle (m), heightTol = écart de
  // hauteur toléré au sol d'arrivée (m), time = durée (s), camLift = élévation de la caméra (m), cooldown = délai avant un nouvel enjambement (s)
  vault: { reach: 0.9, maxAngle: 45, maxDepth: 1.3, clearance: 0.5, heightTol: 0.3, time: 0.5, camLift: 0.6, cooldown: 0.25 },
  // Se débloquer (touche K maintenue holdTime s, voir unstick.js) : l'invite apparaît si une touche de déplacement est maintenue stuckAfter s sans
  // avancer de moveMin m, ou si la position est dans une poche fermée (moins de pocketMaxArea m²) depuis trapAfter s ; arrivée à moins de maxDist m ; recharge cooldown s
  unstick: { stuckAfter: 4, moveMin: 0.5, trapAfter: 3, pocketMaxArea: 150, holdTime: 2, maxDist: 40, cooldown: 30 },
  // Couteau (touche V à pied ; clic gauche quand le chargeur ET la réserve sont vides). Toujours disponible, hors inventaire.
  // Dégâts = max(minDamage, healthFrac x santé des zombies de la manche) : 3 coups quelle que soit la manche dès la 10 ; dos ou tête x weakMult
  // (non cumulés). Armure du chevalier de fer ignorée (coup de miséricorde). Bourreau : dégâts fixes, x front de face, x back dans le dos.
  // La touche à hitDelay s ; fente de lunge m vers un zombie à moins de lungeNear m si on avance ; hostRange : portée maximale acceptée par l'hôte.
  knife: {
    range: 1.8, cone: 35, cooldown: 0.6, hitDelay: 0.12, anim: 0.55, dip: 0.3,
    lunge: 0.8, lungeNear: 2.6, lungeTime: 0.12,
    minDamage: 150, healthFrac: 0.34, weakMult: 1.5, backCos: -0.3,
    boss: { dmg: 150 },   // Bourreau : dégâts de base ; face x finale.boss.sens.front, dos x sens.back (les mêmes que pour les balles)
    // Hache du Bourreau (récompense de la finale, remplace le couteau) : dégâts x dmgMult, touche aussi un second zombie à moins de `splash` m du premier
    axe: { dmgMult: 3, extra: 1, splash: 1.8 },
    points: { hit: 10, kill: 100 },
    stab: 0.35, hostRange: 4,
  },
  grenade: { start: 2, max: 4, perRound: 2, fuse: 2.2, radius: 6.5, damage: 900, selfDamage: 60, allyDamage: false },
  // Lunettes de vision nocturne (v0.103.0) : achetables aux bornes tactiques réparties sur la carte, activables via la touche `nvg` (L)
  nvg: { price: 1500, name: 'VISION NOCTURNE', desc: 'Lunettes de vision nocturne tactiques', color: '#39ff6a', letter: 'V', exposureBoost: 0.78, hemiBoost: 1.55, fogScale: 0.42, torchScale: 0.55 },
  // Occlusion des explosions (main.js blastExposed) : le souffle ne traverse ni murs, ni planchers, ni rames. Une cible est touchée si un des rayons
  // centre -> cible (à ces hauteurs au-dessus de ses pieds) arrive jusqu'à elle ; le rayon part `lift` m au-dessus du centre et `nudge` m vers la cible
  // (un obus qui éclate collé à un mur, ou à peine dedans, ne doit pas s'occulter lui-même).
  blast: { probes: [0.3, 1.0, 1.6], lift: 0.25, nudge: 0.3, slack: 0.3 },

  // Maître Tanneur (v0.36.0, tanner.js) : mini-boss, un pestiféré colossal. Apparaît à l'ouverture des manches fromRound, fromRound + every, …
  // (manches 15, 20, 25…) dans la première des zones `zones` qui est ouverte. Santé = healthMult x santé d'un zombie de la manche, +perPlayer
  // par joueur supplémentaire. Vomi : cône de `range` m (demi-angle `angle` degrés) annoncé `tel` s, `initial` dégâts puis `dps` par seconde
  // pendant `duration` s (le PHD Flopper ne protège pas) ; appelle `summon.count` pestiférés ; à sa mort explose (rayon `explosion.radius`,
  // `explosion.damage` dégâts, le PHD Flopper protège). Récompense : Max Munitions et `reward.points` points par joueur.
  tanner: {
    zones: ['Petite France', 'Saint-Pierre-le-Vieux', 'Bastion de la Reine', "Cour d'Honneur Sud"], fromRound: 15, every: 5,
    healthMult: 30, perPlayer: 0.5, speed: 2.0, damage: 30,
    vomit: { tel: 0.8, range: 8, angle: 32, initial: 20, dps: 5, duration: 4, tick: 0.5, cooldown: 8 },
    summon: { count: 3, cooldown: 20, healthMult: 1.6 },
    explosion: { radius: 6, damage: 60 },
    reward: { points: 1500 },
  },

  // Véhicules (motos et vélo). Touches : ZQSD / flèches pour conduire, Espace = frein à main (frein à vélo), E = monter / descendre.
  // Le conducteur ne tire pas (les deux mains sur le guidon) ; le passager de la grosse moto, lui, tire normalement.
  // Vitesses en m/s (le joueur marche à 5 et sprinte à 8 ; les zombies vont de 1,7 à 3,8). grip : accélération latérale maximale
  // (m/s²) : plus elle est faible, plus il faut ralentir pour tourner (rayon minimal = vitesse² / grip).
  vehicles: {
    mountRange: 2.6,   // distance maximale pour monter (m)
    pumpRange: 2.4,    // distance maximale à la borne du parking pour l'utiliser (m) ; pumpReach : distance borne-moto maximale (m)
    pumpReach: 8,
    // Parkings (v0.29.0 : un tableau). Chacun a ses emplacements fixes (aucun tirage : identiques chez tous les joueurs), un panneau
    // « P » et une borne plein + réparation. Les motos sont créées dans l'ordre des parkings puis des `bays` (leur identifiant en dépend).
    // x, z : centre (m) ; yaw : cap des motos (0 = vers le nord, -z) ; dx / dz : décalage dans le repère du parking (dx vers la droite
    // des motos, dz vers l'arrière). rect : emprise réservée au décor (m), entièrement dans la zone `zone`, dégagée et accessible
    // (au moins 8 m des portes : leur invite [E] ne doit pas être masquée). Un parking dont le rectangle est invalide est ignoré
    // (avertissement en ?debug) ; si aucun ne l'est, les motos retombent sur `spawns` (ancien tirage).
    parkings: [
      // place Gutenberg, à côté de l'entrée du parking souterrain : 1 voiture et 2 motos
      {
        zone: 'Place Gutenberg', x: -22, z: 70, yaw: 0,
        bays: [{ type: 'moto', dx: -2.2 }, { type: 'voiture', dx: 0 }, { type: 'grosseMoto', dx: 2.2 }],
        slots: [-4.0, -2.0, 0, 2.0, 4.0],
        pump: { dx: -6.5, dz: 0 }, sign: { dx: 0, dz: 5.5 },
        rect: { w: 12, d: 12 },
      },
      // place Broglie (v0.29.0) : 1 voiture et 1 moto
      {
        zone: 'Place Broglie', x: 169.5, z: -340.5, yaw: 0,
        bays: [{ type: 'voiture', dx: -1.4 }, { type: 'moto', dx: 1.4 }],
        slots: [-2.0, 2.0],
        pump: { dx: -4.5, dz: 0.5 }, sign: { dx: 4.5, dz: 3.5 },
        rect: { w: 12, d: 12 },
      },
      // place Kléber : 1 4x4 tout-terrain
      {
        zone: 'Place Kléber', x: -204, z: -132, yaw: -Math.PI / 2,
        bays: [{ type: 'suv', dx: -2.8 }],
        slots: [-2.8],
        pump: { dx: -6.0, dz: 0 }, sign: { dx: 6.0, dz: 3.5 },
        rect: { w: 15, d: 12 },
      },
    ],
    // Stations de vélos (v0.43.0) : vélos GRATUITS répartis sur l'île, 1 ou 2 par station (`bikes`), jamais plus d'une station par zone. Chaque station est
    // un rangement d'arceaux avec un petit panneau « VÉLOS » ; les vélos suivent les motos dans l'ordre de ce tableau (leur identifiant en dépend : au plus
    // 96 véhicules en tout, les rames de tram commencent à 100). x, z : centre (m) ; yaw : cap des vélos (0 = vers le nord, -z) ; colors : variantes de
    // couleur de cadre (facultatif). Une station est posée APRÈS tout le décor (aucun tirage touché) et vérifiée : voir realworld.js (rectangle dégagé,
    // dans sa zone, à 8 m au moins d'une porte, à 5 m d'un rail), sinon elle est ignorée (avertissement « [station] » en ?debug).
    bikeStations: [
      { zone: 'Marché-Neuf', x: -3.3, z: -26.7, yaw: 0, bikes: 2 },
      { zone: 'Temple-Neuf', x: -41.3, z: -88.1, yaw: 4.974, bikes: 1 },
      { zone: 'Rue des Orfèvres', x: 26.6, z: -54.9, yaw: -4.189, bikes: 1 },
      { zone: 'Rue du Dôme', x: 102.1, z: -148.5, yaw: -1.571, bikes: 1 },
      { zone: 'Grandes Arcades', x: -127.9, z: -9.7, yaw: 1.571, bikes: 1 },
      { zone: 'Place Kléber', x: -245.6, z: -145.4, yaw: 0, bikes: 1 },
      { zone: 'Place Gutenberg', x: -27.1, z: 93.1, yaw: -2.094, bikes: 2 },
      { zone: 'Cathédrale', x: 117.1, z: 26.3, yaw: 2.094, bikes: 2 },
      { zone: 'Homme de Fer', x: -303.6, z: -208, yaw: 0, bikes: 1 },
      { zone: 'Saint-Pierre-le-Jeune', x: -144.4, z: -336.3, yaw: 2.356, bikes: 1 },
      { zone: "Grand'Rue", x: -382.1, z: 15.9, yaw: 2.618, bikes: 1 },
      { zone: 'Grand Séminaire', x: 299.6, z: -57.2, yaw: 2.094, bikes: 1 },
      { zone: 'Musée historique', x: 181, z: 228.2, yaw: 2.356, bikes: 1 },
      { zone: 'Place Broglie', x: 146.4, z: -350.4, yaw: -3.142, bikes: 2 },
      { zone: 'Quai Schoepflin', x: -12.9, z: -469.2, yaw: -2.618, bikes: 1 },
      { zone: 'Ancienne Douane', x: 32.4, z: 330.1, yaw: 2.094, bikes: 1 },
      { zone: 'Saint-Thomas', x: -194.9, z: 226.9, yaw: -3.142, bikes: 1 },
      { zone: 'Opéra', x: 280.7, z: -463.8, yaw: -1.833, bikes: 1 },
      { zone: 'Préfecture', x: 419.3, z: -297.4, yaw: 5.76, bikes: 1 },
    ],
    // Géométrie et contrôles d'une station : spacing = écart entre deux vélos (m), signOffset = poteau du panneau au-delà du dernier arceau, rect = emprise
    // vérifiée (profondeur d, pas de la grille), doorGap / tramGap / usedGap / itemGap / stationGap = distances minimales aux portes, aux rails, aux objets posés, aux bornes, atouts et armes
    // murales (leur invite [E] masquerait « monter ») et à une autre station (m), probeR = rayon du test de collision ; cullDist = au-delà, la station et ses vélos garés ne sont pas dessinés
    bikeStation: { spacing: 1.0, signOffset: 0.9, rect: { d: 2.6, step: 0.9 }, doorGap: 8, tramGap: 5, usedGap: 1.8, itemGap: 6, stationGap: 12, probeR: 0.3, cullDist: 90 },
    // Repli (voir parkings) : une ligne par véhicule, posée dans la zone nommée sur un emplacement dégagé
    spawns: [
      { type: 'voiture', zone: 'Marché-Neuf' },
      { type: 'moto', zone: 'Place Gutenberg' },
      { type: 'grosseMoto', zone: 'Place Broglie' },
      { type: 'suv', zone: 'Place Kléber' },
    ],
    // Écraser un zombie (propre à chaque moto, voir `roadkill` des types) : sous la vitesse vmin, aucun dégât et la moto est stoppée
    // par le zombie (vitesse plafonnée à stopSpeed, arrêt net au contact) ; au-dessus, dégâts = K x v x r avec
    // r = min(1, 0,4 + 0,6 x (v - vmin) / rampSpeed) ; chaque zombie écrasé freine la moto (x slowdown) ; cooldown entre deux coups au même zombie.
    roadkill: { cooldown: 0.5, rampSpeed: 6, stopSpeed: 1.5, contactStop: 0.55 },
    // Choc contre un mur : au-dessus de minSpeed (vitesse perdue dans le choc), les occupants perdent damagePerMs PV par m/s en trop
    // (jamais mortel : il leur reste au moins 1 PV)
    // Collisions de carrosserie des voitures (vehicleCrash.js) : impulsions (restitution, frottement au mur, rotation), dégâts selon la vitesse normale
    // d'approche v (m/s) : fraction de la barre de PV = fracAtRef x ((v - free) / (ref - free)) ^ power ; bosses : profondeur (v - dentFrom) x dentScale (plafonnée à dentMax)
    body: { restitution: 0.18, friction: 0.32, spinDamp: 4.5, maxSpin: 2.0, minImpact: 2.5, cooldown: 0.35, free: 4, ref: 25, fracAtRef: 0.55, power: 1.6,
      dentFrom: 3, dentScale: 0.035, dentMax: 0.42, dentRadius: 0.85, glassFrom: 0.22, pull: 0.22 },
    crash: { minSpeed: 10, damagePerMs: 3.5, maxDamage: 45 },
    // Points de vie des motos (type.hp) et dégâts qu'elles subissent. Seul l'hôte écrit les PV (v_dmg -> v_hp).
    //  - choc contre un objet physique (voiture, mobilier, arbre, machine… : obstacle de nature 'prop') : max(0, impact - crashFree) x crashPerMs
    //    (impact = vitesse perdue, m/s) ; contre un MUR (architecture : façade, quai, parapet, porte, marche, bord de l'île : nature 'wall')
    //    la moto est abîmée de `wall` x ce montant (0 = jamais) ; le pilote, lui, se blesse pareil (crash.minSpeed)
    //  - choc moto contre moto : chacune perd max(0, vitesse relative d'approche - motoHit.free) x motoHit.perMs PV ; rebond : la moto perd
    //    motoHit.bounce x sa vitesse vers l'autre (l'autre moto, si elle est conduite par un autre joueur, calcule ses propres dégâts)
    //  - un coup de zombie sur un occupant : zombieHit
    //  - explosion (grenade, M79, pestiféré, autre moto) : `explosion` x les dégâts infligés aux zombies, même atténuation ; balles et
    //    splash (pistolet à rayons, carreau explosif, onde du PHD) n'abîment pas les motos
    //  - écrasement : roadkillKill par zombie tué, roadkillHurt par zombie qui survit
    //  - à 0 PV : en feu pendant burnTime s (moteur coupé, personne ne peut monter), puis explosion (blast : rayon, dégâts aux zombies avec
    //    atténuation, dégâts maximaux aux joueurs, jamais mortels), épave wreckTime s, puis retour au parking à la manche suivante + respawnRounds
    //  - fumée selon les PV (grey / black : fraction des PV en dessous de laquelle, particules par seconde ; flames : flammèches)
    damage: {
      crashFree: 6, crashPerMs: 5, wall: 0, motoHit: { free: 4, perMs: 4, bounce: 1.3, hitCooldown: 0.5, driven: 0.55 }, zombieHit: 10, explosion: 0.1, roadkillKill: 5, roadkillHurt: 12,
      burnTime: 2, wreckTime: 20, respawnRounds: 2, respawnClear: 1.5, respawnRetry: 1,
      blast: { radius: 5, zombies: 1000, players: 50, color: 0xff8a2a },
      smoke: { grey: { below: 0.5, rate: 4 }, black: { below: 0.25, rate: 10 }, flames: { below: 0.1, rate: 10 } },
      repairPrice: 2,     // points par PV réparé à la borne du parking
    },
    // Essence (litres, affichée en %). Le conducteur consomme : ralenti (moteur tournant) + gaz x (base + perSpeed x v / vmax), marche arrière x 0,6 ;
    // moteur arrêté (pas de conducteur) : rien. Sous lowBelow : bip toutes les lowBeep s et jauge rouge clignotante ; sous missBelow : ratés
    // (gaz coupés missLen s toutes les ~missEvery s) ; à sec : « PANNE SÈCHE », la moto n'avance plus qu'en poussée (pushSpeed m/s max,
    // pushAccel m/s², freins et direction normaux). Borne du parking : « plein + réparation » (pricePerL pts par litre, plus les PV).
    // Jerrican : dropChance par zombie tué, seulement si une moto en état a moins de dropBelow de réservoir, un seul au sol ; +jerrican L.
    fuel: { lowBelow: 0.15, lowBeep: 4, missBelow: 0.05, missEvery: 1.5, missLen: 0.15, pushSpeed: 3, pushAccel: 3, pricePerL: 50, jerrican: 2.5, dropChance: 0.03, dropBelow: 0.5, respawn: 0.4 },
    // Vue à la troisième personne (touche V : bascule avec la première personne, réglage `tpVehicle` mémorisé). La longueur du bras est propre
    // à chaque moto (type.camArm). Pivot = œil + pivotUp (passager : + pivotRight à droite), lissé (follow, 1/s). Tangage borné. Caméra :
    // trois rayons (décalés de rayOffset), recul `margin`, bras minimal `minArm`, retour à `retreat` m/s ; plafond - ceilingMargin, sol +
    // floorMargin. Transitions (s) : montée mountTime, descente leaveTime, visée aimTime. Personnage visible si bras > avatarMin ; arme de
    // la vue visible si bras < viewmodelMax. Conducteur : la vue revient derrière la moto après recenterAfter s sans souris (recenterRate rad/s).
    cam: {
      pivotUp: 0.35, pivotRight: 0.35, follow: 14, pitchMin: -0.7, pitchMax: 0.45,
      rayOffset: 0.25, margin: 0.3, minArm: 0.8, retreat: 4, ceilingMargin: 0.35, floorMargin: 0.5,
      mountTime: 0.35, leaveTime: 0.25, aimTime: 0.15, avatarMin: 0.8, viewmodelMax: 0.3,
      recenterAfter: 1.5, recenterRate: 2, recenterPitch: -0.15,
    },
    types: {
      moto: {
        name: 'MOTO', seats: 1, camArm: 3.4, hp: 300, tank: 6, idle: 0.004, gas: 0.012, perSpeed: 0.017, maxSpeed: 30.5, accel: 14.5, brake: 10.5, reverseSpeed: 3.5, drag: 0.11,
        wheelbase: 1.38, maxSteer: 0.60, steerRate: 8.5, steerSpeedFactor: 0.09, grip: 16, radius: 0.55, bikeRadius: 0.45, roadkill: { K: 16, vmin: 9, slowdown: 0.85 },
        gears: 5, gearTopSpeeds: [6.8, 12.2, 18.0, 24.2, 30.5], idleRpm: 1200, redlineRpm: 9500, maxRpm: 11000, drivetrain: 'RWD',
      },
      grosseMoto: {
        name: 'GROSSE MOTO', seats: 2, camArm: 4.0, hp: 500, tank: 10, idle: 0.005, gas: 0.016, perSpeed: 0.021, maxSpeed: 26.5, accel: 11.5, brake: 9.2, reverseSpeed: 3, drag: 0.12,
        wheelbase: 1.75, maxSteer: 0.48, steerRate: 6.5, steerSpeedFactor: 0.11, grip: 12, radius: 0.7, bikeRadius: 0.55, roadkill: { K: 24, vmin: 7, slowdown: 0.90 },
        gears: 5, gearTopSpeeds: [5.8, 10.5, 15.8, 21.2, 26.5], idleRpm: 950, redlineRpm: 6200, maxRpm: 7000, drivetrain: 'RWD',
      },
      voiture: {
        name: 'VOITURE GT', hudName: 'VOITURE GT', det: 'la', isCar: true, drivetrain: 'RWD', seats: 2, camArm: 5.8, hp: 1400, tank: 40, idle: 0.005, gas: 0.020, perSpeed: 0.025,
        maxSpeed: 39.0, accel: 16.8, brake: 9.8, reverseSpeed: 8.5, drag: 0.08,
        wheelbase: 2.60, maxSteer: 0.65, steerRate: 10.5, steerSpeedFactor: 0.052, grip: 22, radius: 1.15, bikeRadius: 1.15, roadkill: { K: 52, vmin: 4, slowdown: 0.95 },
        gears: 6, gearTopSpeeds: [7.6, 13.4, 19.6, 26.0, 32.5, 39.0], idleRpm: 900, redlineRpm: 7500, maxRpm: 8500,
        leanK: -0.016, crash: { minSpeed: 14, damagePerMs: 2.0, maxDamage: 35 }, wreckLift: 0.75, body: { r: 0.95, off: 1.3, inertia: 2.5 },
      },
      suv: {
        name: '4X4 TOUT-TERRAIN', hudName: '4X4', det: 'le', isCar: true, isSuv: true, drivetrain: 'AWD', seats: 4, camArm: 6.4, hp: 2400, tank: 55, idle: 0.006, gas: 0.024, perSpeed: 0.028,
        maxSpeed: 29.2, accel: 13.6, brake: 6.8, reverseSpeed: 7.0, drag: 0.11,
        wheelbase: 3.12, maxSteer: 0.40, steerRate: 4.8, steerSpeedFactor: 0.095, grip: 14.5, radius: 1.25, bikeRadius: 1.25, roadkill: { K: 72, vmin: 3.5, slowdown: 0.97 },
        gears: 5, gearTopSpeeds: [6.0, 11.2, 16.8, 22.8, 29.2], idleRpm: 750, redlineRpm: 4800, maxRpm: 5500,
        leanK: -0.028, crash: { minSpeed: 16, damagePerMs: 1.5, maxDamage: 28 }, wreckLift: 0.92, body: { r: 1.02, off: 1.45, inertia: 3.1 },
      },
      // Vélo (v0.43.0) : gratuit, réparti par stations (bikeStations), une place, pas de réservoir (tank 0 : aucune jauge, aucune panne sèche, aucun bidon),
      // jamais d'écrasement (roadkill.vmin 99 : un zombie au contact arrête le vélo net, comme une moto lente), le cycliste ne tire pas (conducteur).
      // crash : propre au type (chute plus tôt et plus douce que la moto, jamais mortelle ; remplace vehicles.crash) ; blast null : à 0 PV le vélo est
      // simplement CASSÉ (ni incendie, ni explosion) : épave wreckTime s puis retour à sa station respawnRounds manche plus tard. det : article du nom.
      // fx false : ni fumée ni flammes. wreckLift : hauteur de l'épave couchée. cullDist : au-delà, le vélo garé n'est pas dessiné (appels de rendu).
      velo: {
        name: 'VÉLO', hudName: 'VÉLO', det: 'le', seats: 1, camArm: 3.0, hp: 150, tank: 0, maxSpeed: 12, accel: 4.5, brake: 10, reverseSpeed: 1.2, drag: 0.1,
        wheelbase: 1.05, maxSteer: 0.72, grip: 13, radius: 0.4, bikeRadius: 0.3, roadkill: { K: 0, vmin: 99, slowdown: 1 },
        crash: { minSpeed: 6, damagePerMs: 4, maxDamage: 25 }, blast: null, wreckTime: 10, respawnRounds: 1, fx: false, wreckLift: 0.36, cullDist: 90, leanK: 0.05,
      },
    },
  },

  // Tram (v0.38.0 : réseau de voies ; v0.39.0 : rame conduisible ; v0.48.0 : tracés réels OpenStreetMap / CTS). Une ligne est une
  // polyligne [[x, z, r?], ...] (x vers l'est, z vers le sud, en mètres depuis le centre des données), r étant le rayon (m, au moins minRadius)
  // de l'arc de raccord posé au sommet (30 par défaut). Largeur libre exigée de part et d'autre de l'axe : `clearHalf` (6,5 m en tout) sur la grille.
  //  - A / D : du pont de Paris à l'Homme de Fer (axe à 64° sous la rotonde), puis Francs-Bourgeois / Place Kléber, Langstross Grand'Rue et pont Saint-Nicolas
  //  - B / C / F : du pont Kuss (Alt Winmärik) à l'Homme de Fer, puis rue de la Mésange, place Broglie et l'Opéra (pont du Théâtre)
  // stops : arrêts { name, at: [x, z] (projeté sur la voie), len (quai, m) } ; chaque bout de ligne porte un heurtoir. Une porte de zone fermée qui
  // coupe une voie est un heurtoir avec feu rouge (la rame freine d'elle-même) ; l'ouvrir libère le tronçon.
  // ------------------------------------------------------------------ Chunked world (step B, src/tiles.js, tools/tiles.mjs). The island core (area.json) is built
  // as always and never unloaded; everything outside it comes from 480 m tiles (public/data/tiles/) built from their own file and their own seed.
  world: {
    seed: 20240611,           // base of every tile / district seed (rng.js tileSeed); same value as the island stream, but the hash makes the streams independent
    tileSize: 480,            // m; = 2 x cityTile, 4 x groundChunk (tile (ix, iz) covers [ix * size, (ix + 1) * size) in the frame of area.json)
    core: { x0: -820, x1: 820, z0: -560, z1: 560 }, // m: the legacy rect (area.json), pinned: tiles never contain a building that touches it
    groundCore: { x0: -850, x1: 850, z0: -590, z1: 590 }, // m: where the island ground plane stops (halfX/halfZ + 30): tile ground starts there
    halo: 30,                 // m of neighbour outlines copied into each tile file (street detection without the neighbours)
    // residency around the local camera (m): a tile is built when its nearest edge is closer than visIn, its GPU data is disposed beyond visOut (camera far 170 m + ~18 s of sprint),
    // its JSON is dropped beyond dataOut; maxBuilt caps the GPU tiles at once, sliceMs is the build time per frame, checkEvery the residency check period (s)
    stream: { visIn: 300, visOut: 380, dataOut: 900, maxBuilt: 6, sliceMs: 2.5, checkEvery: 0.5 },
    streams: { facade: 1, trees: 2, lamps: 3, props: 4, items: 5, zones: 6 }, // rng stream ids (rng.js): a new system takes a new id, never reuses one
    defaultLevels: 5,         // storeys of a tile building without height / building:levels tag (no IGN heights outside the core: not reachable from the build box)
    lampLight: { color: 0xffb555, intensity: 50, dist: 22, y: 4.2 }, // light source of a tile lamp = the island lamps (never a real light: the 8-light pool picks the nearest sources)
    // flat map layers of a tile (src/surfaces.js): OSM roads, pavements, parks and water drawn as merged strips / polygons (vertex colours x a shared grain texture), 2 meshes per tile
    surf: {
      uvScale: 2.5, subdiv: 6, jitter: 0.1, rough: 0.9, // m per texture repeat; max strip segment (m, for the colour variation); brightness variation (+-)
      width: { motorway: 12, trunk: 11, primary: 9, secondary: 8, tertiary: 7, unclassified: 6, residential: 6, living_street: 5, service: 3.5, track: 3, pedestrian: 5, cycleway: 2, footway: 1.8, sidewalk: 1.8, path: 1.5, steps: 2, other: 3 }, // m
      paved: ['pedestrian', 'cycleway', 'footway', 'sidewalk', 'path', 'steps'], // classes drawn as pavement (the others are asphalt)
      colors: { asphalt: 0x3a3b3e, pave: 0x77736b, grass: 0x4a5a38, quay: 0x58544d, mark: 0xc4c0b0 },
      y: { park: 0.006, asphalt: 0.014, pave: 0.022, mark: 0.03, water: 0.04, quay: 0.045, bridge: 0.05 }, // m above the tile ground (layers of one mesh: >= 8 mm apart so they never fight)
      dash: { len: 2.2, gap: 3.8, w: 0.14, minWidth: 7, clear: 3 }, // centre line of the wide roads (m); clear = junction margin
      zebra: { w: 0.5, step: 1, len: 3 },                          // crossing stripes (m): stripe width, pitch, length along the road
      quayW: 0.9,                                                  // m: stone coping around the water polygons
      river: { river: 25, canal: 12, stream: 3 },                  // m: width of the waterway lines the water polygons do not cover
    },
    shopChance: 0.25,         // share of the non-commercial tile buildings that get a shop front on the ground floor
    treeCap: 1200,            // tile trees that can exist at once (slots reserved in the island tree layers: ~7 MB of instance buffers)
    // facade layers that exist in the tile but not in the core atlas (the atlas only keeps the layers the core uses) map to the nearest style that does
    layerFallback: { 'rustic:timber': 'rustic:plaster', gallery: 'timberN:0', gable: 'timberN:0', dormerSlat: 'dormerDark' },
  },

  // ------------------------------------------------------------------ Districts (step B chunk 2): walkable areas built from the world tiles (src/district/)
  districts: {
    krutenau: {
      enabled: true,
      rect: { x0: 872, x1: 1100, z0: 100, z1: 400 }, // m, frame of area.json: the playable rectangle (collision bounds, nav region), inside tiles (1,0) (2,0), east of the core (x > 820)
      navCell: 0.75, navMaxCost: 2400,               // nav grid of the district (like the station)
      gatePrice: 3000,                               // pts: the bridge gate on the island (opens the 4 zones); the island's outer ring costs 2500
      gateHint: { x: 610, z: -110 }, gateSnap: 40,   // m: where the gate stands on the island (the reachable street cell nearest to the hint, <= gateSnap m away)
      entry: { x: 880, z: 250, yaw: -1.5708 },       // arrival point in the district (snapped to free ground), the player faces east; the return point is 5 m from it
      spawnEvery: 14, itemGap: 7,                    // m between zombie spawn points; min distance (m) between two items
      // extra passages (each one is a purchasable gate on the island with its own price and arrival point; all of them open the 4 zones). The player returns through the point next to the arrival.
      gates: [{ price: 1800, gateHint: { x: 568, z: -22 }, gateSnap: 25, entry: { x: 1088, z: 330, yaw: 1.5708 }, label: 'Pont du sud ↔ Krutenau' }],
      mapScale: 2, mapMargin: 20,                    // M map: px per m of the district plan, margin (m) around the playable rect
      portalRadius: 3,                               // m: the interaction radius of the gate (open) and of the return point
      // set dressing (src/district/dress.js): wrecks parked at the kerb of the roads + the barricade that closes the bridge head
      dress: {
        cars: 8, carEvery: 44, carGap: 20, kerb: 1.25,   // max wrecks, one candidate every carEvery m along a road, min distance between two wrecks, distance of the body axis from the road edge
        carRoads: ['residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'living_street'],
        wreckColors: [0x2a2826, 0x3a3d40, 0x4a2c28, 0x2c3440, 0x4b4a3c], // burnt / dusty paints
        // street lamps added along the roads (the OSM tiles hold very few in the district): one every `every` m, `out` m beyond the road edge, none within `skip` m of an OSM lamp
        lamps: { every: 26, out: 0.4, skip: 14, gap: 16, roads: ['residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'living_street', 'pedestrian'] },
        keepRadius: 9,                                   // m kept clear of the arrival point, the return point and the zone sites
        // checkpoint at the bridge head: [type, dx, dz (m from the arrival point, the player faces +x), heading (rad), height of the base (m)]
        entry: [['jersey', -4, -5.6, 1.5708], ['jersey', -4, -3.2, 1.5708], ['sandbags', -4.2, -0.6, 1.5708], ['crate', -4.1, 1.0, 0.3], ['crate', -4.1, 2.3, 0], ['crate', -4.1, 1.6, 0.5, 1.0],
          ['jersey', -4, 4.2, 1.5708], ['sandbags', -3.8, 6.6, 1.2], ['sandbags', 2.4, -7.6, 0.2]],
      },
    },
  },

  // ------------------------------------------------------------------ Gare de Strasbourg (v0.79.0, src/gare/). Aire jouable séparée à ses
  // vraies coordonnées (repère de area.json, données public/data/gare.json et rail.json : tools/fetch-rail.mjs). Repère local de la gare :
  // u le long des voies (vers le nord-nord-est), v vers le parvis ; origine au milieu du bâtiment historique (calculés d'après le contour OSM).
  gare: {
    enabled: true,
    margin: 6,                // m autour du plan : limite des collisions et de la grille de navigation
    navCell: 0.75,            // case de la grille de navigation de l'aire (m)
    navMaxCost: 2400,         // portée du champ de flux (coût : 10 par case, soit ~180 m)
    playU: [-98, 98],         // quais jouables : de .. à .. (m le long des voies, depuis le milieu du bâtiment ; couvre les 10 voitures du TGV Duplex)
    crossingU: [-93.5, 93.5], // passerelles en planches au-dessus des voies entre le quai 1 et le quai 2/3 (milieu, m), au-delà des deux motrices M1 et M2
    crossingW: 4.5,
    hall: { u0: -28, u1: 26, height: 13 },       // salle des pas perdus (u, hauteur sous plafond)
    building: { wing: 15.5, pavilion: 18.5, center: 23, roof: 5.5 },  // hauteurs : corniche des ailes, pavillons d'angle, pavillon central, toit
    verriere: { height: 15.5, ribEvery: 3.0, entranceW: 7 },        // verrière de 2007 : hauteur contre la façade, pas des arcs, entrée sur le parvis
    shed: { spring: 7.5, crown: 15.5, archEvery: 9.2 },               // halle des quais (1883) : naissance et faîte des arcs, pas des fermes
    platformY: 0,             // dessus des quais (m) ; ballast : railY sous les quais
    railY: -0.95,
    lightsMax: 8,             // lumières ponctuelles (réserve commune : CONFIG.graphics, voir realworld.js)
    spawnEvery: 9,            // m entre deux points d'apparition le long des bords de quai et des limites du parvis
    itemCull: 60,             // m : machines, armes au mur, stations de munitions et grilles de la gare plus loin que ça ne sont pas dessinées (appels de dessin)
  },

  // ------------------------------------------------------------------ SNCF tracks (v0.80.0, src/railNet.js) : every SNCF track of rail.json around the
  // station (drawn with the station meshes) and the south-west approach of the intro (one continuous centreline, chunks for frustum culling).
  // Heights are relative to the ballast top (CONFIG.gare.railY). No shadows.
  railNet: {
    gauge: 1.435,             // m between the rail heads (centre to centre : gauge + head width)
    railTop: 0.215,           // m : rail head above the ballast top
    railH: 0.15,              // m : rail height (60E1-like profile, a little shorter so the sleepers show)
    sleeperEvery: 0.6,        // m between sleepers ; sleeper : length across, width along, height
    sleeper: { len: 2.6, w: 0.3, h: 0.2 },
    ballast: { top: 3.1, foot: 4.9, h: 0.34 },   // prism : top width, foot width, height (m)
    chunk: 200,               // m : chunk size of the approach (one mesh per material per chunk)
    corridor: 24,             // m : neighbouring tracks drawn up to this distance from the route ; ground strip on each side
    simplify: 0.012,          // m : polyline simplification tolerance (Douglas-Peucker)
    smooth: { radius: 12, passes: 3 },  // approach : Gaussian fairing sigma / passes in railNet.js
    mast: { every: 55, offset: 3.2, height: 8.2 },        // catenary masts : spacing (m along the track), offset from the axis, height
    wire: { contact: 6.1, messenger: 7.2, dropper: 9 },   // m above the rail head ; dropper spacing (m)
    stationClip: { u: 230, v0: -140 },                    // station frame : tracks with |u| < u and v0 < v < (track-side wall) are drawn by gare/build.js
    // the quai 1 track of the SNCF shapes runs ~0.85 m too close to the OSM platform edge (a train would overlap the platform) : the route is moved
    // sideways so a coach side is `gap` m from the edge, with a smooth ramp in : u from blendIn[0] to blendIn[1], out : u from blendOut[0] to blendOut[1]
    route: { gap: 0.2, blendIn: [-260, -105], blendOut: [145, 225], extendTo: 235 },
    // embankment of the approach (v0.88.0) : the track stands `drop` m above the fields (slope `slope` m wide beyond the ballast shoulder) ; it eases out
    // toward the station (rampOut m before the station clip, ending `endBefore` m short of it). Bridges (rideland.json) : the deck keeps the ground
    // low beyond its sides (floor level `drop` below), girders `girder` m high above the rail bed
    embank: { drop: 2.2, slope: 12, rampOut: 420, endBefore: 30, girder: 1.0, deckMin: 3.7 },
  },

  // ------------------------------------------------------------------ SNCF TGV M / Avelia Horizon (inOui, 10 vehicles: 2 Motrices + 8 Voitures Duplex)
  // Full 10-car double-decker TGV M consist: M1 + R1..R3 (1re cl.) + R4 (Voiture Bar Duplex "Le Bistro" 2 étages) + R5..R8 (2nde cl.) + M2.
  train: {
    cars: [18.2, 17.2, 17.2, 17.2, 17.2, 17.2, 17.2, 17.2, 17.2, 18.2], // 2 motrices (M1, M2) + 8 voitures Duplex (R1..R8) -> L = 177.76 m
    gaps: [0.55, 0.38, 0.38, 0.38, 0.38, 0.38, 0.38, 0.38, 0.55],       // M1-R1 coupler (0.55), R1..R8 Jacobs bogies (0.38), R8-M2 coupler (0.55)
    gap: 0.38,                                     // fallback scalar
    kinds: ['motrice', 'coachR1', 'coachR1', 'coachR1', 'coachR2', 'coachR3', 'coachR3', 'coachR3', 'coachR3', 'motrice'],
    width: 3.64, height: 5.28, ceil: 5.10,         // spacious TGV M width (3.64 m), tall double-deck roof (5.28 m), upper-deck ceiling (5.10 m)
    floorLow: 0.30, floor: 0.80, floorHigh: 0.88, floorUpper: 2.76, // lower deck (0.30 m), vestibule (0.80 m), gangway (0.88 m), upper deck (2.76 m)
    motriceBogies: [4.60, 2.80],                   // M1/M2 motor bogie offsets
    coachOuterBogie: 1.55,                         // R1 front / R8 rear outer trailer bogie offset (strictly under vestibule/gangway)
    bogieWb: 2.35,                                 // compact axle wheelbase of motor & trailer/Jacobs bogies (m)
    noseBogie: 4.60,                               // legacy alias
    doorWidth: 1.18, doorH: 2.22,                  // TGV M recessed plug door width & height above vestibule floor
    layout: { bulkhead: 0.65, step: 0.60, vestibule: 1.95, bay1: 2.15, bay2: 1.88, bay: 1.88, taper: 5.40 },
    winY: [0.98, 1.94],                            // lower-deck saloon window sill and head above the rail head (0.96 m tall)
    winYUpper: [3.44, 4.40],                       // upper-deck saloon window sill and head above the rail head (0.96 m tall)
    number: '9572',
    park: { headU: 89.0 },                         // parked : nose at u ≈ +89.0 m, tail at u ≈ -88.8 m between crossings [-93.5, +93.5]
    // walking inside (same fields as tram.walk) : radius, side walls at `wall` m from the axis (thickness thick), gangway opening, partition door ;
    // doors pass when open past doorOpen and slower than boardSpeed m/s ; board : push against an open door from up to boardW m off the axis
    // (the platform edge is gap + width / 2 away), or interact within boardReach ; step off past exitW (put down outW m off the axis, on the platform)
    walk: { radius: 0.3, wall: 1.70, thick: 0.12, gangway: 1.32, partitionDoor: 1.12, doorOpen: 0.6, boardSpeed: 0.5, boardW: 2.76, boardPush: 0.8, boardReach: 2.9, exitW: 1.92, outW: 2.66, enterEase: 38, cabReach: 2.0 },
    // zombies of the station board a parked train with open doors : they reach the door spot (doorSpot m outside the body), step in, then walk the aisle
    zombie: { radius: 0.3, doorSpot: 0.75, enter: 1.0, speedK: 0.9 },
    light: { color: 0xfff4e4, barColor: 0xffe8c8, intensity: 1.45, barIntensity: 1.55, dist: 14.5, y: 3.20 },   // pooled warm TGV M coach lights
    flicker: { hz: 9, rate: 0.35 },              // the faulty LED strips : flicker frequency, share of time off
    // camera sway of a player standing in the moving train (local only) : roll (deg) and bob (m) at full speed (refSpeed m/s), frequency (Hz) ;
    // curve : extra roll (deg) per m/s² of lateral acceleration ; jolt : bob kick (m) at each rail joint (joint m apart, axle and bogie spacing in m)
    sway: { roll: 0.4, bob: 0.015, hz: 1.4, refSpeed: 22, curve: 0.35, jolt: 0.006, joint: 25, axle: 3.0, bogie: 17.6 },
    // bullets : the body is solid for shots from outside up to `shotH` m above the rail head ; shots fired from inside pass through
    shotH: 5.28,
  },

  // ------------------------------------------------------------------ Procedural audio (src/audio.js, src/ambience.js) : volumes (0..1 of the bus), intervals (s), ranges (m)
  audio: {
    // footsteps (Sfx.step, player.js) : one step per half bob cycle ; surface = stone (cobble) | wood (interior, upper floor) | metal (train, tram) | concrete (station)
    step: {
      vol: 0.3, sprintMul: 1.35, crouchMul: 0.45, downedMul: 0.4, // base volume, x when sprinting, x when crouched, x when crawling
      surfaces: { stone: { vol: 1, pitch: 1 }, wood: { vol: 1.1, pitch: 0.8 }, metal: { vol: 0.9, pitch: 1.3 }, concrete: { vol: 0.85, pitch: 1.05 } },
    },
    // ambience mixer (ambience.js) : update period, cross-fade time between the city, the station and the train ride, level while the game is paused
    mix: { period: 0.1, fade: 1.5, pausedMul: 0.3, city: 1, station: 1 },
    // city ambience (Sfx.createCityAmbience) : wind (day / night level), crickets (night only), far dogs, church bells at the listed game hours
    city: {
      windDay: 0.05, windNight: 0.09,
      crickets: 0.012,                                       // peak gain of the insect trills at full night
      dog: { vol: 0.035, every: [16, 42], dayChance: 0.25 },  // far barks : delay range between two barking sessions (s), probability of one by day
      bell: { vol: 0.05,hours: [7, 12, 18, 21], maxStrokes: 6, gap: 2.1 }, // far cathedral bell : game hours, strokes cap, seconds between strokes
      zoneWind: { 8: 0.2, 5: 1.25, 6: 1.25, 15: 1.2, 16: 1.3, 26: 1.3, 30: 1.3, 2: 0.7, 3: 0.75, 11: 0.8 }, // wind multiplier by zone index (cathedral interior, squares and quays, narrow streets)
    },
    // station ambience (Sfx.createStationAmbience) : room tone, echo of the hall, announcements murmur (a chime then a phrase), pigeons (by day)
    station: {
      room: 0.045, wind: 0.03,                               // room tone gain, wind along the platforms (zone Quais)
      echo: { time: 0.21, feedback: 0.42, mix: 0.5 },        // hall echo : delay (s), feedback, send level
      voice: { vol: 0.04, every: [24, 55], dur: [3.2, 5.5], chime: 0.08 }, // distant PA : delay between phrases, phrase length (s), chime volume
      pigeon: { vol: 0.05, every: [5, 16], nightChance: 0.1 }, // coos : delay range (s), probability by night
      zoneMul: { 'Hall de la Gare': 1, 'Quais': 0.8, 'Place de la Gare': 0.6 }, // overall level by zone
    },
    // trams (Sfx.tramBell / tramDoors, transfer.js) and the train ride wind at broken windows (createTrainSound)
    tram: { bell: 0.22, doors: 0.1 },
    ride: { setEvery: 0.05, buffet: 5.3, buffetDepth: 0.3, whistle: 0.008 }, // min s between two set() updates, window buffeting (Hz, depth), whistle gain
    // intro (src/intro.js) : level-crossing bell with doppler, bridge rumble
    crossing: { range: 170, every: 0.36, vol: 0.5, freq: 1180, sound: 343 }, // audible range (m), interval of the dings (s), volume at 0 m, bell pitch (Hz), speed of sound (m/s)
    bridge: { vol: 0.5, minLen: 12, water: 1.25 },           // rumble volume, shortest bridge that rings (m), x over water
  },

  // ------------------------------------------------------------------ Train intro (v0.81.0, src/intro.js) : the game starts in the moving TGV
  // train, which comes from the south-west and stops at quai 1 of the station ; then round 1 starts at the station (zone Quais).
  // The train abscissa s(τ) is a pure function of the intro clock τ (s) : the speed profile below is integrated exactly (linear speed between
  // the keys) and the stop lands on the parked position (CONFIG.train.park). The host owns τ (tn_sync twice a second) ; clients follow.
  intro: {
    enabled: CURRENT_MAP === 'strasbourg',
    // [τ s, speed m/s] : 144 km/h along the approach (0..32 s), braking past red signals for derailed wreck (32..42 s),
    // 15 km/h during window siege (42..84 s), accelerating to 58 km/h during roof/gangway assault (84..116 s), stop at Gare Quai 1 at 135 s (2 min 15 s, ~2.27 km)
    profile: [[0, 40.0], [32, 40.0], [42, 4.2], [84, 4.2], [96, 16.0], [116, 16.0], [135, 0]],
    card: 4.0, fadeIn: 2.5,       // s : black title card, then the picture fades in over the last fadeIn s of it
    title: 'TGV INOUI 9572 — DIRECTION STRASBOURG',
    doorTime: 1.6,                // s : the doors open at the stop
    roundDelay: 5,                // s after the stop : round 1 starts at the station
    skipHold: 2.2,                // s : hold [jump] (Espace) to skip the ride (solo : anyone ; co-op : the host)
    rideMinHealth: 15,            // HP floor while the train rides : zombies on board wound, they cannot kill before the arrival
    graceAfter: 10,               // s : the same HP floor still holds after round 1 starts (spawn protection : an idle player is not killed the instant the ride ends) ; then zombies kill normally
    fog: 0.5, far: 320,           // fog density x fog during the ride (the landscape is the show), camera far plane (m) ; restored at the stop
    hour: 4.9, hourEnd: 5.75,     // night turning to dawn : the game clock is held on a slow ramp from hour to hourEnd over the ride (auto day / night : the cycle resumes from it)
    slots: [[3, -1.2], [4, 1.5], [4, -1.5], [5, 1.2]],   // [car (3=R3, 4=R4 Bar, 5=R5), u from the car centre] of the player slots ; late joiners : R4 Bar
    lateCoach: 4,
    corridor: 60,                 // m : points this close to the route (outside the island) belong to the station area (drawn while riding)
    sync: 0.5,                    // s between two tn_sync of the host
    nudge: 2,                     // 1/s : a client's τ converges toward the host τ (+ half the ping) ; snaps past 1 s of error
    maxPing: 0.5,                 // s : the ping used for that lead is capped (a stalled tab measures absurd pings)
    // on-board loudspeaker announcements (French) at τ (s) : chime, speak (WebSpeech PA), static, big title/sub
    announce: [
      { at: 5.0, chime: true, speak: true, dur: 6.5, text: 'Mesdames et messieurs, bienvenue à bord de ce TGV inOui à destination de Strasbourg.' },
      { at: 19.0, chime: true, speak: true, dur: 6.0, text: 'Prochain arrêt : Strasbourg-Ville, terminus. Nous approchons de l\'agglomération.' },
      { at: 27.0, dur: 3.6, static: true, speak: true, panic: true, text: '… (grésillements — des hurlements dans le haut-parleur) : Ils sont sur les voies !' },
      { at: 34.0, big: true, horn: true, speak: true, panic: true, dur: 4.0, title: 'RALENTISSEMENT', sub: 'Obstacle sur la voie', text: 'Attention ! Obstacle sur la voie, freinage d\'urgence !' },
      { at: 41.0, big: true, quiet: true, speak: true, panic: true, dur: 3.8, title: 'ILS S\'ACCROCHENT AUX FENÊTRES !', sub: 'Abattez-les avant qu\'ils ne montent', text: 'Alerte passagers ! Des infectés attaquent les vitres !' },
      { at: 83.0, speak: true, panic: true, dur: 4.0, text: '(bruits de pas lourds sur le toit — les portes cèdent !)' },
      { at: 114.0, chime: true, speak: true, dur: 6.5, text: 'Strasbourg. Strasbourg-Ville, terminus de ce train. Préparez-vous à descendre sur le quai.' },
    ],
    arrival: { title: 'STRASBOURG — Terminus.', sub: 'Tout le monde descend.', speak: 'Strasbourg, terminus de ce train. Tout le monde descend.' },
    // ---- zombies of the ride (v0.82.0, src/rideZombies.js ; the host simulates them) : game.introHooks[id](τ) is called at τ (events) ;
    // counts are solo, × (1 + 0.75 per extra player) like startRound ; health of round healthRound (100 HP), speed of round 1
    events: [{ at: 14, id: 'track' }, { at: 40, id: 'breach' }, { at: 82, id: 'roof' }, { at: 135, id: 'trackbed' }],
    trackZombies: 20, sideZombies: 18, breachers: 28, gangway: 16,
    trackOnRail: 10,              // of the trackZombies : standing on the track ahead (run over by the head car, roadkillPoints each)
    trackbed: 8,                  // at the stop : zombies climbing out of the track bed onto quai 1 (outside the round count ; round 1 ends when they are dead too)
    // 14-40 s : the train passes trackside zombies at τ in pass[0..1] (s) ; they appear lead s before (ahead, in the fog), off m from the axis
    track: { pass: [16, 38], lead: 5, off: [3.5, 9], lose: 40 },
    // 40-84 s (15 km/h past the derailed wagons) : side zombies + window breachers across both sides of all coaches
    side: { pass: [42, 82], lead: 8, off: [3.8, 9] },
    breach: { grab: 2.3, climb: 1.0, maxHanging: 10, maxHanging4p: 16, spawn: [41.0, 80.0], from: [6, 13], out: 3.2, run: 2.6, maxRun: 7.5, lose: 18, wait: 2.0, crackAt: 0.30, knock: 0.40, hangOut: 0.3, hangY: 0.14, arc: 0.90 },
    // 82-112 s : footsteps on the roof, bangs on the rear bulkhead door, door forced, gangway zombies swarm into the coach
    roof: { steps: 12, every: 0.55, bangAt: 86.0, bangs: 4, forceAt: 88.2, gangEvery: 0.85 },
    healthRound: 1, roadkillPoints: 0,
    roadkill: { minSpeed: 3, fling: 0.6, up: 4.5 },   // run over above minSpeed m/s : thrown forward at fling x the train speed, up m/s ; blood on the cab front
    wind: { reach: 7, gain: 0.5 },                    // wind noise at broken windows : heard up to reach m (along the train), gain at full speed
    // trackside scenery of the ride (src/rideScenery.js, instanced, no shadows) : from `from` m behind the train start to `clip` m before the
    // station ; things stay `clear` m away from every track ; far ground : a dark plane of `ground` m around the camera under the track strip
    scenery: {
      from: 160, clip: 40, clear: 4.5, ground: 460, seed: 1741,   // from : m of scenery behind the train start
      chunk: 300, chunkView: 190,               // m : instances binned along the route ; a chunk is drawn while the camera is within chunkView m of it
      fenceGap: 3.2, fenceEvery: 3.0,          // fence : m beyond the outermost track of its side, post spacing (m)
      trees: 520, bushes: 700, buildings: 90, lamps: 90, signalEvery: 280,   // counts per 1.8 km (bushes, lamps ; trees and buildings : only without rideland.json) ; signals : one every n m along the route
      treesPerKm: 70,                           // verge and garden trees per km of route (the woods and orchards come from the OSM polygons)
      land: { band: 170, woodSpacing: 7, treesMax: 7500, hedgesMax: 3500 },   // real landscape (rideLand.js) : lateral range of trees (m), wood tree spacing (m), caps of tree and hedge instances
      band: [8, 120],                           // m from the route : lateral range of trees, bushes and buildings
      wreck: { at: 63, side: -1, off: 7.5, n: 3 },   // derailed wagons : beside the train at τ = at (s), side (-1 : left), off m from the route, count
    },
  },

  // ------------------------------------------------------------------ Tram de transfert (v0.79.0, src/transfer.js) : arrêt « Gare Centrale »
  // (parvis, ligne C réelle) <-> quai B / C / F de l'Homme de Fer. Interagir avec la borne : le tram arrive (countdown s), tous les joueurs debout à
  // moins de boardRadius m de la rame (ou de la borne) partent. cooldown : s entre deux départs d'un arrêt.
  // v0.83.0 (src/transferRoute.js) : the ride is rendered along the REAL line C (OSM relation, rail.routes.tramC) : Gare Centrale -> Faubourg de
  // Saverne (passed without stopping) -> bridge over the Ill -> Homme de Fer. Riders stand in the car (walk frame of the trams : they can walk,
  // the doors stay closed), they are safe (no zombie targets them). The ~1 km ride is compressed by two short cuts (a dip to black) : the
  // departure (legs.*.depart m), the middle stretch (middle.before m before the passed stop to the middle of the bridge), then the last
  // legs.*.arrive m into the stop. The first cut also hides the switch between the drawn areas (station / island).
  transfer: {
    countdown: 24, cooldown: 20, price: 0, boardRadius: 6, reach: 2.6,
    approach: 60,             // m parcourus par la rame qui arrive à l'arrêt de départ pendant le compte à rebours
    approachTime: 5,          // s : temps d'approche jusqu'à l'arrêt (le reste du compte à rebours garde les portes ouvertes)
    doorTime: 1.0,            // s : ouverture / fermeture des portes
    dwell: 20,                // s : à l'arrivée, portes ouvertes ; ensuite les passagers encore à bord sont posés sur le quai et la rame repart
    leave: 45,                // m : la rame repart (dans le sens des abscisses croissantes) puis disparaît
    // speeds (m/s, m/s²) : cruise ~45 km/h (a Citadis on its own track), CTS-like acceleration and service braking ; curves are capped at
    // sqrt(aLat * R) ; the intermediate stop is passed at `pass` m/s over ± passLen m ; step : m between two samples of a speed profile
    drive: { cruise: 12.5, accel: 1.3, brake: 1.3, aLat: 1.2, pass: 6.5, passLen: 22, step: 0.25 },
    legs: { gare: { depart: 32, arrive: 45 }, hdf: { depart: 10, arrive: 11 } },   // m ridden near each stop (departure / arrival legs)
    middle: { pass: 'Faubourg de Saverne', before: 70, after: 0 },                 // middle leg : from `before` m before the passed stop to the bridge middle + after
    cut: { out: 0.35, hold: 0.15, in: 0.45 },                                      // s : fade to black, black, fade back in
    // route assembly : blend lengths (m) from the station's stop track into line C and from line C into the island's B / C / F track ; extra m of
    // that track past Homme de Fer ; bridges : runs of route samples whose terrain is below bridgeBelow m and reaches bridgeDeep m (the banks of the
    // Ill ; the street undulation stays above it), widened by bridgePad m
    route: { gareBlend: 40, bcfBlend: 40, extra: 140, bridgeBelow: -0.12, bridgeDeep: -0.45, bridgePad: 5 },
    announce: { passAfter: 25 },   // m past the intermediate stop : « Prochain arrêt : … » on the passenger display
    walk: { outW: 1.95, boardSpeed: 0.5 },   // stepping off : put down outW m from the axis ; doors pass below boardSpeed m/s (tram walk settings otherwise)
    light: { color: 0xffe6c0, intensity: 8, dist: 12, y: 2.6 },   // pooled point light inside the car (warm LED)
    sway: { roll: 0.35, bob: 0.012, hz: 1.6, refSpeed: 12 },        // camera sway of a standing rider (deg, m, Hz, m/s), local look
    // scenery of the line C branch (src/transferScene.js) : rails, catenary poles every poleEvery m (poleOffset m from the axis, alternating sides),
    // the bridge deck (width m), the platform of the passed stop (len x width m)
    scene: { poleEvery: 14, poleOffset: 2.9, poleHeight: 6.0, wire: 5.5, bridgeWidth: 8.4, platform: { len: 30, width: 2.6 } },
    // Homme de Fer (island track B / C / F) : side of the platform (1 : right of the track), terminal set back along the track (m) ; slots : stop
    // positions (m from the stop, along the track) tried in order : the first one clear of the island's drivable tram (± clear m) is used
    hdf: { line: 'BCF', stop: 'Homme de Fer', side: 1, terminal: 5.5, slots: [0, 36], clear: 1.0 },
  },

  tram: {
    minRadius: 25, step: 1, clearHalf: 3.25, decorGap: 5, furnitureGap: 4, itemGap: 4.6, lampGap: 3.9, treeGap: 4.1,
    rail: { gauge: 1.435, bed: 3.0, element: 4, curveElement: 2, curveBelow: 300 },
    // quais : largeur maximale (m) de chaque côté, hauteur de la dalle
    platform: { width: 2.6, height: 0.07, edge: 0.4, minWidth: 0.9 },
    // caténaire : un poteau tous les `every` m, côtés alternés, à `offset` m de l'axe ; hauteur du fil
    pole: { every: 12, offset: 2.9, height: 6.0, wire: 5.5 },
    // heurtoirs et feux : distance (m) du premier arrêt automatique (voir tram.js), recul du heurtoir par rapport à la porte
    gate: { signalDist: 15, stopGap: 2.5, lamp: 0xff2a1a },
    // plan de la place de l'Homme de Fer (lu par planHdf) : phase des 12 colonnes de la rotonde (°) : la même que depuis la v0.19.0, car la
    // grille de navigation, donc le tirage des emplacements de toute l'île, en dépend ; columnGap : écart minimal (m) souhaité entre une colonne et
    // l'axe d'une voie (avertissement en ?debug) ; ad : cap (°) de la ligne A / D sous la rotonde ; decor : rames de décor { line, side (-1 vers le
    // début de la ligne, 1 vers la fin), modules } cherchées à moins de maxReach m du point de la ligne le plus proche de la rotonde
    hdf: {
      colPhase: 19, columnGap: 2.8, ad: 64,
      decor: [],   // v0.47.2 : plus de rame de décor (elle bloquait la voie) ; la seule rame est la rame conduisible
    },
    // ---- rame conduisible (v0.39.0) : une seule, garée au quai « Homme de Fer » de la ligne B / C / F ; les rames de décor ne roulent pas
    // car : 5 modules de `module` m (23,5 m en tout), cabine à chaque bout, `doors` portes de `doorWidth` m par côté, sièges : 2 de conducteur (un par
    // cabine) + `perSide` assis de chaque côté (16 en tout) ; les passagers sont assis (l'intérieur praticable : v0.40.0)
    car: { modules: 5, module: 4.7, width: 2.4, height: 3.4, floor: 0.32, doors: 4, doorWidth: 1.3, perSide: 7, camArm: 12, start: { line: 'BCF', stop: 'Homme de Fer' } },
    // conduite : une position 1D `s` le long de la voie ; vitesses en m/s, accélérations en m/s². Accélération : accel (qui faiblit vers la vitesse
    // maximale) ; frein de service : brake (touche de recul) ; frein d'urgence : emergency (touche de saut, Espace par défaut) ; marche arrière :
    // reverse m/s au plus ; drag : résistance. Virage : la vitesse est plafonnée à sqrt(grip x R) (R : rayon de la voie) avec une alarme, et la rame
    // freine d'elle-même (autoBrake) en regardant lookAhead m devant : pas de déraillement. Portes de zone fermées : même freinage automatique
    // (gate.signalDist). Les portes de la rame ne s'ouvrent et ne se ferment qu'à moins de doorSpeed m/s ; on monte ou descend à moins de boardSpeed m/s.
    drive: { maxSpeed: 14, accel: 1.3, brake: 1.8, emergency: 3, reverse: 4, drag: 0.2, grip: 1.0, lookAhead: 70, autoBrake: 2.5, doorTime: 1.2, doorSpeed: 1.2, boardSpeed: 1.5 },
    // intérieur praticable (v0.40.0, voir tramInterior.js) : on marche dans la rame à `speed` x la vitesse de marche normale, rayon `radius` m (l'allée entre
    // les banquettes est étroite), parois à `wall` m de l'axe (épaisseur `thick`), plancher de la rame à car.floor ; le plancher s'arrête `endGap` m avant
    // le bout du nez. Les portes ne laissent passer que si elles sont ouvertes à plus de `doorOpen` (0 à 1) ET la rame roule à moins de drive.boardSpeed.
    // Monter à pied : appuyer contre une porte ouverte (écart latéral `boardW`, poussée d'au moins `boardPush` m/s) ou interagir à moins de `boardReach` m
    // d'une porte ouverte ; descendre : dépasser `exitW` m de l'axe dans l'ouverture. S'asseoir : siège libre à moins de `seatReach` m. Debout à côté du siège
    // en se levant : `stand` m de l'axe. Zombies : une porte ouverte se tient à `doorSpot` m de la caisse (les zombies s'y massent), frappe à 1,3 m.
    walk: { radius: 0.3, wall: 1.15, thick: 0.15, endGap: 1.55, doorOpen: 0.6, boardW: 1.78, boardPush: 0.8, boardReach: 2.4, exitW: 1.45, seatReach: 1.35, stand: 0.4, doorSpot: 0.55, enterEase: 9 },
    // PV et chocs. Joueur à pied : repoussé, `playerDamage` PV au-dessus de `playerSpeed` m/s (jamais mortel) ; zombie : au-dessus de `zombieSpeed` m/s, dégâts =
    // zombieK x vitesse (et la rame ne ralentit pas), en dessous il bloque la rame (arrêt net) ; heurtoir : au-dessus de bufferFree m/s la rame perd
    // (vitesse - bufferFree) x bufferPerMs PV ; coup de zombie sur la caisse : zombieHit PV (les passagers ne sont atteints que par une porte ouverte)
    hp: 3000, zombieHit: 2,
    hit: { playerSpeed: 5, playerDamage: 10, zombieSpeed: 3, zombieK: 40, zombieCooldown: 0.5, bufferFree: 4, bufferPerMs: 40, crashMin: 8, crashDamagePerMs: 3.5, crashMax: 45 },
    // énergie : la sous-station de l'Homme de Fer coûte `price` pts, payée une fois pour toute l'équipe ; ensuite la conduite est gratuite.
    // À 0 PV la rame est hors service jusqu'au retour au dépôt, `respawnRounds` manches plus tard (PV pleins)
    power: { price: 2000, range: 2.6, respawnRounds: 2 },
    // gong : attire les zombies à moins de `range` m pendant `duration` s (ils le prennent pour cible du champ de flux) ; recharge `cooldown` s
    gong: { range: 50, duration: 8, cooldown: 3 },
    // aiguillages (v0.41.0) : au croisement des lignes A / D et B / C / F (nœud de l'Homme de Fer), deux raccords en arc tangents aux deux voies relient les bras
    // `from` et `to` (un bras est une extrémité d'une ligne vue du nœud : line, end 0 = côté des abscisses décroissantes ; name : son nom à l'écran). Chaque
    // bras a donc deux sorties : tout droit, ou le raccord. Le conducteur règle l'aiguillage (touche tramSwitch) tant que le nez de la rame n'a pas dépassé le
    // point de divergence (lockGap m avant : verrouillé). Rayon des raccords : r m (vitesse plafonnée à racine(grip x r) comme tout virage). Les raccords
    // BW > AN et AS > BE (virages à plus de 100 degrés) sont impossibles : le quai de l'Homme de Fer, la rotonde.
    junction: {
      name: 'Homme de Fer', a: 'AD', b: 'BCF', lockGap: 3, signalDist: 14,
      arms: {
        AN: { line: 'AD', end: 0, name: 'Pont de Paris (A / D)' }, AS: { line: 'AD', end: 1, name: 'Langstross / St-Nicolas (A / D)' },
        BW: { line: 'BCF', end: 0, name: 'Alt Winmärik (B / C / F)' }, BE: { line: 'BCF', end: 1, name: 'Broglie / Opéra (B / C / F)' },
      },
      turns: [{ from: 'BW', to: 'AS', r: 25 }, { from: 'AN', to: 'BE', r: 30 }],
    },
    lines: [
      {
        id: 'AD', name: 'A / D', color: '#d8452b',
        pts: [[-351, -350], [-343, -326, 60], [-323.4, -270.5, 60], [-290.56, -203], [-270.84, -162.56, 45], [-248, -116, 45], [-233, -76, 40], [-190, -30, 45], [-168.5, 18, 45], [-162.5, 120, 45], [-142, 160, 50], [-82, 233, 50], [-23, 328, 50], [-8, 360]],
        stops: [{ name: 'Place Kléber', at: [-256, -132], len: 34 }, { name: "Langstross Grand'Rue", at: [-165, 75], len: 34 }, { name: 'Saint-Nicolas', at: [-48, 286], len: 30 }],
      },
      {
        id: 'BCF', name: 'B / C / F', color: '#2b6fd8',
        pts: [[-718, -62], [-692, -91, 28], [-670, -104.5, 28], [-644, -102.5, 28], [-582, -157, 45], [-483, -190, 50], [-366, -231, 40], [-297, -239.8, 40], [-262, -240.6, 30], [-195, -233, 50], [-70, -233, 50], [-22, -240, 45], [25, -260, 45], [85, -299, 50], [215, -385, 40], [238, -410, 40], [290, -444]],
        stops: [{ name: 'Alt Winmärik', at: [-611, -132], len: 34 }, { name: 'Homme de Fer', at: [-345.1, -233.7], len: 22 }, { name: 'Broglie', at: [56, -280], len: 34 }, { name: 'Opéra', at: [264, -427], len: 30 }],
      },
    ],
  },

  powerups: {
    dropChance: 0.05,
    duration: 25,     // durée d'activité sur le sol avant disparition
    buffDuration: 30, // durée de l'effet temporaire (Insta-Kill, Points Doubles)
    // à la première ouverture d'une zone extérieure : un de ces bonus apparaît dans la zone (tirage de l'hôte)
    openingBonus: ['max_ammo', 'double_points'],
  },

  zombie: {
    // santé de base d'un zombie : health.base + manche x health.perRound avant la manche health.softRound, ensuite
    // health.hardBase x health.hardGrowth ^ (manche - softRound + 1)
    health: { base: 70, perRound: 30, softRound: 10, hardBase: 340, hardGrowth: 1.1 },
    // enjambement des obstacles bas (banc, caisse, barrière de foule…) : le champ de flux les traverse à un coût de `cost` par case (10 = case
    // libre) ; le zombie saute en `time` s (arc de `arc` m) à moins de `reach` m, de face (`maxAngle` degrés), puis attend `cooldown` s
    vault: { cost: 40, time: 0.8, arc: 0.7, reach: 1.0, maxAngle: 60, cooldown: 1.5 },
    radius: 0.4,
    attackRange: 1.3,
    damage: 20,
    attackCooldown: 1.0,
    maxAlive: 22,
    // vitesse de marche : speedStart + manche × speedPerRound, plafonnée à speedMax (m/s ; le joueur marche à 5 et sprinte à 8).
    // À partir de runnerRound, une part (runnerChance) des zombies sont des coureurs : vitesse × runnerMult.
    speedStart: 1.6,
    speedPerRound: 0.12,
    speedMax: 3.8,
    runnerRound: 4,
    runnerChance: 0.25,
    runnerMult: 1.35,
    crawlerChance: 0.12,   // à partir de la manche 4 : part de zombies rampants (sans jambes)
    crawlerRound: 4,
    legBlowChance: 0.5,    // un zombie qui survit à une explosion perd ses jambes
    // chevalier de fer : variante 'armored' (armure x0,5, vitesse x0,8) qui apparaît dans la zone donnée, à partir de la manche fromRound,
    // avec la probabilité `chance` par zombie ; maxAlive en vie au plus ; santé x healthMult (avec l'armure : x3 de résistance)
    ironKnight: { zone: 'Homme de Fer', fromRound: 8, chance: 0.15, maxAlive: 3, healthMult: 1.5 },
    // champ de flux (chemin vers les joueurs) : calculé seulement jusqu'à `range` m de marche autour de chaque joueur (une grande
    // île coûterait 25 000 cases par image en permanence), par tranches de `budget` cases par image, relancé au plus toutes les
    // `interval` s. Un zombie plus loin va tout droit ; relocateZombies le ramène près des joueurs s'il reste coincé ou trop loin.
    flow: { range: 160, interval: 0.2, budget: 25000 },
    // pestiféré (variante 'bloat' : gonflé de gaz, explose à sa mort : 38 dégâts au plus à moins de 4,2 m, le PHD Flopper les ignore) :
    // dans les zones listées, à partir de la manche fromRound, `chance` par zombie, maxAlive en vie au plus, santé x healthMult
    pestilent: { zones: ['Petite France', 'Saint-Pierre-le-Vieux'], fromRound: 10, chance: 0.12, maxAlive: 3, healthMult: 1.6 },
    // apparition en coop : le joueur ciblé est tiré avec le poids 1 / (1 + n), n = zombies à moins de `radius` m de lui (les joueurs
    // éloignés les uns des autres ne se partagent plus les zombies au hasard) ; un client ne dessine que ce qui est à moins de `drawRange` m
    spawnBalance: { radius: 45 },
    drawRange: 170,
  },

  // ------------------------------------------------------------------ Paquet graphique (v0.44.0, graphics.js) : VISUEL SEULEMENT
  // (aucune incidence sur la simulation, les collisions, la navigation ni l'équilibrage ; aucune lumière de plus, sinon tous les shaders
  // se recompilent). levels[settings.quality] : 0 Rapide, 1 Normale, 2 Haute.
  graphics: {
    levels: [
      { name: 'Rapide', pixelRatio: 0.75, shadows: false, softShadows: false, shadowSize: 1024, shadowEvery: 2, clouds: false, post: false, facade: 30, trees: 'ball', particles: 0.5, decals: 16 },
      { name: 'Normale', pixelRatio: 1, shadows: true, softShadows: false, shadowSize: 1024, shadowEvery: 2, clouds: true, post: false, facade: 60, trees: 'cards', particles: 1, decals: 36 },
      { name: 'Haute', pixelRatio: 'device', shadows: true, softShadows: true, shadowSize: 2048, shadowEvery: 2, clouds: true, post: true, facade: 110, trees: 'cards+branches', particles: 1, decals: 64 },
    ],
    // tone mapping : 'aces' | 'agx' | 'neutral' ; exposition de base (multipliée par Luminosité des Options et par la zone)
    tone: { type: 'agx', exposure: 0.96 },
    // lampe torche (player.js) : intensité renforcée pour bien voir de nuit, cône large et portée accrue
    torch: { intensity: 26, angle: 0.64, penumbra: 0.72, decay: 1.0, distance: 62, color: 0xfff0d6 },
    // armes (viewmodels.js) : chanfrein des boîtes (m), segments d'arrondi, usure des arêtes (gain de clarté, seuil), intensité des reflets d'ambiance
    weapons: { bevel: 0.0038, bevelSegments: 2, wear: 3.4, wearFrom: 0.05, env: 2.0 },
    // pieds de murs assombris (architecture.js, couleurs de sommet) : [hauteur au-dessus de la base (m), facteur de luminosité]
    footAO: [[0, 0.42], [2.8, 1]],
    // réglages par zone (nom de zone de sector.zones) : exposition, reflets d'ambiance, torche (multiplicateurs, lissés sur ~1/zoneBlend s)
    zoneBlend: 2.5,
    zones: {
      default: { exposure: 1, env: 1, torch: 1 },
      'Intérieur de la Cathédrale': { exposure: 0.92, env: 0.25, torch: 1 }, // elle garde sa pénombre : peu de reflets d'ambiance
      'Cathédrale': { exposure: 1, env: 0.85, torch: 1 },
    },
    // reflets d'ambiance : ciel dessiné sur un canevas 512x256 (dégradés [nuit, aube, jour]) + lueurs sodium + lune/soleil, converti en PMREM
    env: {
      enabled: true, intensity: 0.36, phaseIntensity: [0.85, 1.05, 1.35],
      top: ['#0a1222', '#3a3660', '#3d74c8'], mid: ['#22304a', '#9a7080', '#8cb8e6'], horizon: ['#524030', '#e8a472', '#dce8f4'], ground: ['#12100e', '#322922', '#444038'],
      lamps: 10, lampStrength: 0.75, moonStrength: 0.85,
    },
    // arbres (trees.js) : range = only the trees within this many m of the camera are drawn (rebuilt every `rebuild` m of camera travel) ; cartes de feuillage par arbre [Normale, Haute], taille des cartes (m), rayon et hauteur de la couronne (m), atlas (px), branches par arbre (Haute), amplitude du vent (m)
    trees: { range: 185, rebuild: 12, cards: [14, 24], cardSize: [2.1, 3.1], crownRadius: 2.3, crownHeight: 1.0, atlas: 512, branches: 5, sway: 0.035 },
    // sol (ground.js) : pixel du champ de distance aux façades (m), largeur du trottoir / de la bordure / du caniveau (m), hauteur d'une rangée de dalles (m),
    // flaques (seuil du bruit de ... à ..., gain des reflets, assombrissement), plaques d'égout (maille en m, probabilité par maille)
    ground: { cell: 1, apron: 0.95, kerb: 0.16, gutter: 0.4, slab: 0.45, puddle: { from: 0.66, to: 0.72, reflect: 2.6, darken: 0.38 }, manholeGrid: 34, manholeChance: 0.9 },
    // vitraux (cathedral.js, cath/) : intensité des taches de lumière colorée au sol (couleur de matériau, additive : la cathédrale garde sa pénombre)
    glass: { poolColor: 0x3c3c3c },
    // distance de coupure des détails (detailCull.js, tous les 0,25 s) : tuiles de bâtiments, machines, armes murales, bornes au-delà de fog / densité du brouillard m
    // (le brouillard FogExp2 ne laisse plus voir que exp(-fog²) d'un objet : 2 -> 1,8 %), bornée entre min et max (m)
    // taille (m) des tuiles de bâtiments fusionnées (architecture.js) : chaque tuile coûte ~20 appels de dessin (un par matériau) ; plus grande = moins d'appels, plus de triangles hors champ
    cityTile: 240,
    // edge (m) of the square chunks the tessellated ground is split into (groundChunks.js): only the chunks in the frustum are drawn (a whole-island ground was ~450 k triangles per frame)
    groundChunk: 120,
    // lamp : portée (m) de la petite applique des armes murales
    detailCull: { fog: 2, min: 50, max: 170, lamp: 45 },
    // props instanciés qui projettent une ombre (seule leur première pièce : carrosserie, toit…) ; les autres sont trop petits pour valoir un appel de dessin dans la passe d'ombres
    propShadows: ['car', 'chalet', 'kiosk', 'column', 'statue', 'fountain'],
    // ombres de contact : tache sous chaque objet / arbre (fixe) et sous les zombies, coéquipiers, véhicules (mobiles, à moins de maxDist m)
    contact: { enabled: true, opacity: 0.85, dynamicMax: 160, maxDist: 45, zombie: 0.58, vehicle: 0.55, tree: 0.58 },
    // ciel : lune (élévation et azimut en rad, rayon angulaire), nuages
    sky: { moonElevation: 0.72, moonAzimuth: 0.53, moonSize: 0.034, cloudCover: 1, cloudNight: '#26344e' },
    // Haute : rendu dans une cible multi-échantillonnée (samples) + passe finale (SSAO, halo, étalonnage LUT, netteté) ; désactivable ici
    // (au-delà de maxPixels : rendu direct sans étalonnage, la cible multi-échantillonnée coûterait trop de mémoire ; au-delà de msaa2Pixels : 2 échantillons)
    post: { enabled: true, samples: 2, msaa2Pixels: 2400000, maxPixels: 4300000, sharpen: 0.14, haze: 0.18 },
    // occlusion ambiante en espace écran (SSAO demi-résolution, Haute uniquement, depuis le DepthTexture natif : 0 appel géométrique de plus)
    ao: { enabled: true, strength: 0.82, radius: 1.85, bias: 0.022 },
    // halo lumineux (Haute seulement, graphics.js) : seuil et adoucissement sur l'image tone-mappée (0..1), intensité, rayon du flou (texels à demi-résolution),
    // atténuation à l'Aube (le ciel clair ne doit pas voiler l'écran). Désactivable dans Options (« Halo lumineux ») ; cibles RGBA8 à demi-résolution.
    halo: { enabled: true, threshold: 0.64, knee: 0.16, intensity: 0.85, radius: 1.8, dawnFade: 0.82 },
    // étalonnage (table de couleurs 32^3, Haute + « Effets cinéma ») : contraste en S (0..1), saturation, teintes des ombres / hautes lumières
    grade: { contrast: 0.36, saturation: 0.96, shadows: [-0.008, 0.006, 0.024], highlights: [0.024, 0.012, -0.014] },
  },

  // Système de compte, expérience et grades de carrière (src/account.js, server/accounts.mjs)
  account: {
    maxLevel: 50,
    xpBase: 550,
    xpPow: 1.22,
    maxHistory: 8,
    xp: {
      kill: 12,
      headshotBonus: 6,
      bossKill: 150,
      roundBase: 50,
      roundStep: 15,
      revive: 65,
      victory: 450,
    },
    ranks: [
      { level: 1, name: 'Recrue', icon: '🪖', color: '#94a3b8' },
      { level: 3, name: 'Soldat', icon: '🎖', color: '#cbd5e1' },
      { level: 6, name: 'Caporal', icon: '⚔', color: '#60a5fa' },
      { level: 10, name: 'Sergent', icon: '🛡', color: '#38bdf8' },
      { level: 14, name: 'Adjudant', icon: '⭐', color: '#34d399' },
      { level: 19, name: 'Lieutenant', icon: '🌟', color: '#4ade80' },
      { level: 25, name: 'Capitaine', icon: '🔥', color: '#fbbf24' },
      { level: 32, name: 'Commandant', icon: '⚡', color: '#f59e0b' },
      { level: 39, name: 'Colonel', icon: '🦅', color: '#f97316' },
      { level: 45, name: 'Général', icon: '👑', color: '#f87171' },
      { level: 50, name: 'Légende de Strasbourg', icon: '⛪', color: '#ffd24a' },
    ],
  },

  // Statistiques et déblocage progressif par XP des 8 personnages jouables (ordre croissant de puissance)
  characters: {
    marc: {
      tier: 1, unlockLevel: 1, power: 100,
      trait: 'Équilibré · Survivant de départ',
      maxHealth: 100, dmgMult: 1.00, headMult: 1.00, fireRateMult: 1.00, speedMult: 1.00,
      reloadMult: 1.00, spreadMult: 1.00, regenRateMult: 1.00, regenDelayDelta: 0,
      reserveMult: 1.00, meleeMult: 1.00, pointsMult: 1.00, startPoints: 500, extraGrenades: 0,
    },
    lea: {
      tier: 2, unlockLevel: 2, power: 115,
      trait: 'Secouriste · Régénération accélérée',
      maxHealth: 110, dmgMult: 1.05, headMult: 1.02, fireRateMult: 1.00, speedMult: 1.04,
      reloadMult: 0.95, spreadMult: 0.98, regenRateMult: 1.40, regenDelayDelta: -1.0,
      reserveMult: 1.00, meleeMult: 1.00, pointsMult: 1.00, startPoints: 550, extraGrenades: 0,
    },
    karim: {
      tier: 3, unlockLevel: 4, power: 130,
      trait: 'Combattant robuste · PV, mêlée & +1 grenade',
      maxHealth: 130, dmgMult: 1.10, headMult: 1.05, fireRateMult: 1.02, speedMult: 1.05,
      reloadMult: 0.92, spreadMult: 0.96, regenRateMult: 1.25, regenDelayDelta: -0.5,
      reserveMult: 1.05, meleeMult: 1.30, pointsMult: 1.00, startPoints: 600, extraGrenades: 1,
    },
    chloe: {
      tier: 4, unlockLevel: 6, power: 150,
      trait: 'Éclaireuse · Vitesse élevée & précision tête',
      maxHealth: 135, dmgMult: 1.16, headMult: 1.18, fireRateMult: 1.05, speedMult: 1.14,
      reloadMult: 0.86, spreadMult: 0.88, regenRateMult: 1.30, regenDelayDelta: -0.8,
      reserveMult: 1.10, meleeMult: 1.15, pointsMult: 1.05, startPoints: 700, extraGrenades: 1,
    },
    lucian: {
      tier: 5, unlockLevel: 9, power: 175,
      trait: 'Purificateur · Cadence soutenue & critiques',
      maxHealth: 150, dmgMult: 1.25, headMult: 1.24, fireRateMult: 1.10, speedMult: 1.15,
      reloadMult: 0.82, spreadMult: 0.86, regenRateMult: 1.35, regenDelayDelta: -1.0,
      reserveMult: 1.15, meleeMult: 1.25, pointsMult: 1.10, startPoints: 850, extraGrenades: 1,
    },
    picsou: {
      tier: 6, unlockLevel: 13, power: 205,
      trait: 'Milliardaire · Points +25%, capital & munitions',
      maxHealth: 165, dmgMult: 1.32, headMult: 1.25, fireRateMult: 1.12, speedMult: 1.16,
      reloadMult: 0.78, spreadMult: 0.84, regenRateMult: 1.40, regenDelayDelta: -1.2,
      reserveMult: 1.25, meleeMult: 1.25, pointsMult: 1.25, startPoints: 1200, extraGrenades: 1,
    },
    klukai: {
      tier: 7, unlockLevel: 18, power: 240,
      trait: 'Opératrice tactique · Rechargement éclair & précision',
      maxHealth: 180, dmgMult: 1.42, headMult: 1.32, fireRateMult: 1.16, speedMult: 1.18,
      reloadMult: 0.72, spreadMult: 0.78, regenRateMult: 1.50, regenDelayDelta: -1.5,
      reserveMult: 1.30, meleeMult: 1.35, pointsMult: 1.25, startPoints: 1250, extraGrenades: 1,
    },
    harry: {
      tier: 8, unlockLevel: 25, power: 290,
      trait: 'Archimage ultime · Puissance, vitesse & régén suprêmes',
      maxHealth: 200, dmgMult: 1.55, headMult: 1.40, fireRateMult: 1.20, speedMult: 1.22,
      reloadMult: 0.66, spreadMult: 0.75, regenRateMult: 1.70, regenDelayDelta: -2.0,
      reserveMult: 1.40, meleeMult: 1.50, pointsMult: 1.30, startPoints: 1500, extraGrenades: 2,
    },
  },
};

// Touches par défaut (modifiables dans Options > Touches, voir keybinds.js). Une liaison s'écrit 'code:KeyW' (touche PHYSIQUE : ZQSD en
// AZERTY = WASD en QWERTY) ou 'key:r' (LETTRE TAPÉE, quel que soit le clavier). kind : comment une nouvelle liaison est lue, 'code' pour
// les déplacements, le sprint, le saut et les armes 1-3 (position de la touche), 'key' pour les actions (lettre tapée si c'est une lettre,
// sinon touche physique). ctx : 'all', 'foot' (à pied) ou 'moto' (en moto) : deux actions de contextes différents peuvent partager une touche.
// alt : touche physique de secours (flèches), active tant qu'aucune action ne l'utilise.
CONFIG.keybinds = [
  { id: 'forward', group: 'Déplacement', label: 'Avancer', def: 'code:KeyW', kind: 'code', ctx: 'all', alt: 'ArrowUp' },
  { id: 'left', group: 'Déplacement', label: 'Aller à gauche', def: 'code:KeyA', kind: 'code', ctx: 'all', alt: 'ArrowLeft' },
  { id: 'back', group: 'Déplacement', label: 'Reculer', def: 'code:KeyS', kind: 'code', ctx: 'all', alt: 'ArrowDown' },
  { id: 'right', group: 'Déplacement', label: 'Aller à droite', def: 'code:KeyD', kind: 'code', ctx: 'all', alt: 'ArrowRight' },
  { id: 'sprint', group: 'Déplacement', label: 'Sprint', def: 'code:ShiftLeft', kind: 'code', ctx: 'all' },
  { id: 'jump', group: 'Déplacement', label: 'Sauter · enjamber · frein à main (moto) · frein (vélo) · frein d\'urgence (tram)', def: 'code:Space', kind: 'code', ctx: 'all' },
  { id: 'crouch', group: 'Déplacement', label: 'S\'accroupir (maintenir ou basculer)', def: 'code:ControlLeft', kind: 'code', ctx: 'foot', alt: 'KeyC' },
  { id: 'reload', group: 'Combat', label: 'Recharger', def: 'key:r', kind: 'key', ctx: 'all' },
  { id: 'weapon1', group: 'Combat', label: 'Arme 1', def: 'code:Digit1', kind: 'code', ctx: 'all' },
  { id: 'weapon2', group: 'Combat', label: 'Arme 2', def: 'code:Digit2', kind: 'code', ctx: 'all' },
  { id: 'weapon3', group: 'Combat', label: 'Arme 3', def: 'code:Digit3', kind: 'code', ctx: 'all' },
  { id: 'grenade', group: 'Combat', label: 'Grenade', def: 'key:g', kind: 'key', ctx: 'all' },
  { id: 'knife', group: 'Combat', label: 'Coup de couteau (à pied)', def: 'key:v', kind: 'key', ctx: 'foot' },
  { id: 'gunsmith', group: 'Combat', label: 'Atelier d\'armes : accessoires de l\'arme en main', def: 'key:t', kind: 'key', ctx: 'foot' },
  { id: 'torch', group: 'Équipement', label: 'Lampe torche', def: 'key:f', kind: 'key', ctx: 'all' },
  { id: 'nvg', group: 'Équipement', label: 'Lunettes de vision nocturne (activer / désactiver)', def: 'key:l', kind: 'key', ctx: 'all' },
  { id: 'interact', group: 'Équipement', label: 'Interagir (acheter, porte, machine, réanimer, moto, vélo)', def: 'key:e', kind: 'key', ctx: 'all' },
  { id: 'map', group: 'Équipement', label: 'Carte', def: 'key:m', kind: 'key', ctx: 'all' },
  { id: 'thirdPerson', group: 'Équipement', label: 'Vue 1re / 3e personne (à pied)', def: 'key:p', kind: 'key', ctx: 'foot' },
  { id: 'vehicleView', group: 'Conduite & Véhicules', label: 'Changer de vue (en voiture, moto, vélo ou tram)', def: 'key:v', kind: 'key', ctx: 'moto' },
  { id: 'gearMode', group: 'Conduite & Véhicules', label: 'Boîte de vitesses : basculer Automatique / Manuel', def: 'key:t', kind: 'key', ctx: 'moto' },
  { id: 'gearUp', group: 'Conduite & Véhicules', label: 'Passer le rapport supérieur (Rapport +)', def: 'key:x', kind: 'key', ctx: 'moto' },
  { id: 'gearDown', group: 'Conduite & Véhicules', label: 'Rétrograder (Rapport -)', def: 'key:c', kind: 'key', ctx: 'moto' },
  { id: 'tramGong', group: 'Conduite & Véhicules', label: 'Klaxon (voiture) · Gong du tram', def: 'key:h', kind: 'key', ctx: 'moto' },
  { id: 'tramDoors', group: 'Conduite & Véhicules', label: 'Portes du tram (ouvrir / fermer)', def: 'key:o', kind: 'key', ctx: 'moto' },
  { id: 'tramSwitch', group: 'Conduite & Véhicules', label: 'Aiguillage du tram : tout droit / dévié (conducteur)', def: 'key:b', kind: 'key', ctx: 'moto' },
  { id: 'deploy', group: 'Équipement', label: 'Barricade de fortune : acheter (près d\'une borne de munitions) · poser', def: 'key:b', kind: 'key', ctx: 'foot' },
  { id: 'chat', group: 'Équipement', label: 'Chat écrit (multijoueur) : ouvrir la saisie', def: 'code:Enter', kind: 'key', ctx: 'all' },
];
// Chat écrit (v0.42.0, src/chat.js ; le relais server/rooms.mjs applique les mêmes limites, il ne fait pas confiance au client) :
// maxLen : caractères par message (tronqué) ; rateCount messages par rateWindow secondes et par joueur (l'excédent est ignoré) ;
// history : messages gardés (défilables à la molette pendant la saisie) ; visibleLines : lignes visibles ; fadeAfter : secondes avant que
// les lignes s'estompent hors saisie, fadeTime : durée de l'estompage ; maxNet : taille maximale d'un message réseau (octets) sur le relais
CONFIG.chat = { maxLen: 200, rateCount: 5, rateWindow: 4, history: 50, visibleLines: 8, fadeAfter: 8, fadeTime: 1.2, maxNet: 1 << 20 };
// Touches fixes, affichées dans le menu mais non modifiables : [touche, action]
CONFIG.fixedKeys = [
  ['Souris', 'Viser'],
  ['Clic gauche', 'Tirer'],
  ['Clic droit', 'Viser à la mire'],
  ['Molette', 'Changer d\'arme'],
  ['Clic molette', 'Lance-grenades (fusil d\'assaut PaP III)'],
  ['Tab', 'Statistiques de partie & salon multijoueur (maintenir)'],
  ['Échap', 'Pause · fermer la carte ou un menu'],
  ['N', 'Changer de piste audio (Jeaux Davide / Midnight Lurch)'],
  ['F9', 'Menu Mods & Triche (Admin, téléportation, armes, atouts, etc.)'],
];
// Touches réservées : refusées à la capture (le navigateur ou le jeu s'en sert)
CONFIG.reservedKeys = {
  Tab: 'Tab affiche le tableau des statistiques',
  Escape: 'Échap annule la capture', F9: 'F9 ouvre le menu mods & triche', F5: 'F5 recharge la page', F11: 'F11 gère le plein écran', F12: 'F12 ouvre les outils du navigateur',
  MetaLeft: 'cette touche appartient au système', MetaRight: 'cette touche appartient au système', ContextMenu: 'cette touche appartient au système',
};

// Résolution des calibres : chaque arme reçoit le nom du calibre, ses dégâts (base × mod), son multiplicateur de tête, sa
// pénétration et sa chute des dégâts, sauf si elle les définit elle-même. Fait une seule fois, au chargement du module.
for (const w of Object.values(CONFIG.weapons)) {
  const c = CONFIG.calibers[w.cal];
  if (!c) throw new Error(`Arme ${w.id} : calibre inconnu « ${w.cal} »`);
  w.caliber = c.name;
  if (c.base != null) w.damage ??= Math.round(c.base * (w.mod ?? 1));
  if (c.head != null) w.headMult ??= c.head;
  if (c.pierce > 1) w.pierce ??= c.pierce; // jamais 1 : le Pack-a-Punch ajoute 2 si `pierce` existe, sinon donne 2
  if (c.falloffStart != null) {
    w.falloffStart ??= c.falloffStart;
    w.falloffEnd ??= c.falloffEnd;
    w.minMult ??= c.minMult;
  }
}

// Chargeur fixé à partir du niveau II par l'accessoire (tambour de 75 coups de l'AK-47…), au lieu du calcul général
const PAP_MAG = { ak47: 75, saiga: 20, crossbow: 3, m79: 3 };

// Statistiques d'une arme au niveau lv (1 à 3) du Pack-a-Punch, à partir de ses stats de base ; {} au niveau 0. Les atouts (Double Tap,
// Speed Cola) s'appliquent ensuite (Player.statsOf). Fonction pure : le jeu et tools/make-docs.mjs s'en servent.
export function papStats(base, lv) {
  const L = PAP_LEVELS[lv];
  if (!L) return {};
  const s = { pap: lv };
  s.name = (CONFIG.papNames[base.id] || `${base.name} +`) + (lv > 1 ? ' ' + L.roman : '');
  s.damage = base.damage * (base.id === 'raygun' ? L.ray : L.dmg);
  s.headMult = base.headMult * L.head;
  s.pierce = (base.pierce || 0) + L.pierce;
  s.magSize = lv > 1 && PAP_MAG[base.id] ? PAP_MAG[base.id] : Math.round(base.magSize * L.mag * L.magX);
  s.maxReserve = Math.round(base.maxReserve * L.reserve);
  s.reloadTime = base.reloadTime * L.reload;
  s.spread = base.spread * L.spread;
  s.tracer = L.tracer;
  if (base.splash) s.splash = { radius: base.splash.radius * 1.3, damage: base.splash.damage * 2 };            // pistolet à rayons
  if (base.papSplash) s.splash = { ...base.papSplash };                                                        // arbalète : carreau explosif
  if (base.blast) s.blast = { ...base.blast, radius: base.blast.radius * 1.3, damage: base.blast.damage * 2 }; // M79 : explosion x2, rayon x1,3
  // ---- particularités par catégorie et par niveau (accessoires, voir viewmodels.js)
  const cat = base.cat, id = base.id;
  if (cat === 'mg') { s.zoom = 45; if (lv === 3) s.fireRate = base.fireRate * 1.15; }  // ACOG (champ de vision de la visée) ; canon lourd au niveau III
  if (cat === 'shotgun') { s.spread *= 0.8; if (lv === 3) { s.pellets = 12; s.tracer = 0xff9a30; } } // choke ; souffle du dragon : 12 plombs orange
  if (cat === 'sniper' && lv === 3) s.boom = { radius: 2, frac: 0.4, color: 0xff8a2a };           // balles explosives : explosion de 2 m à 40 % des dégâts du tir
  if (lv === 3 && ['pistol', 'ar', 'smg', 'mg'].includes(cat)) s.ether = { chance: 0.2, radius: 2, frac: 0.5, color: 0x66ffe0 }; // Éther : 20 % des touches, explosion de 2 m à 50 %
  if (lv === 3 && cat === 'ar') s.gl = { shells: 3, cooldown: 1 };                                   // lance-grenades sous canon (clic molette)
  if (id === 'raygun') { s.pierce = [0, 2, 3, 6][lv]; s.splash = { radius: base.splash.radius * 1.3, damage: base.splash.damage * [0, 2, 2.8, 4][lv] }; }
  if (id === 'crossbow' && lv === 3) s.splash = { ...base.papSplash, radius: base.papSplash.radius + 1, damage: base.papSplash.damage * 1.5 }; // fragmentation
  if (id === 'm79') s.blast = { ...base.blast, radius: base.blast.radius * [0, 1.3, 1.45, 1.6][lv], damage: base.blast.damage * [0, 2, 3, 4.5][lv] };
  return s;
}

// Coefficient du prix des munitions au mur d'une arme de niveau lv (1 sans Pack-a-Punch)
export const papAmmoMult = (lv) => PAP_LEVELS[lv | 0]?.ammo ?? 1;

// Pulsation du reflet du niveau III (coefficient sur l'intensité émissive, autour de 1 ; 1 pour les autres niveaux). t en secondes.
export function papPulse(lv, t) {
  const L = PAP_LEVELS[lv];
  return L && L.pulseHz ? 0.55 + 0.9 * (0.5 + 0.5 * Math.sin(2 * Math.PI * L.pulseHz * t)) : 1;
}

// Multiplicateur des dégâts selon la distance du tir (m) : 1 jusqu'à falloffStart, puis décroissance linéaire jusqu'à
// minMult à falloffEnd, puis minMult au-delà. Sans falloffStart (énergie), pas de chute.
export function falloffMult(cfg, dist) {
  if (cfg.falloffStart == null || dist <= cfg.falloffStart) return 1;
  if (dist >= cfg.falloffEnd) return cfg.minMult;
  return 1 - (1 - cfg.minMult) * (dist - cfg.falloffStart) / (cfg.falloffEnd - cfg.falloffStart);
}

// Vérifie si un accessoire d'arme est débloqué pour le niveau XP donné
export function isAttachmentUnlocked(accId, level = 1, unlockAll = false) {
  if (unlockAll) return true;
  const req = CONFIG.attachments?.defs?.[accId]?.unlockLevel ?? 1;
  return (level | 0) >= req;
}

// Garantit au plus 1 accessoire par emplacement (impossible d'avoir silencieux + compensateur, 2 viseurs, 2 chargeurs, etc.)
// En cas de doublon dans le même emplacement, le dernier accessoire de la liste l'emporte.
export function sanitizeAttachmentsBySlot(atts) {
  if (!Array.isArray(atts) || !atts.length) return [];
  const defs = CONFIG.attachments?.defs || {};
  const bySlot = new Map();
  for (const id of atts) {
    const d = defs[id];
    if (!d || !d.slot) continue;
    bySlot.set(d.slot, id);
  }
  return [...bySlot.values()];
}

// Contrôle de cohérence, en mode ?debug uniquement
if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug')) {
  for (const w of Object.values(CONFIG.weapons)) {
    if (w.falloffStart != null && w.falloffStart > w.range) console.warn(`[config] ${w.id} : falloffStart (${w.falloffStart}) > range (${w.range})`);
    if (w.minMult != null && !(w.minMult >= 0 && w.minMult <= 1)) console.warn(`[config] ${w.id} : minMult (${w.minMult}) hors de [0, 1]`);
  }
}
