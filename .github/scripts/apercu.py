"""Petites copies des photos de test dans le journal de fabrication, pour les regarder sans télécharger d'archive.

Écrire : python apercu.py photos
Relire : python apercu.py --lire journal.txt dossier
"""
import base64
import io
import re
import sys
from pathlib import Path


def ecrire(dossier):
    from PIL import Image

    for fichier in sorted(Path(dossier).glob('*.png')):
        image = Image.open(fichier).convert('RGB')
        image.thumbnail((1000, 1000))
        tampon = io.BytesIO()
        image.save(tampon, 'JPEG', quality=62, optimize=True)
        texte = base64.b64encode(tampon.getvalue()).decode()
        print(f'PHOTO {fichier.stem} DEBUT')
        for i in range(0, len(texte), 3000):
            print(texte[i : i + 3000])
        print(f'PHOTO {fichier.stem} FIN')


def lire(journal, dossier):
    Path(dossier).mkdir(parents=True, exist_ok=True)
    nom, morceaux = None, []
    for ligne in Path(journal).read_text('utf8', 'ignore').splitlines():
        ligne = re.sub(r'^\S+Z ', '', ligne).strip()  # le journal met l'heure devant chaque ligne
        borne = re.fullmatch(r'PHOTO (\S+) (DEBUT|FIN)', ligne)
        if borne and borne[2] == 'DEBUT':
            nom, morceaux = borne[1], []
        elif borne and nom:
            (Path(dossier) / f'{nom}.jpg').write_bytes(base64.b64decode(''.join(morceaux)))
            print(nom)
            nom = None
        elif nom:
            morceaux.append(ligne)


if sys.argv[1] == '--lire':
    lire(sys.argv[2], sys.argv[3])
else:
    ecrire(sys.argv[1])
