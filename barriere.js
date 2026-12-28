// Barrière du navigateur : seuls nos fichiers et nos scripts, reconnus à leur empreinte, peuvent s'exécuter. Un texte de testeur qui passerait pour du code serait bloqué. child-src : worker-src des iPhone d'avant iOS 15.5
module.exports = page => page.replace(/(http-equiv="Content-Security-Policy" content=")[^"]*/, (_, debut) => debut + ["default-src 'none'", "base-uri 'none'", "form-action 'none'", "worker-src 'self'", "child-src 'self'", "frame-src 'none'", 'img-src https: data: blob: \'self\'',
  "script-src 'self' " + [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${require('crypto').createHash('sha256').update(m[1]).digest('base64')}'`).join(' '),
  "style-src 'unsafe-inline' https://fonts.googleapis.com", 'font-src https://fonts.gstatic.com',
  "connect-src 'self' https://kgxxqzmpqseaukqybikt.supabase.co https://api.tcgdex.net https://script.google.com https://script.googleusercontent.com"].join('; '));
