// Avvio dell'agenda: apre la memoria, installa il nucleo e le skill, costruisce l'interfaccia e il libro.
//
// L'oggetto `agenda` qui sotto è l'unica porta che le skill usano: tutto ciò che una skill
// può fare passa da lì (vedi js/skills/_modello.js e 00_LEGGIMI.md).

import * as store from './core/store.js';
import * as cal from './core/calendario.js';
import { registro, aggancia, emetti, emettiAsync, segnalaErrore } from './core/registro.js';
import { creaLibro } from './core/libro.js';
import { creaUI, h, ICONE } from './core/ui.js';
import { campoTesto, campoSpunta, scriviCampo } from './core/campi.js';
import { disegnaFascia, aggiornaFasce, dimenticaFasce, vociFascia } from './core/fascia.js';
import { descriviSettimana } from './core/piano.js';
import { disegnaRiquadri } from './core/riquadri.js';
import * as testi from './core/testi.js';
import { registraPagineNucleo } from './core/pagine-nucleo.js';
import ELENCO_SKILL from './skills/indice.js';

export const VERSIONE = '0.12.0';

let ridisegnaQuandoLibero = () => {};

function creaAgenda() {
  let strumentoAttivo = 'mano';
  const chi = () => registro.skillCorrente;

  const agenda = {
    versione: VERSIONE,
    cal,
    h,
    icone: ICONE,
    libro: null, // pronto dopo l'installazione delle skill
    ui: null,

    // --- cosa una skill può aggiungere ---
    tipoPagina(tipo, def) {
      if (registro.tipi.has(tipo)) console.warn(`Il tipo di pagina «${tipo}» viene ridefinito da ${chi()}`);
      registro.tipi.set(tipo, { ...def, tipo, skill: chi() });
    },
    sezione(posizione, def) {
      const lista = registro.sezioni[posizione];
      if (!lista) throw new Error(`sezione sconosciuta «${posizione}»: usa fronte, settimana o retro`);
      lista.push({ ordine: 50, ...def, skill: chi() });
      lista.sort((a, b) => a.ordine - b.ordine);
    },
    allegato(dopo, def) {
      registro.allegati.push({ ...def, dopo, skill: chi() });
    },
    fascia(def) {
      registro.fasce.push({ ordine: 50, ...def, skill: chi() });
    },
    riquadro(posto, def) {
      registro.riquadri.push({ ordine: 50, ...def, posto, skill: chi() });
    },
    /**
     * Voci da dare a chi le chiede per nome: es. elenco('aperte', { async voci({ settimana }) {…} }) dice cosa è
     * rimasto aperto in una settimana. Ogni voce: { testo, nota, segno, gruppo, iso, ora, avviso, pagina, record,
     * campo, vai }. Chi le legge usa leggiElenco(nome, contesto).
     */
    elenco(nome, def) {
      registro.elenchi.push({ ordine: 50, ...def, nome, skill: chi() });
    },
    /**
     * Un posto dove si può scrivere una riga in un giorno (es. le ore e le cose da fare della pagina del giorno):
     * lo usano l'annotazione veloce e il messaggio vocale. scrivi({ iso, ora, testo }) scrive e dice dove: { pagina,
     * record, campo, posizione, nota }. conOra: il posto vuole un'ora ('hh:mm'), come un appuntamento.
     * descrizione: cosa ci va, detto per chi sceglie il posto al posto dell'utente (il messaggio vocale).
     */
    destinazione(def) {
      registro.destinazioni.push({ ordine: 50, conOra: false, ...def, skill: chi() });
    },
    destinazioni: () => [...registro.destinazioni].sort((a, b) => a.ordine - b.ordine),
    /**
     * Una scheda che la skill sa compilare da fuori (la usa il messaggio vocale): una persona in rubrica, un progetto,
     * un incontro. campi: [{ id, etichetta, spiega, elenco }] (spiega = cosa ci va, detto per chi compila; elenco =
     * più voci). esistenti() → [{ rif, titolo, nota }] le schede già scritte, per aggiornarle invece di rifarle.
     * titolo(valori) → come si chiama una scheda nuova. prepara({ rif, valori }) → { rif, valori }: cosa scriverà
     * davvero (la scheda ritrovata anche per nome, solo i valori che cambiano), per mostrarlo prima. scrivi({ rif,
     * valori }) crea (rif null) o aggiorna e dice { id, titolo, apri() }. Un valore vuoto non cambia niente: come
     * unire il resto (aggiungere alle note, non cambiare un nome…) lo decide la skill.
     */
    scheda(def) {
      registro.schede.push({ ordine: 50, ...def, skill: chi() });
    },
    schede: () => [...registro.schede].sort((a, b) => a.ordine - b.ordine),
    async leggiElenco(nome, contesto) {
      const defs = registro.elenchi.filter(e => e.nome === nome).sort((a, b) => a.ordine - b.ordine);
      const esiti = await Promise.all(
        defs.map(async d => {
          try {
            return ((await d.voci(contesto)) || []).map(v => ({ ...v, skill: d.skill }));
          } catch (e) {
            segnalaErrore(d.skill, `elenco «${nome}»`, e);
            return [];
          }
        }),
      );
      return esiti.flat();
    },
    esisteTipo: tipo => registro.tipi.has(tipo),
    /**
     * Dice come leggere i record il cui id comincia con `prefisso`: su che pagina stanno e come si chiamano i campi.
     * Chi tiene record fuori dal libro (es. la rubrica) dà invece apri(id, campo) e titolo(rec); persona(rec) è il
     * nome della persona di cui parla il record.
     */
    cercabile(prefisso, def) {
      registro.cercabili.push({ ...def, prefisso, skill: chi() });
    },
    /**
     * Pagina ed etichetta di un campo salvato (vince il prefisso più lungo). Senza descrizione la pagina è l'id stesso
     * e l'etichetta è vuota; etichetta `null` vuol dire «non è testo da cercare». Per i record fuori dal libro
     * `apri(campo)` apre la loro scheda e `titolo` dice come chiamarla; `persona` è il nome di cui parla il record.
     */
    descriviCampo(id, campo, rec) {
      const vuota = { pagina: id, etichetta: '', persone: false, apri: null, titolo: null, persona: '', nome: '' };
      const def = registro.cercabili.filter(c => id.startsWith(c.prefisso)).sort((a, b) => b.prefisso.length - a.prefisso.length)[0];
      if (!def) return vuota;
      try {
        const etichetta = def.etichetta ? def.etichetta(campo, rec) : '';
        return {
          pagina: def.apri ? null : def.pagina?.(id, rec) ?? id,
          etichetta: etichetta === null ? null : etichetta ?? '',
          persone: !!def.persone?.(campo, rec),
          apri: def.apri ? (c, posizione) => def.apri(id, c, posizione) : null,
          titolo: def.titolo ? def.titolo(rec) ?? null : null,
          persona: String(def.persona?.(rec) ?? '').trim(),
          nome: String(def.nome?.(rec) ?? '').trim(),
        };
      } catch (e) {
        segnalaErrore(def.skill, `descrizione di ${id} · ${campo}`, e);
        return vuota;
      }
    },
    strumento(def) {
      registro.strumenti.push({ ordine: 50, tipo: 'selezionabile', ...def, skill: chi() });
    },
    voceMenu(def) {
      registro.menu.push({ gruppo: 'Agenda', ordine: 50, ...def, skill: chi() });
    },
    impostazione(def) {
      registro.impostazioni.push({ tipo: 'testo', ...def, skill: chi() });
    },
    aggancia,

    // --- dati ---
    dati: {
      leggi: store.leggiPagina,
      inMemoria: store.paginaInMemoria,
      modifica: store.modificaPagina,
      aggiorna: store.aggiornaPagina,
      elenca: store.elencaPagine,
      async elimina(id) {
        await store.eliminaPagina(id);
        emetti('pagina:eliminata', id);
      },
      salvaOra: store.salvaOra,
      scriviCampo,
      esporta: store.esporta,
      importa: store.importa,
      conta: store.contaPagine,
      // --- per chi allinea più dispositivi ---
      perSincronizzare: store.perSincronizzare,
      /**
       * Unisce i dati di un altro dispositivo (vince la modifica più recente), avvisa le skill
       * («pagina:arrivata», «pagina:eliminata», «impostazioni:cambiate») e ridisegna le pagine aperte.
       */
      async unisci(altrove) {
        // la riga che si sta scrivendo adesso resta com'è
        const el = document.activeElement;
        const proteggi = el?.dataset?.record && el.dataset.campo ? { id: el.dataset.record, campo: el.dataset.campo } : null;
        const cambiate = await store.unisci(altrove, { proteggi });
        for (const id of cambiate.tolte) emetti('pagina:eliminata', id);
        for (const id of cambiate.arrivate) emetti('pagina:arrivata', id, await store.leggiPagina(id));
        for (const k of cambiate.impostazioni) emetti('impostazioni:cambiate', k, store.leggiImpostazione(k));
        if (cambiate.arrivate.length || cambiate.tolte.length || cambiate.impostazioni.length) {
          emetti('dati:arrivati', cambiate);
          ridisegnaQuandoLibero();
        }
        return cambiate;
      },
    },
    impostazioni: {
      leggi(id) {
        const def = registro.impostazioni.find(i => i.id === id);
        return store.leggiImpostazione(id, def?.predefinito);
      },
      async scrivi(id, valore) {
        await store.scriviImpostazione(id, valore);
        emetti('impostazioni:cambiate', id, valore);
      },
    },

    // --- campi pronti per le pagine ---
    testo: campoTesto,
    spunta: campoSpunta,
    disegnaFascia: (iso, opzioni) => disegnaFascia(agenda, iso, opzioni),
    aggiornaFasce: giorni => aggiornaFasce(agenda, giorni),
    disegnaRiquadri: (posto, contesto) => disegnaRiquadri(agenda, posto, contesto),
    vociFascia: iso => vociFascia(iso),
    /** La settimana che contiene questo giorno: { lunedi, giorni, iso, anno, numero, chiave, intervallo }. */
    settimana: data => descriviSettimana(cal.lunediDi(typeof data === 'string' ? cal.daISO(data) : data)),

    // --- i testi scritti a tastiera, per chi li cerca o li collega (ricerca, @persone, #progetti) ---
    testi: {
      raccogli: () => testi.raccogli(agenda),
      mostra: (voce, posizione) => testi.mostra(agenda, voce, posizione),
      piega: testi.piega,
      chiave: testi.chiave,
      nomi: testi.nomi,
      separaPersone: testi.separaPersone,
      evidenzia: testi.evidenzia,
      estratto: testi.estratto,
    },

    // --- strumento attivo (mano, penna, …) ---
    get strumentoAttivo() {
      return strumentoAttivo;
    },
    scegliStrumento(id) {
      strumentoAttivo = id;
      document.body.dataset.strumento = id;
      emetti('strumento:cambiato', id);
      agenda.ui?.aggiornaStrumenti();
    },
  };
  return agenda;
}

async function caricaSkill() {
  const esiti = await Promise.allSettled(ELENCO_SKILL.map(file => import(`./skills/${file}`)));
  return esiti.map((esito, i) => ({ file: ELENCO_SKILL[i], esito }));
}

async function avvia() {
  const radice = document.getElementById('app');
  try {
    await store.avvia();
  } catch (e) {
    radice.replaceChildren(h('div', 'errore-avvio', `Non riesco ad aprire la memoria dell'agenda: ${e.message}`));
    return;
  }

  const agenda = creaAgenda();
  window.agenda = agenda; // comodo per provare dalla console

  // dopo dati arrivati da un altro dispositivo: si ridisegna, ma non sotto le dita di chi sta scrivendo
  let ridisegnoInAttesa = false;
  ridisegnaQuandoLibero = () => {
    if (ridisegnoInAttesa || !agenda.libro) return;
    const scrive = () => document.activeElement?.matches?.('input, textarea, [contenteditable="true"]');
    if (!scrive()) {
      agenda.libro.ridisegnaTutto();
      return;
    }
    ridisegnoInAttesa = true;
    const prova = setInterval(() => {
      if (scrive()) return;
      clearInterval(prova);
      ridisegnoInAttesa = false;
      agenda.libro.ridisegnaTutto();
    }, 1000);
  };

  // nucleo
  registro.skillCorrente = 'nucleo';
  agenda.impostazione({ id: 'proprietario', etichetta: 'Nome sulla copertina', tipo: 'testo', predefinito: '', ridisegna: true });
  agenda.impostazione({ id: 'apriOggi', etichetta: "All'avvio apri alla pagina di oggi", tipo: 'sìno', predefinito: true });
  agenda.impostazione({ id: 'inizioAgenda', etichetta: "L'agenda comincia dal (vuoto: dal 1° gennaio)", tipo: 'data', predefinito: '', ridisegna: true });
  agenda.strumento({ id: 'mano', titolo: 'Sfoglia e scrivi con la tastiera', icona: ICONE.mano, ordine: 0 });
  agenda.aggancia('pagina:smontata', el => dimenticaFasce(el));
  registraPagineNucleo(agenda);
  registro.skillCorrente = null;

  // skill: un file rotto non ferma le altre
  const spente = new Set(store.leggiImpostazione('skillSpente', []));
  for (const { file, esito } of await caricaSkill()) {
    if (esito.status === 'rejected') {
      registro.skills.push({ id: file, nome: file, attiva: false, errore: String(esito.reason?.message || esito.reason) });
      segnalaErrore(file, 'caricamento del file', esito.reason);
      continue;
    }
    const s = esito.value.default;
    const voce = { id: s.id, nome: s.nome, descrizione: s.descrizione, versione: s.versione, attiva: !spente.has(s.id), errore: null };
    registro.skills.push(voce);
    if (!voce.attiva) continue;
    registro.skillCorrente = s.id;
    try {
      s.installa(agenda);
    } catch (e) {
      voce.errore = String(e.message || e);
      segnalaErrore(s.id, 'installazione', e);
    } finally {
      registro.skillCorrente = null;
    }
  }

  // interfaccia e libro
  agenda.ui = creaUI(agenda, radice);
  agenda.libro = creaLibro(agenda, agenda.ui.tavolo);
  agenda.ui.costruisciStrumenti();
  agenda.scegliStrumento('mano');
  store.quandoStato((stato, errore) => {
    agenda.ui.statoSalvataggio(stato, errore);
    // a ogni modifica (anche una lettera): chi riassume dati di altre pagine sa che deve rileggerli
    if (stato === 'modificato') emetti('dati:modificati');
  });

  let attesaPosizione;
  aggancia('libro:girato', st => {
    clearTimeout(attesaPosizione);
    attesaPosizione = setTimeout(() => store.scriviImpostazione('ultimaPosizione', { anno: st.anno, id: st.pagine[0]?.id }), 800);
  });

  await emettiAsync('avvio', agenda);

  let anno = cal.oggi().getFullYear();
  let dove = { data: cal.oggiISO() };
  if (!agenda.impostazioni.leggi('apriOggi')) {
    const ultima = store.leggiImpostazione('ultimaPosizione');
    if (ultima?.anno) {
      anno = ultima.anno;
      dove = { id: ultima.id };
    }
  }
  await agenda.libro.apriAnno(anno, dove);

  if ('serviceWorker' in navigator && isSecureContext) {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('Funzionamento offline non attivato:', e));
  }
}

avvia();
