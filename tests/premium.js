// La bêta premium : page réservée, puis une carte française, une japonaise et une anglaise (app américaine) reconnues en photo et ajoutées
const { dit, serveur, filmer, navigateur, telephone, lancer, lire } = require('./outils.js');
const CARTES = new Function(lire('cartes.js') + '' + lire('cartes-en.js') + lire('core.js') + 'return deplier([...CATALOGUE, ...CATALOGUE_EN]);')();
lancer(async () => {
  const U = await serveur();
  await Promise.all([['fr', 'base3', '5'], ['ja', 'SV2a', '006'], ['en', 'sv03.5', '199']].map(async ([l, c, i]) => {
    const x = CARTES.find(x => x.l === l && x.c === c && x.i === i), b = await navigateur(await filmer(x.img.replace('/low.webp', '/high.webp').replace(/small$/, 'large')));
    if (l === 'fr') {
      const n = await telephone(b, { compte: {} }); await n.goto(U + '/beta'); await n.waitForSelector('#reserve', { state: 'visible' }); dit('non premium : page réservée', await n.isHidden('#q'));
      await n.goto(U + '/'); await n.waitForSelector('#q', { state: 'visible' }); dit('app classique : pas de bouton photo', await n.isHidden('#scanner'));
    }
    const p = await telephone(b, l === 'en' ? { compte: { premium: true, marche: 'us' } } : {}); await p.goto(U + '/beta'); // l'américain est envoyé sur /us-beta
    await p.waitForSelector('#scanner', { state: 'visible' }); await p.waitForTimeout(500);
    dit(l + ' : caméra éteinte au lancement', await p.evaluate(() => !flux));
    await p.click('#scanner'); await p.waitForFunction(() => $('video').videoWidth);
    if (l === 'ja') await p.click('#scan-langues [data-l=ja]');
    await p.waitForTimeout(500); await p.click('#declic'); await p.waitForFunction(() => propositions, null, { timeout: 60000 });
    dit(`${l} : ${x.n} reconnue en premier`, await p.evaluate(([c, i]) => propositions[0].c === c && propositions[0].i === i, [c, i]));
    await p.click('#declic'); await p.waitForTimeout(900); if (!await p.evaluate(() => !!carte)) await p.click('#propositions button >> nth=0');
    await p.click('#ajouter'); await p.waitForFunction(() => liste.length === 1); await p.waitForFunction(() => scan && !photos.length); dit(l + ' : ajoutée avec ses 2 photos, prête pour la suivante', await p.evaluate(() => liste[0].l.slice(13, 15).filter(Boolean).length === 2));
    await p.click('#declic'); await p.waitForTimeout(400); await p.click('#declic'); await p.waitForFunction(() => propositions, null, { timeout: 60000 }); await p.waitForTimeout(300);
    await p.click('#chercher'); await p.waitForTimeout(500); await p.fill('#q', x.n); await p.click('.choix >> nth=0'); await p.waitForTimeout(700);
    dit(l + ' : photos gardées si on cherche à la main', await p.evaluate(() => photos.length === 2));
  }));
});
