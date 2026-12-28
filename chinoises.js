// node chinoises.js : cartes chinoises simplifiées de CardTrader, avec son accord (https://api.cardtrader.com, clé dans CARDTRADER) → cartes-zh.js et cotes-zh.json, en 30 s
// node chinoises.js si-besoin : ne touche à cartes-zh.js que s'il y a de nouvelles cartes ; les prix sont toujours refaits. Lancé chaque nuit par .github/workflows/catalogue.yml
const fs = require('fs'), assert = require('assert');
const { traducteur } = require('./tcgplayer.js');

const API = 'https://api.cardtrader.com/api/v2/', attendre = ms => new Promise(ok => setTimeout(ok, ms));
async function lire(chemin, essais = 3) {
  try {
    const r = await fetch(API + chemin, { headers: { 'User-Agent': 'EasyList/1.0', ...(process.env.CARDTRADER && { Authorization: 'Bearer ' + process.env.CARDTRADER }) }, signal: AbortSignal.timeout(50000) });
    assert(r.ok, `cardtrader ${chemin} ${r.status}`);
    return await r.json();
  } catch (e) {
    if (essais === 1) throw e;
    await attendre(2000);
    return lire(chemin, essais - 1);
  }
}
// Pokémon = jeu 5. Aucune mention de la langue dans une extension : reconnue à son code. Les plus anciennes en CS… (avant 4000) sont américaines
const chinoise = x => x.game_id === 5 && (/^(cs|cbb|30thc$|m-csv)/.test(x.code) && x.id > 4000 || /^((m-)?151c|svp-c|m-p-cs)$/.test(x.code));

const RARETES = { Common: 'Commune', Uncommon: 'Peu Commune', 'Holo Rare': 'Rare Holo', 'Illustration Rare': 'Illustration rare', 'Special Illustration Rare': 'Illustration spéciale rare', 'Secret Rare': 'Secrète rare',
  'Shiny Holo Rare': 'Shiny rare', 'Shiny Rare': 'Shiny rare', 'Shiny Ultra Rare': 'Shiny ultra rare', 'Gold Secret Rare': 'Secrète rare dorée', 'Rainbow Secret Rare': 'Secrète rare arc-en-ciel', 'ACE Rare': 'HIGH-TECH rare', Fixed: '' };
const ORDINAIRES = /^(Common|Uncommon|Rare|Fixed|Promo|Non-Holo|)$/;

// Prix demandé : milieu des 5 annonces les moins chères en Near Mint, une par vendeur. La toute première est parfois un appât ; un vendeur seul ne fait pas un prix
function prixDemande(annonces) {
  const parVendeur = new Map();
  for (const { graded, properties_hash: p, price, user } of annonces || []) {
    if (graded || p.signed || p.altered || p.pokemon_language !== 'zh-CN' || !/^(Near )?Mint$/.test(p.condition) || price.currency !== 'EUR') continue;
    parVendeur.set(user.id, Math.min(parVendeur.get(user.id) ?? Infinity, price.cents));
  }
  const l = [...parVendeur.values()].sort((a, b) => a - b).slice(0, 5);
  return l.length > 1 ? l[(l.length - 1) >> 1] / 100 : null;
}

// « Gold Secret Rare 023 », « Poké ball Reverse Holo » → notre rareté
const rarete = r => RARETES[r = r.replace(/ \d+$/, '').replace(/illustra\w+( rare)?$/i, 'Illustration Rare')] ?? r.replace(/ball/, 'Ball').replace(/^(.*) Reverse( Holo)?$/, 'Reverse $1');
const boule = s => /master ball rev/i.test(s) ? 'Master Ball' : /pok. ball rev/i.test(s) ? 'Poké Ball' : '';

// brut : [{ x: extension, b: fiches, p: annonces par fiche }] → { catalogue, cotes, ecartees }
function ranger(brut, traduire) {
  const catalogue = [], cotes = {}, ecartees = [];
  // « CSV8: Brilliant Fantasy » → « CSV8C Brilliant Fantasy » : le C est imprimé sur la carte
  const nommer = x => x.name.replace(/\s*-?\s*\b(Simplified Chinese|(Master|Poké) ball Reverse( Holo)?|Reverse Holo)\b/gi, '').replace(/^(CS[\w.]*?)C?(: |:?$)/, '$1C ').replace(' | ', ' - ').trim();
  for (const { x, b, p } of brut) {
    const fiches = b.filter(f => f.category_id === 73).map(f => { // version : « CSV8C | Holo Rare | 004/207 »
      const v = f.version || '', [i, reste] = (f.fixed_properties?.collector_number || '').trim().split('/');
      return { f, i, total: reste || v.match(/\w\/([\w-]+)\s*$/)?.[1], libelle: v.split('|').map(m => m.replace(/\S+\/.*/, '').replace('(', '').trim()).find(m => m && !/^(CS|CBB)[\w.]+$/i.test(m) && m !== i) || '' };
    }), parNumero = Object.groupBy(fiches, c => c.i), groupes = new Map();
    const t = Object.entries(Object.groupBy(fiches, c => c.total || '')).sort((a, b) => b[1].length - a[1].length)[0]?.[0];
    const nom = nommer(brut.map(y => y.x).find(y => y !== x && /^CS\S+:/.test(x.name) && !nommer(x).includes(' ') && nommer(y).startsWith(nommer(x) + ' ')) || x);
    for (const c of fiches) {
      // Master Ball, Poké Ball, ou autre série de numéros (028/30th-P) : une extension à part quand le numéro sert déjà, car le prix n'a rien à voir
      const deja = parNumero[c.i].length > 1 && !c.i.includes('-'), a = boule(x.name) || deja && (boule(c.libelle) || c.total !== t && c.total) || '';
      const g = groupes.get(a) || groupes.set(a, new Map()).get(a);
      if (!c.i || g.has(c.i)) ecartees.push(`${x.code} ${c.i} ${c.f.name} ${c.f.version}`); else g.set(c.i, c);
    }
    for (const [a, g] of groupes) if (g.size) {
      const code = (x.code + (a && !boule(x.name) ? '-' + a.replace('é', 'e').replace(/\W/g, '') : '')).toUpperCase();
      catalogue.push({ l: 'zh', c: code, s: nom + (a && ' ' + a), ...(t && { t }), cartes: [...g.values()].map(({ f, i, total, libelle }) => {
        const r = boule(x.name) ? boule(x.name) + ' Reverse' : libelle || f.fixed_properties.pokemon_rarity || '', prix = prixDemande(p[f.id]), image = f.image_url?.match(/\/image\/(\d+\/preview_.+)$/)?.[1];
        if (prix) cotes[`${code}-${i}`] = [prix];
        return [i + (total && total !== t ? '/' + total : ''), traduire(f.name), ORDINAIRES.test(r) ? '' : 'h', rarete(r), ...(image ? [image] : [])];
      }).sort((a, b) => a[0].localeCompare(b[0], 'fr', { numeric: true })) });
    }
  }
  return { catalogue, cotes, ecartees };
}
module.exports = { ranger, prixDemande };

if (require.main === module) (async () => {
  const cartes = (f, nom) => new Function(fs.readFileSync(f, 'utf8') + `return ${nom};`)().filter(s => s.l !== 'ja').flatMap(s => s.cartes.map(c => ({ id: s.c + '-' + c[0], name: c[1] })));
  // shortcut: une extension en français seulement n'aide pas à traduire, ses noms restent en anglais jusqu'à la suivante
  const traduire = traducteur(cartes('cartes-en.js', 'CATALOGUE_EN'), cartes('cartes.js', 'CATALOGUE'));
  const extensions = (await lire('expansions')).filter(chinoise), brut = [];
  let k = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (k < extensions.length) {
    const i = k++, x = extensions[i];
    brut[i] = { x, b: await lire('blueprints/export?expansion_id=' + x.id), p: await lire('marketplace/products?expansion_id=' + x.id) };
    await attendre(300); // 200 requêtes en 10 s permises, on reste loin en dessous
  } }));
  const { catalogue, cotes, ecartees } = ranger(brut, traduire), nb = catalogue.reduce((n, s) => n + s.cartes.length, 0), prix = Object.keys(cotes).length;
  // Des fiches en double disparaissent parfois, c'est normal ; plus d'une sur cent, c'est une panne : on garde l'ancien catalogue
  const cles = l => l.flatMap(s => s.cartes.map(c => s.c + ' ' + c[0])), images = l => l.flatMap(s => s.cartes).filter(c => c[4]).length;
  const avant = new Function(fs.readFileSync('cartes-zh.js', 'utf8') + 'return CATALOGUE_ZH;')(), ici = new Set(cles(avant));
  assert(nb > ici.size * .99 && images(catalogue) > images(avant) * .98 && prix > nb * .7, `${nb} cartes, ${images(catalogue)} images, ${prix} prix : réponse incomplète de CardTrader`);
  if (process.argv[2] !== 'si-besoin' || cles(catalogue).some(k => !ici.has(k))) fs.writeFileSync('cartes-zh.js', '// Généré par chinoises.js, ne pas modifier\nconst CATALOGUE_ZH = [\n' + catalogue.map(s => JSON.stringify(s)).join(',\n') + '\n];\n');
  fs.writeFileSync('cotes-zh.json', JSON.stringify(cotes).replace(/\],/g, '],\n') + '\n');
  console.log(`OK ${catalogue.length} extensions, ${nb} cartes, ${prix} prix, ${ecartees.length} fiches écartées`);
})().catch(e => { console.error(e); process.exit(1); });
