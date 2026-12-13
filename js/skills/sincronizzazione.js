// Skill «Sincronizzazione»: la stessa agenda su tablet e PC, attraverso un file cifrato nel proprio Google Drive.
//
// Il file si cifra qui, prima di partire (AES-GCM 256; la chiave viene dalla frase segreta con PBKDF2-SHA256,
// 600.000 passaggi): né Google né chi entrasse nell'account può leggerlo. La frase non viaggia e non si salva:
// su ogni dispositivo resta solo la chiave, chiusa (il browser non la lascia estrarre). Senza la frase il file su
// Drive non si apre più; i dati sui dispositivi restano.
//
// Come si allinea: si guarda se il file è cambiato; se sì si scarica e si unisce pagina per pagina (vince la modifica
// più recente, le cancellate restano cancellate); se qui c'è qualcosa in più, si rimanda su tutto, cifrato.
// L'agenda vede solo i file che crea lei (permesso «drive.file»), non il resto del Drive.
// Google concede il permesso per un'ora: dopo ci vuole un tocco sulla nuvola, perché la sua finestra si apre solo
// dopo un tocco. Serve un «ID client» di Google, che si crea una volta sola (guida in 00_LEGGIMI.md): chi pubblica
// l'agenda lo può mettere in config.json accanto a index.html ({ "googleClientId": "…" }), così non va incollato.

const NOME_FILE = 'Agenda — dati cifrati.agenda';
const PERMESSO = 'https://www.googleapis.com/auth/drive.file';
const AUTORIZZA = 'https://accounts.google.com/o/oauth2/v2/auth';
const RITORNO = 'locale.sincro.ritorno'; // { stato, scopo, clientId, ora } mentre si è da Google
const ATTESA_RITORNO = 30 * 60 * 1000;
const LIBRERIA_GOOGLE = 'https://accounts.google.com/gsi/client';
const API = 'https://www.googleapis.com';
const ITERAZIONI = 600000;
const PAUSA_INVIO = 20000; // dopo l'ultima modifica
const OGNI = 5 * 60000; // controllo mentre l'agenda è aperta
const CONF = 'locale.sincro'; // «locale.»: restano su questo dispositivo e fuori dal backup
const CHIAVE = 'locale.sincro.chiave';
const PASS = 'locale.sincro.permesso';
// Rinnovo da solo: il permesso di Google dura un'ora. Aprendo l'agenda dopo l'ora, l'agenda va da Google senza
// domande (prompt=none) e torna col permesso nuovo. Se Google vuole qualcosa (accedere, scegliere l'account) si torna
// al tocco sulla nuvola; dopo un tentativo non riuscito si aspetta, e dopo MAX_FALLITI di fila su questo dispositivo
// si smette (riprende ricollegando). { falliti, quando }
const RINNOVO = 'locale.sincro.rinnovo';
const PAUSA_RINNOVO = 6 * 3600e3;
const MAX_FALLITI = 3;
const FORMA_ID_CLIENT = /^[\w-]+\.apps\.googleusercontent\.com$/;

const ICONA =
  '<svg viewBox="0 0 24 24"><path d="M7 18.5h10.5a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.4 9.1 4.75 4.75 0 0 0 7 18.5z"/></svg>';

// ---------- cifratura ----------

const codifica = new TextEncoder();
const decodifica = new TextDecoder();
const AAD = codifica.encode('agenda-cifrata/1');

export function inBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function daBase64(testo) {
  const s = atob(testo);
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
}

async function passaPer(bytes, flusso) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(flusso)).arrayBuffer());
}

export class FraseSbagliata extends Error {}

/** La chiave AES dalla frase segreta. Non estraibile: si usa, ma nessuno script la può leggere. */
export async function chiaveDa(frase, sale, iterazioni = ITERAZIONI) {
  const base = await crypto.subtle.importKey('raw', codifica.encode(frase.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: sale, iterations: iterazioni },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function cifra(oggetto, chiave, sale, iterazioni = ITERAZIONI) {
  let dati = codifica.encode(JSON.stringify(oggetto));
  const compresso = typeof CompressionStream === 'function';
  if (compresso) dati = await passaPer(dati, new CompressionStream('gzip'));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cifrato = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: AAD }, chiave, dati));
  return JSON.stringify({
    formato: 'agenda-cifrata',
    versione: 1,
    nota: 'Agenda cifrata (AES-GCM 256, chiave da una frase segreta con PBKDF2-SHA256): senza la frase non si legge.',
    chiave: { da: 'PBKDF2-SHA256', iterazioni, sale: inBase64(sale) },
    compresso,
    iv: inBase64(iv),
    dati: inBase64(cifrato),
  });
}

/** Legge l'intestazione del file (sale e passaggi) senza aprirlo. */
export function intestazione(contenuto) {
  let f = null;
  try {
    f = JSON.parse(contenuto);
  } catch {
    /* sotto */
  }
  const it = f?.chiave?.iterazioni;
  if (f?.formato !== 'agenda-cifrata' || f.versione !== 1 || !f.chiave?.sale || !Number.isInteger(it) || it < 100000 || it > 1e7) {
    throw new Error("il file su Drive non è un'agenda cifrata che conosco");
  }
  return { file: f, sale: daBase64(f.chiave.sale), iterazioni: it };
}

export async function decifra(contenuto, chiave) {
  const { file: f } = intestazione(contenuto);
  let dati;
  try {
    dati = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: daBase64(f.iv), additionalData: AAD }, chiave, daBase64(f.dati)));
  } catch {
    throw new FraseSbagliata('la frase segreta non apre il file su Drive');
  }
  if (f.compresso) dati = await passaPer(dati, new DecompressionStream('gzip'));
  return JSON.parse(decodifica.decode(dati));
}

/** Un riassunto dei dati (quali pagine, di quando; cancellate; impostazioni): uguale se e solo se c'è niente da mandare. */
export async function impronta(d) {
  const ordina = l => l.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const parti = [
    ordina((d?.pagine || []).map(r => [r.id, r.modificato || 0])),
    ordina(Object.entries(d?.cancellati || {})),
    ordina(Object.entries(d?.impostazioni || {}).map(([k, x]) => [k, x?.ora || 0])),
  ];
  return inBase64(new Uint8Array(await crypto.subtle.digest('SHA-256', codifica.encode(JSON.stringify(parti)))));
}

class SenzaPermesso extends Error {}
class FuoriLinea extends Error {}
class NonTrovato extends Error {}

export default {
  id: 'sincronizzazione',
  nome: 'Sincronizzazione',
  descrizione: "La stessa agenda su tablet e PC: una copia cifrata con la tua frase segreta nel tuo Google Drive, che si allinea da sola.",
  versione: '1.4.0',

  installa(agenda) {
    const { h, cal } = agenda;
    const leggi = k => agenda.impostazioni.leggi(k);
    let conf = leggi(CONF) || null;
    let chiave = leggi(CHIAVE);
    let permesso = leggi(PASS) || null;

    const sicuro = () => !!globalThis.crypto?.subtle && isSecureContext;
    const pronta = () => !!(conf?.clientId && conf.fileId && conf.sale && chiave instanceof CryptoKey);
    const permessoValido = () => (permesso?.valore && permesso.scade > Date.now() + 30000 ? permesso.valore : null);

    /** L'ID client messo da chi ha pubblicato l'agenda in config.json (se c'è). */
    async function idDalSito() {
      try {
        const r = await fetch('config.json', { cache: 'no-cache' });
        if (!r.ok) return '';
        const id = String((await r.json())?.googleClientId || '').trim();
        return FORMA_ID_CLIENT.test(id) ? id : '';
      } catch {
        return '';
      }
    }

    async function salvaConf(parti) {
      conf = { ...(conf || {}), ...parti };
      await agenda.impostazioni.scrivi(CONF, conf);
    }

    // ---------- stato, sulla nuvola della barra ----------

    const DESCRIZIONE = {
      spento: 'Sincronizzazione con Drive: da collegare',
      allineato: 'Allineata con Drive',
      'in-corso': 'Allineamento con Drive in corso…',
      'da-allineare': 'Modifiche da mandare su Drive',
      'serve-permesso': 'Tocca per allineare con Drive (Google chiede il permesso ogni ora)',
      'fuori-linea': 'Senza rete: si allinea appena torna',
      errore: 'Allineamento con Drive non riuscito',
      frase: "Il file su Drive ha un'altra frase segreta: tocca per scriverla",
    };
    let stato = 'spento';
    let ultimoErrore = '';

    function quando(ms) {
      if (!ms) return 'mai';
      const d = new Date(ms);
      const ora = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      if (cal.dataISO(d) === cal.oggiISO()) return `oggi alle ${ora}`;
      return `${d.getDate()} ${cal.MESI[d.getMonth()]} alle ${ora}`;
    }

    function mostraStato(nuovo, errore = '') {
      stato = nuovo;
      ultimoErrore = errore;
      const b = document.querySelector('.barra button[data-id="sincronizzazione"]');
      if (!b) return;
      b.dataset.stato = nuovo;
      let titolo = DESCRIZIONE[nuovo] + (errore && nuovo === 'errore' ? `: ${errore}` : '');
      if (conf?.ultimo && nuovo !== 'spento') titolo += ` · ultimo allineamento ${quando(conf.ultimo)}`;
      b.title = titolo;
      b.setAttribute('aria-label', titolo);
    }

    // ---------- Google: permesso e file ----------

    let caricamento = null;
    function caricaGoogle() {
      if (globalThis.google?.accounts?.oauth2) return Promise.resolve();
      caricamento ||= new Promise((ok, ko) => {
        const s = document.createElement('script');
        s.src = LIBRERIA_GOOGLE;
        s.async = true;
        s.onload = () => ok();
        s.onerror = () => {
          caricamento = null;
          s.remove();
          ko(new FuoriLinea('non riesco a raggiungere Google: sei in linea?'));
        };
        document.head.append(s);
      });
      return caricamento;
    }

    // Due strade per il permesso. Di solito una finestra di Google sopra l'agenda. Ma su iPhone, nell'app
    // aggiunta alla schermata Home, quella finestra non torna all'agenda; e se la libreria di Google non è ancora
    // arrivata (rete lenta, un blocco contenuti) non si può aprire. Allora l'agenda stessa va da Google e torna
    // qui con il permesso nell'indirizzo (#access_token=…), che si legge e si cancella subito all'avvio.
    const serveViaggio = () => navigator.standalone === true || !globalThis.google?.accounts?.oauth2;

    function indirizzoRitorno() {
      return location.origin + location.pathname.replace(/index\.html$/, '');
    }

    async function vaiDaGoogle(clientId, scopo) {
      const stato = inBase64(crypto.getRandomValues(new Uint8Array(18))).replace(/[^A-Za-z0-9]/g, '');
      const silenzioso = scopo === 'rinnovo';
      await agenda.dati.salvaOra();
      await agenda.impostazioni.scrivi(RITORNO, { stato, scopo, clientId, ora: Date.now() });
      const u = new URL(AUTORIZZA);
      u.search = new URLSearchParams({
        client_id: clientId,
        redirect_uri: indirizzoRitorno(),
        response_type: 'token',
        scope: PERMESSO,
        include_granted_scopes: 'true',
        state: stato,
        ...(silenzioso ? { prompt: 'none' } : {}), // nessuna domanda: o dà il permesso subito, o torna con un errore
      }).toString();
      // il rinnovo da solo non lascia la pagina di Google nella cronologia: «indietro» non ci riporta lì
      if (silenzioso) location.replace(u.href);
      else location.assign(u.href);
      return new Promise(() => {}); // l'agenda si chiude: riprende al ritorno
    }

    function puoRinnovare() {
      const r = leggi(RINNOVO) || {};
      if ((r.falliti || 0) >= MAX_FALLITI) return false;
      return !r.falliti || Date.now() - (r.quando || 0) > PAUSA_RINNOVO;
    }

    async function rinnovoFallito() {
      const falliti = ((leggi(RINNOVO) || {}).falliti || 0) + 1;
      await agenda.impostazioni.scrivi(RINNOVO, { falliti, quando: Date.now() });
      return falliti;
    }

    function chiediTocco(testo = 'Allinea l’agenda con Drive: Google chiede un tocco per dare il permesso.') {
      agenda.ui.avviso(testo, { durata: 12000, azione: { etichetta: 'Allinea', fn: tocca } });
    }

    /**
     * Se il permesso è scaduto, va da Google a rinnovarlo senza domande. Solo con la pagina in vista, in linea e senza
     * finestre aperte (es. un messaggio vocale da confermare): andare da Google ricarica l'agenda. true se parte.
     */
    function rinnovaSeServe() {
      if (!pronta() || permessoValido() || stato === 'frase') return false;
      if (navigator.onLine === false || document.visibilityState !== 'visible') return false;
      if (document.querySelector('dialog[open]') || !puoRinnovare()) return false;
      vaiDaGoogle(conf.clientId, 'rinnovo').catch(() => {});
      return true;
    }

    // la risposta di Google, se l'agenda si è appena aperta tornando da lì: tolta subito dall'indirizzo
    const risposta = (() => {
      const p = new URLSearchParams(location.hash.slice(1));
      if (!p.has('state') || !(p.has('access_token') || p.has('error'))) return null;
      history.replaceState(null, '', location.pathname + location.search);
      return Object.fromEntries(p);
    })();

    /** Al ritorno dal rinnovo da solo: col permesso si allinea in silenzio; senza, si torna al tocco. */
    async function finisciRinnovo(r, valido) {
      if (valido && !r.error && String(r.scope || '').split(' ').includes(PERMESSO) && r.access_token) {
        permesso = { valore: r.access_token, scade: Date.now() + (Number(r.expires_in) || 3600) * 1000 };
        await agenda.impostazioni.scrivi(PASS, permesso);
        await agenda.impostazioni.scrivi(RINNOVO, null);
        const esito = await allinea().catch(() => null);
        if (esito?.arrivate || esito?.ricreato) agenda.ui.avviso(racconta(esito), { durata: 4000 });
        return;
      }
      const falliti = await rinnovoFallito();
      mostraStato('serve-permesso');
      chiediTocco(
        falliti >= MAX_FALLITI
          ? 'Google non rinnova il permesso da solo su questo dispositivo (vuole un accesso o la scelta dell’account): per allineare tocca la nuvola.'
          : undefined,
      );
    }

    /** Al ritorno da Google: controlla che sia la risposta attesa, tiene il permesso e riprende da dove si era. */
    async function riprendiDaGoogle(r) {
      const atteso = leggi(RITORNO);
      await agenda.impostazioni.scrivi(RITORNO, null);
      if (atteso?.scopo === 'rinnovo') {
        return finisciRinnovo(r, atteso.stato === r.state && Date.now() - atteso.ora <= ATTESA_RITORNO);
      }
      if (!atteso || atteso.stato !== r.state || Date.now() - atteso.ora > ATTESA_RITORNO) {
        agenda.ui.avviso('La risposta di Google non era attesa: riprova dalla nuvola.', { durata: 8000 });
        return;
      }
      if (r.error) {
        mostraStato(pronta() ? 'serve-permesso' : 'spento');
        agenda.ui.avviso(r.error === 'access_denied' ? 'Google: permesso non dato.' : `Google ha rifiutato: ${r.error}.`, { durata: 9000 });
        return;
      }
      if (!String(r.scope || '').split(' ').includes(PERMESSO)) {
        mostraStato(pronta() ? 'serve-permesso' : 'spento');
        agenda.ui.avviso("Serve il permesso sui file che l'agenda crea nel tuo Drive: riprova e lascia la casella spuntata.", { durata: 10000 });
        return;
      }
      permesso = { valore: r.access_token, scade: Date.now() + (Number(r.expires_in) || 3600) * 1000 };
      await agenda.impostazioni.scrivi(PASS, permesso);
      if (atteso.scopo === 'collega') await dopoPermesso(atteso.clientId);
      else await tocca();
    }

    /** Chiede il permesso a Google. Va chiamata subito dopo un tocco: altrimenti il browser blocca la finestra. */
    function chiediPermesso(clientId, scopo = 'allinea') {
      if (serveViaggio()) return vaiDaGoogle(clientId, scopo);
      return new Promise((ok, ko) => {
        const oauth = globalThis.google.accounts.oauth2;
        const cliente = oauth.initTokenClient({
          client_id: clientId,
          scope: PERMESSO,
          prompt: '',
          callback: async r => {
            if (r.error) return ko(new Error(`Google ha rifiutato: ${r.error_description || r.error}`));
            if (!oauth.hasGrantedAllScopes(r, PERMESSO)) {
              return ko(new Error("serve il permesso sui file che l'agenda crea nel tuo Drive: riprova e lascia la casella spuntata"));
            }
            permesso = { valore: r.access_token, scade: Date.now() + (Number(r.expires_in) || 3600) * 1000 };
            await agenda.impostazioni.scrivi(PASS, permesso);
            ok(permesso.valore);
          },
          error_callback: e => {
            const tipo = e?.type;
            ko(
              new Error(
                tipo === 'popup_closed'
                  ? 'la finestra di Google è stata chiusa'
                  : tipo === 'popup_failed_to_open'
                    ? 'il browser ha bloccato la finestra di Google'
                    : e?.message || String(tipo || e),
              ),
            );
          },
        });
        cliente.requestAccessToken();
      });
    }

    async function drive(percorso, { metodo = 'GET', corpo, tipo } = {}) {
      const valore = permessoValido();
      if (!valore) throw new SenzaPermesso('serve il permesso di Google');
      let r;
      try {
        r = await fetch(API + percorso, {
          method: metodo,
          headers: { Authorization: `Bearer ${valore}`, ...(tipo ? { 'Content-Type': tipo } : {}) },
          body: corpo,
          cache: 'no-store',
        });
      } catch {
        throw new FuoriLinea('Drive non risponde: sei in linea?');
      }
      if (r.status === 401) {
        permesso = null;
        await agenda.impostazioni.scrivi(PASS, null);
        throw new SenzaPermesso('il permesso di Google è scaduto');
      }
      if (r.status === 404) throw new NonTrovato('il file su Drive non c’è');
      if (!r.ok) {
        let dettaglio = '';
        try {
          dettaglio = (await r.json())?.error?.message || '';
        } catch {
          /* niente dettaglio */
        }
        throw new Error(`Google Drive ha risposto ${r.status}${dettaglio ? ` (${dettaglio})` : ''}`);
      }
      return r;
    }

    async function cercaFile() {
      const q = encodeURIComponent(`name='${NOME_FILE}' and trashed=false`);
      const r = await drive(`/drive/v3/files?q=${q}&spaces=drive&orderBy=modifiedTime%20desc&fields=files(id,version)`);
      return (await r.json()).files?.[0] || null;
    }
    const infoFile = async id => (await drive(`/drive/v3/files/${id}?fields=id,version,trashed`)).json();
    const scaricaFile = async id => (await drive(`/drive/v3/files/${id}?alt=media`)).text();
    async function creaFile(contenuto) {
      const confine = `agenda${Math.random().toString(36).slice(2)}`;
      const meta = {
        name: NOME_FILE,
        mimeType: 'application/octet-stream',
        description: "Dati dell'agenda, cifrati: si aprono solo dall'agenda, con la frase segreta.",
      };
      const corpo =
        `--${confine}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
        `--${confine}\r\nContent-Type: application/octet-stream\r\n\r\n${contenuto}\r\n--${confine}--`;
      const r = await drive('/upload/drive/v3/files?uploadType=multipart&fields=id,version', {
        metodo: 'POST',
        corpo,
        tipo: `multipart/related; boundary=${confine}`,
      });
      return r.json();
    }
    async function aggiornaFile(id, contenuto) {
      const r = await drive(`/upload/drive/v3/files/${id}?uploadType=media&fields=id,version`, {
        metodo: 'PATCH',
        corpo: contenuto,
        tipo: 'application/octet-stream',
      });
      return r.json();
    }

    // ---------- l'allineamento ----------

    let inUnione = false;
    async function unisci(remoto) {
      inUnione = true;
      try {
        return await agenda.dati.unisci(remoto);
      } finally {
        inUnione = false;
      }
    }

    async function scambia() {
      const sale = daBase64(conf.sale);
      let info = null;
      try {
        info = await infoFile(conf.fileId);
        if (info.trashed) info = null;
      } catch (e) {
        if (!(e instanceof NonTrovato)) throw e;
      }
      if (!info) {
        // il file non c'è più (cancellato o nel cestino): se un altro dispositivo ne ha fatto uno nuovo si usa quello,
        // altrimenti si rifà con i dati di qui
        const altro = await cercaFile();
        if (altro) {
          await salvaConf({ fileId: altro.id, versione: null, impronta: null });
          info = altro;
        } else {
          const locale = await agenda.dati.perSincronizzare();
          const nuovo = await creaFile(await cifra(locale, chiave, sale, conf.iterazioni));
          await salvaConf({ fileId: nuovo.id, versione: String(nuovo.version), impronta: await impronta(locale), ultimo: Date.now() });
          return { arrivate: 0, inviato: true, ricreato: true };
        }
      }

      let locale = await agenda.dati.perSincronizzare();
      let remoto = null;
      let arrivate = 0;
      if (String(info.version) !== String(conf.versione)) {
        const contenuto = await scaricaFile(conf.fileId);
        const testa = intestazione(contenuto);
        if (inBase64(testa.sale) !== conf.sale || testa.iterazioni !== conf.iterazioni) {
          throw new FraseSbagliata("il file su Drive è stato rifatto con un'altra frase segreta");
        }
        remoto = await decifra(contenuto, chiave);
        const c = await unisci(remoto);
        arrivate = c.arrivate.length + c.tolte.length;
        if (arrivate || c.impostazioni.length) locale = await agenda.dati.perSincronizzare();
      }
      const mia = await impronta(locale);
      const daMandare = remoto ? mia !== (await impronta(remoto)) : mia !== conf.impronta;
      let versione = String(info.version);
      if (daMandare) versione = String((await aggiornaFile(conf.fileId, await cifra(locale, chiave, sale, conf.iterazioni))).version);
      await salvaConf({ versione, impronta: mia, ultimo: Date.now() });
      return { arrivate, inviato: daMandare };
    }

    let lavoro = null;
    let ancora = false;
    let modificheDa = 0; // quando è cambiato qualcosa che Drive non ha ancora (0: niente)
    let ultimoControllo = 0;
    let timer = null;

    function programma(ms) {
      clearTimeout(timer);
      timer = setTimeout(() => allinea().catch(() => {}), ms);
    }

    function allinea() {
      if (lavoro) {
        ancora = true;
        return lavoro;
      }
      lavoro = (async () => {
        try {
          return await allineaOra();
        } finally {
          lavoro = null;
          if (ancora) {
            ancora = false;
            programma(1500);
          }
        }
      })();
      return lavoro;
    }

    async function allineaOra() {
      if (!pronta()) {
        mostraStato('spento');
        return null;
      }
      if (!permessoValido()) {
        mostraStato('serve-permesso');
        return null;
      }
      if (navigator.onLine === false) {
        mostraStato('fuori-linea');
        return null;
      }
      clearTimeout(timer);
      mostraStato('in-corso');
      const inizio = Date.now();
      try {
        const esito = await scambia();
        if (modificheDa < inizio) modificheDa = 0; // cambiato durante l'allineamento: resta da mandare
        ultimoControllo = Date.now();
        mostraStato(modificheDa ? 'da-allineare' : 'allineato');
        if (modificheDa) programma(PAUSA_INVIO);
        return esito;
      } catch (e) {
        if (e instanceof SenzaPermesso) mostraStato('serve-permesso');
        else if (e instanceof FuoriLinea) mostraStato('fuori-linea');
        else if (e instanceof FraseSbagliata) mostraStato('frase', e.message);
        else {
          mostraStato('errore', e.message || String(e));
          console.warn('Sincronizzazione:', e);
        }
        throw e;
      }
    }

    function racconta(esito) {
      if (!esito) return '';
      if (esito.ricreato) return "Il file su Drive non c'era più: l'ho rifatto con i dati di questo dispositivo.";
      const parti = [];
      if (esito.arrivate) parti.push(esito.arrivate === 1 ? '1 pagina arrivata' : `${esito.arrivate} pagine arrivate`);
      if (esito.inviato) parti.push('modifiche mandate');
      return parti.length ? `Allineata con Drive: ${parti.join(', ')}.` : 'Già allineata con Drive.';
    }

    /** Il tocco sulla nuvola: collega, rinnova il permesso o allinea subito. */
    async function tocca() {
      if (!pronta()) return apriFinestra();
      try {
        if (stato === 'frase') {
          if (!permessoValido()) await chiediPermesso(conf.clientId);
          const file = (await cercaFile()) || { id: conf.fileId };
          if (!(await entra(conf.clientId, file))) return;
        } else if (!permessoValido()) {
          await chiediPermesso(conf.clientId);
        }
        const esito = await allinea();
        if (esito) agenda.ui.avviso(racconta(esito), { durata: 4000 });
      } catch (e) {
        agenda.ui.avviso(`Allineamento non riuscito: ${e.message || e}.`, { durata: 9000 });
      }
    }

    // ---------- finestre ----------

    function riga(etichetta, campo) {
      const l = h('label', 'campo-impostazione');
      l.append(h('span', 'etichetta', etichetta), campo);
      return l;
    }

    function campoFrase(segnaposto, completamento) {
      const c = h('input', 'campo-sincro');
      c.type = 'password';
      c.autocomplete = completamento;
      c.spellcheck = false;
      c.setAttribute('autocapitalize', 'off');
      c.placeholder = segnaposto;
      return c;
    }

    /** Chiede la frase segreta: nuova (due volte) o quella già scelta. Restituisce la frase o null. */
    async function chiediFrase({ nuova, errore = '' }) {
      const corpo = h('div', 'modulo sincro');
      const prima = campoFrase(nuova ? 'almeno 12 caratteri' : 'la frase scelta la prima volta', nuova ? 'new-password' : 'current-password');
      const seconda = nuova ? campoFrase('di nuovo', 'new-password') : null;
      const mostra = h('input');
      mostra.type = 'checkbox';
      const rigaMostra = h('label', 'mostra-sincro');
      rigaMostra.append(mostra, h('span', null, 'Mostra la frase'));
      const resa = h('p', 'resa-sincro');
      if (nuova) {
        corpo.append(
          h('p', null, 'Scegli la frase segreta che chiude il file: almeno 12 caratteri, meglio quattro o cinque parole a caso.'),
          h(
            'p',
            'avvertenza-sincro',
            "Se la dimentichi, il file su Drive non si apre più e nessuno lo può recuperare (i dati sui dispositivi restano). Scrivila in un posto sicuro, non in questa agenda.",
          ),
          riga('Frase segreta', prima),
          riga('Ripetila', seconda),
        );
      } else {
        corpo.append(h('p', null, "Su Drive c'è già l'agenda, cifrata: scrivi la frase segreta scelta la prima volta."), riga('Frase segreta', prima));
      }
      corpo.append(rigaMostra, resa);
      if (errore) {
        resa.textContent = errore;
        resa.classList.add('errore-sincro');
      }

      const esito = agenda.ui.finestra({
        titolo: nuova ? 'Frase segreta' : 'Apri il file su Drive',
        corpo,
        pulsanti: [
          { etichetta: 'Annulla', valore: false },
          { etichetta: 'Continua', valore: true, primario: true },
        ],
      });
      const continua = corpo.closest('dialog')?.querySelector('footer .primario');
      const valida = () => (nuova ? prima.value.trim().length >= 12 && prima.value === seconda.value : prima.value.length > 0);
      const aggiorna = () => {
        if (continua) continua.disabled = !valida();
        if (!nuova) return;
        if (prima.value && prima.value.trim().length < 12) resa.textContent = `Ancora ${12 - prima.value.trim().length} caratteri.`;
        else if (seconda.value && prima.value !== seconda.value) resa.textContent = 'Le due frasi non sono uguali.';
        else resa.textContent = '';
        resa.classList.remove('errore-sincro');
      };
      for (const c of [prima, seconda].filter(Boolean)) {
        c.addEventListener('input', aggiorna);
        c.addEventListener('keydown', e => {
          if (e.key !== 'Enter' || e.isComposing) return;
          e.preventDefault();
          if (valida()) continua?.click();
          else if (c === prima && seconda) seconda.focus();
        });
      }
      mostra.addEventListener('change', () => {
        for (const c of [prima, seconda].filter(Boolean)) c.type = mostra.checked ? 'text' : 'password';
      });
      if (continua) continua.disabled = true;
      setTimeout(() => prima.focus(), 0);
      return (await esito) ? prima.value : null;
    }

    /** Entra in un file che c'è già: chiede la frase finché lo apre. */
    async function entra(clientId, file) {
      const contenuto = await scaricaFile(file.id);
      const { sale, iterazioni } = intestazione(contenuto);
      let errore = '';
      for (;;) {
        const frase = await chiediFrase({ nuova: false, errore });
        if (frase == null) return false;
        agenda.ui.avviso('Preparo la chiave…', { durata: 2500 });
        const k = await chiaveDa(frase, sale, iterazioni);
        try {
          await decifra(contenuto, k);
        } catch (e) {
          if (!(e instanceof FraseSbagliata)) throw e;
          errore = 'Questa frase non apre il file. Riprova (attenzione a maiuscole e spazi).';
          continue;
        }
        chiave = k;
        await agenda.impostazioni.scrivi(CHIAVE, k);
        await salvaConf({ clientId, fileId: file.id, sale: inBase64(sale), iterazioni, versione: null, impronta: null });
        return true;
      }
    }

    /** Il primo collegamento di questo dispositivo. */
    async function collega() {
      caricaGoogle().catch(() => {});
      const corpo = h('div', 'modulo sincro');
      const id = h('input', 'campo-sincro');
      id.type = 'text';
      id.spellcheck = false;
      id.setAttribute('autocapitalize', 'off');
      id.placeholder = '…apps.googleusercontent.com';
      const dalSito = await idDalSito();
      id.value = conf?.clientId || dalSito;
      corpo.append(
        h('p', null, "L'agenda tiene una copia di tutto in un file del tuo Google Drive e si allinea da sola fra tablet e PC."),
        h(
          'p',
          null,
          "Il file si cifra qui, prima di partire, con una frase segreta che scegli tu: né Google né altri lo possono leggere. L'agenda vede solo i file che crea lei, non il resto del tuo Drive.",
        ),
      );
      if (dalSito && id.value === dalSito) {
        corpo.append(h('p', 'nota-sincro', "L'ID client Google è già impostato per questo indirizzo: basta collegare."));
      } else {
        corpo.append(
          riga('ID client Google', id),
          h('p', 'nota-sincro', 'Si crea una volta sola: la guida è nel file 00_LEGGIMI.md, alla voce «Sincronizzazione».'),
        );
      }
      const esito = agenda.ui.finestra({
        titolo: 'Sincronizzazione con Google Drive',
        corpo,
        pulsanti: [
          { etichetta: 'Annulla', valore: false },
          { etichetta: 'Collega Google Drive', valore: true, primario: true },
        ],
      });
      const bottone = corpo.closest('dialog')?.querySelector('footer .primario');
      const valida = () => FORMA_ID_CLIENT.test(id.value.trim());
      id.addEventListener('input', () => {
        if (bottone) bottone.disabled = !valida();
      });
      id.addEventListener('keydown', e => {
        if (e.key === 'Enter' && !e.isComposing && valida()) {
          e.preventDefault();
          bottone?.click();
        }
      });
      if (bottone) bottone.disabled = !valida();
      if (id.isConnected) setTimeout(() => id.focus(), 0);
      else setTimeout(() => bottone?.focus(), 0);
      if (!(await esito)) return;

      const clientId = id.value.trim();
      try {
        await chiediPermesso(clientId, 'collega'); // subito, dentro il tocco
      } catch (e) {
        mostraStato(pronta() ? 'errore' : 'spento', e.message);
        agenda.ui.avviso(`Collegamento non riuscito: ${e.message || e}.`, { durata: 10000 });
        return;
      }
      await dopoPermesso(clientId);
    }

    /** Il collegamento, una volta avuto il permesso: cerca il file su Drive, oppure lo crea con una frase nuova. */
    async function dopoPermesso(clientId) {
      try {
        await agenda.impostazioni.scrivi(RINNOVO, null); // ricollegando, il rinnovo da solo riprova
        await salvaConf({ clientId });
        const file = await cercaFile();
        if (file) {
          if (!(await entra(clientId, file))) return;
          const r = await allinea();
          agenda.ui.avviso(`Collegata. ${racconta(r)}`, { durata: 7000 });
          return;
        }
        const frase = await chiediFrase({ nuova: true });
        if (frase == null) return;
        agenda.ui.avviso('Preparo la chiave…', { durata: 2500 });
        const sale = crypto.getRandomValues(new Uint8Array(16));
        const k = await chiaveDa(frase, sale, ITERAZIONI);
        const locale = await agenda.dati.perSincronizzare();
        const nuovo = await creaFile(await cifra(locale, k, sale, ITERAZIONI));
        chiave = k;
        await agenda.impostazioni.scrivi(CHIAVE, k);
        await salvaConf({
          clientId,
          fileId: nuovo.id,
          sale: inBase64(sale),
          iterazioni: ITERAZIONI,
          versione: String(nuovo.version),
          impronta: await impronta(locale),
          ultimo: Date.now(),
        });
        modificheDa = 0;
        mostraStato('allineato');
        agenda.ui.avviso(
          "Collegata: l'agenda è su Drive, cifrata. Sull'altro dispositivo: Sincronizzazione, lo stesso ID client e la stessa frase.",
          { durata: 10000 },
        );
      } catch (e) {
        mostraStato(pronta() ? 'errore' : 'spento', e.message);
        agenda.ui.avviso(`Collegamento non riuscito: ${e.message || e}.`, { durata: 10000 });
      }
    }

    async function scollega() {
      const si = await agenda.ui.conferma(
        'Questo dispositivo smette di allinearsi. I dati restano qui e su Drive; per ricollegarlo servirà di nuovo la frase segreta.',
        { titolo: 'Scollegare questo dispositivo?', si: 'Scollega' },
      );
      if (!si) return;
      clearTimeout(timer);
      chiave = null;
      permesso = null;
      const clientId = conf?.clientId;
      conf = clientId ? { clientId } : null; // l'ID client non è un segreto: resta pronto per ricollegarsi
      await agenda.impostazioni.scrivi(CHIAVE, null);
      await agenda.impostazioni.scrivi(PASS, null);
      await agenda.impostazioni.scrivi(CONF, conf);
      mostraStato('spento');
      agenda.ui.avviso('Scollegato. I dati restano qui e su Drive.', { durata: 6000 });
    }

    async function apriFinestra() {
      if (!sicuro()) {
        await agenda.ui.finestra({
          titolo: 'Sincronizzazione con Google Drive',
          corpo:
            "Qui non si può: la cifratura e Google chiedono una connessione protetta. Funziona con l'agenda pubblicata in https (sul tablet) o aperta sul PC da localhost.",
        });
        return;
      }
      if (!pronta()) return collega();
      const corpo = h('div', 'modulo sincro');
      corpo.append(
        h('p', null, `${DESCRIZIONE[stato]}${ultimoErrore && stato === 'errore' ? `: ${ultimoErrore}` : ''}.`),
        h('p', null, `Ultimo allineamento: ${quando(conf.ultimo)}.`),
        h('p', 'nota-sincro', `Nel tuo Drive il file si chiama «${NOME_FILE}» ed è cifrato con la tua frase segreta.`),
      );
      const v = await agenda.ui.finestra({
        titolo: 'Sincronizzazione con Google Drive',
        corpo,
        pulsanti: [
          { etichetta: 'Scollega', valore: 'scollega' },
          { etichetta: 'Chiudi', valore: null },
          { etichetta: 'Allinea adesso', valore: 'allinea', primario: true },
        ],
      });
      if (v === 'allinea') await tocca();
      else if (v === 'scollega') await scollega();
    }

    // ---------- barra, menu, momenti ----------

    agenda.strumento({ id: 'sincronizzazione', titolo: DESCRIZIONE.spento, icona: ICONA, tipo: 'azione', ordine: 30, azione: tocca });
    agenda.voceMenu({ id: 'sincronizzazione', gruppo: 'Backup', etichetta: 'Sincronizzazione con Drive…', ordine: 5, azione: apriFinestra });
    // la chiave di Drive per chi cifra altro con la stessa frase (il backup): si può usare, non leggere (non estraibile)
    agenda.elenco('chiave-cifratura', {
      voci: () => (pronta() ? [{ chiave, sale: daBase64(conf.sale), iterazioni: conf.iterazioni }] : []),
    });

    function cambiatoQui() {
      if (inUnione || !pronta()) return;
      if (!modificheDa) modificheDa = Date.now();
      if (stato === 'allineato' || stato === 'errore') mostraStato('da-allineare');
      if (permessoValido()) programma(PAUSA_INVIO);
    }
    agenda.aggancia('dati:modificati', cambiatoQui);
    agenda.aggancia('pagina:eliminata', cambiatoQui);
    agenda.aggancia('impostazioni:cambiate', k => {
      if (!String(k).startsWith('locale.')) cambiatoQui();
    });

    addEventListener('online', () => {
      if (!rinnovaSeServe()) allinea().catch(() => {});
    });
    document.addEventListener('visibilitychange', () => {
      // tornando all'agenda dopo l'ora del permesso (l'app era rimasta aperta dietro): si rinnova da solo
      if (document.visibilityState === 'visible' && rinnovaSeServe()) return;
      if (!pronta() || !permessoValido()) return;
      if (document.visibilityState === 'hidden') {
        if (modificheDa) allinea().catch(() => {});
      } else if (Date.now() - ultimoControllo > 60000) {
        allinea().catch(() => {});
      }
    });
    setInterval(() => {
      if (document.visibilityState === 'visible' && pronta() && permessoValido()) allinea().catch(() => {});
    }, OGNI);

    agenda.aggancia('avvio', async () => {
      if (risposta) {
        riprendiDaGoogle(risposta).catch(e => agenda.ui.avviso(`Collegamento non riuscito: ${e.message || e}.`, { durata: 10000 }));
        return;
      }
      // partiti per un rinnovo da solo e tornati senza risposta (indietro, pagina di Google che non arriva): non riuscito,
      // e niente secondo giro subito
      if (leggi(RITORNO)?.scopo === 'rinnovo') {
        await agenda.impostazioni.scrivi(RITORNO, null);
        await rinnovoFallito();
      }
      if (!pronta()) {
        mostraStato('spento');
        return;
      }
      mostraStato(permessoValido() ? 'in-corso' : 'serve-permesso');
      if (rinnovaSeServe()) return; // si va da Google e si torna
      caricaGoogle().catch(() => {});
      setTimeout(() => {
        if (permessoValido()) {
          allinea().catch(() => {});
          return;
        }
        chiediTocco();
      }, 1500);
    });
  },
};
