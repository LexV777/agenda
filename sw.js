// Service worker: fa funzionare l'agenda anche senza rete.
// Strategia «prima la rete»: con la connessione si prende sempre l'ultima versione (e si aggiorna la copia),
// senza connessione si usa la copia salvata. I dati dell'agenda NON passano da qui: stanno in IndexedDB.
//
// Ogni file dell'app deve stare in NUCLEO, altrimenti al primo avvio offline mancherebbe.
// `py strumenti/controlla.py` verifica che l'elenco sia completo e che la versione coincida con app.js.

const VERSIONE = '0.12.2';
const CACHE = `agenda-${VERSIONE}`;
const NUCLEO = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/agenda.css',
  './css/tema-ravenna.css',
  './css/caratteri/Montserrat.ttf',
  './js/app.js',
  './js/core/calendario.js',
  './js/core/campi.js',
  './js/core/fascia.js',
  './js/core/libro.js',
  './js/core/pagine-nucleo.js',
  './js/core/piano.js',
  './js/core/registro.js',
  './js/core/riquadri.js',
  './js/core/store.js',
  './js/core/testi.js',
  './js/core/ui.js',
  './js/skills/indice.js',
  './js/skills/backup.js',
  './js/skills/calendario-annuale.js',
  './js/skills/diario-incontri.js',
  './js/skills/pagina-giornaliera.js',
  './js/skills/pagina-settimanale.js',
  './js/skills/priorita.js',
  './js/skills/ricerca.js',
  './js/skills/collegamenti.js',
  './js/skills/rubrica.js',
  './js/skills/progetti.js',
  './js/skills/revisione.js',
  './js/skills/annotazione.js',
  './js/skills/messaggio-vocale.js',
  './js/skills/sincronizzazione.js',
  './js/skills/scrittura-a-mano.js',
  './js/skills/tema-ravenna.js',
  './js/vendor/anthropic-sdk.js',
  './icone/icona-192.png',
  './icone/icona-512.png',
  './icone/icona-maskable-512.png',
];

self.addEventListener('install', evento => {
  evento.waitUntil(
    caches
      .open(CACHE)
      .then(c => c.addAll(NUCLEO.map(u => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', evento => {
  evento.waitUntil(
    caches
      .keys()
      .then(chiavi => Promise.all(chiavi.filter(k => k.startsWith('agenda-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function conLimite(promessa, ms) {
  return Promise.race([promessa, new Promise((_, ko) => setTimeout(() => ko(new Error('rete lenta')), ms))]);
}

self.addEventListener('fetch', evento => {
  const richiesta = evento.request;
  if (richiesta.method !== 'GET') return;
  const url = new URL(richiesta.url);
  if (url.origin !== self.location.origin) return;
  evento.respondWith(
    (async () => {
      try {
        const risposta = await conLimite(fetch(url.href, { cache: 'no-cache' }), 4000);
        if (risposta.ok) {
          const copia = risposta.clone();
          caches.open(CACHE).then(c => c.put(url.href, copia));
        }
        return risposta;
      } catch {
        const salvata = await caches.match(url.href, { ignoreSearch: true });
        if (salvata) return salvata;
        if (richiesta.mode === 'navigate') {
          const indice = await caches.match('./index.html');
          if (indice) return indice;
        }
        return Response.error();
      }
    })(),
  );
});
