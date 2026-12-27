// Comptes, partagés par l'app (inliné dans index.html) et admin.html. Clé publique par nature : les droits sont contrôlés par la base (comptes.sql)
const SUPABASE = 'https://kgxxqzmpqseaukqybikt.supabase.co', CLE_PUBLIQUE = 'sb_publishable_MCrPiyRtaoLVGOaCpLfQWQ_2EeBnpuU';
let session = JSON.parse(localStorage.getItem('session')); // { id, nom, jeton, relance, fin, livraison, premium }
if (session && !session.nom) session.fin = 0; // connexion d'avant l'ajout du nom : le renouvellement le rapporte
function garder(s) {
  session = s;
  if (s) localStorage.setItem('session', JSON.stringify(s)); else localStorage.removeItem('session');
  document.body.classList.toggle('dehors', !s);
}
garder(session);

async function ouvrirSession(type, corps) {
  const r = await fetch(`${SUPABASE}/auth/v1/token?grant_type=${type}`, { method: 'POST', headers: { apikey: CLE_PUBLIQUE, 'content-type': 'application/json' }, body: JSON.stringify(corps) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 429) throw new Error('trop d’essais, attends quelques minutes');
  if (r.status >= 500) throw new Error('serveur indisponible (' + r.status + ')');
  if (!r.ok) { // refus net : mauvais mot de passe, accès coupé ou session expirée
    garder(null);
    throw new Error(j.error_code === 'user_banned' ? 'cet accès a été coupé' : type === 'password' ? 'identifiant ou mot de passe incorrect' : 'reconnecte-toi');
  }
  garder({ id: j.user.id, nom: j.user.email.split('@')[0], jeton: j.access_token, relance: j.refresh_token, fin: Date.now() + j.expires_in * 1000, livraison: j.user.app_metadata.livraison, premium: !!(j.user.app_metadata.premium || j.user.app_metadata.admin) });
}
const connecter = (identifiant, mdp) => ouvrirSession('password', { email: identifiant.trim().toLowerCase() + '@testeur.invalid', password: mdp.trim() });

// Le jeton dure 1 h. Un seul renouvellement à la fois : face et dos partent ensemble
let renouvellement = null;
async function jeton() {
  if (!session) throw new Error('reconnecte-toi');
  if (Date.now() > session.fin - 60000) await (renouvellement ??= ouvrirSession('refresh_token', { refresh_token: session.relance }).finally(() => { renouvellement = null; }));
  return session.jeton;
}

// Tables et fonctions de la base : base('GET', 'retours?select=*'). Une modification rend les lignes touchées
async function base(methode, chemin, corps) {
  const r = await fetch(`${SUPABASE}/rest/v1/${chemin}`, { method: methode, headers: { apikey: CLE_PUBLIQUE, authorization: 'Bearer ' + await jeton(), 'content-type': 'application/json', ...(methode === 'PATCH' && { prefer: 'return=representation' }) }, body: corps && JSON.stringify(corps), signal: AbortSignal.timeout(30000) });
  const t = await r.text(), j = t ? JSON.parse(t) : null;
  if (!r.ok) throw Object.assign(new Error(j?.message || 'serveur indisponible (' + r.status + ')'), { code: j?.code });
  return j;
}
