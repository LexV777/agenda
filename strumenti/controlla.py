"""Controlli prima di provare o pubblicare l'agenda.

    py strumenti/controlla.py

1. ogni file JavaScript passa il controllo di sintassi di Node;
2. ogni skill nella cartella js/skills è elencata in indice.js (e viceversa);
3. ogni file dell'app è nell'elenco NUCLEO di sw.js (altrimenti offline mancherebbe);
4. la versione in app.js e in sw.js coincide.
Esce con codice 1 se qualcosa non va.
"""

import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

RADICE = pathlib.Path(__file__).resolve().parent.parent
problemi = []


def relativo(p):
    return p.relative_to(RADICE).as_posix()


def errore_sintassi(percorso, modulo=True):
    """Testo dell'errore di sintassi, o None se il file è sano.

    Attenzione: `node --check file.js` su un file con import/export esce con 0 anche se è rotto
    (lo tratta come ambiguo e non lo analizza davvero). Per questo si controlla una copia .mjs
    (moduli) o .cjs (script classici come sw.js).
    """
    with tempfile.TemporaryDirectory() as cartella:
        copia = pathlib.Path(cartella) / ("prova.mjs" if modulo else "prova.cjs")
        shutil.copyfile(percorso, copia)
        esito = subprocess.run(["node", "--check", str(copia)], capture_output=True, text=True)
    if esito.returncode == 0:
        return None
    righe = [r for r in esito.stderr.strip().splitlines() if r.strip() and not r.startswith("Node.js")]
    return "\n   ".join(righe[1:4]) or "errore di sintassi"


# 1. sintassi
for js in sorted((RADICE / "js").rglob("*.js")):
    errore = errore_sintassi(js)
    if errore:
        problemi.append(f"sintassi: {relativo(js)}\n   {errore}")
errore = errore_sintassi(RADICE / "sw.js", modulo=False)
if errore:
    problemi.append(f"sintassi: sw.js\n   {errore}")

# 2. skill e indice
cartella_skill = RADICE / "js" / "skills"
indice = (cartella_skill / "indice.js").read_text(encoding="utf-8")
elencate = set(re.findall(r"'([\w-]+\.js)'", indice))
presenti = {p.name for p in cartella_skill.glob("*.js") if not p.name.startswith("_") and p.name != "indice.js"}
for nome in sorted(presenti - elencate):
    problemi.append(f"skill non elencata in js/skills/indice.js: {nome}")
for nome in sorted(elencate - presenti):
    problemi.append(f"indice.js elenca una skill che non esiste: {nome}")

# 3. elenco offline
sw = (RADICE / "sw.js").read_text(encoding="utf-8")
nucleo = set(re.findall(r"'\./([^']*)'", sw))
servono = {"index.html", "manifest.webmanifest"}
servono |= {relativo(p) for p in (RADICE / "css").glob("*.css")}
servono |= {relativo(p) for p in (RADICE / "icone").glob("*.png")}
servono |= {relativo(p) for p in (RADICE / "css").rglob("*") if p.suffix in {".woff", ".woff2", ".ttf", ".otf"}}
servono |= {relativo(p) for p in (RADICE / "js").rglob("*.js") if not p.name.startswith("_")}
for f in sorted(servono - nucleo):
    problemi.append(f"manca in NUCLEO di sw.js: {f}")
for f in sorted(nucleo - servono - {""}):
    if not (RADICE / f).exists():
        problemi.append(f"NUCLEO di sw.js elenca un file che non esiste: {f}")

# 4. versioni
v_app = re.search(r"VERSIONE = '([^']+)'", (RADICE / "js" / "app.js").read_text(encoding="utf-8"))
v_sw = re.search(r"VERSIONE = '([^']+)'", sw)
if not v_app or not v_sw or v_app.group(1) != v_sw.group(1):
    problemi.append(f"versioni diverse: app.js {v_app and v_app.group(1)} · sw.js {v_sw and v_sw.group(1)}")

if problemi:
    print("PROBLEMI:")
    for p in problemi:
        print(" -", p)
    sys.exit(1)
print(f"Tutto a posto: {len(servono)} file nell'elenco offline, {len(presenti)} skill, versione {v_app.group(1)}.")
