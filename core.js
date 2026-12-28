// Partagé entre l'app (inliné dans index.html) et build.js
const US = /*US*/false; // us.html, us-beta.html : Whatnot États-Unis, en anglais et en dollars
// Colonnes et valeurs des modèles officiels de Whatnot, à la lettre près
const HEADER = US ? ['Category','Sub Category','Title','Description','Quantity','Type','Price','Shipping Profile','Offerable','Hazmat','Condition','Cost Per Item','SKU',...[1,2,3,4,5,6,7,8].map(i => 'Image URL ' + i)]
  : ['Catégorie','Sous-catégorie','Titre','Description','Quantité','Type','Prix','Profil de livraison','Offres Acceptées','Matières dangereuses','État','Coût par article','SKU',...[1,2,3,4,5,6,7,8].map(i => 'Image URL ' + i)];

// carte : { l: langue, c: code extension, s: extension, i: numéro, t: total, n: nom, j: nom japonais, h: holo, r: rareté, e: existe en Édition 1, v: existe en reverse, img, o: logo }
const LANGUES = US ? { en: 'English', ja: 'Japanese' } : { fr: 'Français', ja: 'Japonais', en: 'Anglais', zh: 'Chinois simplifié' };

// Adresse de la petite image, selon les options de la carte : i = TCGdex dans sa langue ; e, s, d = TCGdex en anglais, espagnol, allemand ; x = Scrydex ; un nombre = produit TCGplayer
function image(o, i, img, x) {
  const produit = o.match(/\d+/)?.[0], langue = { e: 'en', s: 'es', d: 'de' }[o.match(/[esd]/)?.[0]];
  if (produit) return `https://tcgplayer-cdn.tcgplayer.com/product/${produit}_200w.jpg`;
  if (o.includes('x')) return `https://images.scrydex.com/pokemon/${x}-${i.replace(/^0+(?=.)/, '')}/small`;
  return langue ? img.replace(/(net\/)\w+/, '$1' + langue) + i + '/low.webp' : o.includes('i') ? img + i + '/low.webp' : '';
}

// Déplie cartes.js : une extension = { l, c, s, j, a, t, o, e, img (dossier TCGdex), x (code Scrydex), cartes: [[numéro, nom, options, rareté, nom japonais]] }
// Chinoises (chinoises.js) : la dernière case est l'image chez CardTrader, et le total suit le numéro quand il n'est pas celui de l'extension (01-03/09 dans les Gem Packs)
const deplierZh = ({ cartes, ...x }) => cartes.map(([n0, n, o, r, image]) => { const [i, t = x.t] = n0.split('/');
  return { ...x, i, t, n, r, u: 1, h: o === 'h', v: false, img: image ? 'https://www.cardtrader.com/uploads/blueprints/image/' + image : '' }; });
const deplier = catalogue => catalogue.flatMap(({ cartes, img, x: scrydex, a, j: sj, ...x }) => cartes.map(([i, n, o, r, j]) =>
  ({ ...x, i, n, r, j, a, sj, h: o.includes('h'), v: o.includes('r'), ...(o.includes('u') && { u: 1 }), img: image(o, i, img, scrydex) })));

// 05/62 (5/62 aux États-Unis), TG12/TG30 ; pas de total pour les promos ni pour les sous-séries (RC5, H12)
const numero = c => {
  const i = !US && /^\d$/.test(c.i) ? '0' + c.i : c.i, serie = i.match(/^\D*/)[0];
  return c.t && String(c.t).startsWith(serie) ? i + '/' + (serie ? c.t : String(c.t).padStart(i.split('-').pop().length, '0')) : i; // 001/048, comme imprimé
};

// Fiche TCGdex d'une carte, qui contient sa cote (le « ? » de Zarbi y est écrit %3F)
const urlFiche = c => `https://api.tcgdex.net/v2/${c.l}/cards/${encodeURIComponent(c.c + '-' + (c.i === '?' ? '%3F' : c.i))}`;

// Cote Cardmarket : médiane de la tendance et des moyennes 7 et 30 jours, pour ne pas suivre une vente isolée ; null si aucune.
// Toutes langues, états et éditions confondus. On n'utilise pas la cote « 1re Édition » du Set de Base : c'est l'anglaise sans ombre, 10 fois plus chère.
// États-Unis : prix du marché TCGplayer en dollars, sinon l'annonce la moins chère ; l'Édition 1 et le reverse y ont leur propre prix
const PRIX_US = { '': ['normal', 'unlimited', 'holofoil', 'unlimited-holofoil'], ed1: ['1st-edition', '1st-edition-holofoil'], rev: ['reverse-holofoil'] };
function lireCote(fiche, v) {
  if (US) { const p = fiche.pricing?.tcgplayer || {}, x = PRIX_US[v].map(k => p[k]).find(x => x?.marketPrice || x?.lowPrice); return x ? x.marketPrice || x.lowPrice : null; }
  const p = fiche.pricing?.cardmarket || {}, s = v === 'rev' ? '-holo' : ''; // « -holo » = reverse chez Cardmarket
  const prix = ['trend', 'avg7', 'avg30'].map(k => p[k + s]).filter(x => x > 0).sort((a, b) => a - b);
  return prix.length ? prix[(prix.length - 1) >> 1] : null;
}

// Même forme que la fiche TCGdex, à partir de cotes.json ou cotes-us.json (tcgplayer.js) : [prix, prix de la version miroir]
const ficheTcg = (c, cotes) => {
  const [prix, miroir] = cotes[`${c.l === 'en' ? 'en:' : ''}${c.c}-${c.i}`] || [];
  return { pricing: US ? { tcgplayer: { normal: { marketPrice: prix }, 'reverse-holofoil': { marketPrice: miroir }, ...(c.l === 'ja' && { '1st-edition': { marketPrice: prix } }) } } : { cardmarket: { trend: prix, 'trend-holo': miroir } } };
};

// Prix de départ conseillé : taux en % de la cote, sans centimes, 1 € (ou 1 $) minimum
const suggerer = (cote, taux) => Math.max(1, Math.round(cote * taux / 100));

// Prix par défaut quand la carte n'a pas de cote. v : '' (normale), 'ed1' ou 'rev'
const tarif = (c, v) => c.h ? 15 : v === 'ed1' ? 5 : 3;

// Rareté TCGdex ; omise si inconnue
const infos = c => { const r = c.h && c.r === 'Rare' ? 'Rare Holo' : c.r;
  return (US ? ['Language: ' + LANGUES[c.l], r && 'Rarity: ' + r, 'Set: ' + c.s] : ['Langue : ' + LANGUES[c.l], r && 'Rareté : ' + r, 'Ensemble : ' + c.s]).filter(Boolean).join(' · '); };

const sku = (c, v) => `PKM-${c.l}-${c.c}-${{ ed1: 'ED1-', rev: 'REV-' }[v] || ''}${c.i}`.toUpperCase();

// SKU d'un exemplaire précis : la fin de son identifiant aléatoire le rend unique d'un lot et d'un vendeur à l'autre, et stable si on corrige la carte
const skuUnique = x => `${sku(x.c, x.v)}-${x.id.slice(-10).toUpperCase()}`;

// États de Cardmarket, du meilleur au pire (États-Unis : ceux de Whatnot). Facultatif : rien n'est affirmé si le vendeur ne l'a pas précisé
const ETATS = US ? { NM: 'Near Mint', LP: 'Light Played', MP: 'Moderately Played', HP: 'Heavily Played', DMG: 'Damaged' } : { MT: 'Mint', NM: 'Near Mint', EX: 'Excellent', GD: 'Good', LP: 'Light Played', PL: 'Played', PO: 'Poor' };

function ligne(c, v, prix = tarif(c, v), photos = [], etat = '') {
  const huit = [0,1,2,3,4,5,6,7].map(i => photos[i] || '');
  if (US) return ['Trading Card Games', 'Pokémon Cards',
    `${c.n} ${numero(c)} - ${c.s}${{ ed1: ' - 1st Edition', rev: ' - Reverse Holo' }[v] || ''}${c.l === 'ja' ? ' - Japanese' : ''}`,
    `Pokémon card ${c.n}${c.j ? ` (${c.j})` : ''} ${numero(c)} from ${c.s}.\n${infos(c)}\nSingle card.\n${etat ? `Condition: ${ETATS[etat]}, s` : 'S'}ee photos and live show.`,
    1, 'Auction', prix, '0-1 oz', 'TRUE', 'Not Hazmat', ETATS[etat] || '', '', sku(c, v), ...huit];
  return ['Trading Card Games', 'Cartes Pokémon',
    `${c.n} ${numero(c)} - ${c.s}${{ ed1: ' - EDITION 1', rev: ' - REVERSE' }[v] || ''}${{ ja: ' - JAP', en: ' - ANG', zh: ' - CHN' }[c.l] || ''}`,
    `Carte Pokémon ${c.n}${c.j ? ` (${c.j})` : ''} n° ${numero(c)} de l’extension ${c.s}.\n${infos(c)}\nCarte à l’unité.\nÉtat ${etat ? `: ${etat} (${ETATS[etat]}), ` : ''}vu en live & sur photos.`,
    1, 'Auction', prix, 'De 20 g à <100 g', 'TRUE', 'Not Hazmat', '', '', sku(c, v), ...huit];
}

// Carte absente du catalogue, saisie à la main (m : pas de fiche TCGdex, donc pas de cote)
function carteManuelle(l, n, s, num) {
  const [i, t = ''] = num.trim().split('/').map(x => x.trim());
  return { l, c: plat(s).replace(/[^\p{L}\d]/gu, '').slice(0, 12), s: s.trim(), i, t, n: n.trim(), e: 1, v: true, m: 1 };
}

// Avant le catalogue complet, la liste enregistrée ne gardait que la ligne CSV : la carte est relue dans le titre
function reprendre(x) {
  if (!Array.isArray(x)) return x;
  const [, n, i, t, s, ed1] = x[2].match(/^(.*) (\d+)\/(\d+) - (.*?)( - EDITION 1)?$/) || [, x[2], '', '', ''];
  return { l: x, c: { l: 'fr', c: s, n, i, t, s, h: x[3].includes('Rare Holo'), m: 1 }, v: ed1 ? 'ed1' : '' };
}

const csv = lignes => '﻿' + [HEADER, ...lignes].map(l => l.map(v => {
  v = String(v);
  return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
}).join(',')).join('\n') + '\n';

const plat = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const mots = s => plat(s).split(/[\s\-'’()[\]#,;:]+/).filter(Boolean);
// Comme c'est écrit sur la carte : « SVP FR 156 », « 156/SV-P », « n°156 » → code et numéro
const saisie = q => plat(q).replace(/fr(?=\s*\d)/g, ' ').replace(/\/(?=\w+-p\b)/g, ' ').replace(/\bn\s*[°º]\s*/g, ' ').replace(/(\d)-(?=\d)/g, '$1_'); // 01-03 : un seul numéro (Gem Packs)
const sansZeros = s => s.replace(/(^|\D)0+(?=\d)/g, '$1');

// Mots cherchables d'une carte, préparés à la première recherche
const INDEX = new WeakMap();
const indexer = c => INDEX.get(c) || INDEX.set(c, {
  nom: plat(c.n), mots: mots([c.n, c.s, c.c, c.a, c.j, c.sj].filter(Boolean).join(' ')),
  num: sansZeros(saisie(c.i)), chiffres: c.t ? '' : sansZeros(plat(c.i).replace(/^\D+/, '')), // promo SWSH277 : « swsh 277 » aussi
  colles: [c.c, c.a].filter(Boolean).map(k => sansZeros(plat(k + c.i))), // svp156
  complet: sansZeros(saisie(c.i) + '/' + plat(c.t || '')),
}).get(c);

// Chaque mot doit être le début d'un mot (nom, extension, code) ou le numéro de la carte (6, 006, 006/165, TG12)
function chercher(cartes, q) {
  const cherches = mots(saisie(q));
  if (!cherches.length) return [];
  const score = c => indexer(c).nom.startsWith(cherches[0]) ? 0 : 1;
  return cartes.filter(c => {
    const x = indexer(c);
    return cherches.every(m => x.num === sansZeros(m) || x.chiffres === sansZeros(m) || x.colles.includes(sansZeros(m)) || (m.includes('/') ? x.complet === sansZeros(m) : x.mots.some(t => /^\d+$/.test(m) ? t === m : t.startsWith(m))));
  }).sort((a, b) => score(a) - score(b) || (indexer(a).nom < indexer(b).nom ? -1 : indexer(a).nom > indexer(b).nom ? 1 : 0));
}
