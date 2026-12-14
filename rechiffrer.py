"""
Changement du mot de passe de l'appli : rechiffre tous les fichiers chiffrés du dossier donné
(branche main ou boîte de dépôt) avec le nouveau mot de passe.

- APP_PASSWORD     : le nouveau (secret APP_PASSWORD_NEW)
- APP_PASSWORD_OLD : l'ancien (secret APP_PASSWORD)
Aucun mot de passe n'est jamais affiché. Un fichier déjà au nouveau mot de passe est laissé tel quel,
on peut donc relancer sans risque.
"""

import base64
import json
import os
import sys
from pathlib import Path

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

import crypto_util as C

NEW = os.environ.get("APP_PASSWORD") or ""
OLD = os.environ.get("APP_PASSWORD_OLD") or ""
if not NEW or not OLD or NEW == OLD:
    sys.exit("::error::Ajoute d'abord le secret APP_PASSWORD_NEW (ton nouveau mot de passe, différent de l'ancien).")
if len(NEW) < 8:
    sys.exit("::error::Le nouveau mot de passe est trop court (8 caractères minimum).")

SKIP = {".git", "web", "site", "node_modules", "ios-app", "__pycache__"}


def ouvre(pw, salt, iv, ct, it=C.ITERATIONS):
    try:
        return AESGCM(C._key(pw, salt, it)).decrypt(iv, ct, None)
    except InvalidTag:
        return None


def traite(path: Path):
    raw = path.read_bytes()
    if raw[:4] == C.MAGIC:
        salt, iv, ct = raw[4:20], raw[20:32], raw[32:]
        if ouvre(NEW, salt, iv, ct) is not None:
            return "deja"
        plain = ouvre(OLD, salt, iv, ct)
        if plain is None:
            return "illisible"
        path.write_bytes(C.encrypt_upload_raw(plain, NEW))
        return "ok"
    if raw[:1] != b"{":
        return None
    try:
        blob = json.loads(raw)
        if not (isinstance(blob, dict) and {"salt", "iv", "ct"} <= blob.keys()):
            return None
        d = lambda k: base64.b64decode(blob[k])
        it = blob.get("iter", C.ITERATIONS)
    except (ValueError, KeyError):
        return None
    if ouvre(NEW, d("salt"), d("iv"), d("ct"), it) is not None:
        return "deja"
    plain = ouvre(OLD, d("salt"), d("iv"), d("ct"), it)
    if plain is None:
        return "illisible"
    path.write_text(C.encrypt_json(json.loads(plain.decode("utf-8")), NEW), encoding="utf-8")
    return "ok"


def main(racine):
    racine = Path(racine)
    compte = {"ok": 0, "deja": 0, "illisible": 0}
    illisibles = []
    for p in sorted(racine.rglob("*")):
        if not p.is_file() or set(p.relative_to(racine).parts) & SKIP:
            continue
        if p.stat().st_size > 400e6:
            continue
        r = traite(p)
        if r:
            compte[r] += 1
            if r == "illisible":
                illisibles.append(str(p.relative_to(racine)))
    print(f"{racine.name or racine} : {compte['ok']} rechiffré(s), {compte['deja']} déjà au nouveau mot de passe, "
          f"{compte['illisible']} illisible(s)")
    for f in illisibles[:20]:
        print(f"::warning::illisible avec l'ancien comme avec le nouveau mot de passe : {f}")
    return compte


if __name__ == "__main__":
    for r in sys.argv[1:] or ["."]:
        main(r)
