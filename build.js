// node build.js : vérifie core.js sur tout le catalogue, puis écrit les quatre pages : index.html, beta.html, us.html, us-beta.html
const fs = require('fs'), assert = require('assert');
const core = fs.readFileSync('core.js', 'utf8'), catalogue = fs.readFileSync('cartes.js', 'utf8'), anglais = fs.readFileSync('cartes-en.js', 'utf8'), japonais = fs.readFileSync('cartes-ja-en.js', 'utf8');
const enUS = t => t.replace('/*US*/false', 'true');
const { CARTES, HEADER, ligne, csv, chercher, numero, tarif, sku, carteManuelle, reprendre, urlFiche, lireCote, suggerer, image, skuUnique, ficheTcg, deplierZh } =
  new Function(catalogue + anglais + core + 'return { CARTES: deplier([...CATALOGUE, ...CATALOGUE_EN]), HEADER, ligne, csv, chercher, numero, tarif, sku, carteManuelle, reprendre, urlFiche, lireCote, suggerer, image, skuUnique, ficheTcg, deplierZh };')();
const fr = CARTES.filter(c => c.l === 'fr'), ja = CARTES.filter(c => c.l === 'ja'), en = CARTES.filter(c => c.l === 'en');
const us = new Function(anglais + japonais + enUS(core) + 'return { CARTES: deplier([...CATALOGUE_EN, ...CATALOGUE_JA]), HEADER, ETATS, ligne, csv, chercher, numero, sku, urlFiche, lireCote, ficheTcg };')();
const zh = new Function(fs.readFileSync('cartes-zh.js', 'utf8') + 'return CATALOGUE_ZH;')().flatMap(deplierZh);
const trouve = (cartes, q) => chercher(cartes, q).map(c => c.c + ' ' + c.i);

// Catalogue
assert(fr.length > 20000 && ja.length > 13000 && en.length > 21000, `catalogue incomplet : ${fr.length} FR, ${ja.length} JAP, ${en.length} EN`);
assert(CARTES.every(c => c.n && c.i && c.s));
assert.strictEqual(new Set(CARTES.map(c => sku(c, ''))).size, CARTES.length, 'deux cartes ont le même SKU');
for (const c of CARTES) for (const v of ['', 'ed1', 'rev']) { const l = ligne(c, v); assert(l.length === HEADER.length && !/undefined|null|NaN/.test(l.join()), l.join()); }

// Images
assert(CARTES.filter(c => !c.img).length < CARTES.length / 100, 'trop de cartes sans image');
assert.deepStrictEqual([['hi', '4'], ['e', '4'], ['hrx', '004'], ['x', '0'], ['r575580', '4'], ['hr', '4']].map(([o, i]) => image(o, i, 'https://assets.tcgdex.net/fr/base/base1/', 'base1_ja')),
  ['https://assets.tcgdex.net/fr/base/base1/4/low.webp', 'https://assets.tcgdex.net/en/base/base1/4/low.webp', 'https://images.scrydex.com/pokemon/base1_ja-4/small', 'https://images.scrydex.com/pokemon/base1_ja-0/small', 'https://tcgplayer-cdn.tcgplayer.com/product/575580_200w.jpg', '']);

// Recherche
const ecto = chercher(fr, 'ectoplasma fos');
assert.deepStrictEqual(ecto.map(c => [c.i, c.h]), [['5', true], ['20', false]]);
assert(chercher(fr, 'ELECTHOR').length >= 2);
// Promos : le numéro tel que Cardmarket ou la carte l'écrit
for (const q of ['Maraiste (SVP 156)', 'svp156', 'SVP FR 156', 'SVPFR156', 'maraiste #156', 'maraiste n°156']) assert(trouve(fr, q).includes('svp 156'), q);
for (const [q, id] of [['swsh 277', 'swshp SWSH277'], ['xy 126', 'xyp XY126']]) assert(trouve(fr, q).includes(id), q);
assert(trouve(ja, '156/SV-P').includes('SV-P 156'));
for (const c of [...fr, ...ja].filter(c => !c.t && c.i !== '?')) assert(chercher([c], `${c.n} (${c.c} ${c.i})`).length, 'promo introuvable : ' + c.n + ' ' + c.c + ' ' + c.i);
assert.deepStrictEqual(trouve(ja, 'sv2a 6'), ['SV2a 006']);
assert.deepStrictEqual(trouve(ja, 'dracaufeu 006/165'), ['SV2a 006']);
assert.deepStrictEqual(trouve(ja, 'リザードンex sv2a 6'), ['SV2a 006']);
assert.deepStrictEqual(trouve(fr, 'dracaufeu 151 6'), ['sv03.5 006']);
assert.deepStrictEqual(trouve(fr, 'tg12/tg30 astres'), ['swsh10tg TG12']);

// Numéros, prix, lignes CSV
const carte = (c, i) => CARTES.find(x => x.c === c && x.i === i);
assert.deepStrictEqual([['base3', '5'], ['swsh10tg', 'TG12'], ['g1', 'RC5'], ['SV2a', '006'], ['smp', 'SM01']].map(([c, i]) => numero(carte(c, i))), ['05/62', 'TG12/TG30', 'RC5', '006/165', 'SM01']);
assert.deepStrictEqual([tarif(ecto[0], ''), tarif(ecto[0], 'ed1'), tarif(ecto[1], 'ed1'), tarif(ecto[1], '')], [15, 15, 5, 3]);
const l = ligne(ecto[0], 'ed1');
assert.strictEqual(l[2], 'Ectoplasma 05/62 - Fossile - EDITION 1');
assert.strictEqual(l[12], 'PKM-FR-BASE3-ED1-5');
assert(l[3].includes('\nLangue : Français · Rareté : Rare Holo · Ensemble : Fossile\n'));
assert.strictEqual(skuUnique({ id: '3f9ac21e-77b0-4c1d-9e55-a04d5be819c6', c: ecto[0], v: 'ed1' }), 'PKM-FR-BASE3-ED1-5-4D5BE819C6');
assert(l[3].endsWith('\nÉtat vu en live & sur photos.') && ligne(ecto[0], '', 1, [], 'NM')[3].endsWith('\nÉtat : NM (Near Mint), vu en live & sur photos.'));
assert(!ligne({ ...ecto[1], r: '' }, '')[3].includes('Rareté'));
const j = ligne(carte('SV2a', '006'), '');
assert.strictEqual(j[2], 'Dracaufeu ex 006/165 - SV2a Pokémon Card 151 - JAP');
assert(j[3].includes('(リザードンex)') && j[3].includes('Langue : Japonais · Rareté : Double rare'));
assert(csv([['a,b', 'c"d']]).includes('"a,b","c""d"'));

// Cote et prix conseillé
const fiche = { pricing: { cardmarket: { trend: 40, avg7: 8, avg30: 9, 'trend-holo': 0, 'avg7-holo': null, 'avg30-holo': 2.4 } } };
assert.deepStrictEqual([lireCote(fiche, ''), lireCote(fiche, 'ed1'), lireCote(fiche, 'rev'), lireCote({ pricing: { cardmarket: null } }, ''), lireCote({}, '')], [9, 9, 2.4, null, null]);
assert.deepStrictEqual([suggerer(9, 80), suggerer(0.2, 100), suggerer(325, 0)], [7, 1, 1]);
assert(urlFiche(carte('exu', '?')).endsWith('/fr/cards/exu-%253F'));

// Carte saisie à la main, et liste enregistrée par l'ancienne version (lignes CSV seules)
assert.strictEqual(ligne(carteManuelle('ja', 'Dialga', 'DP1 Space-Time', ' 012 / 080'), 'ed1')[2], 'Dialga 012/080 - DP1 Space-Time - EDITION 1 - JAP');
assert.strictEqual(ligne(carteManuelle('fr', 'Mew', 'Promo', '8'), '')[12], 'PKM-FR-PROMO-8');
const { c, v } = reprendre(['', '', 'Ectoplasma 05/62 - Fossile - EDITION 1', 'Rareté : Rare Holo']);
assert.deepStrictEqual([c.n, numero(c), c.s, c.h, v], ['Ectoplasma', '05/62', 'Fossile', true, 'ed1']);

// serveur.gs, avec les services Google simulés
const mails = [], cache = {};
const [, supabase, cle] = fs.readFileSync('session.js', 'utf8').match(/SUPABASE = '(.*?)', CLE_PUBLIQUE = '(.*?)'/), jetons = { bon: { testeur: true }, inscrit: {} }; // inscrit : compte créé tout seul, sans droit
const { doPost } = new Function('UrlFetchApp', 'MailApp', 'CacheService', 'ContentService', 'Utilities', fs.readFileSync('serveur.gs', 'utf8') + 'return { doPost };')(
  { fetch: (u, { headers: h }) => { assert(u === supabase + '/auth/v1/user' && h.apikey === cle, 'serveur.gs et session.js : bases différentes'); const droits = jetons[h.Authorization.slice(7)]; return { getResponseCode: () => droits ? 200 : 403, getContentText: () => JSON.stringify({ app_metadata: droits }) }; } },
  { getRemainingDailyQuota: () => 100, sendEmail: m => mails.push(m) }, { getScriptCache: () => ({ get: k => cache[k], put: (k, v) => { cache[k] = v; } }) },
  { MimeType: {}, createTextOutput: t => ({ setMimeType: () => JSON.parse(t) }) },
  { newBlob: (contenu, type, nom) => ({ contenu, nom }), parseCsv: t => [...t.matchAll(/((?:"(?:[^"]|"")*"|[^,\n]*)(?:,(?:"(?:[^"]|"")*"|[^,\n]*))*)\n/g)].map(x => [...(',' + x[1]).matchAll(/,("(?:[^"]|"")*"|[^,]*)/g)].map(y => y[1].replace(/^"|"$/g, ''))) });
const poster = d => doPost({ postData: { contents: JSON.stringify(d) } });
const envoi = { jeton: 'bon', email: 'Vendeur@exemple.fr ', nom: 'jean_export_2712_1.csv', csv: csv([ligne(ecto[0], 'ed1', 15, ['https://kgxxqzmpqseaukqybikt.supabase.co/storage/v1/object/public/photos/a/b.jpg'])]) };
for (const jeton of [undefined, 'faux', 'inscrit']) assert.strictEqual(poster({ ...envoi, jeton }).erreur, 'reconnecte-toi', 'mail sans être testeur : ' + jeton);
assert(!mails.length);
assert.deepStrictEqual(poster(envoi), { ok: true });
assert(mails[0].to === 'vendeur@exemple.fr' && mails[0].subject === 'Ta carte est prête pour Whatnot' && mails[0].attachments[0].nom === envoi.nom && mails[0].attachments[0].contenu === envoi.csv && mails[0].body.includes('3. Vérifie') && mails[0].htmlBody.includes('15 €') && mails[0].htmlBody.includes('/public/photos/a/b.jpg'));
for (const x of [{ email: 'a@b.fr,c@d.fr' }, { email: '' }, { csv: 'bonjour' }, { nom: 'virus.exe' }, { csv: csv([]) }]) assert(poster({ ...envoi, ...x }).erreur, JSON.stringify(x));
poster({ ...envoi, email: 'x@y.fr', csv: csv([ligne({ ...ecto[0], n: 'Gagne http://arnaque.com <i>' }, '', 1, ['https://arnaque.com/x.jpg'])]) });
assert(!/arnaque|<i>/.test(mails[1].htmlBody), 'texte étranger dans le mail');
assert(poster({ ...envoi, email: 'z@y.fr', nom: 'whatnot_2026-12-27_1.csv' }).ok, 'app pas encore à jour');
poster({ ...envoi, email: 'w@y.fr', csv: csv(Array(300).fill(ligne(ecto[0], '', 15))) });
assert(poster({ jeton: 'bon', email: 'joe@test.com', nom: 'joe_export_1227_1.csv', csv: us.csv([us.ligne(us.CARTES[0], '', 15)]) }).ok);
assert(mails[4].subject === 'Your card is ready for Whatnot' && mails[4].htmlBody.includes('$15') && !/carte|fichier|é(?!mon)/.test(mails[4].htmlBody + mails[4].body), 'mail américain');
assert.strictEqual(poster({ email: 'x', csv: us.csv([]) }).erreur, 'invalid email address');
assert(mails[3].subject.startsWith('300 cartes prêtes') && mails[3].htmlBody.length < 5000, 'le mail reste court quel que soit le nombre de cartes');
for (let k = 0; k < 4; k++) poster(envoi);
assert(/trop d’envois/.test(poster(envoi).erreur));

// Session : un seul renouvellement pour deux photos simultanées ; un refus déconnecte, une panne non
const bloc = 'const US = false;' + fs.readFileSync('session.js', 'utf8');
(async () => {
  let appels = 0, statut = 200;
  const memoire = { session: JSON.stringify({ id: 'u', jeton: 'vieux', relance: 'r', fin: 0 }) };
  const ouvrir = () => new Function('localStorage', 'document', 'fetch', bloc + '; return { jeton, connecte: () => !!session };')(
    { getItem: k => memoire[k] ?? null, setItem: (k, v) => { memoire[k] = v; }, removeItem: k => { delete memoire[k]; } }, { body: { classList: { toggle() {} } } },
    async () => { appels++; return { ok: statut < 400, status: statut, json: async () => ({ access_token: 'neuf', refresh_token: 'r2', expires_in: 0, user: { id: 'u', email: 'jean@testeur.invalid', app_metadata: {} } }) }; });
  const { jeton, connecte } = ouvrir();
  assert.deepStrictEqual([await Promise.all([jeton(), jeton()]), appels], [['neuf', 'neuf'], 1]);
  statut = 503; await assert.rejects(jeton(), /indisponible/); assert(connecte() && memoire.session);
  statut = 400; await assert.rejects(jeton(), /reconnecte-toi/); assert(!connecte() && !memoire.session);
  // Deux onglets : la connexion renouvelée par l'un sert à l'autre, sauf si c'est un autre compte
  const s = x => { memoire.session = JSON.stringify({ id: 'u', nom: 'jean', jeton: 'vieux', relance: 'r', fin: 0, ...x }); };
  s(); const onglet = ouvrir(); s({ jeton: 'autre onglet', fin: Date.now() + 1e6 }); appels = 0; assert.deepStrictEqual([await onglet.jeton(), appels], ['autre onglet', 0]);
  statut = 200; s(); const autre = ouvrir(); s({ id: 'v', jeton: 'autre compte', fin: Date.now() + 1e6 }); assert.strictEqual(await autre.jeton(), 'neuf');
})().catch(e => { console.error(e); process.exit(1); });

// Chinoises : CardTrader rangé en extensions, sur des fiches inventées ; puis le vrai catalogue
{
  const { ranger, prixDemande } = require('./chinoises.js'), offre = (id, euros, p = {}) => ({ user: { id }, graded: false, price: { cents: euros * 100, currency: 'EUR' }, properties_hash: { condition: 'Near Mint', pokemon_language: 'zh-CN', ...p } });
  // 0,10 € est un appât, 3 € un autre prix du vendeur 2, et les cartes abîmées ou japonaises ne comptent pas
  assert.deepStrictEqual([prixDemande([offre(1, .1), offre(2, 2), offre(2, 3), offre(3, 4), offre(4, 1, { condition: 'Played' }), offre(5, 1, { pokemon_language: 'jp' })]), prixDemande([offre(1, 2)]), prixDemande()], [2, null, null]);
  const fiche = (id, name, version, n, r = 'Common') => ({ id, name, version, category_id: 73, fixed_properties: { collector_number: n, pokemon_rarity: r }, image_url: `https://cardtrader.com/uploads/blueprints/image/${id}/preview_a.jpg` });
  const { catalogue, cotes, ecartees } = ranger([
    { x: { code: 'csv5', name: 'CSV5: Dark' }, b: [fiche(1, 'A', 'CSV5C | 020/129', '020'), fiche(2, 'A', 'CSV5C | Master Ball Reverse Holo | 020/129', '020'), fiche(3, 'B', 'CSV5C | 021/129', '021'), fiche(4, 'B', 'CSV5C | 021/129', '021'), { ...fiche(5, 'Booster'), category_id: 1 }], p: { 1: [offre(1, 1), offre(2, 2)], 2: [offre(1, 9), offre(2, 10)] } },
    { x: { code: 'csv5-m', name: 'CSV5: Master Ball Reverse' }, b: [fiche(6, 'C', 'CSV5C | Master Ball Reverse | 022/129', '022')], p: {} },
    { x: { code: 'cbb1c', name: 'Gem Pack Vol.1' }, b: [fiche(7, 'D', 'Star Reverse Holo | 01-03/09', '01-03/09'), fiche(8, 'E', 'Illustration Rare | 02-01/05', '02-01/05'), fiche(9, 'E', '02-02/05', '02-02/05')], p: {} }], n => n.toLowerCase());
  const cartes = catalogue.flatMap(deplierZh);
  assert.deepStrictEqual(cartes.map(c => `${c.c} ${c.n} ${numero(c)} ${c.s} ${c.r} ${c.h}`), ['CSV5 a 020/129 CSV5C Dark Commune false', 'CSV5 b 021/129 CSV5C Dark Commune false', 'CSV5-MASTERBALL a 020/129 CSV5C Dark Master Ball Reverse Master Ball true', 'CSV5-M c 022/129 CSV5C Dark Master Ball Reverse Master Ball true',
    'CBB1C d 01-03/09 Gem Pack Vol.1 Reverse Star true', 'CBB1C e 02-01/05 Gem Pack Vol.1 Illustration rare true', 'CBB1C e 02-02/05 Gem Pack Vol.1 Commune false']);
  assert.deepStrictEqual([cotes, ecartees.length, trouve(cartes, '01-03/09'), trouve(cartes, 'd 1-3')], [{ 'CSV5-020': [1], 'CSV5-MASTERBALL-020': [9] }, 1, ['CBB1C 01-03'], ['CBB1C 01-03']]);
  const prix = JSON.parse(fs.readFileSync('cotes-zh.json'));
  assert(zh.length > 12000 && zh.filter(c => !c.img).length < zh.length / 15 && zh.filter(c => lireCote(ficheTcg(c, prix), '') > 0).length > zh.length * .7, 'catalogue chinois incomplet');
  assert.strictEqual(new Set(zh.map(c => sku(c, ''))).size, zh.length, 'deux cartes chinoises ont le même SKU');
  for (const c of zh) { const l = ligne(c, ''); assert(l[2].endsWith(' - CHN') && l.length === HEADER.length && !/undefined|null|NaN/.test(l.join()), l.join()); }
  for (const [q, id] of [['pikachu 025/151', '151C 025'], ['csv8c 251/207', 'CSV8 251'], ['gem pack 01-03/09', 'CBB1C 01-03']]) assert(trouve(zh, q).includes(id), q);
}

// Reconnaissance : empreintes accordées au catalogue, et carte décalée retrouvée parmi deux dessins inventés
{
  const { lireEmpreintes, controler, contours, reconnaitre } = new Function(fs.readFileSync('reconnaissance.js', 'utf8') + 'return { lireEmpreintes, controler, contours, reconnaitre };')();
  for (const [f, cartes] of [['empreintes.bin', [...fr, ...ja]], ['empreintes-en.bin', en], ['empreintes-zh.bin', zh]]) {
    const b = fs.readFileSync(f), E = lireEmpreintes(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    assert(E.n === cartes.length && E.controle === controler(cartes), f + ' : catalogue changé, relancer python3 empreintes.py');
  }
  const dessins = [(x, y) => Math.hypot(x - 30, y - 30) < 18 ? 220 : 60, (x, y) => (x + y) % 40 < 20 ? 220 : 60], d = 704;
  const codes = new Int8Array(2 * d), axes = Float32Array.from({ length: d * d }, (_, i) => +(i % (d + 1) === 0));
  dessins.forEach((f, i) => contours(Float32Array.from({ length: 64 * 88 }, (_, o) => f(o % 64, o / 64 | 0))).forEach((v, j) => { codes[i * d + j] = Math.round(v * 127); }));
  const essai = { n: 2, k: d, moyenne: new Float32Array(d), axes, echelles: new Float32Array(d).fill(1), codes, normes: [1, 1] };
  assert(CARTES.map(c => c.l).join('') === 'fr'.repeat(fr.length) + 'ja'.repeat(ja.length) + 'en'.repeat(en.length), 'une langue, un bloc : beta.html compare de la première à la dernière carte de la langue');
  dessins.forEach((f, i) => { // photo 4 fois plus grande, marge comprise, carte décalée de 10 points
    const px = new Uint8Array(320 * 440 * 4).map((_, o) => { const p = o >> 2; return f(((p % 320) - 42) / 4, ((p / 320 | 0) - 54) / 4); });
    assert.deepStrictEqual([reconnaitre(essai, px, 320, 440, () => true)[0][1], reconnaitre(essai, px, 320, 440, j => j !== i).map(x => x[1])], [i, [1 - i]]);
  });
}

// Mise à jour automatique du catalogue : une nouvelle extension passe, une panne de TCGdex non
{
  const { comparer } = require('./controle.js'), refuse = l => comparer(CARTES, l).refus.length, nouvelle = { ...CARTES[0], c: 'neuve', s: 'Neuve' };
  assert.deepStrictEqual([refuse(CARTES), refuse([...CARTES, nouvelle]), comparer(CARTES, [...CARTES, nouvelle]).titre], [0, 0, '1 nouvelle carte']);
  for (const [cas, l] of [['carte disparue', CARTES.slice(1)], ['noms changés', CARTES.map(c => c.l === 'ja' ? { ...c, n: c.j || '?' } : c)], ['images perdues', CARTES.map(c => c.l === 'ja' ? { ...c, img: '' } : c)], ['trop de cartes', [...CARTES, ...Array.from({ length: 3001 }, (_, i) => ({ ...nouvelle, i: 'n' + i }))]]]) assert(refuse(l), cas);
}

// Cartes japonaises prises chez TCGplayer : une par numéro, version miroir à part, Édition 1 seulement faute de mieux
{
  const { fusionner } = require('./tcgplayer.js'), p = (productId, name, n = '002/069') => ({ productId, name, imageCount: 1, extendedData: [{ name: 'Number', value: n }, { name: 'Rarity', value: 'Common' }] }), x = (productId, marketPrice, subTypeName) => ({ productId, marketPrice, subTypeName });
  assert.deepStrictEqual(fusionner([p(1, 'Umbreon V (Mirror Holofoil) - 002/069'), p(2, 'Umbreon V - 002/069'), p(3, 'M Manectric ex- 024/088', '024/088'), { productId: 4, name: 'Booster', extendedData: [] }], [x(1, 9, 'Holofoil'), x(2, 8, '1st Edition'), x(2, 3, 'Unlimited'), { ...x(3, null, '1st Edition Holofoil'), lowPrice: 5 }])
    .map(c => [c.i, c.total, c.n, c.produit, c.prix, c.miroir, c.holo, c.ed1]), [['002', '069', 'Umbreon V', 2, 3, 9, false, true], ['024', '088', 'M Manectric ex', 3, 5, undefined, true, true]]);
  const cotes = JSON.parse(fs.readFileSync('cotes.json')), prises = CARTES.filter(c => c.u), avecPrix = prises.filter(c => lireCote(ficheTcg(c, cotes), '') > 0);
  assert(prises.length > 6000 && avecPrix.length > prises.length / 2, `${avecPrix.length} prix pour ${prises.length} cartes prises chez TCGplayer`);
  assert.deepStrictEqual([lireCote(ficheTcg({ c: 'a', i: '1' }, { 'a-1': [2, 5] }), ''), lireCote(ficheTcg({ c: 'a', i: '1' }, { 'a-1': [2, 5] }), 'rev'), lireCote(ficheTcg({ c: 'a', i: '2' }, {}), '')], [2, 5, null]);
  assert(chercher(ja, 'noctali eevee heroes').length > 3 && chercher(ja, 'noctali 095/069').length === 1, 'recherche dans Eevee Heroes');
}

// App américaine : mêmes cartes japonaises dans le même ordre (empreintes.bin), lignes au modèle « United States » de Whatnot, prix en dollars
{
  const jaUS = us.CARTES.filter(c => c.l === 'ja'), par = (c, i, l = 'en') => us.CARTES.find(x => x.l === l && x.c === c && x.i === i);
  assert(jaUS.length === ja.length && jaUS.every((c, i) => c.c === ja[i].c && c.i === ja[i].i && c.img === ja[i].img), 'cartes-ja-en.js ne suit pas cartes.js : relancer catalogue.js');
  assert(jaUS.filter(c => /[\u3040-\u30ff\u4e00-\u9fff]/.test(c.n)).length < jaUS.length / 25, 'trop de noms japonais non traduits');
  assert.strictEqual(new Set(us.CARTES.map(c => us.sku(c, ''))).size, us.CARTES.length, 'deux cartes ont le même SKU');
  for (const c of us.CARTES) for (const v of ['', 'ed1', 'rev']) { const l = us.ligne(c, v, 3, [], 'LP'); assert(l.length === 21 && !/undefined|null|NaN|Langue|Rareté|Carte /.test(l.join()), l.join()); }
  assert.strictEqual(us.HEADER.slice(0, 13).join(), 'Category,Sub Category,Title,Description,Quantity,Type,Price,Shipping Profile,Offerable,Hazmat,Condition,Cost Per Item,SKU');
  const l = us.ligne(par('base3', '5'), 'ed1', 725, [], 'LP');
  assert.deepStrictEqual([l[0], l[1], l[2], l[7], l[10]], ['Trading Card Games', 'Pokémon Cards', 'Gengar 5/62 - Fossil - 1st Edition', '0-1 oz', 'Light Played']);
  assert(Object.values(us.ETATS).every(e => ['Near Mint', 'Light Played', 'Moderately Played', 'Heavily Played', 'Damaged'].includes(e)), 'états acceptés par Whatnot');
  assert.strictEqual(us.ligne(par('SV2a', '006', 'ja'), '')[2], 'Charizard ex 006/165 - SV2a Pokémon Card 151 - Japanese');
  assert.strictEqual(us.ligne(par('S6a', '095', 'ja'), '')[2], 'Umbreon VMAX 095/069 - S6a Eevee Heroes - Japanese');
  assert.deepStrictEqual(us.chercher(us.CARTES.filter(c => c.l === 'en'), 'charizard 199/165').map(c => c.c), ['sv03.5']);
  const f = { pricing: { cardmarket: { trend: 9 }, tcgplayer: { unit: 'USD', 'unlimited-holofoil': { marketPrice: 218.33 }, '1st-edition-holofoil': { marketPrice: null, lowPrice: 400 } } } };
  assert.deepStrictEqual(['', 'ed1', 'rev'].map(v => us.lireCote(f, v)), [218.33, 400, null]);
  const cotes = JSON.parse(fs.readFileSync('cotes-us.json')), avecPrix = jaUS.filter(c => us.lireCote(us.ficheTcg(c, cotes), '') > 0).length;
  assert(avecPrix > jaUS.length * .7, `${avecPrix} prix en dollars pour ${jaUS.length} cartes japonaises`);
  assert(us.lireCote(us.ficheTcg(par('xyp', 'XY05'), cotes), '') > 0, 'prix des promos anglaises');
}

// Listes : deux téléphones d'un même compte, face à une fausse base qui applique les règles de comptes.sql
const telephones = fs.readFileSync('lots.js', 'utf8');
(async () => {
  const lignes = [], copie = x => JSON.parse(JSON.stringify(x));
  const telephone = (memoire = {}) => {
    const reseau = { coupe: false, reponsePerdue: false };
    const base = async (methode, chemin, corps) => {
      if (reseau.coupe) throw new Error('hors ligne');
      corps = corps && copie(corps); await null;
      const id = chemin.match(/id=eq\.([^&]+)/)?.[1], version = +chemin.match(/version=eq\.(\d+)/)?.[1];
      let rep = null;
      if (methode === 'GET') rep = lignes.filter(l => id ? l.id === id : !l.exporte);
      else if (methode === 'PATCH') { rep = lignes.filter(l => l.id === id && l.version === version); rep.forEach(l => Object.assign(l, corps)); }
      else if (lignes.some(l => l.id === corps.id || !l.exporte && !corps.exporte)) throw Object.assign(new Error('doublon'), { code: '23505' });
      else lignes.push(corps);
      if (reseau.reponsePerdue) { reseau.reponsePerdue = false; throw new Error('réponse perdue'); }
      return copie(rep);
    };
    const t = new Function('localStorage', 'session', 'base', 'reprendre', 'setTimeout', 'clearTimeout', telephones + `; charger(); return { reseau: null, synchroniser, archiver, liste: () => liste, attente: () => lot.modifs + archives.length,
      ajouter: id => { liste.push({ id }); enregistrer(); }, retirer: id => { liste = liste.filter(x => x.id !== id); enregistrer(); }, noms: () => liste.map(x => x.id).sort().join('') };`)(
      { getItem: k => memoire[k] ?? null, setItem: (k, v) => { memoire[k] = v; } }, { id: 'u' }, base, x => x, () => 0, () => {});
    return Object.assign(t, { reseau, memoire });
  };
  const exportes = () => lignes.filter(l => l.exporte).map(l => l.cartes.map(x => x.id).sort().join('')).sort();
  const a = telephone({ cartes: '[{"id":"a"}]' }), b = telephone();
  await a.synchroniser(); await b.synchroniser();
  assert.deepStrictEqual([b.noms(), a.memoire.cartes, a.attente()], ['a', '[]', 0], 'ancienne liste reprise et envoyée');
  a.ajouter('b'); b.ajouter('c'); await a.synchroniser(); await b.synchroniser(); await a.synchroniser();
  assert.deepStrictEqual([a.noms(), b.noms()], ['abc', 'abc'], 'ajouts des deux côtés');
  a.retirer('a'); await a.synchroniser(); await b.synchroniser(); assert.strictEqual(b.noms(), 'bc', 'suppression transmise');
  a.reseau.coupe = true; a.ajouter('d'); await a.synchroniser(); assert.strictEqual(a.attente(), 1);
  const a2 = telephone(a.memoire); await a2.synchroniser(); assert.deepStrictEqual([a2.noms(), a2.attente()], ['bcd', 0], 'ajout hors ligne envoyé après réouverture');
  a2.reseau.reponsePerdue = true; a2.ajouter('e'); await a2.synchroniser(); await a2.synchroniser(); assert.deepStrictEqual([a2.noms(), a2.attente()], ['bcde', 0], 'réponse perdue : pas de doublon');
  b.ajouter('f'); await b.synchroniser(); // f n'est pas connue de a2 au moment de l'export
  a2.archiver(a2.liste(), 'Lot 1'); a2.reseau.reponsePerdue = true; await a2.synchroniser(); await a2.synchroniser(); await a2.synchroniser(); await b.synchroniser();
  assert.deepStrictEqual([exportes(), a2.noms(), b.noms(), a2.attente()], [['bcde'], 'f', 'f', 0], 'export : la carte de l’autre téléphone reste dans la liste');
  a2.archiver(a2.liste(), 'Lot 2'); await a2.synchroniser(); b.ajouter('g'); await b.synchroniser(); await a2.synchroniser();
  assert.deepStrictEqual([exportes(), a2.noms(), b.noms()], [['bcde', 'f'], 'g', 'g'], 'exporté ailleurs : ne revient pas dans la liste');
  a2.ajouter('h'); const envoi = a2.synchroniser(); a2.archiver(a2.liste(), 'Lot 3'); await envoi; await a2.synchroniser(); await a2.synchroniser();
  assert.deepStrictEqual([exportes(), a2.noms(), a2.attente()], [['bcde', 'f', 'gh'], '', 0], 'export pendant une sauvegarde');
  const lecture = a2.synchroniser(); a2.ajouter('i'); await lecture; await a2.synchroniser(); assert.deepStrictEqual([a2.noms(), lignes.filter(l => !l.exporte).length], ['i', 1], 'ajout pendant une lecture');
})().catch(e => { console.error(e); process.exit(1); });

// node build.js verifier : lancé par Cloudflare avant la mise en ligne (wrangler.jsonc). N'écrit rien, et refuse des pages qui ne viennent pas des sources du dépôt
const verifier = process.argv[2] === 'verifier';
if (process.argv[2] && !verifier) fs.writeFileSync(process.argv[2], mails[0].htmlBody); // node build.js mail.html : aperçu du mail

// ?v= : l'iPhone recharge cartes.js quand il change
const empreinte = f => f + '?v=' + require('crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 8);
const version = JSON.stringify(new Date().toISOString());
const barriere = require('./barriere.js');
{ // admin.html est écrit à la main : seule sa barrière est refaite ici
  const admin = fs.readFileSync('admin.html', 'utf8');
  if (!verifier) fs.writeFileSync('admin.html', barriere(admin)); else assert(barriere(admin) === admin, 'admin.html : relancer node build.js avant de publier');
}
// Quatre pages, un seul code : reconnaissance par photo ou non (testeurs premium), France ou États-Unis. Dans template.html, ⟦texte français|English text⟧
for (const [page, premium, amerique] of [['index.html', false, false], ['beta.html', true, false], ['us.html', false, true], ['us-beta.html', true, true]]) {
  const pays = t => amerique ? enUS(t) : t, n = [fr, ja, en].map(l => l.length);
  const reperes = { ...(!amerique && { fr: [empreinte('empreintes.bin'), 0, n[0]] }), ja: [empreinte('empreintes.bin'), n[0], n[0] + n[1]], en: [empreinte('empreintes-en.bin'), 0, n[2]], ...(!amerique && { zh: [empreinte('empreintes-zh.bin'), 0, zh.length] }) };
  const texte = fs.readFileSync('template.html', 'utf8').replace(/⟦([^|⟧]*)\|([^⟧]*)⟧/g, (_, francais, english) => amerique ? english : francais);
  const contenu = barriere(texte
  .replace('/*CORE*/', () => pays(core))
  .replace('/*SESSION*/', () => fs.readFileSync('session.js', 'utf8'))
  .replace('/*LOTS*/', () => fs.readFileSync('lots.js', 'utf8'))
  .replace('/*RECO*/', () => premium ? fs.readFileSync('reconnaissance.js', 'utf8') : '')
  .replace('/*PREMIUM*/false', premium)
  .replace('/*OUVRIER*/', empreinte('reconnaissance.js')).replace('/*EMPREINTES*/{}', () => JSON.stringify(reperes))
  .replace(/(src(?:=|: )["'])(cartes[\w-]*\.js)/g, (_, avant, f) => avant + empreinte(f))
  .replace("/*VERSION*/'dev'", () => version));
  assert(!/[⟦⟧]/.test(texte), page + ' : traduction mal fermée');
  // Aucun mot français ne doit rester dans l'app américaine. Les commentaires restent en français
  if (amerique) { const reste = texte.replace(/<style>[\s\S]*?<\/style>/, '').replace(/(^|\s)\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter(l => /[àâçèêëîïôùûœ]|é(?!mon)|\b(carte absente|ta liste|ton|les)\b/i.test(l)); assert(!reste.length, page + ', texte français : ' + reste.join('\n').slice(0, 1500)); }
  const sansDate = t => t.replace(/const VERSION = "[^"]+"/, '').replace(/'sha256-[^']+'/g, '');
  if (!verifier) fs.writeFileSync(page, contenu);
  else { const publiee = fs.readFileSync(page, 'utf8'); assert(barriere(publiee) === publiee && sansDate(publiee) === sansDate(contenu), page + ' : relancer node build.js avant de publier'); }
}
console.log('OK', fr.length, 'cartes FR,', ja.length, 'cartes JAP,', en.length, 'cartes EN,', zh.length, 'cartes CN');
