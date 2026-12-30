// Le parcours du vendeur dans l'app classique : chercher, photographier, corriger les prix, exporter
const { ok, dit, serveur, navigateur, telephone, lancer } = require('./outils.js');
lancer(async () => {
  const U = await serveur(), b = await navigateur(), p = await telephone(b, { compte: {} }), lots = [], photos = {};
  let mails = 0;
  // Fausse base, avec la règle de version de comptes.sql
  await p.route('**/rest/v1/**', r => {
    const q = r.request(), u = q.url(), d = q.postDataJSON(), id = u.match(/id=eq\.([^&]+)/)?.[1];
    if (!u.includes('/lots')) return r.fulfill({ status: 200, headers: ok, json: u.includes('retours') && q.method() === 'GET' ? [{ texte: 'Le prix saute', traite: true, quand: '2026-12-20' }] : null });
    if (q.method() === 'POST') { lots.push(d); return r.fulfill({ status: 201, headers: ok, body: '' }); }
    let rep = lots.filter(l => id ? l.id === id : u.includes('not.is.null') ? l.exporte : !l.exporte);
    if (q.method() === 'PATCH') { rep = rep.filter(l => l.version === +u.match(/version=eq\.(\d+)/)[1]); rep.forEach(l => Object.assign(l, d)); }
    r.fulfill({ headers: ok, json: rep.map(l => ({ ...l, nb: l.cartes.length })) });
  });
  await p.route('**/storage/v1/**', async r => {
    const k = r.request().url().split('/').pop();
    if (r.request().method() === 'POST') { photos[k] = r.request().postDataBuffer(); return r.fulfill({ headers: ok, json: {} }); }
    r.fulfill({ headers: ok, contentType: 'image/jpeg', body: photos[k] });
  });
  await p.route('**/script.google.com/**', r => { mails++; r.fulfill({ headers: ok, json: { ok: true } }); });
  await p.goto(U); await p.waitForSelector('#q', { state: 'visible' }); await p.waitForTimeout(500);

  const camera = () => p.waitForFunction(() => $('video').videoWidth);
  const ajouter = async q => {
    await p.fill('#q', q); await p.click('.choix >> nth=0'); await camera();
    const n = await p.evaluate(() => liste.length);
    await p.click('#declic'); await p.waitForTimeout(600); await p.click('#declic');
    await p.waitForFunction(n => liste.length === n + 1 && !carte && $('fiche').hidden, n);
  };
  await p.click('#langues [data-l=ja]'); await p.waitForTimeout(700);
  const image = l => p.evaluate(l => document.querySelector(`#langues [data-l=${l}] canvas`).toDataURL(), l), jp = await image('ja'), fr = await image('fr'); await p.waitForTimeout(300);
  dit('le vent souffle sur la langue choisie seulement', await image('ja') !== jp && await image('fr') === fr);
  await p.click('#langues [data-l=fr]');

  await p.fill('#q', 'ectoplasma'); await p.click('.choix >> nth=1'); await camera(); await p.waitForTimeout(500);
  await p.click('#fermer'); await p.waitForFunction(() => $('fiche').hidden);
  dit('annuler garde la recherche', await p.inputValue('#q') === 'ectoplasma');
  await p.click('.choix >> nth=0'); await p.waitForTimeout(60); await p.goBack(); await p.waitForTimeout(80); await p.evaluate(() => ouvrir(CARTES[0])); await p.waitForFunction(() => !$('fiche').hidden && !$('fiche').inert && !!flux);
  dit('rouvrir pendant la fermeture', true);
  await p.click('#fermer'); await p.waitForFunction(() => $('fiche').hidden && !flux);
  await p.click('#effacer'); dit('croix efface la recherche', await p.isVisible('#accueil'));

  await ajouter('ectoplasma fossile'); dit('ajout vide la recherche', await p.inputValue('#q') === '');
  await ajouter('dracaufeu 006/165'); await ajouter('pikachu 025/165');
  await p.click('#onglet-liste'); await p.waitForTimeout(700); await p.evaluate(() => taire()); await p.waitForTimeout(400);

  const prix = () => p.locator('.ligne .prix input').first().inputValue().then(Number), plus = p.locator('.ligne .prix button').nth(1);
  const avant = await prix(); await plus.click(); dit('+1 au toucher', await prix() === avant + 1);
  const z = await plus.boundingBox(); await p.mouse.move(z.x + 20, z.y + 20); await p.mouse.down(); await p.waitForTimeout(1200); await p.mouse.up();
  const v = await prix(); await p.waitForTimeout(400); dit('appui long, puis arrêt', v > avant + 3 && await prix() === v);
  const juste = async nom => { await p.waitForTimeout(800); const [a, c] = await p.evaluate(() => [$('total').textContent, euros(liste.reduce((s, x) => s + +x.l[6], 0))]); dit(nom, a === c); };
  await juste('total exact');

  const ordre = () => p.evaluate(() => liste.map(x => x.id).join()), o = await ordre();
  await p.click('.suppr >> nth=1'); await p.waitForFunction(() => liste.length === 2); await p.click('#msg button'); await p.waitForTimeout(600);
  dit('annuler remet la carte à sa place', await ordre() === o);
  await p.click('#taux [data-t="80"]'); await juste('total exact à 80 %');
  await p.click('#vider'); await p.click('#accord-non'); await p.waitForFunction(() => !$('accord').open);
  dit('annuler garde la liste', await p.evaluate(() => liste.length === 3));

  await p.click('#export'); await p.waitForTimeout(500); await p.mouse.click(190, 60); await p.waitForFunction(() => !$('envoi').open); dit('toucher à côté ferme', true);
  await p.click('#export'); await p.fill('#email', 'a@b.fr'); await p.click('#envoyer'); await p.waitForFunction(() => !liste.length && !$('envoi').open); await p.waitForSelector('#mes-lots li');
  for (let k = 0; k < 20 && !lots.some(l => l.exporte); k++) await p.waitForTimeout(250); // le lot part en ligne juste après
  dit('export', mails === 1 && lots.some(l => l.exporte && l.cartes.length === 3));
  await p.click('#mes-lots button >> nth=1'); await p.waitForFunction(() => liste.length === 3);
  // Renvoi lent d'un vieux lot, feuille fermée, puis export de la liste : la liste ne doit pas être rangée sans avoir été envoyée
  let finir; await p.route('**/script.google.com/**', async r => { await new Promise(o => { finir = o; }); mails++; r.fulfill({ headers: ok, json: { ok: true } }); }, { times: 1 });
  await p.click('#mes-lots button >> nth=0'); await p.waitForFunction(() => $('envoi').open); await p.click('#envoyer'); await p.waitForTimeout(400); const bloque = await p.isDisabled('#telecharger');
  await p.mouse.click(190, 60); await p.waitForFunction(() => !$('envoi').open); await p.click('#export'); await p.waitForFunction(() => $('msg').textContent.includes('déjà en cours')); finir(); await p.waitForFunction(() => $('msg').textContent.includes('CSV envoyé'));
  dit('export pendant un renvoi : la liste reste', bloque && mails === 2 && await p.evaluate(() => liste.length === 3 && !$('envoyer').disabled && !$('telecharger').disabled));
  await p.click('#vider'); await p.click('#accord-oui'); await p.waitForFunction(() => !liste.length && !$('accord').open); dit('vider la liste', true);
  await p.click('#onglet-ajout'); await p.fill('#q', 'carte introuvable'); await p.click('#absente'); await p.fill('#s-nom', 'Mew'); await p.fill('#s-set', 'Rare'); await p.fill('#s-num', '8');
  const note = p.waitForRequest(r => r.url().includes('/evenements') && r.postData()?.includes('[main]'), { timeout: 15000 });
  await p.click('#saisie button'); await camera(); await p.click('#declic'); await p.waitForTimeout(600); await p.click('#declic'); await note; dit('carte saisie à la main signalée', true);
  await p.waitForFunction(() => $('fiche').hidden);
  // Cartes que TCGdex n'a pas : prix américain (ici à 80 %), et pas de prix par défaut pour une carte secrète qui n'en a aucun
  await p.route('**/cotes.json', r => r.fulfill({ json: { 'S6a-048': [7.5] } }));
  const us = async (q, texte, prix) => {
    await p.fill('#q', q); await p.click('.choix >> nth=0'); await p.waitForFunction(() => fiche); await camera();
    dit(q + ' : ' + texte, (await p.textContent('#cote')).startsWith(texte) && await p.inputValue('#prix-fiche input') === prix);
  };
  await p.click('#langues [data-l=ja]'); await us('noctali vmax 048/069', 'Prix US 7,50', '6'); await p.click('#fermer'); await p.waitForFunction(() => $('fiche').hidden && !flux);
  await us('noctali vmax 095/069', 'Pas de cote', '');
  await p.click('#declic'); await p.waitForTimeout(600); await p.click('#declic'); await p.waitForFunction(() => $('msg').textContent.includes('prix de départ')); dit('prix demandé avant d’ajouter', await p.evaluate(() => !liste.some(x => x.c.u)));
  await p.fill('#prix-fiche input', '900'); await p.click('#ajouter'); await p.waitForFunction(() => liste.some(x => x.c.u && +x.l[6] === 900) && $('fiche').hidden); dit('ajoutée une fois le prix donné', true);
  // Réseau coincé : la photo ne part jamais (délai ramené à 1 s), une autre carte doit pouvoir être ajoutée ensuite
  await p.evaluate(() => { const vrai = AbortSignal.timeout; AbortSignal.timeout = ms => vrai.call(AbortSignal, ms === 60000 ? 1000 : ms); $('q').value = ''; });
  await p.route('**/storage/v1/**', () => {}, { times: 1 }); const combien = await p.evaluate(() => liste.length);
  await p.click('#onglet-ajout'); await p.click('#langues [data-l=fr]'); await p.fill('#q', 'ectoplasma fossile'); await p.click('.choix >> nth=0'); await camera(); await p.click('#declic'); await p.waitForTimeout(300); await p.click('#ajouter');
  await p.waitForFunction(() => $('msg').textContent.includes('Photo non envoyée') && !occupe); await p.click('#msg'); await p.click('#fermer'); await p.waitForFunction(() => $('fiche').hidden && !flux);
  await ajouter('pikachu 025/165'); dit('photo coincée : la carte suivante passe', await p.evaluate(() => liste.length) === combien + 1);
  await p.click('#onglet-retours'); await p.fill('#texte', 'super'); await p.click('#envoyer-retour'); await p.waitForFunction(() => $('msg').textContent.includes('noté')); dit('retour envoyé', true);
});
