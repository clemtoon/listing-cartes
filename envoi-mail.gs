// Script Google de Whatupload : envoi du CSV par mail
function doPost(e) {
  const d = JSON.parse(e.postData.contents);
  MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), subject: d.sujet || 'CSV Whatnot ' + d.nom,
    body: 'CSV en pièce jointe.', htmlBody: d.html, attachments: [Utilities.newBlob(d.csv, 'text/csv', d.nom)] });
  return ContentService.createTextOutput('ok');
}
