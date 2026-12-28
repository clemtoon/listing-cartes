// Reconnaît une carte en comparant les contours de la photo aux empreintes du catalogue (empreintes.bin, écrit par empreintes.py).
// Tout se passe dans le téléphone : la photo n'est envoyée nulle part.
const MARGE = 0.125; // autour du cadre : on essaie plusieurs découpes, la carte n'est jamais posée parfaitement
const ZOOMS = [0.9, 0.97, 1.04, 1.11], DECALAGES = [-0.07, -0.035, 0, 0.035, 0.07];
const VL = 64, VH = 88, CASE = 8, SENS = 8, CL = VL / CASE, CH = VH / CASE; // vignette 64 × 88, cases de 8 × 8, 8 directions de contour

// Contenu du fichier : nombre de cartes, composantes k, contrôle du catalogue, moyenne, axes, échelles, puis k octets par carte dans l'ordre de cartes.js
function lireEmpreintes(tampon) {
  const [n, k, controle] = new Uint32Array(tampon, 0, 3), d = CL * CH * SENS;
  const f = new Float32Array(tampon, 12, d + k * d + k), codes = new Int8Array(tampon, 12 + f.byteLength, n * k), echelles = f.subarray(d + k * d);
  const normes = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < k; j++) s += (codes[i * k + j] * echelles[j]) ** 2; normes[i] = Math.sqrt(s); } // 0 : carte sans image
  return { n, k, controle, moyenne: f.subarray(0, d), axes: f.subarray(d, d + k * d), echelles, codes, normes };
}

// Change dès que l'ordre des cartes change : les empreintes sont alors à refaire
const controler = cartes => cartes.reduce((s, c) => [...`${c.l}${c.c}-${c.i};`].reduce((s, x) => Math.imul(s, 31) + x.codePointAt(0) >>> 0, s), 7);

// Force des contours par case et par direction. Chaque case est comparée à ses voisines : un reflet ne gâche que sa zone. Même calcul que contours() dans empreintes.py
function contours(gris) {
  const v = new Float32Array(CL * CH * SENS), energie = new Float32Array(CL * CH);
  for (let y = 0; y < VH; y++) for (let x = 0; x < VL; x++) {
    const o = y * VL + x, gx = x && x < VL - 1 ? gris[o + 1] - gris[o - 1] : 0, gy = y && y < VH - 1 ? gris[o + VL] - gris[o - VL] : 0;
    const force = Math.hypot(gx, gy), a = (Math.atan2(gy, gx) / (2 * Math.PI) + 1) * SENS % SENS, bas = Math.floor(a), k = ((y / CASE | 0) * CL + (x / CASE | 0)) * SENS;
    v[k + bas % SENS] += force * (1 - a + bas); v[k + (bas + 1) % SENS] += force * (a - bas);
  }
  for (let i = 0; i < v.length; i++) energie[i / SENS | 0] += v[i] ** 2;
  const borne = (i, n) => Math.min(n - 1, Math.max(0, i));
  for (let y = 0; y < CH; y++) for (let x = 0; x < CL; x++) {
    let e = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) e += energie[borne(y + j, CH) * CL + borne(x + i, CL)];
    const r = Math.sqrt(e / 9) + 20;
    for (let s = 0, k = (y * CL + x) * SENS; s < SENS; s++, k++) v[k] = Math.sqrt(v[k] / r);
  }
  const t = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) + 1e-6;
  return v.map(x => x / t);
}

// Partie de la vidéo sous le cadre, marge comprise. La vidéo est agrandie pour remplir l'écran (object-fit: cover)
function cadrer(video, cadre) {
  const V = video.getBoundingClientRect(), c = cadre.getBoundingClientRect(), k = Math.max(V.width / video.videoWidth, V.height / video.videoHeight), l = c.width * (1 + 2 * MARGE) / k, h = c.height * (1 + 2 * MARGE) / k;
  return { x: video.videoWidth / 2 + (c.x + c.width / 2 - V.x - V.width / 2) / k - l / 2, y: video.videoHeight / 2 + (c.y + c.height / 2 - V.y - V.height / 2) / k - h / 2, l, h };
}

// pixels : RGBA de L × H, cadre et marge compris. Rend les cartes les plus proches, [ressemblance de 0 à 1, numéro dans le catalogue], parmi celles que garder(i) accepte
function reconnaitre(E, pixels, L, H, garder, combien = 3) {
  // Sommes cumulées : la moyenne d'un rectangle se lit en 4 accès, quelle que soit sa taille
  const p = L + 1, S = new Float64Array(p * (H + 1));
  for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) {
    const o = (y + 1) * p + x + 1, i = (y * L + x) * 4;
    S[o] = .299 * pixels[i] + .587 * pixels[i + 1] + .114 * pixels[i + 2] + S[o - 1] + S[o - p] - S[o - p - 1];
  }
  const l = L / (1 + 2 * MARGE), h = H / (1 + 2 * MARGE), { k, axes, moyenne } = E, d = moyenne.length, essais = [];
  const bords = (centre, taille, n, max) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.max(0, centre - taille / 2), b = Math.min(max, centre + taille / 2); return Math.round(a + (b - a) * i / n); });
  for (const z of ZOOMS) for (const dx of DECALAGES) for (const dy of DECALAGES) {
    const X = bords(L / 2 + dx * l, l * z, VL, L), Y = bords(H / 2 + dy * h, h * z, VH, H), gris = new Float32Array(VL * VH);
    for (let y = 0, o = 0; y < VH; y++) for (let x = 0; x < VL; x++, o++) {
      const a = X[x], b = X[x + 1], t = Y[y] * p, u = Y[y + 1] * p;
      gris[o] = (S[u + b] - S[u + a] - S[t + b] + S[t + a]) / ((b - a) * (Y[y + 1] - Y[y]));
    }
    const v = contours(gris), q = new Float32Array(k);
    for (let j = 0; j < k; j++) { let s = 0; for (let i = 0; i < d; i++) s += (v[i] - moyenne[i]) * axes[j * d + i]; q[j] = s; }
    const t = Math.sqrt(q.reduce((s, x) => s + x * x, 0)) + 1e-6;
    essais.push(q.map((x, j) => x / t * E.echelles[j]));
  }
  const notes = [];
  for (let i = 0; i < E.n; i++) {
    if (!E.normes[i] || !garder(i)) continue;
    let mieux = -Infinity;
    for (const q of essais) { let s = 0; for (let j = 0, o = i * k; j < k; j++) s += q[j] * E.codes[o + j]; if (s > mieux) mieux = s; }
    notes.push([mieux / E.normes[i], i]);
  }
  return notes.sort((a, b) => b[0] - a[0]).slice(0, combien);
}

// Chargé comme « worker » par beta.html : le calcul ne bloque pas l'écran. images : plusieurs cadrages d'une même photo ; de, a : cartes de la langue choisie
if (typeof importScripts === 'function') {
  const fichiers = {}; // un par langue ou paire de langues, gardé une fois lu
  onmessage = async ({ data: { tour, empreintes, images, de, a } }) => {
    try {
      const E = await (fichiers[empreintes] ??= fetch(empreintes).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(lireEmpreintes));
      if (!images) return;
      const notes = new Map();
      for (const x of images) for (const [n, i] of reconnaitre(E, x, 320, 440, i => i >= de && i < a)) notes.set(i, Math.max(n, notes.get(i) || 0));
      postMessage({ tour, trouvees: [...notes].map(([i, n]) => [n, i]).sort((x, y) => y[0] - x[0]).slice(0, 3) });
    } catch (e) { delete fichiers[empreintes]; if (images) postMessage({ tour, erreur: e.message }); }
  };
}
