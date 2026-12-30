// Serveur de l'app, dans Google Apps Script sur le compte pokegrapplercorp@gmail.com : envoie le CSV par mail.
// Installation : script.google.com > Nouveau projet > coller ce fichier.
// Déployer > Nouveau déploiement > Application Web, « Exécuter en tant que : Moi », « Accès : Tout le monde ». L'URL va dans SERVEUR (template.html).
// Après une mise à jour : exécuter une fois doPost dans l'éditeur, pour accepter les autorisations demandées, puis Gérer les déploiements > Modifier > Nouvelle version.
// L'URL est publique : seul un testeur connecté peut envoyer un mail, et rien de ce qui est reçu n'est repris sans contrôle, pour que personne n'envoie son propre message depuis cette adresse.
const SUPABASE = 'https://kgxxqzmpqseaukqybikt.supabase.co', CLE_PUBLIQUE = 'sb_publishable_MCrPiyRtaoLVGOaCpLfQWQ_2EeBnpuU'; // les mêmes que dans session.js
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

const SITE = 'https://easylist.pokegrapplercorp.workers.dev/', IMPORT = 'https://www.whatnot.com/dashboard/inventory?tab=drafts';
// Tous les textes du mail, français puis américain. Le mode d'emploi du CSV est le même que dans l'app. L'image aide-import.png est sur le site, remplaçable sans toucher à ce script
const FR = { entete: 'Catégorie,Sous-catégorie,Titre,', prix: function (n) { return n.replace('.', ',') + ' €'; }, une: 'Ta carte est prête', plusieurs: ' cartes prêtes', sujet: ' pour Whatnot',
  etapes: ['Sur ton ordinateur, ouvre ton inventaire Whatnot.', 'Clique sur le nuage, en haut à droite, et choisis le fichier joint.', 'Vérifie tes brouillons, puis publie-les.'],
  image: '<img src="' + SITE + 'aide-import.png" alt="Le nuage est en haut à droite de l’inventaire Whatnot" width="100%" style="display:block;border-radius:10px">', bouton: 'Ouvrir mon inventaire Whatnot',
  par: 'Envoyé par ', pied: '. Reçu dans tes spams ? Marque-le «&nbsp;non spam&nbsp;». Pas toi ? Ignore-le.', resume: ' de prix de départ. Le fichier est en pièce jointe.',
  adresse: 'adresse mail invalide', compte: 'reconnecte-toi', nom: 'nom de fichier invalide', csv: 'CSV invalide', quota: 'limite de mails du jour atteinte', trop: 'trop d’envois vers cette adresse, réessaie dans quelques heures' };
const EN = { entete: 'Category,Sub Category,Title,', prix: function (n) { return '$' + n; }, une: 'Your card is ready', plusieurs: ' cards ready', sujet: ' for Whatnot',
  etapes: ['On your computer, open your Whatnot inventory.', 'Select “Import from CSV” (the cloud icon, top right) and choose the attached file.', 'Check your drafts, then publish them.'],
  image: '', bouton: 'Open my Whatnot inventory',
  par: 'Sent by ', pied: '. Found it in spam? Mark it as “not spam”. Not you? Just ignore it.', resume: ' in starting prices. The file is attached.',
  adresse: 'invalid email address', compte: 'please log in again', nom: 'invalid file name', csv: 'invalid CSV', quota: 'daily email limit reached', trop: 'too many emails to this address, try again in a few hours' };

// Demande à Supabase à qui est ce jeton. S'inscrire soi-même ne suffit pas : il faut le droit « testeur » (comptes.sql)
function estTesteur(jeton) {
  if (!jeton) return false;
  const r = UrlFetchApp.fetch(SUPABASE + '/auth/v1/user', { headers: { apikey: CLE_PUBLIQUE, Authorization: 'Bearer ' + jeton }, muteHttpExceptions: true });
  return r.getResponseCode() === 200 && (JSON.parse(r.getContentText()).app_metadata || {}).testeur === true;
}

function envoyer(d) {
  const email = String(d.email || '').trim().toLowerCase(), csv = String(d.csv || ''), T = csv.indexOf('\uFEFF' + EN.entete) === 0 ? EN : FR;
  if (email.length > 254 || !/^[^\s@,;:<>"()]+@[^\s@,;:<>"()]+\.[^\s@,;:<>"()]+$/.test(email)) throw new Error(T.adresse);
  if (!estTesteur(d.jeton)) throw new Error(T.compte);
  if (!/^([a-z0-9_-]{2,30}_export_\d{4}|whatnot_\d{4}-\d\d-\d\d)_\d{1,4}\.csv$/.test(d.nom)) throw new Error(T.nom);
  if (csv.length > 1000000 || csv.indexOf('\uFEFF' + T.entete) !== 0) throw new Error(T.csv);
  const lignes = Utilities.parseCsv(csv.slice(1)).slice(1);
  if (!lignes.length || lignes.length > 1000 || lignes.some(function (l) { return l.length !== 21 || !(+l[6] > 0); })) throw new Error(T.csv);
  if (MailApp.getRemainingDailyQuota() < 1) throw new Error(T.quota);
  limiter('mail:' + email, MAILS_MAX, T.trop);

  // Le mail tient sur un écran : la pièce jointe s'affiche tout en bas, chaque ligne de plus l'éloigne du vendeur
  const photo = function (l) { return /^https:\/\/kgxxqzmpqseaukqybikt\.supabase\.co\/storage\/v1\/object\/public\/photos\/[\w\/.-]+$/.test(l[13]); };
  const total = T.prix(String(Math.round(lignes.reduce(function (s, l) { return s + +l[6]; }, 0) * 100) / 100));
  const titre = lignes.length > 1 ? lignes.length + T.plusieurs : T.une;
  const vedettes = lignes.filter(photo).sort(function (a, b) { return b[6] - a[6]; }).slice(0, 3).map(function (l) { // les plus chères
    return '<td style="padding-left:6px"><img src="' + l[13] + '" alt="" width="46" height="64" style="display:block;object-fit:cover;border-radius:5px"></td>';
  }).join('');
  const etapes = T.etapes.map(function (t, i) {
    return '<tr><td width="34" valign="top" style="padding:5px 0"><div style="width:24px;height:24px;line-height:24px;border-radius:12px;background:#2233d6;color:#fff;font-size:13px;font-weight:800;text-align:center">' + (i + 1) + '</div></td><td style="padding:6px 0;line-height:1.4">' + t + '</td></tr>';
  }).join('');
  const table = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;';
  const html = '<div style="max-width:520px;margin:0 auto;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Helvetica,Arial,sans-serif;font-size:15px;color:#11132b">'
    + '<div style="background:#2233d6;border-radius:16px;padding:18px">' + table + '"><tr><td style="color:#fff"><div style="font-size:23px;line-height:1.1;font-weight:800;letter-spacing:-.6px;margin-bottom:9px">' + titre + '</div><span style="display:inline-block;background:#ffe03a;color:#11132b;font-size:17px;font-weight:800;border-radius:7px;padding:4px 10px">' + total + '</span></td>'
    + (vedettes && '<td align="right"><table role="presentation" cellpadding="0" cellspacing="0"><tr>' + vedettes + '</tr></table></td>') + '</tr></table></div>'
    + table + 'margin:12px 0">' + etapes + '</table>'
    + T.image
    + '<a href="' + IMPORT + '" style="display:block;margin:14px 0;background:#2233d6;color:#fff;text-decoration:none;font-weight:700;font-size:16px;text-align:center;padding:14px;border-radius:12px">' + T.bouton + '</a>'
    + '<p style="margin:0;font-size:12px;line-height:1.4;color:#5b5f7d">' + T.par + '<a href="' + SITE + '" style="color:#2233d6">EasyList</a>' + T.pied + '</p></div>';
  MailApp.sendEmail({ to: email, name: 'EasyList', subject: titre + T.sujet,
    body: titre + ', ' + total + T.resume + '\n\n' + T.etapes.map(function (t, i) { return (i + 1) + '. ' + t; }).join('\n') + '\n\n' + IMPORT,
    htmlBody: html, attachments: [Utilities.newBlob(csv, 'text/csv', d.nom)] });
  return { ok: true };
}
