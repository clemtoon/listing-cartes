// Un testeur malveillant met du code partout où il peut écrire : l'admin et l'app doivent l'afficher comme du texte. Et si un jour du code passait quand même, la barrière (barriere.js) le bloque
const { ok, dit, serveur, navigateur, telephone, lancer } = require('./outils.js');
const PIEGE = `<img src=x onerror="PIRATE=1"><script>PIRATE=1</script><svg onload="PIRATE=1"></svg><a href="javascript:PIRATE=1">clic</a><style>body{display:none}</style><iframe srcdoc="<script>parent.PIRATE=1</script>"></iframe>`, quand = new Date().toISOString();
const TABLEAU = { testeurs: [{ id: 't', nom: PIEGE, mdp: PIEGE, livraison: PIEGE, vu: quand, jours: [1], cartes: 1, exports: 0, exports7: 0 }], erreurs: [{ qui: PIEGE, detail: PIEGE, quand }], manquantes: [{ titre: PIEGE, fois: 2 }], octets: 0 };
lancer(async () => {
  const U = await serveur(), b = await navigateur();
  await Promise.all([['/admin', ['#retours', '#testeurs', '#erreurs', '#manquantes']], ['/', ['#mes-retours']]].map(async ([page, zones]) => {
    const p = await telephone(b);
    await p.route('**/rest/v1/**', r => { const u = r.request().url(); r.fulfill({ headers: ok, json: u.includes('admin_tableau') ? TABLEAU : u.includes('/retours') ? [{ id: 1, qui: 't', genre: 'probleme', texte: PIEGE, contexte: PIEGE, quand, traite: false }] : [] }); });
    await p.goto(U + page); if (page === '/') await p.click('#onglet-retours');
    await p.waitForFunction(z => z.every(s => document.querySelector(s).textContent.includes('<img src=x')), zones);
    dit(page + ' : code affiché comme du texte, jamais exécuté', await p.evaluate(z => typeof PIRATE === 'undefined' && document.body.offsetHeight > 0 && !document.querySelector(z.map(s => `${s} :is(img, script, iframe, style, a)`).join()), zones));
    // Pire cas : le même code inséré comme du vrai HTML
    p.removeAllListeners('console'); let bloques = 0; p.on('console', m => { bloques += /Content Security Policy/.test(m.text()); });
    await p.evaluate(x => { const d = document.createElement('div'); d.innerHTML = x.replace(/<style>.*?<\/style>/, ''); document.body.append(d); const s = document.createElement('script'); s.textContent = 'PIRATE=1'; document.body.append(s); fetch('https://example.com/vol').catch(() => {}); d.querySelector('a').click(); }, PIEGE);
    await p.waitForTimeout(800); dit(page + ' : la barrière bloque le code qui passerait', bloques >= 4 && await p.evaluate(() => typeof PIRATE === 'undefined'));
  }));
});
