// Serveur de l'app, dans Google Apps Script sur le compte pokegrapplercorp@gmail.com : héberge les photos et envoie le CSV par mail.
// Installation : script.google.com > Nouveau projet > coller ce fichier. Paramètres du projet > Propriétés du script : IMGBB_KEY.
// Déployer > Nouveau déploiement > Application Web, « Exécuter en tant que : Moi », « Accès : Tout le monde ». L'URL va dans SERVEUR (template.html).
// L'URL est publique : rien de ce qui est reçu n'est repris sans contrôle, pour que personne n'envoie son propre message depuis cette adresse.
const PHOTOS_MAX = 1500, MAILS_MAX = 5; // par tranche de 6 h : photos au total, mails par adresse

function doPost(e) {
  let rep;
  try {
    const d = JSON.parse(e.postData.contents);
    rep = d.photo ? { url: heberger(d.photo) } : envoyer(d);
  } catch (err) { rep = { erreur: err.message }; }
  return ContentService.createTextOutput(JSON.stringify(rep)).setMimeType(ContentService.MimeType.JSON);
}

// shortcut: compteur approximatif si plusieurs envois tombent en même temps, à remplacer par une vraie base si l'app grandit
function limiter(nom, max, message) {
  const cache = CacheService.getScriptCache(), cle = nom + ':' + Math.floor(Date.now() / 21600000), n = +(cache.get(cle) || 0);
  if (n >= max) throw new Error(message);
  cache.put(cle, String(n + 1), 21600);
}

function heberger(photo) {
  if (typeof photo !== 'string' || !/^\/9j\/[A-Za-z0-9+\/=]+$/.test(photo) || photo.length > 4000000) throw new Error('photo JPEG attendue, 3 Mo maximum');
  limiter('photos', PHOTOS_MAX, 'trop de photos en ce moment, réessaie plus tard');
  const r = UrlFetchApp.fetch('https://api.imgbb.com/1/upload', { method: 'post', muteHttpExceptions: true,
    payload: { key: PropertiesService.getScriptProperties().getProperty('IMGBB_KEY'), image: photo } });
  if (r.getResponseCode() !== 200) throw new Error('hébergeur de photos indisponible (' + r.getResponseCode() + ' ' + (r.getContentText().match(/"message":"([^"]*)/) || ['', 'sans détail'])[1] + ')');
  return JSON.parse(r.getContentText()).data.url;
}

const esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

// Mode d'emploi du CSV, le même que dans l'app
const ETAPES = ['Sur un ordinateur, connecte-toi à whatnot.com (l’import n’existe pas dans l’app Whatnot).', 'Dans le Seller Hub, ouvre l’inventaire et choisis l’import depuis un CSV.',
  'Sélectionne le fichier joint à ce mail et valide.', 'Tes cartes arrivent en brouillons : vérifie-les, puis publie-les.'];

function envoyer(d) {
  const email = String(d.email || '').trim().toLowerCase(), csv = String(d.csv || '');
  if (email.length > 254 || !/^[^\s@,;:<>"()]+@[^\s@,;:<>"()]+\.[^\s@,;:<>"()]+$/.test(email)) throw new Error('adresse mail invalide');
  if (!/^whatnot_\d{4}-\d\d-\d\d_\d{1,4}\.csv$/.test(d.nom)) throw new Error('nom de fichier invalide');
  if (csv.length > 1000000 || csv.indexOf('\uFEFFCatégorie,Sous-catégorie,Titre,') !== 0) throw new Error('CSV invalide');
  const lignes = Utilities.parseCsv(csv.slice(1)).slice(1);
  if (!lignes.length || lignes.length > 1000 || lignes.some(function (l) { return l.length !== 21 || !(+l[6] > 0); })) throw new Error('CSV invalide');
  if (MailApp.getRemainingDailyQuota() < 1) throw new Error('limite de mails du jour atteinte');
  limiter('mail:' + email, MAILS_MAX, 'trop d’envois vers cette adresse, réessaie dans quelques heures');

  const total = lignes.reduce(function (s, l) { return s + +l[6]; }, 0);
  const rangs = lignes.map(function (l) {
    const titre = l[2].replace(/\S+\.\S{2,}|\S*:\/\/\S*/g, '').slice(0, 120); // pas d'adresse web dans le mail
    const photo = /^https:\/\/i\.ibb\.co\/[\w\/.-]+$/.test(l[13]) ? '<img src="' + l[13] + '" alt="" width="44" height="60" style="display:block;object-fit:cover;border-radius:5px">' : '';
    return '<tr><td style="padding:8px 0;width:56px;border-top:1px solid #e2e4ea">' + photo + '</td><td style="padding:8px;border-top:1px solid #e2e4ea">' + esc(titre) + '</td><td align="right" style="padding:8px 0;border-top:1px solid #e2e4ea;font-weight:700;white-space:nowrap">' + +l[6] + ' €</td></tr>';
  }).join('');
  const resume = lignes.length + (lignes.length > 1 ? ' cartes' : ' carte') + ', ' + total + ' € au départ';
  MailApp.sendEmail({ to: email, name: 'Whatupload', subject: 'Ton listing Whatnot est prêt', body: resume + '. Le CSV est en pièce jointe.\n\nQue faire du fichier CSV ?\n' + ETAPES.map(function (t, i) { return (i + 1) + '. ' + t; }).join('\n'),
    htmlBody: '<div style="max-width:560px;margin:0 auto;padding:24px 16px;font-family:-apple-system,Segoe UI,Arial,sans-serif;font-size:15px;color:#12141c"><h1 style="font-size:24px;margin:0 0 4px">Ton listing est prêt</h1><p style="margin:0 0 20px;color:#5f6475">' + resume + '. Le CSV est en pièce jointe.</p><div style="background:#f3f4f7;border-radius:12px;padding:14px 16px;margin:0 0 20px"><b>Que faire du fichier CSV ?</b><ol style="margin:8px 0 0;padding-left:20px"><li style="margin:4px 0">' + ETAPES.join('</li><li style="margin:4px 0">') + '</li></ol></div><table role="presentation" width="100%" style="border-collapse:collapse;font-size:15px">' + rangs + '</table><p style="margin:24px 0 0;font-size:13px;color:#5f6475">Ce mail était dans tes spams ? Marque-le comme « non spam » pour recevoir les prochains normalement.<br>Tu reçois ce mail car ton adresse a été saisie dans l’app. Si ce n’est pas toi, ignore-le.</p></div>',
    attachments: [Utilities.newBlob(csv, 'text/csv', d.nom)] });
  return { ok: true };
}
