"""Server locale per provare l'agenda.

    py strumenti/server.py              solo da questo PC:  http://localhost:8765
    py strumenti/server.py --rete       anche dal tablet sulla stessa Wi-Fi (indirizzo stampato all'avvio)

Non tiene nulla in cache, così ogni modifica ai file si vede subito ricaricando la pagina.
Dal tablet via Wi-Fi l'agenda si prova ma non si installa e non funziona offline (serve https):
per l'uso vero va pubblicata (vedi 00_LEGGIMI.md).
"""

import http.server
import os
import socket
import sys

RADICE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
argomenti = [a for a in sys.argv[1:] if not a.startswith("--")]
# Se chi lo avvia assegna una porta (variabile PORT, es. il pannello di anteprima quando la 8765 è occupata) vale quella.
PORTA = int(os.environ.get("PORT") or (argomenti[0] if argomenti else 8765))
RETE = "--rete" in sys.argv


class Gestore(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".css": "text/css",
        ".webmanifest": "application/manifest+json",
        ".json": "application/json",
        ".png": "image/png",
    }

    def __init__(self, *a, **k):
        super().__init__(*a, directory=RADICE, **k)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, formato, *args):
        sys.stderr.write("%s\n" % (formato % args))


def indirizzo_lan():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))  # nessun pacchetto parte: serve solo a scegliere la scheda di rete
        return s.getsockname()[0]
    except OSError:
        return None
    finally:
        s.close()


if __name__ == "__main__":
    host = "0.0.0.0" if RETE else "127.0.0.1"
    with http.server.ThreadingHTTPServer((host, PORTA), Gestore) as server:
        print(f"Agenda su http://localhost:{PORTA}", flush=True)
        if RETE:
            ip = indirizzo_lan()
            if ip:
                print(f"Dal tablet (stessa Wi-Fi): http://{ip}:{PORTA}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
