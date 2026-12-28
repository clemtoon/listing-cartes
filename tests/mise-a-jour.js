// Une page déjà ouverte passe seule à la nouvelle version, sans jamais couper le vendeur dans ce qu'il fait
const { dit, lire, serveur, navigateur, telephone, lancer } = require('./outils.js'), barriere = require('../barriere.js');
const futur = f => barriere((lire(f) + '').replace(/const VERSION = "[^"]+"/, 'const VERSION = "2090-01-01T00:00:00.000Z"'));
lancer(async () => {
  const b = await navigateur();
  const cas = async (nom, f) => {
    const s = { page: lire }, U = await serveur(x => s.page(x));
    const ouvrir = async chemin => { const p = await telephone(b); await p.goto(U + chemin); await p.waitForFunction(() => typeof ongletActif !== 'undefined' && ongletActif); await p.waitForTimeout(400); return p; };
    try { dit(nom, await f(s, ouvrir, U) !== false); } catch (e) { dit(nom + ' : ' + e.message.split('\n')[0], false); }
  };
  const reveil = p => p.evaluate(() => { verifiee = 0; document.dispatchEvent(new Event('visibilitychange')); });
  const neuve = p => p.waitForFunction(() => typeof VERSION !== 'undefined' && VERSION.startsWith('2090')), version = p => p.evaluate(() => VERSION.slice(0, 4));
  // Ce que les vendeurs ont aujourd'hui sur leur téléphone doit savoir passer à ce qu'on s'apprête à publier
  const enLigne = await fetch('https://easylist.pokegrapplercorp.workers.dev/').then(r => r.text()), date = t => (t + '').match(/const VERSION = "([^"]+)"/)[1];
  await Promise.all([
    cas('la version en ligne passe seule à celle-ci', async (s, ouvrir) => {
      if (date(enLigne) >= date(lire('index.html'))) return;
      s.page = () => enLigne; const p = await ouvrir('/'); s.page = lire; await reveil(p); await p.waitForFunction(d => typeof VERSION !== 'undefined' && VERSION === d, date(lire('index.html')));
    }),
    cas('réseau absent au réveil : retente et y arrive', async (s, ouvrir, U) => { const p = await ouvrir('/'); let pannes = 2; s.page = f => pannes-- > 0 ? null : futur(f); await reveil(p); await neuve(p); await p.waitForTimeout(400); return !p.url().includes('?'); }),
    cas('photo en cours : attend la fin', async (s, ouvrir) => {
      const p = await ouvrir('/beta'); await p.click('#scanner'); await p.waitForFunction(() => $('video').videoWidth); await p.click('#declic'); await p.waitForTimeout(500);
      s.page = futur; await reveil(p); await p.waitForTimeout(1500); if (await version(p) === '2090' || await p.evaluate(() => photos.length) !== 1) return false;
      await p.goBack(); await p.waitForTimeout(500); await reveil(p); await neuve(p);
    }),
    cas('retour en cours d’écriture gardé', async (s, ouvrir) => { const p = await ouvrir('/'); await p.click('#onglet-retours'); await p.fill('#texte', 'un bug'); s.page = futur; await reveil(p); await p.waitForTimeout(1500); return await p.inputValue('#texte') === 'un bug'; }),
    cas('serveur qui hésite entre deux versions : pas de boucle', async (s, ouvrir) => { let n = 0; s.page = f => n++ % 2 ? futur(f) : lire(f); await ouvrir('/').catch(() => {}); n = 0; await new Promise(o => setTimeout(o, 2500)); return n < 6; }),
    cas('ne revient jamais à une version plus ancienne', async (s, ouvrir) => { s.page = futur; const p = await ouvrir('/'); s.page = lire; await reveil(p); await p.waitForTimeout(1500); return await version(p) === '2090'; }),
    cas('une version cassée peut se remplacer', async (s, ouvrir, U) => {
      s.page = f => barriere((lire(f) + '').replace('const CARTES = deplier', 'throw 1; const CARTES = deplier')); const p = await (await b.newContext()).newPage(); await p.goto(U + '/');
      s.page = futur; await reveil(p); await neuve(p);
    }),
  ]);
});
