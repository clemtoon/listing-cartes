// node tests/alertes.js : le site, la connexion, les prix et l'envoi du CSV répondent-ils ? Une ligne « ok » ou « PANNE » par service, lue par .github/workflows/alertes.yml
// Ni compte ni mail : un mauvais mot de passe et un envoi vide doivent être refusés proprement, ce qui prouve que le serveur et la base répondent.
const fs = require('fs'), path = require('path'), lire = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const { SUPABASE, CLE, lireCote } = new Function(lire('session.js').match(/^const SUPABASE.*$/m)[0] + lire('core.js') + 'return { SUPABASE, CLE: CLE_PUBLIQUE, lireCote };')();
const SERVEUR = lire('template.html').match(/https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec/)[0];
// ESSAI : une adresse qui n'existe pas, pour vérifier que l'alerte part et arrive
const SITE = 'https://easylist.pokegrapplercorp.workers.dev/' + (process.env.ESSAI === 'true' ? 'essai-de-panne/' : '');

const demander = async (url, options) => { const r = await fetch(url, { signal: AbortSignal.timeout(30000), ...options }); return { url, code: r.status, texte: await r.text() }; };
const verifier = (vrai, r) => { if (!vrai) throw new Error(`${new URL(r.url).host}${new URL(r.url).pathname.slice(0, 40)} répond ${r.code}`); };
const SERVICES = {
  'le site': async () => { for (const [page, contenu] of [['', 'const VERSION'], ['beta', 'const VERSION'], ['us', 'const VERSION'], ['us-beta', 'const VERSION'], ['admin', 'testeurs'], ['cartes.js', 'CATALOGUE'], ['cartes-en.js', 'CATALOGUE_EN']]) { const r = await demander(SITE + page); verifier(r.code === 200 && r.texte.includes(contenu), r); } },
  'la connexion et les listes': async () => {
    const apikey = CLE, r = await demander(SUPABASE + '/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey, 'content-type': 'application/json' }, body: '{"email":"surveillance@testeur.invalid","password":"mauvais"}' });
    verifier(r.texte.includes('invalid_credentials') || r.code === 429, r);
    const l = await demander(SUPABASE + '/rest/v1/lots?select=id&limit=1', { headers: { apikey } });
    verifier(l.texte.includes('42501'), l); // « permission denied » : c'est la base qui parle
  },
  'les prix': async () => {
    const r = await Promise.all(['base1-4', 'sv03.5-006'].map(c => demander('https://api.tcgdex.net/v2/fr/cards/' + c)));
    r.forEach(x => verifier(x.code === 200, x));
    const fiches = r.map(x => JSON.parse(x.texte));
    if (!fiches.some(f => lireCote(f, '') > 0)) throw new Error('TCGdex ne donne plus de prix');
    if (!fiches.some(f => Object.values(f.pricing?.tcgplayer || {}).some(x => x?.marketPrice > 0))) throw new Error('TCGdex ne donne plus de prix en dollars');
    const jours = Math.min(...fiches.map(f => (Date.now() - new Date(f.pricing?.cardmarket?.updated)) / 864e5 || 0));
    if (jours > 5) throw new Error(`prix Cardmarket arrêtés depuis ${Math.floor(jours)} jours chez TCGdex`);
  },
  'l’envoi du CSV par mail': async () => { const r = await demander(SERVEUR, { method: 'POST', body: '{}' }); verifier(r.texte.includes('adresse mail invalide'), r); },
};

(async () => {
  const pause = +process.env.PAUSE || 30000;
  await Promise.all(Object.entries(SERVICES).map(async ([nom, test]) => {
    let erreur;
    // Trois échecs en une minute : une coupure de quelques secondes ne réveille personne
    for (let k = 0; k < 3; k++) {
      if (k) await new Promise(ok => setTimeout(ok, pause));
      try { await test(); return console.log(`ok\t${nom}`); } catch (e) { erreur = e; }
    }
    console.log(`PANNE\t${nom}\t${(erreur.cause?.code || erreur.message).replace(/\s+/g, ' ')}`);
  }));
})();
