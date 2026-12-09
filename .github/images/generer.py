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
MAX_PAR_LOT = 12  # garde-fou de coût

cle = os.environ.get("OPENAI_API_KEY")
if not cle:
    sys.exit("Secret OPENAI_API_KEY absent.")
commandes = json.loads((ICI / "commandes.json").read_text(encoding="utf-8"))
SORTIE.mkdir(exist_ok=True)
ref = io.BytesIO()
Image.open(ICI / "reference.webp").convert("RGB").save(ref, "PNG")

faites = 0
for c in commandes:
    cible = SORTIE / f"{c['nom']}.webp"
    if cible.exists():
        continue
    if faites >= MAX_PAR_LOT:
        print(f"Limite de {MAX_PAR_LOT} images atteinte, le reste au prochain lot.")
        break
    print("→", c["nom"], flush=True)
    donnees = {
        "model": "gpt-image-1",
        "prompt": c["prompt"],
        "size": c.get("taille", "1024x1024"),
        "quality": c.get("qualite", "high"),
        "n": "1",
    }
    if c.get("transparent"):
        donnees["background"] = "transparent"
    r = requests.post(
        "https://api.openai.com/v1/images/edits",
        headers={"Authorization": f"Bearer {cle}"},
        data=donnees,
        files={"image[]": ("reference.png", ref.getvalue(), "image/png")},
        timeout=300,
    )
    if r.status_code != 200:
        print("  échec :", r.status_code, r.text[:500])
        continue
    img = Image.open(io.BytesIO(base64.b64decode(r.json()["data"][0]["b64_json"])))
    img.save(cible, "WEBP", quality=90, method=6)
    faites += 1
print(f"{faites} image(s) générée(s).")
