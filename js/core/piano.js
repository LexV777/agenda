// Il piano del libro: l'elenco ordinato di tutte le pagine di un'annata.
//
//   copertina · [pagine «fronte»] · per ogni settimana [pagine «settimana»] · [pagine «retro»] · retrocopertina
//
// Ogni sezione viene pareggiata con una pagina di note, così che il blocco di ogni settimana
// cominci sempre su una pagina di sinistra: la doppia pagina settimanale resta affiancata.
// Le skill possono allegare pagine dopo una pagina di un certo tipo: il piano si rifà quando cambiano.
//
// L'agenda può cominciare da un giorno qualsiasi (impostazione «inizioAgenda»), come quelle di carta che si
// comprano a dicembre: la prima annata parte dalla settimana di quel giorno. Da settembre in poi la prima
// annata è quella dell'anno dopo (cominciando il 12 dicembre 2026 la prima è il 2027, con dentro le ultime
// settimane del 2026); prima di allora è quella dell'anno stesso, dalla settimana del giorno scelto.
// Le annate precedenti non ci sono: chi le chiede apre la prima.

import { registro, segnalaErrore } from './registro.js';
import * as cal from './calendario.js';
import * as store from './store.js';

/** Il giorno da cui comincia l'agenda (aaaa-mm-gg), o null: ogni annata dal 1° gennaio. */
export function inizioAgenda() {
  const v = store.leggiImpostazione('inizioAgenda', '');
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

/** La prima annata dell'agenda, o null se non c'è un inizio. */
export function primoAnno() {
  const inizio = inizioAgenda();
  if (!inizio) return null;
  const anno = Number(inizio.slice(0, 4));
  return Number(inizio.slice(5, 7)) >= 9 ? anno + 1 : anno;
}

/** L'annata che si apre quando si chiede `anno`: prima della prima annata, la prima. */
export function annataPer(anno) {
  const primo = primoAnno();
  return primo && anno < primo ? primo : anno;
}

/** I lunedì delle settimane di un'annata; la prima annata parte dalla settimana dell'inizio. */
function settimaneDi(anno) {
  const inizio = inizioAgenda();
  if (!inizio || anno !== primoAnno()) return cal.settimaneDellAnno(anno);
  const fine = new Date(anno, 11, 31, 12);
  const lunedi = [];
  for (let l = cal.lunediDi(cal.daISO(inizio)); l <= fine; l = cal.piuGiorni(l, 7)) lunedi.push(l);
  return lunedi;
}

function chiama(sezione, ...argomenti) {
  try {
    return sezione.pagine(...argomenti) || [];
  } catch (e) {
    segnalaErrore(sezione.skill, 'costruzione delle pagine', e);
    return [];
  }
}

/**
 * Dopo ogni pagina mette quelle che le skill le allegano (es. le schede di un incontro dopo il suo giorno).
 * Un allegato occupa sempre fogli interi (un numero pari di pagine): se una skill ne dà un numero dispari
 * si aggiunge il retro come pagina di note. Così le pagine di riempimento della settimana non compaiono
 * e scompaiono quando si aggiunge una scheda, e quello che c'è scritto sopra non resta mai nascosto.
 */
function conAllegati(pagine, anno) {
  if (!registro.allegati.length) return pagine;
  return pagine.flatMap(p => {
    const extra = [];
    for (const a of registro.allegati) {
      if (a.dopo !== p.tipo) continue;
      let gruppo = [];
      try {
        gruppo = a.pagine(p, anno) || [];
      } catch (e) {
        segnalaErrore(a.skill, `pagine allegate a ${p.id}`, e);
      }
      if (gruppo.length % 2 === 1) gruppo.push({ tipo: 'note', id: `${gruppo.at(-1).id}:retro`, titolo: 'Note' });
      extra.push(...gruppo);
    }
    return [p, ...extra];
  });
}

/**
 * Porta le pagine a un numero pari con una pagina di note. Se una skill ha già preso l'id di quella pagina
 * (es. la revisione della settimana, che usa la pagina di note della settimana) il riempimento ne prende un altro.
 */
function pareggia(pagine, notaDiRiempimento) {
  if (pagine.length % 2 === 0) return;
  const preso = pagine.some(p => p.id === notaDiRiempimento.id);
  pagine.push(preso ? { ...notaDiRiempimento, id: `${notaDiRiempimento.id}:pari` } : notaDiRiempimento);
}

export function descriviSettimana(lunedi) {
  const giorni = Array.from({ length: 7 }, (_, i) => cal.piuGiorni(lunedi, i));
  const w = cal.settimanaISO(lunedi);
  return {
    lunedi,
    giorni,
    iso: giorni.map(cal.dataISO),
    anno: w.anno,
    numero: w.numero,
    chiave: w.chiave,
    intervallo: cal.intervalloSettimana(lunedi),
  };
}

export function costruisciPiano(anno) {
  const pagine = [{ tipo: 'copertina', id: `copertina:${anno}`, titolo: `Agenda ${anno}`, anno }];

  const fronte = conAllegati(registro.sezioni.fronte.flatMap(s => chiama(s, anno)), anno);
  pareggia(fronte, { tipo: 'note', id: `note:fronte:${anno}`, titolo: 'Note' });
  pagine.push(...fronte);

  for (const lunedi of settimaneDi(anno)) {
    const sett = descriviSettimana(lunedi);
    const blocco = conAllegati(registro.sezioni.settimana.flatMap(s => chiama(s, sett, anno)), anno);
    pareggia(blocco, {
      tipo: 'note',
      id: `note:${sett.chiave}`,
      titolo: `Note · settimana ${sett.numero}`,
      sottotitolo: sett.intervallo,
      settimana: sett,
      date: sett.iso,
      priorita: -1,
    });
    pagine.push(...blocco);
  }

  const retro = conAllegati(registro.sezioni.retro.flatMap(s => chiama(s, anno)), anno);
  pareggia(retro, { tipo: 'note', id: `note:retro:${anno}`, titolo: 'Note' });
  pagine.push(...retro);

  pagine.push({ tipo: 'retrocopertina', id: `retrocopertina:${anno}`, titolo: `Agenda ${anno}`, anno });

  const perId = new Map();
  const perData = new Map();
  pagine.forEach((p, i) => {
    if (perId.has(p.id)) console.error(`Pagina ripetuta nel piano: ${p.id}`);
    perId.set(p.id, i);
    for (const d of p.date || []) {
      const prima = perData.get(d);
      if (prima === undefined || (pagine[prima].priorita || 0) < (p.priorita || 0)) perData.set(d, i);
    }
  });
  return { anno, pagine, perId, perData };
}
