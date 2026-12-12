// Skill «Pagina giornaliera»: un giorno per pagina.
// In alto data, settimana e giorno dell'anno; sotto la fascia del giorno (promemoria e bottoni delle altre skill)
// e i riquadri del posto «giorno» (es. le priorità); poi appuntamenti ora per ora affiancati alle cose da fare;
// in fondo le note.

const due = n => String(n).padStart(2, '0');

export default {
  id: 'pagina-giornaliera',
  nome: 'Pagina giornaliera',
  descrizione: 'Un giorno per pagina: appuntamenti ora per ora, cose da fare da spuntare, note.',
  versione: '1.5.0',

  installa(agenda) {
    const { cal, h } = agenda;

    agenda.impostazione({ id: 'oraInizio', etichetta: 'Pagina del giorno: prima ora', tipo: 'numero', min: 0, max: 23, predefinito: 8, ridisegna: true });
    agenda.impostazione({ id: 'oraFine', etichetta: 'Pagina del giorno: ultima ora', tipo: 'numero', min: 0, max: 23, predefinito: 20, ridisegna: true });

    agenda.sezione('settimana', {
      ordine: 20,
      pagine(sett) {
        return sett.giorni.map((d, i) => ({
          tipo: 'giorno',
          id: `giorno:${sett.iso[i]}`,
          titolo: cal.titoloGiorno(d),
          data: sett.iso[i],
          date: [sett.iso[i]],
          priorita: 2,
          settimana: sett,
        }));
      },
    });

    agenda.cercabile('giorno:', {
      etichetta(campo) {
        const ora = /^ora-(\d+)$/.exec(campo);
        if (ora) return `ore ${Number(ora[1])}`;
        if (/^fare-\d+$/.test(campo)) return 'da fare';
        return campo === 'note' ? 'note' : '';
      },
    });

    // per la revisione della settimana: le cose da fare non spuntate (aperte) e, per la settimana dopo,
    // gli appuntamenti e le cose da fare già scritti (in arrivo)
    const giornoBreve = iso => {
      const d = cal.daISO(iso);
      return `${cal.GIORNI[cal.giornoSettimana(d)].slice(0, 3)} ${d.getDate()}`;
    };
    const scritto = (rec, k) => String(rec?.campi?.[k] ?? '').trim();
    const leggiGiorno = async iso => agenda.dati.inMemoria(`giorno:${iso}`) || agenda.dati.leggi(`giorno:${iso}`);
    function daFare(rec) {
      return Object.keys(rec?.campi || {})
        .map(k => /^fare-(\d+)$/.exec(k))
        .filter(m => m && scritto(rec, m[0]) && !rec.campi[`fatto-${m[1]}`])
        .sort((a, b) => a[1] - b[1])
        .map(m => ({ campo: m[0], testo: scritto(rec, m[0]) }));
    }
    agenda.elenco('aperte', {
      ordine: 20,
      async voci({ settimana }) {
        const voci = [];
        for (const iso of settimana.iso) {
          const id = `giorno:${iso}`;
          for (const x of daFare(await leggiGiorno(iso))) {
            voci.push({ gruppo: 'Da fare', segno: '○', testo: x.testo, nota: giornoBreve(iso), iso, pagina: id, record: id, campo: x.campo });
          }
        }
        return voci;
      },
    });
    agenda.elenco('in-arrivo', {
      ordine: 20,
      async voci({ settimana }) {
        const voci = [];
        for (const iso of settimana.iso) {
          const id = `giorno:${iso}`;
          const rec = await leggiGiorno(iso);
          for (const k of Object.keys(rec?.campi || {}).sort()) {
            const ora = /^ora-(\d+)$/.exec(k);
            if (ora && scritto(rec, k)) voci.push({ iso, ora: Number(ora[1]), testo: scritto(rec, k), pagina: id, record: id, campo: k });
          }
          for (const x of daFare(rec)) voci.push({ iso, segno: '○', testo: x.testo, nota: 'da fare', pagina: id, record: id, campo: x.campo });
        }
        return voci;
      },
    });

    // dove l'annotazione veloce può scrivere: all'ora giusta, nelle cose da fare, nelle note
    function oreDellaPagina() {
      let prima = Number(agenda.impostazioni.leggi('oraInizio'));
      let ultima = Number(agenda.impostazioni.leggi('oraFine'));
      if (ultima < prima) [prima, ultima] = [ultima, prima];
      return [prima, ultima];
    }
    /** Aggiunge una riga in fondo alle note del giorno; dice dove comincia. */
    async function inNota(iso, riga, nota) {
      const id = `giorno:${iso}`;
      const prima = String((await leggiGiorno(iso))?.campi?.note ?? '').replace(/\s+$/, '');
      await agenda.dati.scriviCampo(id, 'note', prima ? `${prima}\n${riga}` : riga);
      return { pagina: id, record: id, campo: 'note', posizione: prima ? prima.length + 1 : 0, nota };
    }
    agenda.destinazione({
      id: 'appuntamento',
      etichetta: 'Appuntamento',
      descrizione: "un impegno a un'ora precisa: va sulla riga di quell'ora nella pagina del giorno",
      ordine: 10,
      conOra: true,
      async scrivi({ iso, ora, testo }) {
        const [hh, mm] = ora.split(':').map(Number);
        const [prima, ultima] = oreDellaPagina();
        if (hh < prima || hh > ultima) return inNota(iso, `${ora} ${testo}`, `le ${ora} sono fuori dalle ore della pagina: è nelle note`);
        const id = `giorno:${iso}`;
        const campo = `ora-${due(hh)}`;
        const riga = mm ? `${ora} ${testo}` : testo;
        const giaScritto = scritto(await leggiGiorno(iso), campo);
        await agenda.dati.scriviCampo(id, campo, giaScritto ? `${giaScritto} · ${riga}` : riga);
        return { pagina: id, record: id, campo };
      },
    });
    agenda.destinazione({
      id: 'da-fare',
      etichetta: 'Da fare',
      descrizione: 'una cosa da fare quel giorno, da spuntare quando è fatta',
      ordine: 20,
      async scrivi({ iso, ora, testo }) {
        const riga = ora ? `${ora} ${testo}` : testo;
        const [prima, ultima] = oreDellaPagina();
        const rec = await leggiGiorno(iso);
        for (let i = 0; i <= ultima - prima; i++) {
          if (scritto(rec, `fare-${i}`) || rec?.campi?.[`fatto-${i}`]) continue;
          const id = `giorno:${iso}`;
          await agenda.dati.scriviCampo(id, `fare-${i}`, riga);
          return { pagina: id, record: id, campo: `fare-${i}` };
        }
        return inNota(iso, `da fare: ${riga}`, 'le righe da fare erano piene: è nelle note');
      },
    });
    agenda.destinazione({
      id: 'nota',
      etichetta: 'Nota',
      descrizione: "un appunto, un'idea o un promemoria su quel giorno, senza un'ora precisa e senza niente da spuntare",
      ordine: 30,
      scrivi: ({ iso, ora, testo }) => inNota(iso, ora ? `${ora} ${testo}` : testo),
    });

    agenda.tipoPagina('giorno', {
      async disegna(el, pagina, rec) {
        const d = cal.daISO(pagina.data);
        const festa = cal.festivita(d);
        const n = cal.giornoDellAnno(d);
        const totale = cal.giorniNellAnno(d.getFullYear());

        const testa = h('header', cal.rosso(d) ? 'testata-giorno rossa' : 'testata-giorno');
        const nomi = h('div', 'nomi');
        nomi.append(h('div', 'nome-giorno', cal.GIORNI[cal.giornoSettimana(d)]), h('div', 'mese-anno', `${cal.MESI[d.getMonth()]} ${d.getFullYear()}`));
        const info = h('div', 'info');
        info.append(h('div', null, `settimana ${pagina.settimana.numero}`), h('div', null, `giorno ${n} · ne mancano ${totale - n}`));
        testa.append(h('div', 'numero', String(d.getDate())), nomi, info);
        if (festa) testa.append(h('div', 'festa', festa));
        if (pagina.data === cal.oggiISO()) testa.append(h('div', 'segno-oggi', 'oggi'));

        let primaOra = Number(agenda.impostazioni.leggi('oraInizio'));
        let ultimaOra = Number(agenda.impostazioni.leggi('oraFine'));
        if (ultimaOra < primaOra) [primaOra, ultimaOra] = [ultimaOra, primaOra];

        const orari = h('section', 'orari');
        orari.append(h('h3', null, 'Appuntamenti'));
        for (let ora = primaOra; ora <= ultimaOra; ora++) {
          const riga = h('div', 'riga-ora');
          riga.append(h('span', 'ora', String(ora)), agenda.testo(pagina, rec, `ora-${due(ora)}`, { classe: 'riga-testo' }));
          orari.append(riga);
        }

        const fare = h('section', 'da-fare');
        fare.append(h('h3', null, 'Da fare'));
        for (let i = 0; i <= ultimaOra - primaOra; i++) {
          const riga = h('div', 'riga-fare');
          riga.append(agenda.spunta(pagina, rec, `fatto-${i}`), agenda.testo(pagina, rec, `fare-${i}`, { classe: 'riga-testo' }));
          fare.append(riga);
        }

        const colonne = h('div', 'colonne-giorno');
        colonne.append(orari, fare);

        const note = h('section', 'note-giorno');
        note.append(h('h3', null, 'Note'), agenda.testo(pagina, rec, 'note', { multiriga: true, classe: 'righe' }));

        const riquadri = await agenda.disegnaRiquadri('giorno', { iso: pagina.data, pagina });
        el.append(testa, agenda.disegnaFascia(pagina.data), riquadri, colonne, note);
      },
    });
  },
};
