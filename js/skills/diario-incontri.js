// Skill «Diario degli incontri»: una scheda per ogni incontro, inserita nel libro subito dopo il suo giorno.
// Sulla scheda: con chi, dove e a che ora, di cosa si è parlato, cosa si è deciso, la prossima azione e la sua data.
// La prossima azione ricompare nella fascia del giorno fissato; finché non è fatta, la pagina di oggi la ricorda.
//
// Ogni scheda è un foglio intero, come un foglio inserito in un'agenda di carta: sul fronte il modulo,
// sul retro righe libere per continuare. Così il numero di pagine della settimana resta pari e la pagina
// di note della settimana non sparisce quando si aggiunge una scheda.
// Il fronte ha id «incontro:<data>:<chiave>», il retro lo stesso id con «:retro». La chiave non cambia mai,
// anche quando altre schede dello stesso giorno vengono tolte. All'avvio le schede si ritrovano dalla
// memoria cercando quel prefisso: non c'è un indice a parte da tenere allineato.

const PREFISSO = 'incontro:';
const FORMA_ID = /^incontro:(\d{4}-\d{2}-\d{2}):([0-9a-z]+)$/;
const RETRO = ':retro';
const FORMA_DATA = /^\d{4}-\d{2}-\d{2}$/;

export default {
  id: 'diario-incontri',
  nome: 'Diario degli incontri',
  descrizione: "Una scheda per ogni incontro, subito dopo il suo giorno: con chi, di cosa si è parlato, cosa si è deciso e la prossima azione, che ricompare nel giorno fissato.",
  versione: '1.2.0',

  installa(agenda) {
    const { cal, h } = agenda;
    const schede = new Map(); // id -> riassunto della scheda (quello che serve a fasce, elenco e piano)
    const retroTesto = new Map(); // id del fronte -> testo scritto sul retro (per la ricerca)
    let perGiorno = null; // iso -> [riassunti] in ordine di creazione; si rifà quando qualcosa cambia
    let occupato = false;

    // ---------- l'indice in memoria ----------

    function riassumi(rec) {
      const m = rec && FORMA_ID.exec(rec.id);
      if (!m) return null;
      const c = rec.campi || {};
      const t = k => String(c[k] ?? '').trim();
      return {
        id: rec.id,
        iso: m[1],
        creato: rec.creato || parseInt(m[2], 36) || 0,
        chi: t('chi'),
        dove: t('dove'),
        ora: t('ora'),
        azione: t('azione'),
        entro: FORMA_DATA.test(c.entro || '') ? c.entro : '',
        fatta: !!c.fatta,
        cerca: ['chi', 'dove', 'parlato', 'deciso', 'azione'].map(t).join('\n').toLowerCase(),
      };
    }

    function schedeDel(iso) {
      if (!perGiorno) {
        perGiorno = new Map();
        for (const s of schede.values()) {
          if (!perGiorno.has(s.iso)) perGiorno.set(s.iso, []);
          perGiorno.get(s.iso).push(s);
        }
        for (const l of perGiorno.values()) l.sort((a, b) => a.creato - b.creato || (a.id < b.id ? -1 : 1));
      }
      return perGiorno.get(iso) || [];
    }

    function cambiate() {
      perGiorno = null;
    }

    function aggiornaScheda(id) {
      const s = riassumi(agenda.dati.inMemoria(id));
      if (!s || !schede.has(id)) return;
      schede.set(id, s);
      cambiate();
      agenda.aggiornaFasce();
    }

    function aggiornaRetro(idFronte) {
      const testo = String(agenda.dati.inMemoria(idFronte + RETRO)?.campi?.note ?? '').toLowerCase();
      if (testo) retroTesto.set(idFronte, testo);
      else retroTesto.delete(idFronte);
    }

    agenda.aggancia('avvio', async () => {
      for (const rec of await agenda.dati.elenca(PREFISSO)) {
        if (rec.id.endsWith(RETRO)) {
          const testo = String(rec.campi?.note ?? '').toLowerCase();
          if (testo) retroTesto.set(rec.id.slice(0, -RETRO.length), testo);
          continue;
        }
        const s = riassumi(rec);
        if (s) schede.set(s.id, s);
      }
      cambiate();
    });
    // scritte o cancellate su un altro dispositivo e arrivate con la sincronizzazione (il libro poi si ridisegna)
    agenda.aggancia('pagina:arrivata', (id, rec) => {
      if (!id.startsWith(PREFISSO)) return;
      if (id.endsWith(RETRO)) {
        const testo = String(rec?.campi?.note ?? '').toLowerCase();
        if (testo) retroTesto.set(id.slice(0, -RETRO.length), testo);
        else retroTesto.delete(id.slice(0, -RETRO.length));
        return;
      }
      const s = riassumi(rec);
      if (s) schede.set(s.id, s);
      else schede.delete(id);
      cambiate();
    });
    agenda.aggancia('pagina:eliminata', id => {
      if (!id.startsWith(PREFISSO)) return;
      if (id.endsWith(RETRO)) retroTesto.delete(id.slice(0, -RETRO.length));
      else if (schede.delete(id)) cambiate();
    });

    // ---------- parole ----------

    const breve = iso => {
      const d = cal.daISO(iso);
      return `${d.getDate()} ${cal.MESI[d.getMonth()].slice(0, 3)}`;
    };
    const delGiorno = d => {
      const n = d.getDate();
      return `${n === 8 || n === 11 ? "dell'" : 'del '}${n} ${cal.MESI[d.getMonth()]}`;
    };

    // ---------- le schede nel libro ----------

    function pagineDel(iso, settimana) {
      const lista = schedeDel(iso);
      const d = cal.daISO(iso);
      return lista.flatMap((s, i) => {
        const comune = { giorno: iso, numero: i + 1, di: lista.length, settimana, fronte: s.id };
        return [
          { ...comune, tipo: 'incontro', id: s.id, titolo: `Incontro ${delGiorno(d)}`, titoloBreve: 'Incontro' },
          { ...comune, tipo: 'incontro-retro', id: s.id + RETRO, titolo: `Incontro ${delGiorno(d)} · segue`, titoloBreve: 'Incontro · segue' },
        ];
      });
    }

    agenda.allegato('giorno', { pagine: giorno => pagineDel(giorno.data, giorno.settimana) });
    // senza le pagine giornaliere le schede vanno dopo la doppia pagina della settimana
    agenda.allegato('settimana', {
      pagine(p) {
        if (agenda.esisteTipo('giorno') || !p.conNote) return [];
        return p.settimana.iso.flatMap(iso => pagineDel(iso, p.settimana));
      },
    });

    function testata(pagina, parola) {
      const d = cal.daISO(pagina.giorno);
      const testa = h('header', 'testata-incontro');
      const titolo = h('div', 'titolo-incontro');
      titolo.append(h('span', 'parola', parola));
      if (pagina.di > 1) titolo.append(h('span', 'numero-incontro', `${pagina.numero} di ${pagina.di}`));
      const giorno = h('button', cal.rosso(d) ? 'giorno-incontro rosso' : 'giorno-incontro', cal.maiuscola(cal.titoloGiorno(d)));
      giorno.title = 'Vai alla pagina del giorno';
      giorno.onclick = () => agenda.libro.vaiAData(pagina.giorno);
      testa.append(titolo, giorno);
      return testa;
    }

    // il retro: righe libere per continuare (o scrivere a mano)
    agenda.tipoPagina('incontro-retro', {
      disegna(el, pagina, rec) {
        const note = h('section', 'blocco-incontro blocco-segue');
        note.append(h('h3', null, 'Note'), agenda.testo(pagina, rec, 'note', { multiriga: true, classe: 'righe' }));
        el.append(testata(pagina, 'Incontro · segue'), note);
        let attesa;
        el.addEventListener('input', () => {
          clearTimeout(attesa);
          attesa = setTimeout(() => aggiornaRetro(pagina.fronte), 300);
        });
      },
    });

    agenda.tipoPagina('incontro', {
      disegna(el, pagina, rec) {
        const testa = testata(pagina, 'Incontro');

        const campo = (etichetta, nome, classe = '') => {
          const r = h('label', classe ? `riga-campo ${classe}` : 'riga-campo');
          r.append(h('span', 'etichetta-campo', etichetta), agenda.testo(pagina, rec, nome, { classe: 'riga-testo' }));
          return r;
        };
        const doveOra = h('div', 'riga-doppia');
        doveOra.append(campo('Dove', 'dove'), campo('Ora', 'ora', 'stretta'));

        const blocco = (intestazione, nome) => {
          const s = h('section', `blocco-incontro blocco-${nome}`);
          s.append(h('h3', null, intestazione), agenda.testo(pagina, rec, nome, { multiriga: true, classe: 'righe' }));
          return s;
        };

        const prossima = h('section', 'prossima-azione');
        prossima.append(h('h3', null, 'Prossima azione'), agenda.testo(pagina, rec, 'azione', { classe: 'riga-testo' }));
        const quando = h('div', 'riga-entro');
        const entro = h('label', 'entro');
        const data = h('input', 'data-entro');
        data.type = 'date';
        data.value = rec.campi?.entro || '';
        data.addEventListener('change', () => {
          const v = data.value;
          agenda.dati.modifica(pagina.id, r => {
            r.campi ??= {};
            if (v) r.campi.entro = v;
            else delete r.campi.entro;
          });
        });
        entro.append(h('span', null, 'entro il'), data);
        const fatta = h('label', 'fatta');
        fatta.append(agenda.spunta(pagina, rec, 'fatta'), h('span', null, 'fatta'));
        quando.append(entro, fatta);
        prossima.append(quando);

        const piede = h('footer', 'piede-incontro');
        const via = h('button', 'elimina-scheda', 'Elimina questa scheda');
        via.onclick = () => elimina(pagina.id);
        piede.append(via);

        el.append(testa, campo('Con chi', 'chi'), doveOra, blocco('Di cosa si è parlato', 'parlato'), blocco('Cosa si è deciso', 'deciso'), prossima, piede);

        // quello che si scrive qui aggiorna i promemoria negli altri giorni
        let attesa;
        const ricalcola = () => {
          clearTimeout(attesa);
          attesa = setTimeout(() => aggiornaScheda(pagina.id), 300);
        };
        el.addEventListener('input', ricalcola);
        el.addEventListener('change', ricalcola);
      },
    });

    // ---------- la fascia del giorno ----------

    agenda.fascia({
      ordine: 20,
      voci(iso) {
        const voci = [];
        const del = schedeDel(iso);
        del.forEach((s, i) =>
          voci.push({
            segno: '◆',
            testo: s.chi || (del.length > 1 ? `Incontro ${i + 1}` : 'Incontro'),
            nota: s.ora,
            vai: s.id,
            titolo: "Apri la scheda dell'incontro",
          }),
        );
        const oggi = cal.oggiISO();
        const azioni = [...schede.values()]
          .filter(s => s.entro && (s.entro === iso || (iso === oggi && s.entro < oggi && !s.fatta)))
          .sort((a, b) => (a.entro < b.entro ? -1 : a.entro > b.entro ? 1 : a.creato - b.creato));
        for (const s of azioni) {
          const ritardo = s.entro < iso;
          voci.push({
            segno: '→',
            testo: s.azione || 'Prossima azione',
            nota: `${s.chi || 'incontro'}, ${breve(s.iso)}${ritardo ? ` · era per il ${breve(s.entro)}` : ''}`,
            vai: s.id,
            fatto: s.fatta,
            avviso: ritardo,
            titolo: "Dalla scheda di un incontro: toccala per aprirla",
          });
        }
        return voci;
      },
      azioni: iso => [{ etichetta: '+ incontro', titolo: 'Aggiungi la scheda di un incontro in questo giorno', fai: () => nuova(iso) }],
    });

    // per la revisione della settimana: le prossime azioni non fatte, da fare entro la domenica (anche quelle
    // in ritardo da prima) o senza data se l'incontro è di questa settimana
    agenda.elenco('aperte', {
      ordine: 30,
      voci({ settimana }) {
        const [lunedi, domenica] = [settimana.iso[0], settimana.iso[6]];
        const oggi = cal.oggiISO();
        return [...schede.values()]
          .filter(s => (s.azione || s.entro) && !s.fatta && (s.entro ? s.entro <= domenica : s.iso >= lunedi && s.iso <= domenica))
          .sort((a, b) => (a.entro || a.iso).localeCompare(b.entro || b.iso) || a.creato - b.creato)
          .map(s => ({
            gruppo: 'Prossime azioni',
            segno: '→',
            testo: s.azione || 'Prossima azione',
            nota: `${s.chi || 'incontro'}, ${breve(s.iso)}${s.entro ? ` · per il ${breve(s.entro)}` : ''}`,
            avviso: !!s.entro && s.entro < oggi,
            iso: s.iso,
            pagina: s.id,
            record: s.id,
            campo: 'azione',
          }));
      },
    });

    // ---------- aprire, aggiungere, togliere ----------

    async function apri(id, iso, { rifai = false } = {}) {
      const libro = agenda.libro;
      const anno = Number(iso.slice(0, 4));
      if (rifai && libro.piano?.perData.has(iso)) await libro.ricostruisci({ id });
      else if (!rifai && libro.piano?.perId.has(id)) await libro.vaiAId(id);
      else await libro.apriAnno(anno, { id });
      if (!libro.piano?.perId.has(id)) {
        agenda.ui.avviso('Questa scheda non ha posto nel libro: servono le pagine giornaliere o quelle settimanali.');
      }
    }

    async function nuova(iso) {
      if (occupato) return;
      occupato = true;
      try {
        const id = `${PREFISSO}${iso}:${Date.now().toString(36)}`;
        await agenda.dati.aggiorna(id, r => {
          r.creato = Date.now(); // una scheda appena aperta esiste anche se è ancora vuota
        });
        schede.set(id, riassumi(agenda.dati.inMemoria(id)));
        cambiate();
        await apri(id, iso, { rifai: true });
        agenda.aggiornaFasce();
        if (agenda.strumentoAttivo === 'mano') document.querySelector(`.pagina[data-id="${id}"] [data-campo="chi"]`)?.focus();
      } finally {
        occupato = false;
      }
    }

    async function elimina(id) {
      const s = schede.get(id);
      if (!s || occupato) return;
      const si = await agenda.ui.conferma("Tolgo dall'agenda questa scheda, con tutto quello che c'è scritto sopra (anche a mano)?", {
        titolo: 'Eliminare la scheda?',
        si: 'Elimina',
        no: 'Tienila',
      });
      if (!si) return;
      occupato = true;
      try {
        await agenda.dati.salvaOra();
        const copia = [];
        for (const pid of [id, id + RETRO]) {
          const rec = await agenda.dati.leggi(pid);
          if (rec.creato || rec.campi && Object.keys(rec.campi).length || rec.inchiostro?.length) copia.push(structuredClone(rec));
          await agenda.dati.elimina(pid);
        }
        schede.delete(id);
        retroTesto.delete(id);
        cambiate();
        await agenda.libro.ricostruisci({ id: `giorno:${s.iso}`, data: s.iso });
        agenda.aggiornaFasce();
        agenda.ui.avviso('Scheda eliminata.', { durata: 8000, azione: { etichetta: 'Annulla', fn: () => ripristina(copia) } });
      } finally {
        occupato = false;
      }
    }

    async function ripristina(copia) {
      for (const rec of copia) await agenda.dati.aggiorna(rec.id, r => Object.assign(r, structuredClone(rec)));
      const s = riassumi(agenda.dati.inMemoria(copia[0].id));
      if (!s) return;
      schede.set(s.id, s);
      aggiornaRetro(s.id);
      cambiate();
      await apri(s.id, s.iso, { rifai: true });
      agenda.aggiornaFasce();
    }

    // ---------- elenco di tutti gli incontri ----------

    async function elenco() {
      const corpo = h('div', 'elenco-incontri');
      const cerca = h('input', 'cerca-incontri');
      cerca.type = 'search';
      cerca.placeholder = 'Cerca un nome o una parola';
      const soloAperte = h('input', 'interruttore');
      soloAperte.type = 'checkbox';
      const filtro = h('label', 'campo-impostazione tipo-sino');
      filtro.append(h('span', 'etichetta', 'Solo le azioni ancora da fare'), soloAperte);
      const lista = h('div', 'lista-incontri');
      corpo.append(cerca, filtro, lista);

      let scelta = null;
      const oggi = cal.oggiISO();
      const riempi = () => {
        const q = cerca.value.trim().toLowerCase();
        const trovate = [...schede.values()]
          .filter(s => !q || s.cerca.includes(q) || retroTesto.get(s.id)?.includes(q))
          .filter(s => !soloAperte.checked || ((s.azione || s.entro) && !s.fatta))
          .sort((a, b) => (a.iso < b.iso ? 1 : a.iso > b.iso ? -1 : b.creato - a.creato));
        lista.replaceChildren();
        if (!trovate.length) {
          const vuoto = schede.size
            ? 'Nessuna scheda corrisponde.'
            : 'Ancora nessun incontro. Per aggiungerne uno tocca «+ incontro» sulla pagina di un giorno.';
          lista.append(h('p', 'nota', vuoto));
          return;
        }
        for (const s of trovate) {
          const d = cal.daISO(s.iso);
          const b = h('button', 'voce-incontro');
          const quando = `${cal.GIORNI[cal.giornoSettimana(d)].slice(0, 3)} ${d.getDate()} ${cal.MESI[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
          b.append(h('span', 'quando', quando), h('span', 'chi', s.chi || 'Incontro'));
          if (s.azione || s.entro) {
            let stato = 'senza data';
            if (s.fatta) stato = 'fatta';
            else if (s.entro && s.entro < oggi) stato = `in ritardo, era per il ${breve(s.entro)}`;
            else if (s.entro) stato = `entro il ${breve(s.entro)}`;
            const classe = s.fatta ? 'azione fatta' : s.entro && s.entro < oggi ? 'azione in-ritardo' : 'azione';
            b.append(h('span', classe, `→ ${s.azione || 'Prossima azione'} · ${stato}`));
          }
          b.onclick = () => {
            scelta = s;
            b.closest('dialog')?.close();
          };
          lista.append(b);
        }
      };
      cerca.addEventListener('input', riempi);
      soloAperte.addEventListener('change', riempi);
      riempi();
      await agenda.ui.finestra({ titolo: 'Incontri', corpo });
      if (scelta) await apri(scelta.id, scelta.iso);
    }

    const ETICHETTE = { chi: 'con chi', dove: 'dove', ora: 'ora', parlato: 'di cosa si è parlato', deciso: 'cosa si è deciso', azione: 'prossima azione', entro: null };
    agenda.cercabile(PREFISSO, {
      etichetta: (campo, rec) => (rec.id.endsWith(RETRO) ? 'note sul retro' : campo in ETICHETTE ? ETICHETTE[campo] : ''),
      persone: (campo, rec) => campo === 'chi' && !rec.id.endsWith(RETRO), // «con chi» sono persone anche senza @
    });

    // ---------- compilata da fuori (il messaggio vocale): sempre una scheda nuova ----------

    const dataVera = s => FORMA_DATA.test(s) && cal.dataISO(cal.daISO(s)) === s;
    /** Quello che si scriverà davvero: il giorno (oggi, se manca o non è una data vera), l'ora e la data valide. */
    function prepara({ valori }) {
      const v = k => String(valori?.[k] ?? '').trim();
      const pronti = { giorno: dataVera(v('giorno')) ? v('giorno') : cal.oggiISO() };
      if (/^([01]\d|2[0-3]):[0-5]\d$/.test(v('ora'))) pronti.ora = v('ora');
      for (const k of ['chi', 'dove', 'parlato', 'deciso', 'azione']) if (v(k)) pronti[k] = v(k);
      if (dataVera(v('entro'))) pronti.entro = v('entro');
      return { rif: null, valori: pronti };
    }
    agenda.scheda({
      id: 'incontri',
      etichetta: 'Incontro',
      descrizione:
        "la scheda di un incontro già avvenuto (riunione, visita, telefonata importante): con chi, di cosa si è parlato, cosa si è deciso, la prossima azione. Un appuntamento futuro non è un incontro: è una riga del giorno",
      ordine: 30,
      campi: [
        { id: 'giorno', etichetta: 'giorno', spiega: "giorno dell'incontro AAAA-MM-GG (oggi, se non è detto)" },
        { id: 'ora', etichetta: 'ora', spiega: "ora dell'incontro HH:MM, se è detta" },
        { id: 'chi', etichetta: 'con chi', spiega: 'con chi: nome e cognome, separati da virgole' },
        { id: 'dove', etichetta: 'dove', spiega: 'dove' },
        { id: 'parlato', etichetta: 'parlato', spiega: 'di cosa si è parlato' },
        { id: 'deciso', etichetta: 'deciso', spiega: 'cosa si è deciso' },
        { id: 'azione', etichetta: 'prossima azione', spiega: "la prossima cosa da fare dopo l'incontro" },
        { id: 'entro', etichetta: 'entro', spiega: 'entro quando va fatta la prossima azione, AAAA-MM-GG' },
      ],
      titolo: v => (String(v?.chi ?? '').trim() ? `Incontro con ${String(v.chi).trim()}` : 'Incontro'),
      prepara,
      async scrivi({ valori }) {
        const { giorno: iso, ...campi } = prepara({ valori }).valori;
        const v = k => campi[k] || '';
        const id = `${PREFISSO}${iso}:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
        await agenda.dati.aggiorna(id, r => {
          r.creato = Date.now();
          r.campi = campi;
        });
        schede.set(id, riassumi(agenda.dati.inMemoria(id)));
        cambiate();
        agenda.aggiornaFasce();
        // la scheda è un foglio nuovo del libro: se è nell'anno aperto si rifà il piano, restando sulla stessa pagina
        if (agenda.libro?.anno === Number(iso.slice(0, 4))) await agenda.libro.ricostruisci();
        return { id, titolo: v('chi') ? `Incontro con ${v('chi')}` : 'Incontro', apri: () => apri(id, iso) };
      },
    });

    agenda.voceMenu({ id: 'nuovo-incontro', etichetta: 'Nuovo incontro oggi', ordine: 20, azione: () => nuova(cal.oggiISO()) });
    agenda.voceMenu({ id: 'elenco-incontri', etichetta: 'Elenco degli incontri', ordine: 21, azione: elenco });
  },
};
