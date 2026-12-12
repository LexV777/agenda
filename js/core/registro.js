// Il registro: tutto quello che le skill aggiungono all'agenda passa da qui.
// Nessuna dipendenza: lo importano tutti i moduli del nucleo.

export const registro = {
  skills: [],          // { id, nome, descrizione, versione, attiva, errore }
  tipi: new Map(),     // tipo di pagina -> { disegna(el, pagina, rec, agenda), skill }
  sezioni: {           // pezzi di libro, in ordine: davanti, ogni settimana, in fondo
    fronte: [],
    settimana: [],
    retro: [],
  },
  allegati: [],        // pagine da inserire subito dopo le pagine di un certo tipo: { dopo, pagine(pagina, anno) }
  fasce: [],           // voci per la fascia del giorno: { voci(iso), azioni(iso), ordine }
  riquadri: [],        // riquadri da scrivere che le pagine ospitano: { posto, disegna(el, contesto), ordine }
  destinazioni: [],    // posti dove scrivere una riga in un giorno (annotazione veloce, messaggio vocale): { id, etichetta, descrizione, conOra, scrivi({ iso, ora, testo }), ordine }
  schede: [],          // schede che una skill sa compilare da fuori (messaggio vocale): { id, etichetta, descrizione, campi, esistenti(), titolo(valori), scrivi({ rif, valori }), ordine }
  elenchi: [],         // voci che le skill danno a chi le chiede per nome (es. 'aperte' di una settimana): { nome, voci(contesto), ordine }
  cercabili: [],       // come si leggono i dati salvati: { prefisso, pagina(id, rec) | apri(id, campo) + titolo(rec), etichetta(campo, rec), persone(campo, rec), persona(rec) }
  strumenti: [],       // bottoni della barra (penna, gomma, …)
  menu: [],            // voci del menu laterale
  impostazioni: [],    // campi della finestra Impostazioni
  ganci: new Map(),    // nome evento -> [{ fn, skill }]
  errori: [],          // errori delle skill, per mostrarli all'utente
  skillCorrente: null, // la skill che si sta installando (per attribuire i contributi)
};

let suErrore = null;
export function quandoErrore(fn) {
  suErrore = fn;
}

/** Un errore di una skill si mostra e si scrive in console: non resta mai muto. */
export function segnalaErrore(skill, dove, errore) {
  const chi = skill || 'nucleo';
  console.error(`[skill ${chi}] ${dove}:`, errore);
  const voce = { skill: chi, dove, messaggio: String(errore?.message || errore) };
  registro.errori.push(voce);
  suErrore?.(voce);
}

export function aggancia(nome, fn) {
  const lista = registro.ganci.get(nome) || [];
  lista.push({ fn, skill: registro.skillCorrente });
  registro.ganci.set(nome, lista);
}

/** Avvisa tutte le skill di un evento. Se una skill sbaglia, le altre vanno avanti e l'errore si vede. */
export function emetti(nome, ...argomenti) {
  for (const { fn, skill } of registro.ganci.get(nome) || []) {
    try {
      fn(...argomenti);
    } catch (e) {
      segnalaErrore(skill, `evento ${nome}`, e);
    }
  }
}

export async function emettiAsync(nome, ...argomenti) {
  for (const { fn, skill } of registro.ganci.get(nome) || []) {
    try {
      await fn(...argomenti);
    } catch (e) {
      segnalaErrore(skill, `evento ${nome}`, e);
    }
  }
}
