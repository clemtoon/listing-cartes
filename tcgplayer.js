// Cartes japonaises absentes de TCGdex, prises chez TCGplayer par tcgcsv.com : gratuit, robots permis, une lecture par jour au plus (https://tcgcsv.com/docs)
// catalogue.js s'en sert pour les fiches. node tcgplayer.js : écrit cotes.json, le prix en euros de ces cartes (l'app ne peut pas interroger tcgcsv.com elle-même)
const fs = require('fs'), assert = require('assert');
// Extension TCGdex, ou promo inconnue de TCGdex → groupe TCGplayer. Une extension vide absente d'ici est cherchée par son code
const GROUPES = { ADV2: 24139, ADV3: 24128, ADV4: 24124, ADV5: 24119, PCG10: 24053, L1a: 24025, L1b: 24026, L2: 24021, LL: 24022, L3: 24024,
  BW1a: 23893, BW1b: 23894, BW2: 23895, BW3a: 23896, BW3b: 23897, BW4: 23898, DS: 23910, BW5a: 23899, BW5b: 23900, BW6a: 23901, BW6b: 23902, BW7: 23903, BW8b: 23905, SC: 23911, BW9: 23906, EBB: 23912,
  XY1a: 23914, XY1b: 23915, XY2: 23918, XY3: 23919, XY4: 23920, XY5a: 23921, XY5b: 23922, XY6: 23923, XY7: 23924, XY8a: 23925, XY8b: 23926, XY9: 23927, XY10: 23913, XY11a: 23916, XY11b: 23917,
  CP3: 23970, CP4: 23972, CP5: 23981, CP6: 23982, SM0: 23674, SMP2: 23869, S1H: 23617, S1W: 23616, S1a: 23633, S2: 23618, S2a: 23634, S3: 23619, S3a: 23635, S4: 23620, S4a: 23643, S5a: 23636, S6a: 23637, S7R: 23626,
  S8a: 23638, S10b: 23641, WCS23: 23802 };
const PROMOS = { 'ADV-P': 24140, 'PCG-P': 24138, 'DP-P': 24137, 'DPt-P': 24136, 'L-P': 24023, 'BW-P': 24342, 'XY-P': 23908, 'SM-P': 23881, 'S-P': 23876, 's8a-P': 23847 };

async function lire(chemin, essais = 4) {
  await new Promise(ok => setTimeout(ok, 120)); // demandé par tcgcsv.com
  try {
    const r = await fetch('https://tcgcsv.com/tcgplayer/85/' + chemin, { headers: { 'User-Agent': 'EasyList/1.0' }, signal: AbortSignal.timeout(20000) });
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
  const g = (groupes ??= await lire('groups')).filter(g => (g.abbreviation || '').toLowerCase() === id.toLowerCase());
  return g.length === 1 ? g[0].groupId : null;
}

// Une carte par numéro : { i, total (tel qu'imprimé), n (anglais), r, produit, image, prix (dollars), miroir (dollars), holo, ed1 }
function fusionner(produits, prix) {
  const cote = new Map(), cartes = new Map();
  for (const x of prix) (cote.get(x.productId) || cote.set(x.productId, []).get(x.productId)).push(x);
  for (const p of produits) {
    const lu = Object.fromEntries((p.extendedData || []).map(e => [e.name, e.value])), m = (lu.Number || '').match(/^(\d+)\/([\w-]+)/);
    if (!m) continue; // produits scellés, énergies sans numéro
    const c = cartes.get(m[1]) || cartes.set(m[1], { i: m[1], total: m[2] }).get(m[1]), x = cote.get(p.productId) || [], miroir = /mirror/i.test(p.name);
    // Prix du marché, sinon l'annonce la moins chère ; sans l'Édition 1 quand il y a le choix ; la moins chère des versions, pour ne pas surestimer
    const min = (l, k) => Math.min(...l.map(x => x[k]).filter(Boolean)), courantes = x.filter(x => !/1st/.test(x.subTypeName));
    const vu = [courantes, x].flatMap(l => [min(l, 'marketPrice'), min(l, 'lowPrice')]).find(Number.isFinite);
    if (miroir) { c.miroir ??= vu ?? null; if (c.produit) continue; } else if (c.produit && !c.secours) continue;
    Object.assign(c, { secours: miroir, produit: p.productId, image: p.imageCount > 0, prix: miroir ? undefined : vu, r: lu.Rarity === 'None' ? '' : lu.Rarity || '',
      n: p.name.replace(/\s*-?\s*\d+\/\S+.*$/, '').replace(/\s*\(.*?\)/g, '').replace(/ - Team Plasma$/, '').trim(), holo: x.length > 0 && x.every(x => /holo/i.test(x.subTypeName)), ed1: x.some(x => /1st/.test(x.subTypeName)) });
  }
  return [...cartes.values()];
}
const extension = async g => fusionner(await lire(g + '/products'), await lire(g + '/prices'));

module.exports = { PROMOS, groupe, extension, fusionner };

if (require.main === module) (async () => {
  const cartes = new Function(fs.readFileSync('cartes.js', 'utf8') + fs.readFileSync('core.js', 'utf8') + 'return deplier(CATALOGUE);')().filter(c => c.u);
  const avant = fs.existsSync('cotes.json') ? JSON.parse(fs.readFileSync('cotes.json')) : {};
  const taux = +(await (await fetch('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml', { signal: AbortSignal.timeout(20000) })).text()).match(/currency='USD' rate='([\d.]+)'/)[1];
  assert(taux > .7 && taux < 1.7, 'taux du dollar : ' + taux);
  const cotes = {}, euros = x => Math.round(x / taux * 100) / 100;
  for (const c of new Set(cartes.map(c => c.c))) {
    const prix = new Map((await extension(await groupe(c))).map(x => [x.i, x]));
    for (const x of cartes) if (x.c === c) { const p = prix.get(x.i); if (p?.prix || p?.miroir) cotes[c + '-' + x.i] = [p.prix ? euros(p.prix) : 0, ...(p.miroir ? [euros(p.miroir)] : [])]; }
  }
  const nb = Object.keys(cotes).length;
  assert(nb > Object.keys(avant).length * .9, `${nb} prix seulement, contre ${Object.keys(avant).length} hier`);
  fs.writeFileSync('cotes.json', JSON.stringify(cotes).replace(/\],/g, '],\n') + '\n');
  console.log('OK', nb, 'prix pour', cartes.length, 'cartes, 1 € =', taux, '$');
})().catch(e => { console.error(e); process.exit(1); });
