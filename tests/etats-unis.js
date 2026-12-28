// L'app américaine (/us) : anglais, dollars, modèle Whatnot « United States ». Et les cartes anglaises dans l'app française, chargées à la demande
const { ok, dit, serveur, navigateur, telephone, lancer } = require('./outils.js');
lancer(async () => {
  const U = await serveur(), b = await navigateur();
  const fiches = { 'base3-5': { tcgplayer: { 'unlimited-holofoil': { marketPrice: 218.33 }, '1st-edition-holofoil': { marketPrice: 725 } }, cardmarket: { trend: 118.16 } }, 'base1-4': { tcgplayer: { holofoil: { marketPrice: 1019.67 } } } };
  const prix = p => p.route('**/api.tcgdex.net/**', r => { const f = fiches[r.request().url().split('/').pop()]; r.fulfill(f ? { headers: ok, json: { pricing: f } } : { status: 404, headers: ok, json: {} }); });
  const chercher = async (p, q) => { await p.fill('#q', q); await p.click('.choix >> nth=0'); await p.waitForFunction(() => fiche && $('video').videoWidth); };
  const photos = async p => { await p.click('#declic'); await p.waitForTimeout(600); await p.click('#declic'); };
  await Promise.all([
    (async () => {
      const p = await telephone(b, { compte: { marche: 'us' } }), envois = [];
      await prix(p); await p.route('**/cotes-us.json', r => r.fulfill({ json: { 'S6a-095': [1100.5], 'en:xyp-XY05': [4.2] } }));
      await p.route('**/script.google.com/**', r => { envois.push(r.request().postDataJSON()); r.fulfill({ headers: ok, json: { ok: true } }); });
      await p.goto(U + '/'); await p.waitForURL(U + '/us'); await p.waitForSelector('#q', { state: 'visible' }); dit('compte américain : envoyé sur /us', true);
      await chercher(p, 'gengar fossil'); dit('prix du marché en dollars', (await p.textContent('#cote')).startsWith('Market $218.33') && await p.inputValue('#prix-fiche input') === '218');
      await p.click('#versions [data-v=ed1]'); dit('1st Edition : son propre prix', await p.inputValue('#prix-fiche input') === '725');
      await p.click('#etats button:text-is("LP")'); await photos(p); await p.waitForFunction(() => liste.length === 1 && $('fiche').hidden);
      await chercher(p, 'charizard base set 4/102'); dit('carte chère, version sans prix : à toi de le donner', await (async () => { await p.click('#versions [data-v=ed1]'); return (await p.textContent('#cote')).startsWith('No market price') && await p.inputValue('#prix-fiche input') === ''; })());
      await p.click('#fermer'); await p.waitForFunction(() => $('fiche').hidden && !flux);
      await chercher(p, 'xerneas xy05'); dit('promo sans prix chez TCGdex : TCGplayer', (await p.textContent('#cote')).startsWith('Market $4.20')); await p.click('#fermer'); await p.waitForFunction(() => $('fiche').hidden && !flux);
      await p.click('#langues [data-l=ja]'); await chercher(p, 'umbreon vmax 095/069'); dit('carte japonaise, nom anglais et prix en dollars', (await p.textContent('#cote')).startsWith('Market $1,100.50'));
      await photos(p); await p.waitForFunction(() => liste.length === 2 && $('fiche').hidden);
      await p.click('#onglet-liste'); await p.waitForFunction(() => $('total').textContent === '$1,826'); dit('total en dollars', true);
      await p.click('#export'); await p.fill('#email', 'joe@test.com'); await p.click('#envoyer'); await p.waitForFunction(() => !liste.length && !$('envoi').open);
      const lignes = envois[0].csv.slice(1).split(/\n(?=Trading Card Games)/);
      dit('CSV au modèle américain', lignes[0].startsWith('Category,Sub Category,Title,') && lignes[1].startsWith('Trading Card Games,Pokémon Cards,Gengar 5/62 - Fossil - 1st Edition,') && lignes[1].includes(',Auction,725,0-1 oz,TRUE,Not Hazmat,Light Played,') && lignes[2].includes('Umbreon VMAX 095/069 - S6a Eevee Heroes - Japanese'));
      const francais = await p.evaluate(() => { document.querySelectorAll('[hidden]').forEach(e => { e.hidden = false; }); return document.body.innerText.match(/[^\n]*([àâçèêëîïôùû]|é(?!mon))[^\n]*/g); });
      dit('aucun texte français' + (francais ? ' : ' + francais.join(' / ').slice(0, 300) : ''), !francais);
    })(),
    (async () => {
      const p = await telephone(b, { compte: null }); await p.goto(U + '/us'); await p.waitForSelector('#connecter', { state: 'visible' }); dit('connexion en anglais', await p.textContent('#connecter') === 'Log in');
      await p.fill('#identifiant', 'jean'); await p.fill('#mdp', 'x'); await p.click('#connecter'); await p.waitForURL(U + '/'); await p.waitForSelector('#q', { state: 'visible' }); dit('compte français : renvoyé sur l’app française', true);
      await prix(p); let charge = 0; p.on('request', r => { charge += r.url().includes('cartes-en.js'); });
      await p.reload(); await p.waitForSelector('#q', { state: 'visible' }); await p.waitForTimeout(500); dit('cartes anglaises pas chargées d’avance', !charge);
      await p.click('#langues [data-l=en]'); await p.waitForFunction(() => parLangue.length > 20000); await chercher(p, 'gengar fossil');
      dit('carte anglaise dans l’app française, en euros', /^Cote 118,16/.test(await p.textContent('#cote'))); await photos(p); await p.waitForFunction(() => liste.length === 1);
      dit('titre avec ANG', await p.evaluate(() => liste[0].l[2]) === 'Gengar 05/62 - Fossil - ANG');
      await p.reload(); await p.waitForFunction(() => parLangue.length > 20000); dit('langue retrouvée à la réouverture', charge === 2);
      await p.route('**/cartes-en.js*', r => r.abort()); await p.reload(); await p.waitForFunction(() => langue === 'fr' && parLangue.length > 20000 && $('msg').textContent.includes('non chargées')); dit('sans réseau : retour au français, avec un message', true);
    })(),
  ]);
});
