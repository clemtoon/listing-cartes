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
  'le site': async () => { for (const [page, contenu] of [['', 'const VERSION'], ['beta', 'const VERSION'], ['us', 'const VERSION'], ['us-beta', 'const VERSION'], ['admin', 'testeurs'], ['cartes.js', 'CATALOGUE'], ['cartes-en.js', 'CATALOGUE_EN'], ['cartes-zh.js', 'CATALOGUE_ZH']]) { const r = await demander(SITE + page); verifier(r.code === 200 && r.texte.includes(contenu), r); } },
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
  // Supabase lance les robots (private.lancer_robot). S'il s'arrête, ou si sa clé GitHub ne vaut plus rien, le lancement de secours de GitHub finit par passer ici
  'l’horloge des robots': async () => {
    if (!process.env.GH_TOKEN) return;
    const r = await demander(`https://api.github.com/repos/${process.env.GH_REPO}/actions/workflows/alertes.yml/runs?event=workflow_dispatch&per_page=1`, { headers: { authorization: 'Bearer ' + process.env.GH_TOKEN, 'user-agent': 'EasyList' } });
    verifier(r.code === 200, r);
    const heures = (Date.now() - new Date(JSON.parse(r.texte).workflow_runs[0]?.created_at || 0)) / 36e5;
    if (heures > 3) throw new Error(`Supabase n'a plus lancé les robots depuis ${Math.floor(heures)} h (clé GitHub « github_robots » expirée ?)`);
  },
  // Un faux jeton doit être refusé par Supabase, à travers le script. « nom de fichier » : réponse du script d'avant ce contrôle
  'l’envoi du CSV par mail': async () => { const r = await demander(SERVEUR, { method: 'POST', body: '{"email":"surveillance@testeur.invalid","jeton":"faux"}' }); verifier(/reconnecte-toi|nom de fichier invalide/.test(r.texte), r); },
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
