// Interfaccia attorno al libro: barra in alto, menu laterale, finestre, avvisi.
// Le skill ci aggiungono bottoni (strumenti), voci di menu e impostazioni passando dal registro.

import { registro, aggancia, quandoErrore, segnalaErrore } from './registro.js';
import * as store from './store.js';

export const ICONE = {
  menu: '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  mano: '<svg viewBox="0 0 24 24"><path d="M8 13.5V6a1.5 1.5 0 0 1 3 0v5.5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11.5V6a1.5 1.5 0 0 1 3 0v7.5c0 3.9-2.6 6.5-6.2 6.5-2.6 0-4.3-1.2-5.6-3.4L3.6 14a1.5 1.5 0 0 1 2.6-1.5L8 15"/></svg>',
  sinistra: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  destra: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
};

export function h(tag, classe, testo) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo !== undefined && testo !== null) e.textContent = testo;
  return e;
}

function bottoneIcona(icona, titolo) {
  const b = h('button');
  b.innerHTML = icona;
  b.title = titolo;
  b.setAttribute('aria-label', titolo);
  return b;
}

const maiuscola = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export function creaUI(agenda, radice) {
  const { cal } = agenda;
  radice.replaceChildren();

  const barra = h('header', 'barra');
  const bMenu = bottoneIcona(ICONE.menu, 'Menu');
  const bOggi = h('button', 'bottone-testo', 'Oggi');
  const titolo = h('button', 'titolo');
  titolo.title = 'Vai a una data';
  const strumenti = h('div', 'strumenti');
  const puntoSalvataggio = h('span', 'stato-salvataggio');
  puntoSalvataggio.title = 'Tutto salvato';
  barra.append(bMenu, bOggi, titolo, strumenti, puntoSalvataggio);
  const tavolo = h('main', 'tavolo');
  const avvisi = h('div', 'avvisi');
  radice.append(barra, tavolo, avvisi);

  bMenu.onclick = () => apriMenu();
  bOggi.onclick = () => agenda.libro.vaiAData(cal.oggiISO());
  titolo.onclick = () => apriVaiA();

  // ---------- titolo della barra ----------

  function titoloApertura(pagine) {
    const giorni = pagine.filter(p => p.data);
    if (giorni.length === 2 && giorni.length === pagine.length) {
      const [a, b] = giorni.map(p => cal.daISO(p.data));
      const nome = d => `${cal.GIORNI[cal.giornoSettimana(d)]} ${d.getDate()}`;
      if (a.getMonth() === b.getMonth()) return maiuscola(`${nome(a)} e ${nome(b)} ${cal.MESI[b.getMonth()]} ${b.getFullYear()}`);
    }
    // il retro di un foglio (p.fronte = id del suo fronte) tace quando il fronte è in vista;
    // una pagina allegata a un giorno (p.giorno) usa il titolo breve quando quel giorno è già in vista
    const titoli = pagine
      .filter(p => !(p.fronte && p.fronte !== p.id && pagine.some(q => q.id === p.fronte)))
      .map(p => (p.titoloBreve && pagine.some(q => q.data && q.data === p.giorno) ? p.titoloBreve : p.titolo));
    return [...new Set(titoli.filter(Boolean))].map(maiuscola).join(' · ');
  }
  aggancia('libro:girato', st => {
    titolo.textContent = titoloApertura(st.pagine);
  });

  // ---------- avvisi ----------

  function avviso(testo, { azione, durata = 5000 } = {}) {
    const a = h('div', 'avviso');
    a.append(h('span', null, testo));
    if (azione) {
      const b = h('button', null, azione.etichetta);
      b.onclick = () => {
        a.remove();
        azione.fn();
      };
      a.append(b);
    }
    avvisi.append(a);
    setTimeout(() => a.remove(), durata);
  }

  const erroriVisti = new Set();
  function mostraErrore({ skill, dove, messaggio }) {
    const chiave = `${skill}|${dove}`;
    if (erroriVisti.has(chiave)) return;
    erroriVisti.add(chiave);
    const nome = registro.skills.find(s => s.id === skill)?.nome || skill;
    avviso(`Errore in «${nome}» (${dove}): ${messaggio}`, { durata: 10000 });
  }
  registro.errori.forEach(mostraErrore);
  quandoErrore(mostraErrore);

  function statoSalvataggio(stato, errore) {
    puntoSalvataggio.dataset.stato = stato;
    puntoSalvataggio.title = { salvato: 'Tutto salvato', modificato: 'Salvataggio in corso…', errore: 'Salvataggio non riuscito' }[stato] || '';
    if (stato === 'errore') avviso(`Non riesco a salvare sul tablet: ${errore?.message || errore}. Riprovo alla prossima modifica.`, { durata: 10000 });
  }

  // ---------- finestre ----------

  function finestra({ titolo: testoTitolo, corpo, pulsanti = [{ etichetta: 'Chiudi', valore: null, primario: true }] }) {
    return new Promise(ok => {
      const d = h('dialog', 'finestra');
      let valore = null;
      const corpoEl = h('div', 'corpo');
      if (typeof corpo === 'string') corpoEl.append(h('p', null, corpo));
      else if (corpo) corpoEl.append(corpo);
      const piede = h('footer');
      for (const p of pulsanti) {
        const b = h('button', p.primario ? 'bottone primario' : 'bottone', p.etichetta);
        b.onclick = () => {
          valore = p.valore;
          d.close();
        };
        piede.append(b);
      }
      d.append(h('header', null, testoTitolo), corpoEl, piede);
      document.body.append(d);
      d.addEventListener('close', () => {
        d.remove();
        ok(valore);
      });
      d.showModal();
    });
  }

  async function conferma(testo, { titolo: t = 'Conferma', si = 'Procedi', no = 'Annulla' } = {}) {
    const v = await finestra({ titolo: t, corpo: testo, pulsanti: [{ etichetta: no, valore: false }, { etichetta: si, valore: true, primario: true }] });
    return v === true;
  }

  async function apriVaiA() {
    const corpo = h('div', 'modulo');
    const campo = h('input');
    campo.type = 'date';
    const visibile = agenda.libro.visibili().find(p => p.data);
    campo.value = visibile?.data || cal.oggiISO();
    corpo.append(campo);
    const v = await finestra({ titolo: 'Vai a una data', corpo, pulsanti: [{ etichetta: 'Annulla', valore: false }, { etichetta: 'Vai', valore: true, primario: true }] });
    if (v && campo.value) await agenda.libro.vaiAData(campo.value);
  }

  // ---------- strumenti nella barra ----------

  let popover = null;
  function chiudiPopover() {
    popover?.pop.remove();
    popover?.velo.remove();
    popover = null;
  }

  function apriOpzioni(s, bottone) {
    chiudiPopover();
    const pop = h('div', 'popover');
    const velo = h('div', 'velo-trasparente');
    velo.onclick = chiudiPopover;
    try {
      s.opzioni(pop, chiudiPopover);
    } catch (e) {
      segnalaErrore(s.skill, `opzioni di ${s.id}`, e);
      return;
    }
    document.body.append(velo, pop);
    const r = bottone.getBoundingClientRect();
    pop.style.top = `${r.bottom + 6}px`; // sotto il bottone: sul telefono può stare nella seconda riga della barra
    const larghezza = pop.offsetWidth;
    pop.style.left = `${Math.max(8, Math.min(innerWidth - larghezza - 8, r.left + r.width / 2 - larghezza / 2))}px`;
    popover = { pop, velo };
  }

  // I bottoni si raccolgono in gruppi (azioni, modi, azioni…), separati da un filetto.
  function costruisciStrumenti() {
    strumenti.replaceChildren();
    const lista = [...registro.strumenti].sort((a, b) => a.ordine - b.ordine);
    const selezionabili = lista.filter(s => s.tipo === 'selezionabile');
    let tipoPrecedente = null;
    let gruppo = null;
    for (const s of lista) {
      if (s.tipo === 'selezionabile' && selezionabili.length < 2) continue; // un solo modo: niente da scegliere
      if (!gruppo || tipoPrecedente !== s.tipo) {
        gruppo = h('div', 'gruppo-strumenti');
        strumenti.append(gruppo);
      }
      tipoPrecedente = s.tipo;
      const b = bottoneIcona(s.icona, s.titolo);
      b.dataset.id = s.id;
      if (s.colore) b.append(h('span', 'punto-colore'));
      b.onclick = async () => {
        if (s.tipo === 'azione') {
          try {
            await s.azione();
          } catch (e) {
            segnalaErrore(s.skill, `strumento ${s.id}`, e);
          }
          return;
        }
        if (agenda.strumentoAttivo === s.id && s.opzioni) apriOpzioni(s, b);
        else agenda.scegliStrumento(s.id);
      };
      gruppo.append(b);
    }
    aggiornaStrumenti();
    adattaBarra();
  }

  // Sul telefono i bottoni non stanno in una riga: l'ultimo gruppo resta accanto al titolo, gli altri scendono
  // in una seconda riga (più compatta). Si misura sempre la barra a una riga sola, così la scelta non oscilla:
  // togliere e rimettere la classe avviene prima che la pagina si ridisegni.
  const TITOLO_MINIMO = 48;
  function adattaBarra() {
    barra.classList.remove('due-righe');
    const larghezza = el => {
      const st = getComputedStyle(el);
      return el.offsetWidth + parseFloat(st.marginLeft) + parseFloat(st.marginRight);
    };
    const st = getComputedStyle(barra);
    const spazio = barra.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight);
    const gruppi = [...strumenti.children];
    const serve =
      [bMenu, bOggi, puntoSalvataggio, ...gruppi].reduce((t, el) => t + larghezza(el), 0) +
      2 * Math.max(0, gruppi.length - 1) + // spazio fra i gruppi
      4 * 4 + // spazio fra gli elementi della barra
      TITOLO_MINIMO;
    barra.classList.toggle('due-righe', serve > spazio + 0.5);
  }
  new ResizeObserver(adattaBarra).observe(barra);
  document.fonts?.ready.then(adattaBarra);

  function aggiornaStrumenti() {
    for (const b of strumenti.querySelectorAll('button')) {
      b.classList.toggle('attivo', b.dataset.id === agenda.strumentoAttivo);
      const s = registro.strumenti.find(x => x.id === b.dataset.id);
      const punto = b.querySelector('.punto-colore');
      if (punto && s?.colore) punto.style.background = s.colore();
    }
  }

  // ---------- menu laterale ----------

  function apriMenu() {
    const velo = h('div', 'velo');
    const pannello = h('nav', 'cassetto');
    const chiudi = () => {
      velo.remove();
      pannello.remove();
    };
    velo.onclick = chiudi;

    const testa = h('div', 'cassetto-testa');
    testa.append(h('span', 'cassetto-titolo', 'Agenda'), h('span', 'cassetto-versione', `v${agenda.versione}`));
    pannello.append(testa);

    // anno
    const rigaAnno = h('div', 'riga-anno');
    const meno = bottoneIcona(ICONE.sinistra, 'Anno precedente');
    const piu = bottoneIcona(ICONE.destra, 'Anno successivo');
    const etichetta = h('span', 'anno-corrente', String(agenda.libro.anno));
    const primo = agenda.libro.primoAnno;
    const cambiaAnno = async delta => {
      await agenda.libro.apriAnno(agenda.libro.anno + delta);
      etichetta.textContent = String(agenda.libro.anno);
      meno.disabled = !!primo && agenda.libro.anno <= primo;
    };
    meno.disabled = !!primo && agenda.libro.anno <= primo;
    meno.onclick = () => cambiaAnno(-1);
    piu.onclick = () => cambiaAnno(1);
    rigaAnno.append(meno, etichetta, piu);
    pannello.append(h('h2', null, 'Annata'), rigaAnno);

    // vai a una data
    const rigaVai = h('div', 'riga-vai');
    const data = h('input');
    data.type = 'date';
    data.value = cal.oggiISO();
    const vai = h('button', 'bottone primario', 'Vai');
    vai.onclick = () => {
      if (!data.value) return;
      chiudi();
      agenda.libro.vaiAData(data.value);
    };
    rigaVai.append(data, vai);
    pannello.append(h('h2', null, 'Vai a'), rigaVai);

    // voci delle skill, per gruppo
    const voce = (etichettaVoce, azione, skill) => {
      const b = h('button', 'voce', etichettaVoce);
      b.onclick = async () => {
        chiudi();
        try {
          await azione();
        } catch (e) {
          segnalaErrore(skill, `menu «${etichettaVoce}»`, e);
        }
      };
      return b;
    };
    const gruppi = new Map([['Agenda', []]]); // il gruppo «Agenda» sempre per primo
    for (const v of [...registro.menu].sort((a, b) => a.ordine - b.ordine)) {
      if (!gruppi.has(v.gruppo)) gruppi.set(v.gruppo, []);
      gruppi.get(v.gruppo).push(v);
    }
    for (const [gruppo, voci] of gruppi) {
      if (!voci.length) continue;
      pannello.append(h('h2', null, gruppo));
      for (const v of voci) pannello.append(voce(v.etichetta, v.azione, v.skill));
    }

    pannello.append(
      h('h2', null, 'Sistema'),
      voce('Impostazioni', apriImpostazioni),
      voce(`Skill (${registro.skills.filter(s => s.attiva).length} attive)`, apriSkill),
      voce('Informazioni', apriInfo),
    );
    document.body.append(velo, pannello);
  }

  // ---------- impostazioni ----------

  async function apriImpostazioni() {
    const corpo = h('div', 'modulo');
    let daRidisegnare = false;
    for (const imp of registro.impostazioni) {
      const riga = h('label', `campo-impostazione tipo-${imp.tipo === 'sìno' ? 'sino' : imp.tipo}`);
      const valore = agenda.impostazioni.leggi(imp.id);
      const campo = h('input');
      if (imp.tipo === 'sìno') {
        campo.type = 'checkbox';
        campo.className = 'interruttore';
        campo.checked = !!valore;
      } else if (imp.tipo === 'numero') {
        campo.type = 'number';
        if (imp.min !== undefined) campo.min = imp.min;
        if (imp.max !== undefined) campo.max = imp.max;
        campo.value = valore ?? '';
      } else if (imp.tipo === 'data') {
        campo.type = 'date';
        campo.value = valore ?? '';
      } else {
        campo.type = 'text';
        campo.value = valore ?? '';
      }
      campo.onchange = async () => {
        let v;
        if (imp.tipo === 'sìno') v = campo.checked;
        else if (imp.tipo === 'numero') {
          v = Number(campo.value);
          if (!Number.isFinite(v)) v = imp.predefinito;
          if (imp.min !== undefined) v = Math.max(imp.min, v);
          if (imp.max !== undefined) v = Math.min(imp.max, v);
          campo.value = v;
        } else v = campo.value.trim();
        await agenda.impostazioni.scrivi(imp.id, v);
        if (imp.ridisegna) daRidisegnare = true;
      };
      riga.append(h('span', 'etichetta', imp.etichetta), campo);
      corpo.append(riga);
    }
    await finestra({ titolo: 'Impostazioni', corpo });
    if (daRidisegnare) await agenda.libro.ridisegnaTutto();
  }

  // ---------- skill ----------

  async function apriSkill() {
    const corpo = h('div', 'elenco-skill');
    const spente = new Set(store.leggiImpostazione('skillSpente', []));
    let cambiato = false;
    for (const s of registro.skills) {
      const riga = h('label', 'riga-skill');
      const testo = h('div', 'testo-skill');
      testo.append(h('div', 'nome-skill', s.nome), h('div', 'descr-skill', s.descrizione || ''));
      const nota = [`v${s.versione || '?'}`];
      if (s.errore) nota.push(`errore: ${s.errore}`);
      testo.append(h('div', s.errore ? 'versione-skill errore' : 'versione-skill', nota.join(' · ')));
      const interruttore = h('input');
      interruttore.type = 'checkbox';
      interruttore.className = 'interruttore';
      interruttore.checked = !spente.has(s.id);
      interruttore.onchange = async () => {
        if (interruttore.checked) spente.delete(s.id);
        else spente.add(s.id);
        await store.scriviImpostazione('skillSpente', [...spente]);
        cambiato = true;
      };
      riga.append(testo, interruttore);
      corpo.append(riga);
    }
    corpo.append(h('p', 'nota', 'Ogni skill è un file nella cartella js/skills: come aggiungerne una è spiegato in 00_LEGGIMI.md.'));
    await finestra({ titolo: 'Skill', corpo });
    if (cambiato && (await conferma("Per accendere o spegnere le skill l'agenda si riapre. La riapro adesso?", { titolo: 'Skill', si: 'Riapri', no: 'Più tardi' }))) {
      await store.salvaOra();
      location.reload();
    }
  }

  // ---------- informazioni ----------

  async function apriInfo() {
    const corpo = h('div', 'info');
    const righe = [`Versione ${agenda.versione}`, `Pagine scritte: ${await store.contaPagine()}`];
    if (navigator.storage?.estimate) {
      const s = await navigator.storage.estimate();
      righe.push(`Spazio occupato: ${((s.usage || 0) / 1048576).toFixed(1)} MB`);
    }
    if (navigator.storage?.persisted) {
      righe.push(
        (await navigator.storage.persisted())
          ? 'Memoria protetta: il browser non la cancella da solo.'
          : "Memoria non ancora protetta: installa l'app sul tablet e fai un backup ogni tanto.",
      );
    }
    if (!isSecureContext) righe.push("Funzionamento offline non disponibile: l'agenda è aperta da un indirizzo non sicuro (va bene per provarla).");
    else righe.push(navigator.serviceWorker?.controller ? 'Funziona anche senza rete.' : 'Il funzionamento senza rete si attiva dal prossimo avvio.');
    for (const r of righe) corpo.append(h('p', null, r));
    await finestra({ titolo: 'Informazioni', corpo });
  }

  // un avviso lasciato prima di un riavvio (es. dopo un ripristino)
  const lasciato = sessionStorage.getItem('agenda-avviso');
  if (lasciato) {
    sessionStorage.removeItem('agenda-avviso');
    setTimeout(() => avviso(lasciato), 400);
  }

  return {
    tavolo,
    avviso,
    finestra,
    conferma,
    costruisciStrumenti,
    aggiornaStrumenti,
    statoSalvataggio,
    apriMenu,
    apriImpostazioni,
  };
}
