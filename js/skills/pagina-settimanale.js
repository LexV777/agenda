// Skill «Pagina settimanale»: la settimana su due pagine affiancate, come nelle agende da tasca.
// A sinistra lunedì–giovedì, a destra venerdì–domenica e un riquadro di note; in cima a quel riquadro
// stanno i riquadri del posto «settimana» (es. le priorità della settimana).

export default {
  id: 'pagina-settimanale',
  nome: 'Pagina settimanale',
  descrizione: 'La settimana su due pagine affiancate: da lunedì a giovedì a sinistra, da venerdì a domenica e le note a destra.',
  versione: '1.5.0',

  installa(agenda) {
    const { cal, h } = agenda;

    agenda.sezione('settimana', {
      ordine: 10,
      pagine(sett) {
        const titolo = `Settimana ${sett.numero} · ${sett.intervallo}`;
        return [
          { tipo: 'settimana', id: `settimana:${sett.chiave}:sx`, titolo, settimana: sett, giorni: sett.iso.slice(0, 4), date: sett.iso.slice(0, 4), priorita: 1 },
          { tipo: 'settimana', id: `settimana:${sett.chiave}:dx`, titolo, settimana: sett, giorni: sett.iso.slice(4), conNote: true, date: sett.iso.slice(4), priorita: 1 },
        ];
      },
    });

    agenda.cercabile('settimana:', {
      etichetta(campo) {
        if (campo === 'note') return 'note';
        if (!/^\d{4}-\d{2}-\d{2}$/.test(campo)) return '';
        const d = cal.daISO(campo);
        return `${cal.GIORNI[cal.giornoSettimana(d)]} ${d.getDate()}`;
      },
    });

    // per la revisione della settimana: le righe scritte nelle caselle dei giorni della settimana dopo
    agenda.elenco('in-arrivo', {
      ordine: 30,
      async voci({ settimana }) {
        const voci = [];
        for (const [lato, giorni] of [['sx', settimana.iso.slice(0, 4)], ['dx', settimana.iso.slice(4)]]) {
          const id = `settimana:${settimana.chiave}:${lato}`;
          const rec = agenda.dati.inMemoria(id) || (await agenda.dati.leggi(id));
          for (const iso of giorni) {
            const testo = String(rec?.campi?.[iso] ?? '');
            let posizione = 0;
            for (const riga of testo.split('\n')) {
              if (riga.trim()) voci.push({ iso, segno: '✎', testo: riga.trim(), nota: 'nella settimana', pagina: id, record: id, campo: iso, posizione });
              posizione += riga.length + 1;
            }
          }
        }
        return voci;
      },
    });

    // dove l'annotazione veloce può scrivere: una riga nella casella del giorno della doppia pagina
    agenda.destinazione({
      id: 'settimana',
      etichetta: 'Nella settimana',
      descrizione: "una riga nella doppia pagina della settimana, nella casella di quel giorno: per le cose dette «questa settimana» o «la settimana prossima» senza un giorno preciso (in quel caso il giorno è il lunedì di quella settimana, o oggi se è la settimana in corso)",
      ordine: 40,
      async scrivi({ iso, ora, testo }) {
        const sett = agenda.settimana(iso);
        const id = `settimana:${sett.chiave}:${sett.iso.indexOf(iso) < 4 ? 'sx' : 'dx'}`;
        const rec = agenda.dati.inMemoria(id) || (await agenda.dati.leggi(id));
        const prima = String(rec?.campi?.[iso] ?? '').replace(/\s+$/, '');
        const riga = ora ? `${ora} ${testo}` : testo;
        await agenda.dati.scriviCampo(id, iso, prima ? `${prima}\n${riga}` : riga);
        return { pagina: id, record: id, campo: iso, posizione: prima ? prima.length + 1 : 0 };
      },
    });

    function etichettaMesi(date) {
      const a = date[0];
      const b = date.at(-1);
      if (a.getMonth() === b.getMonth()) return `${cal.MESI[a.getMonth()]} ${a.getFullYear()}`;
      if (a.getFullYear() === b.getFullYear()) return `${cal.MESI[a.getMonth()]} – ${cal.MESI[b.getMonth()]} ${b.getFullYear()}`;
      return `${cal.MESI[a.getMonth()]} ${a.getFullYear()} – ${cal.MESI[b.getMonth()]} ${b.getFullYear()}`;
    }

    agenda.tipoPagina('settimana', {
      async disegna(el, pagina, rec) {
        const date = pagina.giorni.map(cal.daISO);
        const testa = h('header', 'testata-settimana');
        testa.append(h('span', 'mese', etichettaMesi(date)), h('span', 'num-settimana', `settimana ${pagina.settimana.numero}`));

        const corpo = h('div', 'giorni-settimana');
        const oggi = cal.oggiISO();
        pagina.giorni.forEach((iso, i) => {
          const d = date[i];
          const festa = cal.festivita(d);
          const classi = ['casella-giorno', cal.rosso(d) && 'rossa', iso === oggi && 'oggi'].filter(Boolean).join(' ');
          const box = h('section', classi);
          const etichetta = h('button', 'etichetta-giorno');
          etichetta.title = 'Apri la pagina del giorno';
          etichetta.append(h('span', 'num', String(d.getDate())), h('span', 'nome', cal.GIORNI[cal.giornoSettimana(d)]));
          if (festa) etichetta.append(h('span', 'festa', festa));
          etichetta.onclick = () => agenda.libro.vaiAData(iso);
          box.append(etichetta, agenda.disegnaFascia(iso, { compatta: true }), agenda.testo(pagina, rec, iso, { multiriga: true, classe: 'righe' }));
          corpo.append(box);
        });
        if (pagina.conNote) {
          const box = h('section', 'casella-giorno casella-note');
          const riquadri = await agenda.disegnaRiquadri('settimana', { settimana: pagina.settimana, pagina });
          box.append(riquadri, h('div', 'etichetta-giorno', 'Note'), agenda.testo(pagina, rec, 'note', { multiriga: true, classe: 'righe' }));
          corpo.append(box);
        }
        el.append(testa, corpo);
      },
    });
  },
};
