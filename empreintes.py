# python3 empreintes.py [dossier] : écrit empreintes.bin (cartes.js), empreintes-en.bin (cartes-en.js) et, s'il est là, empreintes-zh.bin (cartes-zh.js), à refaire après chaque catalogue.js. Demande numpy et Pillow.
# Avec le dossier de l'ancien catalogue (ses cartes.js et cartes-en.js), celui des empreintes actuelles, seules les nouvelles images sont téléchargées et les autres empreintes ne bougent pas.
# Sans lui, tout est recalculé (environ 8 min). shortcut: les axes restent ceux du premier calcul, à refaire en entier si la reconnaissance baisse
import io, json, os, subprocess, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

K, SENS, D = 128, 8, 704  # composantes gardées, directions de contour, mesures par image
JS = "const fs=require('fs'),lire=f=>fs.readFileSync(f,'utf8');const [C,n]=new Function(lire(process.argv[1])+lire('core.js')+lire('reconnaissance.js')+'const C=typeof CATALOGUE!==`undefined`?deplier(CATALOGUE):typeof CATALOGUE_EN!==`undefined`?deplier(CATALOGUE_EN):CATALOGUE_ZH.flatMap(deplierZh);return [C,controler(C)]')();console.log(JSON.stringify([C.map(c=>c.img||''),n]))"
catalogue = lambda f: json.loads(subprocess.run(['node', '-e', JS, f], capture_output=True, check=True, text=True).stdout)
PAIRES = [('cartes.js', 'empreintes.bin'), ('cartes-en.js', 'empreintes-en.bin')] + [('cartes-zh.js', 'empreintes-zh.bin')] * os.path.exists('cartes-zh.js')
listes = [catalogue(f) for f, _ in PAIRES]
urls = [u for l, _ in listes for u in l]

connues, axes = {}, None  # image -> empreinte déjà calculée
if len(sys.argv) > 1:
    for fichier, bin in PAIRES:
        if not os.path.exists(f'{sys.argv[1]}/{fichier}'):
            continue
        avant, controle_avant = catalogue(f'{sys.argv[1]}/{fichier}')
        with open(bin, 'rb') as f:
            n, k, c = np.frombuffer(f.read(12), '<u4')
            assert (n, k, c) == (len(avant), K, controle_avant), bin + " ne va pas avec l'ancien catalogue : relancer sans argument"
            moyenne, axes, echelles = (np.frombuffer(f.read(4 * m), '<f4') for m in (D, K * D, K))  # les mêmes dans les deux fichiers
            axes = axes.reshape(K, D).T
            # Une empreinte à zéro : image illisible la dernière fois, on réessaie
            connues.update({u: e for u, e in zip(avant, np.frombuffer(f.read(), np.int8).reshape(n, K)) if u and e.any()})

def vignette(url):
    for essai in range(4):
        try:
            r = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=15).read()
            return url, np.asarray(Image.open(io.BytesIO(r)).convert('RGB').resize((64, 88), Image.BOX))
        except Exception as e:
            erreur = e
            time.sleep(1 + 2 * essai)
    print('sans empreinte :', url, erreur)
    return url, None

with ThreadPoolExecutor(32) as p:
    nouvelles = {u: v for u, v in p.map(vignette, sorted({u for u in urls if u and u not in connues})) if v is not None}

# Même calcul que contours() dans reconnaissance.js, où il est expliqué
def contours(A):
    n = len(A)
    G = A.astype(np.float32) @ np.array([.299, .587, .114], np.float32)
    gx, gy = np.zeros_like(G), np.zeros_like(G)
    gx[:, :, 1:-1] = G[:, :, 2:] - G[:, :, :-2]
    gy[:, 1:-1] = G[:, 2:] - G[:, :-2]
    force, a = np.hypot(gx, gy), (np.arctan2(gy, gx) / (2 * np.pi) + 1) * SENS % SENS
    bas = np.floor(a)
    v = np.stack([(force * ((bas % SENS == s) * (1 - a + bas) + ((bas + 1) % SENS == s) * (a - bas))).reshape(n, 11, 8, 8, 8).sum((2, 4)) for s in range(SENS)], -1)
    e = np.pad((v ** 2).sum(-1), ((0, 0), (1, 1), (1, 1)), 'edge')
    e = sum(e[:, 1 + i:12 + i, 1 + j:9 + j] for i in (-1, 0, 1) for j in (-1, 0, 1)) / 9
    v = np.sqrt(v / (np.sqrt(e)[..., None] + 20)).reshape(n, -1)
    return v / (np.linalg.norm(v, axis=1, keepdims=True) + 1e-6)

if axes is None:
    # Composantes principales ramenées au même poids : 128 octets par carte au lieu de 704 nombres, et moins de confusions entre cartes au même décor
    A = [nouvelles[u] for u in urls if u in nouvelles]
    V = np.concatenate([contours(np.stack(A[k:k + 1000])) for k in range(0, len(A), 1000)])
    moyenne = V.mean(0)
    poids, axes = np.linalg.eigh(np.cov((V - moyenne).T))
    axes = (axes[:, ::-1][:, :K] / np.sqrt(poids[::-1][:K])).astype(np.float32)
    echelles = np.abs((V - moyenne) @ axes).max(0) / 127
a_faire = list(nouvelles)
for k in range(0, len(a_faire), 1000):
    P = (contours(np.stack([nouvelles[u] for u in a_faire[k:k + 1000]])) - moyenne) @ axes / echelles
    connues.update(zip(a_faire[k:k + 1000], np.clip(np.round(P), -127, 127).astype(np.int8)))
for (l, controle), (_, bin) in zip(listes, PAIRES):
    codes = np.stack([connues.get(u, np.zeros(K, np.int8)) for u in l])
    with open(bin, 'wb') as f:
        f.write(np.array([len(l), K, controle], '<u4').tobytes())
        for x in (moyenne, axes.T, echelles):
            f.write(x.astype('<f4').tobytes())
        f.write(codes.tobytes())
    print(f'{bin} : {int(codes.any(1).sum())} empreintes sur {len(l)} cartes, {os.path.getsize(bin) / 1e6:.1f} Mo')
print(f'{len(nouvelles)} images lues')
