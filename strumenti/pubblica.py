"""Prepara la copia dell'agenda da pubblicare (GitHub Pages) e la registra nel suo repository git.

    py strumenti/pubblica.py            prepara la copia e fa il commit
    py strumenti/pubblica.py --invia    ... e la manda su GitHub (git push)

La copia sta in una cartella a parte (predefinita: «Agenda-pubblica» accanto a questa cartella), che è il repository
collegato a GitHub. Qui si lavora, là si pubblica: questa cartella resta senza git.

Cosa resta fuori dalla copia:
- i caratteri Eina03 (commerciali: pubblicati diventerebbero scaricabili da chiunque). Lo stile Ravenna ripiega
  su Montserrat, che è libero (OFL). Se un giorno la licenza lo permette, basta togliere la riga da ESCLUSI.
- le cartelle di lavoro (graphify-out, __pycache__, .claude).
Nella copia sw.js perde i file esclusi dall'elenco offline e tema-ravenna.css le loro @font-face, così non si
chiede niente che non c'è. Si aggiunge .nojekyll, perché GitHub Pages non nasconda i file che cominciano con «_».
I dati dell'agenda non sono in questa cartella (stanno nel browser): non possono finire online.
"""

import argparse
import fnmatch
import pathlib
import re
import shutil
import subprocess
import sys

RADICE = pathlib.Path(__file__).resolve().parent.parent
DESTINAZIONE = RADICE.parent / "Agenda-pubblica"
ESCLUSI = [
    "css/caratteri/Eina03-*",
]
CARTELLE_ESCLUSE = {"graphify-out", "__pycache__", ".claude", ".git"}


def escluso(rel):
    parti = rel.split("/")
    if any(p in CARTELLE_ESCLUSE for p in parti):
        return True
    return any(fnmatch.fnmatch(rel, m) for m in ESCLUSI)


def git(*argomenti, cartella):
    esito = subprocess.run(["git", *argomenti], cwd=cartella, capture_output=True, text=True, encoding="utf-8")
    if esito.returncode != 0:
        sys.exit(f"git {' '.join(argomenti)} non è riuscito:\n{esito.stderr.strip()}")
    return esito.stdout.strip()


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--invia", action="store_true", help="dopo il commit, git push")
    parser.add_argument("--solo-copia", action="store_true", help="prepara la copia, senza git")
    parser.add_argument("--destinazione", default=str(DESTINAZIONE))
    a = parser.parse_args()
    dest = pathlib.Path(a.destinazione).resolve()
    if dest == RADICE or RADICE in dest.parents:
        sys.exit("La destinazione deve stare fuori dalla cartella dell'agenda.")

    # prima i controlli: si pubblica solo un'agenda sana
    if subprocess.run([sys.executable, str(RADICE / "strumenti" / "controlla.py")]).returncode != 0:
        sys.exit("Controlli non superati: non pubblico.")

    file_sorgente = sorted(
        p.relative_to(RADICE).as_posix() for p in RADICE.rglob("*") if p.is_file() and not escluso(p.relative_to(RADICE).as_posix())
    )
    fuori = sorted(p.relative_to(RADICE).as_posix() for p in RADICE.rglob("*") if p.is_file() and escluso(p.relative_to(RADICE).as_posix()))

    dest.mkdir(parents=True, exist_ok=True)
    # la copia rispecchia la sorgente: si tolgono i file che non ci sono più (tranne git e .nojekyll)
    for p in sorted(dest.rglob("*"), reverse=True):
        rel = p.relative_to(dest).as_posix()
        if rel.split("/")[0] == ".git" or rel == ".nojekyll":
            continue
        if p.is_file() and rel not in file_sorgente:
            p.unlink()
        elif p.is_dir() and not any(p.iterdir()):
            p.rmdir()
    for rel in file_sorgente:
        (dest / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(RADICE / rel, dest / rel)
    (dest / ".nojekyll").write_text("", encoding="utf-8")

    # sw.js: via dall'elenco offline i file che non ci sono
    sw = (dest / "sw.js").read_text(encoding="utf-8")
    for rel in fuori:
        sw = sw.replace(f"  './{rel}',\n", "")
    (dest / "sw.js").write_text(sw, encoding="utf-8", newline="\n")
    # tema-ravenna.css: via le @font-face dei caratteri esclusi
    css_p = dest / "css" / "tema-ravenna.css"
    css = css_p.read_text(encoding="utf-8")
    for rel in fuori:
        nome = rel.split("/")[-1]
        css = re.sub(rf"^@font-face \{{[^\n]*{re.escape(nome)}[^\n]*\}}\n", "", css, flags=re.M)
    css_p.write_text(css, encoding="utf-8", newline="\n")

    rimasti = [rel for rel in fuori if rel in sw or rel.split("/")[-1] in css]
    if rimasti:
        sys.exit(f"Nella copia si nominano ancora file esclusi: {rimasti}")

    versione = re.search(r"VERSIONE = '([^']+)'", sw).group(1)
    print(f"Copia pronta in {dest}: {len(file_sorgente)} file, versione {versione}.")
    print(f"Lasciati fuori: {', '.join(fuori) or 'nessuno'}.")

    if a.solo_copia:
        return
    if not (dest / ".git").exists():
        git("init", "-b", "main", cartella=dest)
    git("add", "-A", cartella=dest)
    if git("status", "--porcelain", cartella=dest):
        git("commit", "-m", f"Agenda {versione}\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>", cartella=dest)
        print(f"Commit fatto: «Agenda {versione}».")
    else:
        print("Niente di nuovo da registrare.")
    if a.invia:
        git("push", "-u", "origin", "main", cartella=dest)
        print("Mandata su GitHub.")


if __name__ == "__main__":
    main()
