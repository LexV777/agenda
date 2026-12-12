// Memoria dell'agenda: IndexedDB sul dispositivo, niente server.
// Ogni pagina ha un record { id, campi: {…testo…}, inchiostro: [...tratti], modificato } che si crea alla prima scrittura.
// Le modifiche si accumulano in memoria e si scrivono su disco dopo una breve pausa (e quando l'app va in secondo piano).
//
// Per chi allinea più dispositivi (la sincronizzazione) la memoria ricorda anche le pagine cancellate, con l'ora:
// così una pagina cancellata qui non torna indietro da un altro dispositivo che ne ha ancora la copia vecchia.

const NOME_DB = 'agenda-tablet';
const PAUSA_SALVATAGGIO = 600;

let db = null;
const cache = new Map();
const sporchi = new Set();
const impostazioni = new Map();
let timer = null;
let suStato = () => {};

// pagine cancellate: id -> quando (ms). Stanno fra le impostazioni, così finiscono anche nel backup; dopo un anno
// si dimenticano (un dispositivo rimasto spento più di un anno potrebbe riportarle).
const CHIAVE_CANCELLATI = '_cancellati';
const MEMORIA_CANCELLATI = 400 * 864e5;
let cancellati = new Map();

function leggiCancellati(oggetto) {
  const adesso = Date.now();
  cancellati = new Map(Object.entries(oggetto || {}).filter(([, t]) => typeof t === 'number' && adesso - t < MEMORIA_CANCELLATI));
}

function ricordaCancellati() {
  scriviImpostazione(CHIAVE_CANCELLATI, Object.fromEntries(cancellati)).catch(e => suStato('errore', e));
}

// Impostazioni: quasi tutte valgono per l'agenda intera e viaggiano coi dati (con l'ora in cui sono cambiate).
// Restano su questo dispositivo quelle che cominciano con «locale.» (mai nel backup), quelle interne («_…») e queste:
const SOLO_QUI = new Set(['ultimaPosizione', 'backup.ultimo', 'soloStilo']);
const CHIAVE_ORE = '_ore';
const condivisa = k => !k.startsWith('locale.') && !k.startsWith('_') && !SOLO_QUI.has(k);

export function quandoStato(fn) {
  suStato = fn;
}

function richiesta(r) {
  return new Promise((ok, ko) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}

function fineTransazione(t) {
  return new Promise((ok, ko) => {
    t.oncomplete = () => ok();
    t.onerror = () => ko(t.error);
    t.onabort = () => ko(t.error || new Error('scrittura annullata'));
  });
}

export async function avvia() {
  db = await new Promise((ok, ko) => {
    const r = indexedDB.open(NOME_DB, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('pagine')) d.createObjectStore('pagine', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('impostazioni')) d.createObjectStore('impostazioni');
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
    r.onblocked = () => ko(new Error("la memoria è bloccata da un'altra finestra dell'agenda"));
  });
  const s = db.transaction('impostazioni').objectStore('impostazioni');
  const [chiavi, valori] = await Promise.all([richiesta(s.getAllKeys()), richiesta(s.getAll())]);
  chiavi.forEach((k, i) => impostazioni.set(k, valori[i]));
  leggiCancellati(impostazioni.get(CHIAVE_CANCELLATI));
  addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') salvaOra();
  });
  addEventListener('pagehide', () => salvaOra());
  // Chiede al browser di non cancellare mai da solo i dati (Chrome lo concede alle app installate).
  try {
    await navigator.storage?.persist?.();
  } catch {
    /* il browser non lo supporta: lo dice la finestra Informazioni */
  }
}

// ---------- pagine ----------

export async function leggiPagina(id) {
  if (cache.has(id)) return cache.get(id);
  const trovato = await richiesta(db.transaction('pagine').objectStore('pagine').get(id));
  if (!cache.has(id)) cache.set(id, trovato || { id, campi: {}, inchiostro: [] });
  return cache.get(id);
}

export const paginaInMemoria = id => cache.get(id) || null;

/** Modifica una pagina già letta. Il salvataggio su disco parte da solo. */
export function modificaPagina(id, fn) {
  const rec = cache.get(id);
  if (!rec) throw new Error(`la pagina ${id} non è stata letta: usa aggiornaPagina`);
  fn(rec);
  rec.modificato = Date.now();
  sporchi.add(id);
  suStato('modificato');
  clearTimeout(timer);
  timer = setTimeout(salvaOra, PAUSA_SALVATAGGIO);
}

export async function aggiornaPagina(id, fn) {
  await leggiPagina(id);
  modificaPagina(id, fn);
}

function vuota(rec) {
  return Object.entries(rec).every(([k, v]) => {
    if (k === 'id' || k === 'modificato') return true;
    if (Array.isArray(v)) return v.length === 0;
    if (v && typeof v === 'object') return Object.keys(v).length === 0;
    return v === undefined || v === null || v === '';
  });
}

export async function salvaOra() {
  clearTimeout(timer);
  if (!sporchi.size || !db) return;
  const ids = [...sporchi];
  sporchi.clear();
  try {
    const t = db.transaction('pagine', 'readwrite');
    const s = t.objectStore('pagine');
    let cancellazioni = false;
    for (const id of ids) {
      const rec = cache.get(id);
      if (!rec) continue;
      if (vuota(rec)) {
        // svuotata: si cancella, e si ricorda (sugli altri dispositivi va cancellata anche lei)
        s.delete(id);
        cancellati.set(id, rec.modificato || Date.now());
        cancellazioni = true;
      } else {
        s.put(rec);
        if (cancellati.delete(id)) cancellazioni = true;
      }
    }
    await fineTransazione(t);
    if (cancellazioni) ricordaCancellati();
    if (!sporchi.size) suStato('salvato');
  } catch (e) {
    ids.forEach(id => sporchi.add(id)); // si riprova alla prossima modifica
    suStato('errore', e);
  }
}

/** Tutte le pagine scritte il cui id comincia con `prefisso` (es. «incontro:»), le più recenti dalla memoria. */
export async function elencaPagine(prefisso) {
  await salvaOra();
  const intervallo = IDBKeyRange.bound(prefisso, `${prefisso}￿`);
  const trovate = await richiesta(db.transaction('pagine').objectStore('pagine').getAll(intervallo));
  return trovate.map(r => cache.get(r.id) || r);
}

/** Cancella una pagina dal disco e dalla memoria. */
export async function eliminaPagina(id) {
  cache.delete(id);
  sporchi.delete(id);
  const t = db.transaction('pagine', 'readwrite');
  t.objectStore('pagine').delete(id);
  await fineTransazione(t);
  cancellati.set(id, Date.now());
  ricordaCancellati();
}

/** Svuota la memoria di lavoro, tranne le pagine non ancora salvate. */
export function svuotaCache() {
  for (const id of [...cache.keys()]) if (!sporchi.has(id)) cache.delete(id);
}

export async function contaPagine() {
  return richiesta(db.transaction('pagine').objectStore('pagine').count());
}

// ---------- impostazioni ----------

export const leggiImpostazione = (k, predefinito) => (impostazioni.has(k) ? impostazioni.get(k) : predefinito);

export async function scriviImpostazione(k, v) {
  impostazioni.set(k, v);
  const t = db.transaction('impostazioni', 'readwrite');
  const s = t.objectStore('impostazioni');
  s.put(v, k);
  if (condivisa(k)) {
    const ore = { ...(impostazioni.get(CHIAVE_ORE) || {}), [k]: Date.now() };
    impostazioni.set(CHIAVE_ORE, ore);
    s.put(ore, CHIAVE_ORE);
  }
  await fineTransazione(t);
}

// ---------- backup ----------

export async function esporta() {
  await salvaOra();
  const pagine = await richiesta(db.transaction('pagine').objectStore('pagine').getAll());
  return {
    formato: 'agenda-tablet',
    versione: 1,
    esportato: new Date().toISOString(),
    pagine,
    impostazioni: Object.fromEntries([...impostazioni].filter(([k]) => !k.startsWith('locale.'))),
  };
}

/** Sostituisce tutto il contenuto con quello del backup. */
export async function importa(dati) {
  if (dati?.formato !== 'agenda-tablet' || !Array.isArray(dati.pagine)) {
    throw new Error('il file non è un backup di questa agenda');
  }
  await salvaOra();
  const t = db.transaction(['pagine', 'impostazioni'], 'readwrite');
  const sp = t.objectStore('pagine');
  sp.clear();
  for (const r of dati.pagine) if (r && typeof r.id === 'string') sp.put(r);
  // le impostazioni «locale.» (es. il collegamento alla sincronizzazione) sono di questo dispositivo: restano
  const locali = [...impostazioni].filter(([k]) => k.startsWith('locale.'));
  const nuove = [...Object.entries(dati.impostazioni || {}).filter(([k]) => !k.startsWith('locale.')), ...locali];
  const si = t.objectStore('impostazioni');
  si.clear();
  for (const [k, v] of nuove) si.put(v, k);
  await fineTransazione(t);
  cache.clear();
  sporchi.clear();
  impostazioni.clear();
  for (const [k, v] of nuove) impostazioni.set(k, v);
  leggiCancellati(impostazioni.get(CHIAVE_CANCELLATI));
  return dati.pagine.length;
}

// ---------- sincronizzazione fra dispositivi ----------

/** Tutto quello che serve a un altro dispositivo: le pagine scritte (con l'ora dell'ultima modifica) e le cancellate. */
export async function perSincronizzare() {
  await salvaOra();
  const pagine = await richiesta(db.transaction('pagine').objectStore('pagine').getAll());
  const ore = impostazioni.get(CHIAVE_ORE) || {};
  const condivise = {};
  for (const [k, v] of impostazioni) if (condivisa(k)) condivise[k] = { valore: v, ora: ore[k] || 0 };
  return { pagine, cancellati: Object.fromEntries(cancellati), impostazioni: condivise };
}

/**
 * Unisce i dati arrivati da un altro dispositivo. Per ogni pagina vince la modifica più recente; una cancellazione più
 * recente dell'ultima modifica la cancella anche qui. La riga che si sta scrivendo adesso (`proteggi`: { id, campo })
 * resta com'è anche se la pagina arriva più nuova: il resto della pagina si aggiorna, quella riga no.
 * I record già in memoria si aggiornano sul posto, così i campi disegnati continuano a scrivere nel record giusto.
 * Lo stesso per le impostazioni condivise.
 * Restituisce { arrivate: [id scritti qui], tolte: [id cancellati qui], impostazioni: [chiavi cambiate] }.
 */
export async function unisci({ pagine = [], cancellati: altrove = {}, impostazioni: loro = {} } = {}, { proteggi = null } = {}) {
  await salvaOra();
  const sostituisci = (id, nuovo) => {
    const c = cache.get(id);
    if (!c) return;
    for (const k of Object.keys(c)) delete c[k];
    Object.assign(c, structuredClone(nuovo));
  };
  const qui = new Map((await richiesta(db.transaction('pagine').objectStore('pagine').getAll())).map(r => [r.id, r]));
  const ora = r => r?.modificato || 0;
  const cambiate = new Set();
  const tolte = new Set();
  let nuoveCancellazioni = false;
  const t = db.transaction('pagine', 'readwrite');
  const s = t.objectStore('pagine');
  for (const r of pagine) {
    if (!r || typeof r.id !== 'string' || sporchi.has(r.id)) continue;
    const mia = ora(cache.get(r.id)) > ora(qui.get(r.id)) ? cache.get(r.id) : qui.get(r.id);
    if (ora(r) <= Math.max(ora(mia), cancellati.get(r.id) || 0)) continue;
    let nuovo = r;
    if (proteggi?.id === r.id && mia) {
      nuovo = structuredClone(r);
      nuovo.campi ??= {};
      const v = mia.campi?.[proteggi.campo];
      if (v === undefined) delete nuovo.campi[proteggi.campo];
      else nuovo.campi[proteggi.campo] = v;
      nuovo.modificato = Date.now(); // l'unione è nuova: va anche sugli altri dispositivi
    }
    s.put(nuovo);
    qui.set(r.id, nuovo);
    sostituisci(r.id, nuovo);
    if (cancellati.delete(r.id)) nuoveCancellazioni = true;
    cambiate.add(r.id);
  }
  for (const [id, quando] of Object.entries(altrove || {})) {
    if (typeof quando !== 'number' || sporchi.has(id) || proteggi?.id === id) continue;
    const mia = qui.get(id);
    if (mia && ora(mia) >= quando) continue; // qui è stata riscritta dopo: resta
    if (quando > (cancellati.get(id) || 0)) {
      cancellati.set(id, quando);
      nuoveCancellazioni = true;
    }
    if (mia) {
      s.delete(id);
      qui.delete(id);
      sostituisci(id, { id, campi: {}, inchiostro: [] });
      cambiate.delete(id);
      tolte.add(id);
    }
  }
  await fineTransazione(t);
  if (nuoveCancellazioni) ricordaCancellati();

  const ore = { ...(impostazioni.get(CHIAVE_ORE) || {}) };
  const chiavi = [];
  const ti = db.transaction('impostazioni', 'readwrite');
  const si = ti.objectStore('impostazioni');
  for (const [k, x] of Object.entries(loro || {})) {
    if (!condivisa(k) || !x || typeof x.ora !== 'number' || x.ora <= (ore[k] || 0)) continue;
    ore[k] = x.ora;
    if (JSON.stringify(impostazioni.get(k)) === JSON.stringify(x.valore)) continue;
    impostazioni.set(k, x.valore);
    si.put(x.valore, k);
    chiavi.push(k);
  }
  impostazioni.set(CHIAVE_ORE, ore);
  si.put(ore, CHIAVE_ORE);
  await fineTransazione(ti);
  return { arrivate: [...cambiate], tolte: [...tolte], impostazioni: chiavi };
}
