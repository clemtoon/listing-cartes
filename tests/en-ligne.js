// node tests/en-ligne.js : attend que le site serve exactement les fichiers d'ici (6 min au plus), puis vérifie que les fichiers internes n'y sont pas
const fs = require('fs'), path = require('path'), lire = f => fs.readFileSync(path.join(__dirname, '..', f)), U = 'https://easylist.pokegrapplercorp.workers.dev/';
const servis = (lire('.assetsignore') + '').split('\n').filter(l => l[0] === '!').map(l => l.slice(1));
const pareil = async f => { const r = await fetch(U + f.replace(/(index)?\.html$/, ''), { signal: AbortSignal.timeout(20000) }); return r.ok && Buffer.from(await r.arrayBuffer()).equals(lire(f)); };
(async () => {
  const fin = Date.now() + 360000;
  // Trois fois de suite : tous les serveurs de Cloudflare ne changent pas au même instant
  for (let suite = 0; suite < 3;) {
    const differents = (await Promise.all(servis.map(async f => await pareil(f).catch(() => false) ? null : f))).filter(Boolean);
    suite = differents.length ? 0 : suite + 1;
    if (Date.now() > fin) throw new Error('pas en ligne après 6 min : ' + differents.join(', '));
    if (suite < 3) await new Promise(o => setTimeout(o, 5000));
  }
  for (const f of ['comptes.sql', 'NOTES.md', 'template.html', 'build.js', 'tests/outils.js', '.git/config']) if ((await fetch(U + f)).ok) throw new Error('fichier interne publié : ' + f);
  console.log('ok   en ligne, identique à ce dossier');
})().catch(e => { console.log('RATÉ', e.message); process.exit(1); });
