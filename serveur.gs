// Serveur de l'app, dans Google Apps Script sur le compte pokegrapplercorp@gmail.com : envoie le CSV par mail.
// Installation : script.google.com > Nouveau projet > coller ce fichier.
// Déployer > Nouveau déploiement > Application Web, « Exécuter en tant que : Moi », « Accès : Tout le monde ». L'URL va dans SERVEUR (template.html).
// L'URL est publique : rien de ce qui est reçu n'est repris sans contrôle, pour que personne n'envoie son propre message depuis cette adresse.
const MAILS_MAX = 5; // par adresse et par tranche de 6 h

function doPost(e) {
  let rep;
  try { rep = envoyer(JSON.parse(e.postData.contents)); } catch (err) { rep = { erreur: err.message }; }
  return ContentService.createTextOutput(JSON.stringify(rep)).setMimeType(ContentService.MimeType.JSON);
}

// shortcut: compteur approximatif si plusieurs envois tombent en même temps, à remplacer par une vraie base si l'app grandit
function limiter(nom, max, message) {
  const cache = CacheService.getScriptCache(), cle = nom + ':' + Math.floor(Date.now() / 21600000), n = +(cache.get(cle) || 0);
  if (n >= max) throw new Error(message);
  cache.put(cle, String(n + 1), 21600);
}

const esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

const SITE = 'https://easylist.pokegrapplercorp.workers.dev/', IMPORT = 'https://www.whatnot.com/dashboard/inventory';
// Mode d'emploi du CSV, le même que dans l'app, avec les noms de boutons de Whatnot. Images : aide-1.png à aide-3.png sur le site, remplaçables sans toucher à ce script
const ETAPES = ['Sur un ordinateur, ouvre l’inventaire de ton portail vendeur Whatnot. L’import n’existe pas dans l’app.', 'Clique sur « Importer au format CSV ».',
  'Choisis le fichier joint à ce mail, puis clique sur « Importer ».', 'Tes cartes arrivent en brouillons : vérifie-les, puis publie-les.'];
const LIGNES_MAX = 12; // Gmail coupe les mails trop longs : au-delà, les cartes sont seulement comptées

function envoyer(d) {
  const email = String(d.email || '').trim().toLowerCase(), csv = String(d.csv || '');
  if (email.length > 254 || !/^[^\s@,;:<>"()]+@[^\s@,;:<>"()]+\.[^\s@,;:<>"()]+$/.test(email)) throw new Error('adresse mail invalide');
  if (!/^([a-z0-9_-]{2,30}_export_[0-3]\d[01]\d|whatnot_\d{4}-\d\d-\d\d)_\d{1,4}\.csv$/.test(d.nom)) throw new Error('nom de fichier invalide');
  if (csv.length > 1000000 || csv.indexOf('\uFEFFCatégorie,Sous-catégorie,Titre,') !== 0) throw new Error('CSV invalide');
  const lignes = Utilities.parseCsv(csv.slice(1)).slice(1);
  if (!lignes.length || lignes.length > 1000 || lignes.some(function (l) { return l.length !== 21 || !(+l[6] > 0); })) throw new Error('CSV invalide');
  if (MailApp.getRemainingDailyQuota() < 1) throw new Error('limite de mails du jour atteinte');
  limiter('mail:' + email, MAILS_MAX, 'trop d’envois vers cette adresse, réessaie dans quelques heures');

  const photo = function (l) { return /^https:\/\/kgxxqzmpqseaukqybikt\.supabase\.co\/storage\/v1\/object\/public\/photos\/[\w\/.-]+$/.test(l[13]) ? l[13] : ''; };
  const image = function (l, largeur, haut) { return '<img src="' + photo(l) + '" alt="" width="' + largeur + '" height="' + haut + '" style="display:block;object-fit:cover;border-radius:8px">'; };
  const euros = function (n) { return String(Math.round(n * 100) / 100).replace('.', ',') + '&nbsp;€'; };
  const total = lignes.reduce(function (s, l) { return s + +l[6]; }, 0), pluriel = lignes.length > 1 ? 's' : '';
  const compte = lignes.length + ' carte' + pluriel, reste = lignes.length - LIGNES_MAX;
  const vedettes = lignes.filter(photo).sort(function (a, b) { return b[6] - a[6]; }).slice(0, 3); // les plus chères en tête du mail
  const etiquette = 'display:inline-block;background:#ffe03a;color:#11132b;font-weight:800;border-radius:7px;white-space:nowrap;';
  const rangs = lignes.slice(0, LIGNES_MAX).map(function (l) {
    const titre = l[2].replace(/\S+\.\S{2,}|\S*:\/\/\S*/g, '').slice(0, 120); // pas d'adresse web dans le mail
    return '<tr><td width="58" style="padding:10px 0;border-top:1px solid #e3e5f0">' + (photo(l) ? image(l, 46, 64) : '') + '</td><td style="padding:10px 8px;border-top:1px solid #e3e5f0;font-weight:600;line-height:1.35">' + esc(titre) + '</td><td align="right" style="padding:10px 0;border-top:1px solid #e3e5f0"><span style="' + etiquette + 'padding:5px 9px">' + euros(+l[6]) + '</span></td></tr>';
  }).join('');
  const etapes = ETAPES.map(function (t, i) {
    return '<tr><td width="42" valign="top" style="padding:10px 0"><div style="width:30px;height:30px;line-height:30px;border-radius:15px;background:#2233d6;color:#fff;font-weight:800;text-align:center">' + (i + 1) + '</div></td><td style="padding:14px 0 10px;line-height:1.45">' + t + (i ? '<img src="' + SITE + 'aide-' + i + '.png" alt="" width="100%" style="display:block;max-width:440px;margin-top:12px;border-radius:12px">' : '') + '</td></tr>';
  }).join('');
  const table = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:15px">';
  const html = '<div style="background:#eff0f8;padding:20px 10px;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Helvetica,Arial,sans-serif;font-size:15px;color:#11132b"><div style="max-width:560px;margin:0 auto;background:#fff;border-radius:20px;overflow:hidden">'
    + '<div style="background:#2233d6;color:#fff;padding:28px 24px;text-align:center"><div style="font-size:16px;font-weight:800;letter-spacing:-.3px">EasyList</div>'
    + (vedettes.length ? '<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:22px auto 0"><tr>' + vedettes.map(function (l) { return '<td style="padding:0 5px">' + image(l, 92, 128) + '</td>'; }).join('') + '</tr></table>' : '')
    + '<h1 style="font-size:30px;line-height:1.1;letter-spacing:-1px;margin:22px 0 12px;color:#fff">' + (pluriel ? 'Tes ' + compte + ' sont prêtes' : 'Ta carte est prête') + '</h1><span style="' + etiquette + 'font-size:20px;padding:7px 13px">' + euros(total) + '</span><div style="margin-top:8px;color:#d5d9ff">de prix de départ</div></div>'
    + '<div style="padding:24px"><p style="margin:0 0 16px;line-height:1.5">Ton fichier <b>' + esc(d.nom) + '</b> est en pièce jointe. Il ne reste qu’à l’importer dans Whatnot, depuis un ordinateur.</p>'
    + '<a href="' + IMPORT + '" style="display:block;background:#2233d6;color:#fff;text-decoration:none;font-weight:700;font-size:17px;text-align:center;padding:16px;border-radius:12px">Ouvrir mon inventaire Whatnot</a>'
    + '<h2 style="font-size:20px;letter-spacing:-.4px;margin:32px 0 10px">Dans ce fichier</h2>' + table + rangs + '</table>'
    + (reste > 0 ? '<p style="margin:0;padding:12px 0;border-top:1px solid #e3e5f0;color:#5b5f7d">Et ' + reste + (reste > 1 ? ' autres cartes, toutes' : ' autre carte, elle aussi') + ' dans le fichier.</p>' : '')
    + '<h2 style="font-size:20px;letter-spacing:-.4px;margin:32px 0 6px">Que faire du fichier CSV ?</h2>' + table + etapes + '</table>'
    + '<p style="margin:28px 0 0;padding-top:16px;border-top:1px solid #e3e5f0;font-size:13px;line-height:1.5;color:#5b5f7d">Ce mail était dans tes spams ? Marque-le comme « non spam » pour recevoir les prochains normalement.<br>Tu le reçois car ton adresse a été saisie dans <a href="' + SITE + '" style="color:#2233d6">EasyList</a>. Si ce n’est pas toi, ignore-le.</p></div></div></div>';
  MailApp.sendEmail({ to: email, name: 'EasyList', subject: (pluriel ? 'Tes ' + compte + ' sont prêtes' : 'Ta carte est prête') + ' pour Whatnot',
    body: compte + ', ' + euros(total).replace('&nbsp;', ' ') + ' de prix de départ. Le fichier ' + d.nom + ' est en pièce jointe.\n\nQue faire du fichier CSV ?\n' + ETAPES.map(function (t, i) { return (i + 1) + '. ' + t; }).join('\n') + '\n\n' + IMPORT,
    htmlBody: html, attachments: [Utilities.newBlob(csv, 'text/csv', d.nom)] });
  return { ok: true };
}
