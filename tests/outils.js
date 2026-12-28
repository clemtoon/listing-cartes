// Commun aux tests dans le navigateur : sert le dossier comme Cloudflare (liste de .assetsignore), ouvre un iPhone simulé avec un compte et une base factices.
// node tests/<nom>.js (demande le paquet playwright). Sort en erreur au premier « RATÉ ».
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const R = path.join(__dirname, '..'), servis = fs.readFileSync(path.join(R, '.assetsignore'), 'utf8').split('\n');
const ok = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript' };
const lire = f => fs.readFileSync(path.join(R, f));
const dit = (nom, vrai) => { console.log((vrai ? 'ok   ' : 'RATÉ ') + nom); if (!vrai) process.exitCode = 1; };

// page : (fichier) => contenu, pour servir autre chose que le disque ; null : connexion coupée
async function serveur(page = lire) {
  const s = http.createServer(async (q, r) => {
    let f = q.url.split('?')[0].slice(1) || 'index.html';
    if (!f.includes('.')) f += '.html';
    if (!servis.includes('!' + f)) { r.statusCode = 404; return r.end(); }
    const contenu = f.endsWith('.html') ? page(f) : lire(f);
    if (contenu === null) return q.socket.destroy();
    r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream');
    r.end(contenu);
  });
  await new Promise(o => s.listen(0, o));
  return 'http://localhost:' + s.address().port;
}

// Une photo de carte posée sur une table, un peu de travers, montrée par la fausse caméra (une image .mjpeg suffit)
async function filmer(image) {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 720, height: 1280 } }), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'camera-')), 'photo.mjpeg');
  await p.setContent(`<body style="margin:0;height:1280px;background:#8a6a4a;display:grid;place-items:center"><img src="${image}" style="width:500px;transform:rotate(2deg)">`);
  await p.waitForFunction(() => document.images[0].complete && document.images[0].naturalWidth);
  await p.screenshot({ path: f, type: 'jpeg', quality: 90 });
  await b.close();
  return f;
}

async function navigateur(camera) {
  return chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', ...(camera ? ['--use-file-for-fake-video-capture=' + camera] : [])] });
}

// compte : null pour arriver sur l'écran de connexion. Toute erreur de l'app fait échouer le test
async function telephone(b, { compte = { premium: true }, ...options } = {}) {
  const c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, deviceScaleFactor: 1, ...options }), p = await c.newPage();
  p.setDefaultTimeout(20000);
  p.on('pageerror', e => dit('erreur dans la page : ' + e.message, false));
  p.on('console', m => /Content Security Policy/.test(m.text()) && dit('bloqué par la barrière : ' + m.text().slice(0, 200), false));
  p.on('dialog', d => { dit('boîte du navigateur : ' + d.message(), false); d.accept(); });
  if (compte) await p.addInitScript(x => localStorage.getItem('session') || localStorage.setItem('session', JSON.stringify({ id: 'd', nom: 'jean', jeton: 'x', relance: 'r', fin: Date.now() + 1e9, ...x })), compte);
  await p.route('**/auth/v1/**', r => r.fulfill({ headers: ok, json: { access_token: 'x', refresh_token: 'r', expires_in: 3600, user: { id: 'd', email: 'jean@testeur.invalid', app_metadata: { testeur: true } } } }));
  await p.route('**/rest/v1/**', r => r.fulfill({ status: r.request().method() === 'GET' ? 200 : 201, headers: ok, json: [] }));
  await p.route('**/storage/v1/**', r => r.fulfill({ headers: ok, json: {} }));
  return p;
}

// Un test qui se bloque échoue au lieu de tourner sans fin
const lancer = f => {
  setTimeout(() => { console.log('RATÉ trop long'); process.exit(1); }, 150000);
  f().then(() => process.exit(), e => { console.log('RATÉ', e.message); process.exit(1); });
};
module.exports = { ok, lire, dit, serveur, filmer, navigateur, telephone, lancer };
