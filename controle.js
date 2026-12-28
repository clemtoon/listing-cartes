// node controle.js <dossier de l'ancien catalogue> : dit ce qui a changé dans le catalogue, et refuse (sortie 1) ce qui ressemble à une panne de TCGdex plutôt qu'à une mise à jour.
// Dernier rempart avant la publication automatique (.github/workflows/catalogue.yml) ; le contenu lui-même est vérifié par build.js.
const fs = require('fs');
const { deplier, deplierZh } = new Function(fs.readFileSync('core.js', 'utf8') + 'return { deplier, deplierZh };')();
const lire = d => [['cartes.js', 'CATALOGUE'], ['cartes-en.js', 'CATALOGUE_EN'], ['cartes-zh.js', 'CATALOGUE_ZH']].filter(([f]) => fs.existsSync(`${d}/${f}`)).flatMap(([f, nom]) => (nom === 'CATALOGUE_ZH' ? l => l.flatMap(deplierZh) : deplier)(new Function(fs.readFileSync(`${d}/${f}`, 'utf8') + `return ${nom};`)()));

function comparer(avant, apres) {
  const cle = c => `${c.l} ${c.c} ${c.i}`, A = new Map(avant.map(c => [cle(c), c])), B = new Map(apres.map(c => [cle(c), c]));
  const ajouts = apres.filter(c => !A.has(cle(c))), pertes = avant.filter(c => c.l !== 'zh' && !B.has(cle(c))) /* chinoises : chinoises.js vérifie */, communes = avant.filter(c => B.has(cle(c)));
  const renommees = communes.filter(c => B.get(cle(c)).n !== c.n || B.get(cle(c)).s !== c.s), sansImage = communes.filter(c => c.img && !B.get(cle(c)).img);
  const cite = (l, f) => l.slice(0, 5).map(f).join(', ') + (l.length > 5 ? '…' : '');
  const refus = [
    pertes.length && `${pertes.length} carte(s) disparue(s) : ${cite(pertes, cle)}`,
    ajouts.length > 3000 && `${ajouts.length} cartes d'un coup, c'est plus que plusieurs extensions`,
    renommees.length > avant.length / 100 && `${renommees.length} cartes ou extensions renommées : ${cite(renommees, c => `${c.n} → ${B.get(cle(c)).n}`)}`,
    sansImage.length > avant.length / 200 && `${sansImage.length} cartes ont perdu leur image : ${cite(sansImage, cle)}`,
  ].filter(Boolean);
  const parExtension = Object.entries(Object.groupBy(ajouts, c => `${c.s} (${{ fr: 'français', ja: 'japonais', en: 'anglais', zh: 'chinois' }[c.l]})`)).map(([s, l]) => `- ${s} : ${l.length} carte${l.length > 1 ? 's' : ''}`);
  const modifiees = communes.filter(c => JSON.stringify(c) !== JSON.stringify(B.get(cle(c)))).length;
  return { refus, titre: ajouts.length ? `${ajouts.length} nouvelle${ajouts.length > 1 ? 's' : ''} carte${ajouts.length > 1 ? 's' : ''}` : `${modifiees} fiche${modifiees > 1 ? 's' : ''} corrigée${modifiees > 1 ? 's' : ''}`,
    texte: [...parExtension, modifiees && `- ${modifiees} fiche(s) corrigée(s), nom ou image`].filter(Boolean).join('\n') };
}
module.exports = { comparer };

if (require.main === module) {
  const { refus, titre, texte } = comparer(lire(process.argv[2]), lire('.'));
  console.log(refus.length ? 'Mise à jour refusée :\n' + refus.map(r => '- ' + r).join('\n') : titre + '\n' + texte);
  process.exitCode = refus.length ? 1 : 0;
}
