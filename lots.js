// La liste de cartes, gardée sur le téléphone puis sauvegardée en ligne (table lots de comptes.sql). Inliné dans index.html, testé par build.js.
// Règle : en cas de doute entre deux téléphones, on garde les cartes des deux. shortcut: une carte supprimée sur l'un peut donc revenir par l'autre
const neuf = () => ({ id: crypto.randomUUID(), version: 0, modifs: 0 }); // version connue en ligne (0 : jamais envoyé), changements pas encore envoyés
let liste = [], lot = neuf(), archives = []; // carte de la liste : { id, l: ligne CSV, c: carte, v: variante, etat: code Cardmarket ou vide, cote: € | null (aucune) | absente (pas lue), main: prix changé à la main }
let quandListeChange = () => {}, quandSauvegarde = () => {}; // branchés par l'interface

const ids = cartes => new Set(cartes.map(x => x.id));
const absentes = (cartes, de) => { const connues = ids(de); return cartes.filter(x => !connues.has(x.id)); };

// Une mémoire par compte : deux vendeurs peuvent partager un téléphone
const stocker = () => localStorage.setItem('lots:' + session.id, JSON.stringify({ liste, lot, archives }));
function charger() {
  if (!session) return;
  const memoire = JSON.parse(localStorage.getItem('lots:' + session.id));
  if (memoire) ({ liste, lot, archives } = memoire);
  else { // liste d'avant la sauvegarde en ligne ; « liste » appartient à l'ancienne app (même adresse github.io), on n'y écrit jamais
    liste = JSON.parse(localStorage.getItem('cartes') || localStorage.getItem('liste') || '[]').map(x => ({ id: crypto.randomUUID(), ...reprendre(x) }));
    lot = neuf(); archives = [];
    if (liste.length) lot.modifs = 1;
    stocker(); localStorage.setItem('cartes', '[]');
  }
  quandListeChange();
}

let minuteur;
function enregistrer() {
  lot.modifs++; stocker(); quandSauvegarde();
  clearTimeout(minuteur); minuteur = setTimeout(synchroniser, 1500);
}

// Range les cartes exportées dans un lot à part ; celles ajoutées entre-temps restent dans la liste
function archiver(cartes, nom) {
  archives.push({ id: lot.id, version: lot.version, nom, cartes, exporte: new Date().toISOString() });
  liste = absentes(liste, cartes); lot = neuf();
  enregistrer(); quandListeChange();
}

// Faux si un autre téléphone a écrit entre-temps
async function ecrire(l, cartes, nom = '', exporte = null) {
  const corps = { nom, cartes, exporte, version: l.version + 1 };
  if (l.version) return (await base('PATCH', `lots?id=eq.${l.id}&version=eq.${l.version}&select=id`, corps)).length > 0;
  try { await base('POST', 'lots', { id: l.id, ...corps }); return true; } catch (e) { if (e.code === '23505') return false; throw e; }
}

// Reprend la liste en ligne, en gardant ce que ce téléphone n'a pas encore envoyé
async function tirer() {
  const [enLigne] = await base('GET', 'lots?exporte=is.null');
  if (enLigne ? enLigne.id === lot.id && enLigne.version === lot.version : !lot.version) return;
  const [ancien] = lot.version && enLigne?.id !== lot.id ? await base('GET', `lots?id=eq.${lot.id}`) : [];
  if (archives.length) return; // exporté ici pendant la lecture : la réponse est périmée
  const miennes = absentes(liste, ancien?.exporte ? ancien.cartes : []); // sans celles exportées depuis un autre téléphone
  liste = !enLigne ? miennes : lot.modifs ? [...absentes(enLigne.cartes, miennes), ...miennes] : enLigne.cartes;
  lot = enLigne ? { id: enLigne.id, version: enLigne.version, modifs: lot.modifs } : { ...neuf(), modifs: miennes.length };
  stocker(); quandListeChange();
}

async function envoyerArchive(a) {
  if (await ecrire(a, a.cartes, a.nom, a.exporte)) return;
  const [enLigne] = await base('GET', `lots?id=eq.${a.id}`);
  if (enLigne?.exporte && !absentes(a.cartes, enLigne.cartes).length) return; // déjà rangé : réponse perdue, ou même export depuis un autre téléphone
  if (enLigne && !enLigne.exporte) { // des cartes ajoutées sur un autre téléphone : elles restent dans la liste
    const plus = absentes(absentes(enLigne.cartes, a.cartes), liste);
    if (plus.length) { liste = [...plus, ...liste]; lot.modifs++; quandListeChange(); }
    a.version = enLigne.version;
  } else { a.id = crypto.randomUUID(); a.version = 0; }
  stocker();
  if (!await ecrire(a, a.cartes, a.nom, a.exporte)) throw new Error('liste modifiée en même temps sur un autre téléphone');
}

let enCours = false;
async function synchroniser() {
  if (!session || enCours) return;
  enCours = true; clearTimeout(minuteur);
  let echec = null;
  try {
    while (archives.length) { await envoyerArchive(archives[0]); archives.shift(); stocker(); }
    if (!lot.modifs) await tirer();
    for (let n = 0; lot.modifs && n < 3; n++) {
      const l = lot, envoyees = l.modifs;
      if (!await ecrire(l, liste)) await tirer();
      else if (l === lot) { l.version++; l.modifs -= envoyees; stocker(); }
      else archives.filter(a => a.id === l.id).forEach(a => { a.version = l.version + 1; }); // exporté pendant l'envoi
    }
  } catch (e) { echec = e; }
  enCours = false;
  if (session && (lot.modifs || archives.length)) minuteur = setTimeout(synchroniser, echec ? 30000 : 1500);
  quandSauvegarde(echec);
}
