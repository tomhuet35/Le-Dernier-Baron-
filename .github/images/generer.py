"""Génère les images demandées dans commandes.json avec l'API d'images d'OpenAI.

Chaque commande : {"nom": "ct-toit", "prompt": "...", "taille": "1536x1024", "transparent": true}
- taille : 1024x1024, 1536x1024 (paysage) ou 1024x1536 (portrait).
- transparent : fond transparent (pour les objets à détourer).
L'image de référence (reference.webp) donne le style Art Déco. Une image déjà
présente dans sortie/ n'est pas refaite (supprime-la pour la régénérer).
"""
import base64, io, json, os, sys, pathlib, requests
from PIL import Image

ICI = pathlib.Path(__file__).parent
SORTIE = ICI / "sortie"
MAX_PAR_LOT = int(os.environ.get("MAX_PAR_LOT", "12"))  # garde-fou de coût
# Modèles essayés dans l'ordre (le premier accepté par le compte sert).
MODELES = ["gpt-image-2.5-sunburst", "gpt-image-2", "gpt-image-1.5", "gpt-image-1"]

cle = os.environ.get("OPENAI_API_KEY")
if not cle:
    sys.exit("Secret OPENAI_API_KEY absent.")
commandes = json.loads((ICI / "commandes.json").read_text(encoding="utf-8"))
SORTIE.mkdir(exist_ok=True)
ref = io.BytesIO()
Image.open(ICI / "reference.webp").convert("RGB").save(ref, "PNG")

faites = 0
erreurs = []
for c in commandes:
    cible = SORTIE / f"{c['nom']}.webp"
    if cible.exists():
        continue
    if faites >= MAX_PAR_LOT:
        print(f"Limite de {MAX_PAR_LOT} images atteinte, le reste au prochain lot.")
        break
    print("→", c["nom"], flush=True)
    r = None
    for modele in MODELES:
        for transparent in ([True, False] if c.get("transparent") else [False]):
            donnees = {"model": modele, "prompt": c["prompt"], "size": c.get("taille", "1024x1024"), "quality": c.get("qualite", "high"), "n": "1"}
            if transparent:
                donnees["background"] = "transparent"
            if c.get("reference", True):
                r = requests.post(
                    "https://api.openai.com/v1/images/edits",
                    headers={"Authorization": f"Bearer {cle}"},
                    data=donnees,
                    files={"image[]": ("reference.png", ref.getvalue(), "image/png")},
                    timeout=300,
                )
            else:
                # Sans l'image de référence (un autre style que l'Art Déco du casino).
                donnees["n"] = 1
                r = requests.post(
                    "https://api.openai.com/v1/images/generations",
                    headers={"Authorization": f"Bearer {cle}"},
                    json=donnees,
                    timeout=300,
                )
            if r.status_code == 200:
                print(f"  {modele}{' (fond transparent)' if transparent else ''}")
                break
            print(f"  {modele} : {r.status_code} {r.text[:200]}")
        if r.status_code == 200:
            break
    if r.status_code != 200:
        msg = f"{c['nom']} : {r.status_code} {r.text[:800]}"
        print("  échec :", msg)
        erreurs.append(msg)
        continue
    img = Image.open(io.BytesIO(base64.b64decode(r.json()["data"][0]["b64_json"])))
    img.save(cible, "WEBP", quality=90, method=6)
    faites += 1
print(f"{faites} image(s) générée(s).")
# Les échecs sont écrits dans sortie/erreurs.txt (lisible depuis la branche).
(SORTIE / "erreurs.txt").write_text("\n".join(erreurs), encoding="utf-8") if erreurs else (SORTIE / "erreurs.txt").unlink(missing_ok=True)
