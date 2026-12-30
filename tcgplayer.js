// TCGplayer, par tcgcsv.com : gratuit, robots permis, une lecture par jour au plus (https://tcgcsv.com/docs). L'app ne peut pas l'interroger elle-même.
// catalogue.js y prend les cartes japonaises que TCGdex n'a pas, et le nom anglais des autres. node tcgplayer.js écrit les prix :
// cotes.json, en euros, pour ces cartes absentes de TCGdex ; cotes-us.json, en dollars, pour toutes les japonaises et les anglaises dont TCGdex n'a pas le prix américain
const fs = require('fs'), assert = require('assert');
// Extension TCGdex, ou promo inconnue de TCGdex → groupe TCGplayer. Une extension absente d'ici est cherchée par son code
const GROUPES = { ADV2: 24139, ADV3: 24128, ADV4: 24124, ADV5: 24119, PCG10: 24053, L1a: 24025, L1b: 24026, L2: 24021, LL: 24022, L3: 24024,
  BW1a: 23893, BW1b: 23894, BW2: 23895, BW3a: 23896, BW3b: 23897, BW4: 23898, DS: 23910, BW5a: 23899, BW5b: 23900, BW6a: 23901, BW6b: 23902, BW7: 23903, BW8b: 23905, SC: 23911, BW9: 23906, EBB: 23912,
  XY1a: 23914, XY1b: 23915, XY2: 23918, XY3: 23919, XY4: 23920, XY5a: 23921, XY5b: 23922, XY6: 23923, XY7: 23924, XY8a: 23925, XY8b: 23926, XY9: 23927, XY10: 23913, XY11a: 23916, XY11b: 23917,
  CP3: 23970, CP4: 23972, CP5: 23981, CP6: 23982, SM0: 23674, SMP2: 23869, S1H: 23617, S1W: 23616, S1a: 23633, S2: 23618, S2a: 23634, S3: 23619, S3a: 23635, S4: 23620, S4a: 23643, S5a: 23636, S6a: 23637, S7R: 23626,
  S8a: 23638, S10b: 23641, WCS23: 23802,
  PMCG1: 23721, PMCG2: 23722, PMCG3: 23723, PMCG4: 23724, PMCG5: 23725, PMCG6: 23726, neo1: 23727, neo2: 23728, neo3: 23720, neo4: 23729, VS1: 24180, web1: 24141, E1: 23730, E2: 23731, E3: 23732, E4: 23733, E5: 23734, ADV1: 24129, PCG1: 24117, PCG2: 24114, PCG3: 24135, PCG4: 24103, PCG5: 24101, PCG6: 24085, PCG7: 24084, PCG8: 24099, PCG9: 24090, BW8a: 23904, SM1p: 23880, SM2p: 23693, SM3p: 23694, SM4p: 23707, SM5p: 23695, SVLS: 23793 };
const PROMOS = { 'ADV-P': 24140, 'PCG-P': 24138, 'DP-P': 24137, 'DPt-P': 24136, 'L-P': 24023, 'BW-P': 24342, 'XY-P': 23908, 'SM-P': 23881, 'S-P': 23876, 's8a-P': 23847 };

// Anglaises (catégorie 3)
const GROUPES_EN = { 'swsh4.5sv': 2781, 'swsh12.5gg': 17689, swsh12tg: 17674, swsh11tg: 3172, swsh10tg: 3068, swsh9tg: 3020, sma: 2594, cel25cc: 2931, xyp: 1451, bwp: 1407, dpp: 1421, basep: 1418, mep: 24451 };

async function lire(chemin, essais = 4) {
  await new Promise(ok => setTimeout(ok, 120)); // demandé par tcgcsv.com
  try {
    const r = await fetch('https://tcgcsv.com/tcgplayer/' + chemin, { headers: { 'User-Agent': 'EasyList/1.0' }, signal: AbortSignal.timeout(20000) });
    assert(r.ok, `tcgcsv.com ${chemin} ${r.status}`);
    return (await r.json()).results;
  } catch (e) {
    if (essais === 1) throw e;
    await new Promise(ok => setTimeout(ok, 2000));
    return lire(chemin, essais - 1);
  }
}

let groupes;
async function groupe(id) {
  if (GROUPES[id] || PROMOS[id]) return GROUPES[id] || PROMOS[id];
  const g = (groupes ??= await lire('85/groups')).filter(g => (g.abbreviation || '').toLowerCase() === id.toLowerCase());
  return g.length === 1 ? g[0].groupId : null;
}
// Pour comparer deux noms anglais
const cleNom = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9♀♂δ]+/g, ' ').trim();

// Une carte par numéro (les plus anciennes n'en ont pas : une par produit, sans i) : { i, total (tel qu'imprimé), n (anglais), r, produit, image, prix (dollars), miroir (dollars), holo, ed1 }
function fusionner(produits, prix) {
  const cote = new Map(), cartes = new Map();
  for (const x of prix) (cote.get(x.productId) || cote.set(x.productId, []).get(x.productId)).push(x);
  for (const p of produits) {
    const lu = Object.fromEntries((p.extendedData || []).map(e => [e.name, e.value])), m = (lu.Number || '').match(/^(\w+)(?:\/([\w-]+)|$)/);
    if (!m && !lu.Rarity) continue; // produits scellés
    const k = m ? m[1] : 'p' + p.productId, c = cartes.get(k) || cartes.set(k, m ? { i: m[1], total: m[2] } : {}).get(k), x = cote.get(p.productId) || [], miroir = /mirror/i.test(p.name);
    // Prix du marché, sinon l'annonce la moins chère ; sans l'Édition 1 quand il y a le choix ; la moins chère des versions, pour ne pas surestimer
    const min = (l, k) => Math.min(...l.map(x => x[k]).filter(Boolean)), courantes = x.filter(x => !/1st/.test(x.subTypeName));
    const vu = [courantes, x].flatMap(l => [min(l, 'marketPrice'), min(l, 'lowPrice')]).find(Number.isFinite);
    if (miroir) { c.miroir ??= vu ?? null; if (c.produit) continue; } else if (c.produit && !c.secours) continue;
    Object.assign(c, { secours: miroir, produit: p.productId, image: p.imageCount > 0, prix: miroir ? undefined : vu, r: lu.Rarity === 'None' ? '' : lu.Rarity || '',
      n: p.name.replace(/\s*-?\s*\w*\d+\/\S+.*$/, '').replace(' - ' + m?.[1], '').replace(/\s*\(.*?\)/g, '').replace(/ - Team Plasma$/, '').trim(), holo: x.length > 0 && x.every(x => /holo/i.test(x.subTypeName)), ed1: x.some(x => /1st/.test(x.subTypeName)) });
  }
  return [...cartes.values()];
}
const extension = async (g, categorie = 85) => fusionner(await lire(`${categorie}/${g}/products`), await lire(`${categorie}/${g}/prices`));

// Retrouve une carte de TCGdex dans une extension de TCGplayer : par son numéro, sinon son produit, sinon son nom s'il est unique. bonne(carte) écarte un numéro qui désigne une autre carte
function chercheur(cartes) {
  const par = f => { const m = new Map(); for (const c of cartes) { const k = f(c); if (k) m.set(k, m.has(k) ? null : c); } return m; };
  const numeros = par(c => c.i && c.i.replace(/^0+(?=.)/, '')), produits = par(c => c.produit), noms = par(c => cleNom(c.n));
  return (i, ps, n, bonne) => [numeros.get(i.replace(/^0+(?=.)/, '')), ...ps.map(p => produits.get(p)), n && noms.get(cleNom(n))].find(c => c && bonne(c));
}

const CORRECTIONS = { 'Élector': 'Électhor' };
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

module.exports = { PROMOS, groupe, extension, fusionner, cleNom, chercheur, CORRECTIONS, traducteur };

if (require.main === module) (async () => {
  const catalogue = (f, nom) => new Function(fs.readFileSync(f, 'utf8') + `return ${nom};`)(), lireJson = f => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : {};
  const taux = +(await (await fetch('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml', { signal: AbortSignal.timeout(20000) })).text()).match(/currency='USD' rate='([\d.]+)'/)[1];
  assert(taux > .7 && taux < 1.7, 'taux du dollar : ' + taux);
  const euros = {}, dollars = {}, rond = x => Math.round(x * 100) / 100, prix = (x, k = 1) => [rond((x.prix || 0) / k), ...(x.miroir ? [rond(x.miroir / k)] : [])];
  for (const s of catalogue('cartes-ja-en.js', 'CATALOGUE_JA')) {
    const g = await groupe(s.c);
    if (!g) continue;
    const trouver = chercheur(await extension(g));
    for (const [i, n, o, , , produit] of s.cartes) {
      const x = trouver(i, produit ? [produit] : [], n, c => cleNom(c.n) === cleNom(n));
      if (!x?.prix && !x?.miroir) continue;
      dollars[s.c + '-' + i] = prix(x);
      if (o.includes('u')) euros[s.c + '-' + i] = prix(x, taux);
    }
  }
  for (const s of catalogue('cartes-en.js', 'CATALOGUE_EN')) if (GROUPES_EN[s.c]) {
    const trouver = chercheur(await extension(GROUPES_EN[s.c], 3));
    for (const [i, n] of s.cartes) { const x = trouver(i, [], n, c => cleNom(c.n).startsWith(cleNom(n).split(' ')[0])); if (x?.prix || x?.miroir) dollars[`en:${s.c}-${i}`] = prix(x); }
  }
  const fichiers = [['cotes.json', euros], ['cotes-us.json', dollars]], combien = o => Object.keys(o).length;
  // Les deux ou aucun : l'alerte des quatre jours (catalogue.yml) ne regarde que la date de cotes.json
  for (const [f, cotes] of fichiers) assert(combien(cotes) > combien(lireJson(f)) * .9, `${f} : ${combien(cotes)} prix seulement, contre ${combien(lireJson(f))} hier`);
  for (const [f, cotes] of fichiers) {
    fs.writeFileSync(f, JSON.stringify(cotes).replace(/\],/g, '],\n') + '\n');
    console.log('OK', f, combien(cotes), 'prix, 1 € =', taux, '$');
  }
})().catch(e => { console.error(e); process.exit(1); });
