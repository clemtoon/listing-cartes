// Les cartes chinoises : bouton CN, chargées à la demande, prix des annonces, reconnues en photo. Rien à tester tant que cartes-zh.js n'est pas là (voir chinoises.js)
const { dit, serveur, filmer, navigateur, telephone, lancer, lire } = require('./outils.js'), fs = require('fs'), path = require('path');
if (!fs.existsSync(path.join(__dirname, '../cartes-zh.js'))) { console.log('ok   pas de cartes chinoises dans cette version'); process.exit(); }
lancer(async () => {
  const U = await serveur(), carte = new Function(lire('cartes-zh.js') + '' + lire('core.js') + 'return CATALOGUE_ZH.flatMap(deplierZh);')().find(c => c.c === '151C' && c.i === '006');
  const b = await navigateur(await filmer(carte.img.replace('/preview_', '/show_'))), p = await telephone(b), demandes = [];
  p.on('request', r => demandes.push(r.url())); const charge = () => demandes.some(u => u.includes('cartes-zh.js'));
  await p.goto(U + '/beta'); await p.waitForSelector('#q', { state: 'visible' }); await p.waitForTimeout(500); dit('cartes chinoises pas chargées d’avance', !charge());
  for (const width of [320, 390]) { await p.setViewportSize({ width, height: 700 }); dit(`en-tête à ${width} : rien ne se touche`, await p.evaluate(() => { const m = document.createRange(); m.selectNodeContents(document.querySelector('.marque')); const a = m.getBoundingClientRect(), [l, z] = ['#langues button', '.haut .aide'].map(s => document.querySelector(s).getBoundingClientRect()); return a.right + 4 <= l.left && document.querySelector('#langues').getBoundingClientRect().right <= z.left && z.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth; })); }
  await p.click('#langues [data-l=zh]'); await p.waitForFunction(() => parLangue.length > 12000); dit('chargées en touchant CN', charge());
  await p.fill('#q', '01-03/09'); dit('numéro de Gem Pack', /01-03\/09.*Gem Pack Vol\.1/.test(await p.textContent('.choix')));
  await p.fill('#q', 'dracaufeu 006/151'); await p.click('.choix >> nth=0'); await p.waitForFunction(() => /\d/.test($('cote').textContent)); dit('prix des annonces', (await p.textContent('#cote')).startsWith('Annonces '));
  await p.click('#fermer'); await p.waitForFunction(() => $('fiche').hidden); await p.fill('#q', '');
  await p.click('#scanner'); await p.waitForFunction(() => $('video').videoWidth); await p.waitForTimeout(500);
  dit('photo : les quatre langues tiennent', await p.evaluate(() => [...$('scan-langues').children].every(b => { const r = b.getBoundingClientRect(); return r.width && r.left >= 0 && r.right <= innerWidth; })));
  await p.click('#declic'); await p.waitForFunction(() => propositions, null, { timeout: 60000 }); dit('reconnue en photo', await p.evaluate(() => propositions[0].c.endsWith('151C') && propositions[0].i === '006'));
  await p.click('#declic'); await p.waitForTimeout(900); if (!await p.evaluate(() => !!carte)) await p.click('#propositions button >> nth=0');
  await p.click('#ajouter'); await p.waitForFunction(() => liste.length === 1); dit('titre Whatnot', /^Dracaufeu.* 006\/151 - Collect 151 - CHN$/.test(await p.evaluate(() => liste[0].l[2])));
});
