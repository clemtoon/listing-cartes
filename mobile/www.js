// Copie l'app dans www/, embarquée telle quelle dans les apps Android et iPhone
const fs = require('fs');
fs.mkdirSync('www', { recursive: true });
for (const f of ['index.html', 'cartes.js', 'apple-touch-icon.png']) fs.copyFileSync('../' + f, 'www/' + f);
