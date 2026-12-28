// Couleurs de nuit de 2 h à 8 h, sur les trois pages et sans recharger
const { dit, serveur, navigateur, telephone, lancer } = require('./outils.js');
lancer(async () => {
  const U = await serveur(), b = await navigateur();
  await Promise.all(['/', '/beta', '/us', '/admin'].map(async page => {
    const p = await telephone(b, { compte: null, timezoneId: 'Europe/Paris', colorScheme: 'dark' }), nuit = () => p.evaluate(() => document.documentElement.classList.contains('nuit'));
    await p.clock.install({ time: new Date('2026-12-28T01:59:30+01:00') }); await p.goto(U + page); dit(page + ' 1h59 : clair, même si le téléphone est en sombre', !await nuit());
    await p.clock.fastForward(61000); dit(page + ' 2h00 : sombre sans recharger', await nuit());
    await p.clock.setSystemTime(new Date('2026-12-28T08:00:05+01:00')); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); dit(page + ' 8h00 : clair au retour dans l’app', !await nuit());
  }));
});
