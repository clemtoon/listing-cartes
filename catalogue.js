// node catalogue.js : télécharge toutes les cartes sur TCGdex (2 min). Écrit cartes.js (françaises et japonaises), cartes-en.js (anglaises)
// et cartes-ja-en.js (les mêmes japonaises, avec leur nom anglais, pour l'app américaine)
// node catalogue.js si-besoin : s'arrête en 1 s, sans rien écrire, si TCGdex n'a ni nouvelle carte ni carte en moins
// Lancé chaque nuit par .github/workflows/catalogue.yml, qui enchaîne empreintes, contrôles et publication.
const fs = require('fs'), assert = require('assert');
const { image } = new Function(fs.readFileSync('core.js', 'utf8') + 'return { image };')();
const { PROMOS, groupe, extension, cleNom, chercheur } = require('./tcgplayer.js');

const API = 'https://api.tcgdex.net/v2/';
const get = async (u, essais = 5) => {
  try {
    const r = await fetch(API + u, { signal: AbortSignal.timeout(30000) });
    assert(r.ok, u + ' ' + r.status);
    return await r.json();
  } catch (e) {
    if (essais === 1) throw e;
    await new Promise(ok => setTimeout(ok, 1000));
    return get(u, essais - 1);
  }
};
// 60 requêtes de front
async function chacun(liste, f) {
  const sortie = []; let k = 0;
  await Promise.all(Array.from({ length: 60 }, async () => { while (k < liste.length) { const i = k++; sortie[i] = await f(liste[i]); } }));
  return sortie;
}

const CORRECTIONS = { 'Élector': 'Électhor' };
// Rangées par erreur dans le japonais : extensions chinoises (CS…), et doublons vides de SM1p, SM2p, SM4p, SM5p
const exclue = s => s.serie.id === 'tcgp' /* Pokémon Pocket, numérique */ || /^CS|^SM\d\+$/i.test(s.id);

// Rareté japonaise (en anglais dans TCGdex) → français ; « None » et « Sans Rareté » ne sont pas gardées
const RARETES = { Common: 'Commune', Uncommon: 'Peu Commune', Rare: 'Rare', 'Holo Rare': 'Rare Holo', 'Rare Holo': 'Rare Holo', 'Double rare': 'Double rare', 'Triple Rare': 'Triple rare',
  'Ultra Rare': 'Ultra Rare', 'Hyper rare': 'Hyper rare', 'Mega Hyper Rare': 'Méga Hyper Rare', 'Secret Rare': 'Secrète rare', 'Illustration rare': 'Illustration rare',
  'Special illustration rare': 'Illustration spéciale rare', 'Shiny rare': 'Shiny rare', 'Shiny Ultra Rare': 'Shiny ultra rare', 'Rare Shining': 'Rare Brillant', 'Radiant Rare': 'Radieux Rare',
  'Character Rare': 'Character Rare', 'Character Super Rare': 'Character Super Rare', 'ACE SPEC Rare': 'HIGH-TECH rare', 'Black White Rare': 'Rare Noir Blanc', 'Classic Collection': 'Collection Classique',
  'Futuristic Rare': 'Futuristic Rare', 'RGB Rare': 'RGB Rare', Promo: 'Promo',
  // Chez TCGplayer
  'Double Rare': 'Double rare', 'Hyper Rare': 'Hyper rare', 'Super Rare': 'Super Rare', 'Super Rare Holo': 'Super Rare', 'Shiny Rare': 'Shiny rare', 'Shiny Secret Rare': 'Shiny ultra rare',
  'Rare Holo LEGEND': 'LÉGENDE', 'Amazing Rare': 'Magnifique', Kagayaku: 'Radieux Rare', 'Prism Rare': 'Rare Prisme' };

// « Holo Rare » se dit « Rare Holo » aux États-Unis, et chaque mot prend une majuscule
const rareteEn = r => !r || r === 'None' ? '' : r.replace(/^Holo Rare/, 'Rare Holo').replace(/\b[a-z]/g, x => x.toUpperCase());

// Noms d'usage (anglais) des extensions japonaises
const SETS_JA = {
  PMCG1: 'Expansion Pack', PMCG2: 'Pokémon Jungle', PMCG3: 'Mystery of the Fossils', PMCG4: 'Rocket Gang', PMCG5: 'Leaders’ Stadium', PMCG6: 'Challenge from the Darkness',
  neo1: 'Gold, Silver, to a New World', neo2: 'Crossing the Ruins', neo3: 'Awakening Legends', neo4: 'Darkness, and to Light', VS1: 'Pokémon VS', web1: 'Pokémon Web',
  E1: 'Base Expansion Pack', E2: 'The Town on No Map', E3: 'Wind from the Sea', E4: 'Split Earth', E5: 'Mysterious Mountains',
  ADV1: 'ADV Expansion Pack', ADV2: 'Miracle of the Desert', ADV3: 'Rulers of the Heavens', ADV4: 'Magma VS Aqua Two Ambitions', ADV5: 'Undone Seal',
  PCG1: 'Flight of Legends', PCG2: 'Clash of the Blue Sky', PCG3: 'Rocket Gang Strikes Back', PCG4: 'Golden Sky, Silvery Ocean', PCG5: 'Mirage Forest', PCG6: 'Holon Research Tower',
  PCG7: 'Holon Phantom', PCG8: 'Miracle Crystal', PCG9: 'Offense and Defense of the Furthest Ends', PCG10: 'World Champions Pack',
  L1a: 'HeartGold Collection', L1b: 'SoulSilver Collection', L2: 'Reviving Legends', LL: 'Lost Link', L3: 'Clash at the Summit',
  BW1a: 'Black Collection', BW1b: 'White Collection', BW2: 'Red Collection', BW3a: 'Psycho Drive', BW3b: 'Hail Blizzard', BW4: 'Dark Rush', DS: 'Dragon Selection', BW5a: 'Dragon Blast',
  BW5b: 'Dragon Blade', BW6a: 'Freeze Bolt', BW6b: 'Cold Flare', BW7: 'Plasma Gale', BW8a: 'Spiral Force', BW8b: 'Thunder Knuckle', SC: 'Shiny Collection', BW9: 'Megalo Cannon', EBB: 'EX Battle Boost',
  XY1a: 'Collection X', XY1b: 'Collection Y', XY2: 'Wild Blaze', XY3: 'Rising Fist', XY4: 'Phantom Gate', XY5a: 'Gaia Volcano', XY5b: 'Tidal Storm', XY6: 'Emerald Break', XY7: 'Bandit Ring',
  XY8a: 'Blue Shock', XY8b: 'Red Flash', XY9: 'Rage of the Broken Heavens', XY10: 'Awakening Psychic King', XY11a: 'Fever-Burst Fighter', XY11b: 'Cruel Traitor',
  CP1: 'Double Crisis', CP2: 'Legendary Shine Collection', CP3: 'PokéKyun Collection', CP4: 'Premium Champion Pack', CP5: 'Mythical & Legendary Dream Shine Collection', CP6: '20th Anniversary',
  SM0: 'Pikachu and New Friends', SM1S: 'Collection Sun', SM1M: 'Collection Moon', SM1p: 'Sun & Moon', SM2K: 'Islands Await You', SM2L: 'Alolan Moonlight', SM2p: 'Facing a New Trial',
  SM3H: 'To Have Seen the Battle Rainbow', SM3N: 'Darkness that Consumes Light', SM3p: 'Shining Legends', SM4A: 'Ultradimensional Beasts', SM4S: 'Awakened Heroes', SM4p: 'GX Battle Boost',
  SM5M: 'Ultra Moon', SM5S: 'Ultra Sun', SM5p: 'Ultra Force', SM6: 'Forbidden Light', SM6a: 'Dragon Storm', SM6b: 'Champion Road', SM7: 'Sky-Splitting Charisma', SM7a: 'Thunderclap Spark', SM7b: 'Fairy Rise',
  SM8: 'Super-Burst Impact', SM8a: 'Dark Order', SM8b: 'GX Ultra Shiny', SM9: 'Tag Bolt', SM9a: 'Night Unison', SM9b: 'Full Metal Wall', SM10: 'Double Blaze', SM10a: 'GG End', SM10b: 'Sky Legend',
  SM11: 'Miracle Twin', SM11a: 'Remix Bout', SM11b: 'Dream League', SM12: 'Alter Genesis', SM12a: 'Tag All Stars', SMP2: 'Detective Pikachu',
  S1H: 'Shield', S1W: 'Sword', S1a: 'VMAX Rising', S2: 'Rebellion Crash', S2a: 'Explosive Walker', S3: 'Infinity Zone', S3a: 'Legendary Heartbeat', S4: 'Amazing Volt Tackle', S4a: 'Shiny Star V',
  S5I: 'Single Strike Master', S5R: 'Rapid Strike Master', S5a: 'Matchless Fighters', S6H: 'Silver Lance', S6K: 'Jet-Black Spirit', S6a: 'Eevee Heroes', S7D: 'Skyscraping Perfection', S7R: 'Blue Sky Stream',
  S8: 'Fusion Arts', S8a: '25th Anniversary Collection', S8b: 'VMAX Climax', S9: 'Star Birth', S9a: 'Battle Region', S10D: 'Time Gazer', S10P: 'Space Juggler', S10a: 'Dark Phantasma', S10b: 'Pokémon GO',
  S11: 'Lost Abyss', S11a: 'Incandescent Arcana', S12: 'Paradigm Trigger', S12a: 'VSTAR Universe',
  SV1S: 'Scarlet ex', SV1V: 'Violet ex', SV1a: 'Triplet Beat', SV2D: 'Clay Burst', SV2P: 'Snow Hazard', SV2a: 'Pokémon Card 151', SV3: 'Ruler of the Black Flame', SV3a: 'Raging Surf', SV4K: 'Ancient Roar',
  SV4M: 'Future Flash', SV4a: 'Shiny Treasure ex', SV5K: 'Wild Force', SV5M: 'Cyber Judge', SV5a: 'Crimson Haze', SV6: 'Mask of Change', SV6a: 'Night Wanderer', SV7: 'Stellar Miracle', SV7a: 'Paradise Dragona',
  SV8: 'Super Electric Breaker', SV8a: 'Terastal Festival ex', SV9: 'Battle Partners', SV9a: 'Heat Wave Arena', SV10: 'Glory of Team Rocket', SV11B: 'Black Bolt', SV11W: 'White Flare',
  SVK: 'Stellar Miracle Deck Build Box', SVLN: 'Starter Set Stellar Sylveon ex', SVLS: 'Starter Set Stellar Ceruledge ex', WCS23: 'World Championships 2023 Yokohama', 'SV-P': 'Promo Scarlet & Violet',
  M1L: 'Mega Brave', M1S: 'Mega Symphonia', M2: 'Inferno X', M2a: 'Mega Dream ex', M3: 'Nihil Zero', M4: 'Ninja Spinner', M5: 'Abyss Eye', M6: 'Storm Emeralda', M6a: '30th Celebration',
  MF: '30th Celebration Premium Deck Set', MBG: 'Starter Set Mega Gengar ex', MC: 'Start Deck 100 Battle Collection', 'M-P': 'Promo Mega',
  'ADV-P': 'Promo ADV', 'PCG-P': 'Promo PCG', 'DP-P': 'Promo Diamond & Pearl', 'DPt-P': 'Promo Platinum', 'L-P': 'Promo LEGEND', 'BW-P': 'Promo Black & White', 'XY-P': 'Promo XY', 'SM-P': 'Promo Sun & Moon',
  'S-P': 'Promo Sword & Shield', 's8a-P': 'Promo Card Pack 25th Anniversary',
};
const CODE_IMPRIME = /^(BW|XY|CP|SM|S\d|SV|M)/; // le code figure sur la carte : on le met dans le nom de l'extension

// Nom français ou anglais d'une carte japonaise : Pokémon (par n° de Pokédex) + mentions reconnues dans le nom japonais
const SUFFIXE = /[\s-]*(ex|GX|VMAX|VSTAR|V-UNION|V|BREAK|LV\.X)$/i;
const MENTIONS = [[/^アローラ/, ' d’Alola', 'Alolan '], [/^ガラル/, ' de Galar', 'Galarian '], [/^ヒスイ/, ' de Hisui', 'Hisuian '], [/^パルデア/, ' de Paldea', 'Paldean '], [/^わるい/, ' Obscur', 'Dark '], [/^ひかる/, ' Brillant', 'Shining '], [/^かがやく/, ' Radieux', 'Radiant '],
  [/^ロケット団の/, ' de la Team Rocket', 'Team Rocket’s '], [/^Nの/, ' de N', 'N’s '], [/^シロナの/, ' de Cynthia', 'Cynthia’s '], [/^ホップの/, ' de Nabil', 'Hop’s '], [/^リーリエの/, ' de Lilie', 'Lillie’s '], [/^ヒビキの/, ' de Luth', 'Ethan’s '], [/^ナンジャモの/, ' de Mashynn', 'Iono’s '], [/^マリィの/, ' de Rosemary', 'Marnie’s '],
  [/^カスミの/, ' d’Ondine', 'Misty’s '], [/^タケシの/, ' de Pierre', 'Brock’s '], [/^エリカの/, ' d’Erika', 'Erika’s '], [/^ナツメの/, ' de Morgane', 'Sabrina’s '], [/^マチスの/, ' du Major Bob', 'Lt. Surge’s '], [/^キョウの/, ' de Koga', 'Koga’s '], [/^カツラの/, ' d’Auguste', 'Blaine’s '], [/^サカキの/, ' de Giovanni', 'Giovanni’s '],
  [/デルタ種/, ' δ Espèces Delta', '', ' δ']];
function nomTraduit(ja, dex, noms, anglais) {
  const base = dex.map(d => noms.get(d));
  if (!base.length || base.some(b => !b)) return null;
  const mega = /^(メガ(?!ニウム|ヤンマ)|M(?=[^\x00-\x7f]))/.test(ja);
  const nu = ja.replace(/（.*?）/, ''), suffixe = nu.match(SUFFIXE)?.[1] || '';
  const xy = mega && nu.replace(SUFFIXE, '').match(/[XY]$/)?.[0];
  const mentions = dex.length > 1 ? [] : MENTIONS.filter(([r]) => r.test(ja));
  const nom = base.join(' & ') + (xy ? ' ' + xy : ''), fin = suffixe && ' ' + suffixe.replace(/^Ex$/, 'ex');
  if (anglais) return mentions.map(m => m[2]).join('') + (mega ? /EX$/.test(suffixe) ? 'M ' : 'Mega ' : '') + nom + fin + mentions.map(m => m[3] || '').join('');
  return (mega ? 'Méga-' : '') + nom + fin + mentions.map(m => m[1]).join('');
}

// Images de secours quand TCGdex n'en a pas dans la langue de la carte. Code Scrydex d'une extension : le nôtre, sauf ces cas
const SCRYDEX = { L1a: 'l1hg', L1b: 'l1ss', PMCG1: 'base1', PMCG2: 'base2', PMCG3: 'base3', PMCG4: 'base4', PMCG5: 'gym1', PMCG6: 'gym2', 'SV-P': 'svp', 'M-P': 'mp' };
const scrydex = (l, c) => l === 'en' ? c.replace('.', /^(sm|swsh4)/.test(c) ? '' : 'pt') : l === 'fr' ? c.replace('.', '') : (SCRYDEX[c] || c.replace(/^E(?=\d)/, 'ecard').replace(/^S(?=\d)/, 'swsh')).toLowerCase() + '_ja';
const INVERSEES = ['PMCG3-027', 'PMCG3-028']; // Ramoloss et Flagadoss, échangés chez Scrydex
const DOS = /cfg13PmuXBh|cfl2loWl84E/; // Scrydex répond un dos de carte, et non une erreur, quand il n'a pas l'image
async function existe(url, essais = 4) {
  try {
    const r = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(20000) });
    assert(r.status < 500 && r.status !== 429, url + ' ' + r.status);
    return r.ok && !DOS.test(r.headers.get('etag'));
  } catch (e) {
    // Site d'images muet : la carte sort sans image, et sera réessayée au prochain passage
    if (essais === 1) return console.log('pas de réponse :', url), false;
    await new Promise(ok => setTimeout(ok, 1500));
    return existe(url, essais - 1);
  }
}

async function langue(l) {
  const toutes = await get(l + '/cards'), serie = c => c.id.slice(0, c.id.lastIndexOf('-')), sets = await get(l + '/sets'), connus = new Set(sets.map(s => s.id));
  // Extension sans fiche dans cette langue alors que des cartes y sont (Arceus en français) : on prend sa fiche anglaise, sans le total : AR1 à AR9 n'en portent pas
  const orphelines = l === 'fr' ? [...new Set(toutes.map(serie))].filter(id => !connus.has(id)) : [];
  const fiches = [...await chacun(sets, s => get(`${l}/sets/${encodeURIComponent(s.id)}`)), ...await chacun(orphelines, id => get('en/sets/' + encodeURIComponent(id)).then(s => ({ ...s, anglaise: true })))].filter(s => !exclue(s));
  // Le nombre de cartes vient de /cards : la fiche d'une extension peut en oublier
  const ids = new Set(fiches.map(s => s.id)), cartes = toutes.filter(c => ids.has(serie(c)));
  let n = 0;
  const details = await chacun(cartes, async c => { if (++n % 2000 === 0) console.log(l, n, '/', cartes.length); return get(`${l}/cards/${encodeURIComponent(c.id)}`); });
  return { sets: fiches, details };
}

// Nom anglais → français, par les cartes qui existent dans les deux langues ; sinon l'anglais reste
const TRADUCTIONS = { 'nidoran f': 'Nidoran♀', 'nidoran m': 'Nidoran♂', nidoranm: 'Nidoran♂', nidoranf: 'Nidoran♀', 'basic fairy energy': 'Énergie Fée de base' };
const SUFFIXES = { 'lv x': 'Niv.X', star: '☆' };
function traducteur(en, fr) {
  const noms = new Map(fr.map(c => [c.id, CORRECTIONS[c.name] || c.name.trim()])), vus = new Map();
  // Aussi sans les é, que TCGplayer perd parfois (« Pok Ball »)
  for (const c of en) if (noms.has(c.id)) for (const k of new Set([cleNom(c.name), cleNom(c.name.replace(/é/g, ''))])) {
    const m = vus.get(k) || vus.set(k, new Map()).get(k), n = noms.get(c.id);
    m.set(n, (m.get(n) || 0) + 1);
  }
  const usuel = k => vus.has(k) && [...vus.get(k)].sort((a, b) => b[1] - a[1])[0][0];
  return n => {
    const k = cleNom(n), [, m, base, suffixe = ''] = k.match(/^(m |mega |meag )?(.*?)( (?:ex|gx|v|vmax|vstar|lv x|star))?$/), nom = usuel(base);
    return TRADUCTIONS[k] || usuel(k) || (nom ? (m ? 'M ' : '') + nom + (suffixe && ' ' + (SUFFIXES[suffixe.trim()] || suffixe.trim().toUpperCase())) : n);
  };
}

// Extensions japonaises vides chez TCGdex, et promos qu'il ne connaît pas : cartes de TCGplayer (u : prix américain). TCGdex garde la priorité, numéro par numéro
async function completer({ sets, details }, traduire) {
  for (const id in PROMOS) if (!sets.some(s => s.id === id)) sets.push({ id, name: SETS_JA[id], cardCount: {} });
  const dejaU = new Set([...ici].filter(([, o]) => o.includes('u')).map(([k]) => k.slice(3, k.lastIndexOf('-'))));
  for (const s of sets) {
    const la = new Set(details.filter(d => d.set.id === s.id).map(d => +decodeURIComponent(d.localId)));
    if (!dejaU.has(s.id) && la.size && la.size >= (s.cardCount.official || 0) / 2) continue;
    const g = await groupe(s.id);
    if (!g) continue;
    const cartes = (await extension(g)).filter(c => c.total && /^\d+$/.test(c.i)), totaux = Object.entries(Object.groupBy(cartes, c => c.total)).sort((a, b) => b[1].length - a[1].length);
    if (/^\d+$/.test(totaux[0]?.[0])) s.total = totaux[0][0]; // tel qu'imprimé : 069
    for (const c of cartes) if (!la.has(+c.i)) details.push({ u: 1, set: { id: s.id }, localId: c.i, name: traduire(c.n), nomEn: c.n, rarity: c.r, produit: c.image && c.produit,
      variants: { holo: c.holo, normal: !c.holo, reverse: c.miroir !== undefined, firstEdition: c.ed1 } });
  }
}

// Nom anglais (d.nomEn) et produit TCGplayer (d.idTcg, si la carte n'a pas de numéro) des cartes japonaises de TCGdex. Un numéro qui tombe sur un autre Pokémon est ignoré
async function nommerEnAnglais({ sets, details }, noms, dex) {
  for (const s of sets) {
    const g = await groupe(s.id), trouver = g && chercheur(await extension(g));
    for (const d of details) if (d.set.id === s.id && !d.u) {
      const nom = nomTraduit(d.name.trim(), dex(d), noms, true), ids = (d.variants_detailed || []).map(v => v.thirdParty?.tcgplayer).filter(Boolean);
      const x = trouver && trouver(decodeURIComponent(d.localId), ids, nom, c => dex(d).every(n => cleNom(c.n).includes(cleNom(noms.get(n) || ''))));
      d.nomEn = x ? x.n : nom;
      if (x && !x.i) d.idTcg = x.produit;
    }
  }
}

// Catalogue actuel : carte -> ses options (d'où vient son image, u : prise chez TCGplayer)
const lireCatalogue = (f, nom) => fs.existsSync(f) ? new Function(fs.readFileSync(f, 'utf8') + `return ${nom};`)() : [];
const ici = new Map([...lireCatalogue('cartes.js', 'CATALOGUE'), ...lireCatalogue('cartes-en.js', 'CATALOGUE_EN')].flatMap(s => s.cartes.map(c => [s.l + ' ' + s.c + '-' + c[0], c[2]])));

// Mêmes cartes chez TCGdex et ici ? Deux requêtes par langue
async function rienDeNeuf() {
  // Sans celles de TCGplayer : dès que TCGdex en a une, le compte change et tout est relu
  const attendues = [...ici.values()].filter(o => !o.includes('u')).length;
  let vues = 0;
  for (const l of ['fr', 'ja', 'en']) {
    // Pokémon Pocket, numérique : la liste des cartes ne dit pas la série
    const ecartees = new Set(l !== 'ja' ? (await get(l + '/series/tcgp')).sets.map(s => s.id) : []);
    for (const c of await get(l + '/cards')) {
      const k = c.id.lastIndexOf('-'), set = c.id.slice(0, k);
      if (ecartees.has(set) || exclue({ id: set, serie: {} })) continue;
      if (!ici.has(l + ' ' + set + '-' + decodeURIComponent(c.localId))) return console.log('nouvelle carte :', l, c.id, c.name), false;
      vues++;
    }
  }
  if (vues !== attendues) console.log('TCGdex a changé :', vues, 'cartes, contre', attendues);
  return vues === attendues;
}

(async () => {
  if (process.argv[2] === 'si-besoin' && await rienDeNeuf()) return console.log('rien de neuf');
  const [fr, ja, en] = [await langue('fr'), await langue('ja'), await langue('en')], enAnglais = await get('en/cards');
  await completer(ja, traducteur(enAnglais, fr.details));
  const logosEn = new Map((await get('en/sets')).map(s => [s.id, s.logo])); // le logo FR manque pour certaines extensions

  // Pokédex → nom français ou anglais : le nom le plus fréquent sur les cartes de cette langue, sans « ex », « V »…
  const [noms, nomsEn] = [fr, en].map(({ details }) => { const compte = new Map();
  for (const c of details) if (c.dexId?.length === 1) {
    const nom = (CORRECTIONS[c.name] || c.name).trim().replace(SUFFIXE, '').replace(/ (d['’]Alola|de Galar|de Hisui|de Paldea|(Masque|Cape|Cavalier|Lune|Poing) .*)$/, '').replace(/^(Alolan|Galarian|Hisuian|Paldean|Dark|Radiant|Shining|M|Mega|\S+['’]s|Team Rocket['’]s) /, ''), m = compte.get(c.dexId[0]) || compte.set(c.dexId[0], new Map()).get(c.dexId[0]);
    m.set(nom, (m.get(nom) || 0) + 1);
  }
  return new Map([...compte].map(([d, m]) => [d, [...m].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0]])); });
  // Première image qui répond vraiment, notée comme option de la carte (voir image dans core.js)
  const ailleurs = {};
  for (const [o, l] of [['e', 'en'], ['s', 'es'], ['d', 'de']]) ailleurs[o] = new Map((o === 'e' ? enAnglais : await get(l + '/cards')).map(c => [c.id, c.image]));
  const dossier = (u, l) => u.replace(/(net\/)\w+/, '$1' + l).replace(/[^/]+$/, '');
  for (const [l, { sets, details }] of [['fr', fr], ['ja', ja], ['en', en]]) for (const s of sets) {
    const u = details.filter(d => d.set.id === s.id).flatMap(d => [d.image, ...(l === 'fr' ? 'esd' : '').split('').map(o => ailleurs[o].get(d.id))]).find(Boolean);
    s.dossier = u && dossier(u, l);
    s.scrydex = scrydex(l, s.id);
  }
  for (const [l, { sets, details }] of [['fr', fr], ['ja', ja], ['en', en]]) {
    const parId = new Map(sets.map(s => [s.id, s]));
    await chacun(details, async d => {
      const s = parId.get(d.set.id), i = decodeURIComponent(d.localId);
      const essais = [d.image && 'i', d.produit, ...(l === 'fr' ? [...'esd'].filter(o => ailleurs[o].get(d.id)) : []), !INVERSEES.includes(d.id) && 'x', ...(d.variants_detailed || []).map(v => v.thirdParty?.tcgplayer)].filter(Boolean).map(String);
      // Image déjà trouvée : gardée sans la redemander, sauf si TCGdex a maintenant celle de la bonne langue.
      // shortcut: une image retirée après coup n'est pas remarquée, vider cartes.js de l'extension pour la rechercher
      const connue = ici.get(`${l} ${d.set.id}-${i}`)?.match(/\d+|[iesdx]/)?.[0];
      if (connue && (connue === 'i' || !d.image)) { d.source = connue; return; }
      d.source = '';
      for (const o of essais) if (await existe(image(o, i, s.dossier, s.scrydex))) { d.source = o; break; }
    });
    console.log(l, 'sans image :', details.filter(d => !d.source).length, '/', details.length);
  }

  // Quelques cartes japonaises n'ont pas de n° de Pokédex : on le reprend d'une carte du même nom
  const racine = c => c.name.trim().replace(SUFFIXE, '');
  const dexJa = new Map(ja.details.filter(c => c.dexId?.length === 1).map(c => [racine(c), c.dexId]));
  const dex = c => c.dexId?.length ? c.dexId : c.category === 'Pokemon' && dexJa.get(racine(c)) || [];
  await nommerEnAnglais(ja, nomsEn, dex);

  const catalogue = [], aTraduire = new Set(), enAnglaisDe = new Map();
  for (const [l, { sets, details }] of [['fr', fr], ['ja', ja], ['en', en]]) for (const s of sets.sort((a, b) => (a.releaseDate || '').localeCompare(b.releaseDate || ''))) {
    const cartes = details.filter(d => d.set.id === s.id);
    // Extension japonaise pas encore dans SETS_JA : publiée sous son nom japonais, en attendant
    if (l === 'ja' && !SETS_JA[s.id]) aTraduire.add(`extension ${s.id} ${s.name} (SETS_JA)`);
    const nom = l !== 'ja' ? s.name.trim() : (CODE_IMPRIME.test(s.id) && !s.id.endsWith('-P') ? s.id + ' ' : '') + (SETS_JA[s.id] || s.name.trim());
    // TG12/TG30, GG01/GG70 : le total porte le même préfixe quand toute l'extension l'a. Promos : pas de total sur la carte
    const prefixes = new Set(cartes.map(c => c.localId.match(/^\D*/)[0]));
    // Édition 1 : vaut pour toute l'extension (TCGdex oublie des cartes, et marque à tort quelques cartes isolées)
    const ed1 = cartes.filter(d => d.variants?.firstEdition || (d.variants_detailed || []).some(x => (x.stamp || []).some(t => /^1(st|re)\b/i.test(t)))).length > cartes.length / 2;
    const promo = /promo/i.test(nom) || !s.cardCount.official;
    const logo = s.logo || (l === 'fr' && logosEn.get(s.id));
    catalogue.push({
      l, c: s.id, s: nom, ...(l === 'ja' && { j: s.name }), ...(s.abbreviation?.official && l !== 'ja' && { a: s.abbreviation.official }),
      ...(s.total ? { t: s.total } : !promo && !s.anglaise && { t: (prefixes.size === 1 ? [...prefixes][0] : '') + s.cardCount.official }), ...(ed1 && { e: 1 }), ...(logo && { o: logo }),
      ...(cartes.some(c => /^[iesd]$/.test(c.source)) && { img: s.dossier }), ...(cartes.some(c => c.source === 'x') && { x: s.scrydex }),
      cartes: cartes.map(d => {
        const v = d.variants || {}, i = decodeURIComponent(d.localId);
        const rarete = l === 'ja' ? RARETES[d.rarity] || (d.rarity === 'None' ? '' : d.rarity) : l === 'en' ? rareteEn(d.rarity) : d.rarity === 'Sans Rareté' ? '' : d.rarity === 'Holo Rare' ? 'Rare Holo' : d.rarity;
        if (l === 'ja' && d.rarity && d.rarity !== 'None' && !RARETES[d.rarity]) aTraduire.add(`rareté ${d.rarity} (RARETES)`);
        const options = (d.u ? 'u' : '') + (v.holo && !v.normal ? 'h' : '') + (v.reverse ? 'r' : '') + d.source;
        const nomJa = d.name.trim(), nomFr = d.u ? nomJa : l === 'ja' ? nomTraduit(nomJa, dex(d), noms) : CORRECTIONS[d.name] || d.name.trim();
        const ligne = [i, nomFr || nomJa, options, rarete || ''];
        if (l === 'ja' && !d.u && nomFr && /[^\x00-\x7f]/.test(nomJa)) ligne.push(nomJa);
        if (l === 'ja') enAnglaisDe.set(ligne, [i, d.nomEn || nomJa, options, rareteEn(d.rarity), ligne[4] || (!d.u && d.nomEn && /[^\x00-\x7f]/.test(nomJa) ? nomJa : undefined), d.idTcg]);
        return ligne;
      }).sort((a, b) => a[0].localeCompare(b[0], 'fr', { numeric: true })),
    });
  }
  // Une extension par ligne : les différences restent lisibles dans git
  const ecrire = (f, nom, sets) => fs.writeFileSync(f, `// Généré par catalogue.js, ne pas modifier\nconst ${nom} = [\n` + sets.map(s => JSON.stringify(s)).join(',\n') + '\n];\n');
  const sansVide = l => { while (l.at(-1) === undefined) l.pop(); return l.map(x => x ?? ''); };
  ecrire('cartes.js', 'CATALOGUE', catalogue.filter(s => s.l !== 'en'));
  ecrire('cartes-en.js', 'CATALOGUE_EN', catalogue.filter(s => s.l === 'en'));
  ecrire('cartes-ja-en.js', 'CATALOGUE_JA', catalogue.filter(s => s.l === 'ja').map(s => ({ ...s, cartes: s.cartes.map(c => sansVide(enAnglaisDe.get(c))) })));
  console.log('OK', catalogue.length, 'extensions,', catalogue.reduce((n, s) => n + s.cartes.length, 0), 'cartes');
  for (const x of aTraduire) console.log('À TRADUIRE :', x);
})().catch(e => { console.error(e); process.exit(1); });
