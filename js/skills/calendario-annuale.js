// Skill «Calendario dell'anno»: due pagine in apertura con i dodici mesi.
// Domeniche e feste in rosso, oggi cerchiato; si tocca un giorno per andarci.

export default {
  id: 'calendario-annuale',
  nome: "Calendario dell'anno",
  descrizione: "Due pagine in apertura con tutti i mesi: tocca un giorno per andare alla sua pagina.",
  versione: '1.0.0',

  installa(agenda) {
    const { cal, h } = agenda;

    agenda.sezione('fronte', {
      ordine: 10,
      pagine(anno) {
        return [
          { tipo: 'anno', id: `anno:${anno}:1`, titolo: `Calendario ${anno}`, anno, mesi: [0, 1, 2, 3, 4, 5] },
          { tipo: 'anno', id: `anno:${anno}:2`, titolo: `Calendario ${anno}`, anno, mesi: [6, 7, 8, 9, 10, 11] },
        ];
      },
    });

    agenda.tipoPagina('anno', {
      disegna(el, pagina) {
        const testa = h('header', 'testata-anno');
        testa.append(h('span', 'anno', String(pagina.anno)), h('span', 'semestre', `${cal.MESI[pagina.mesi[0]]} – ${cal.MESI[pagina.mesi.at(-1)]}`));
        const mesi = h('div', 'mesi');
        const oggi = cal.oggiISO();
        for (const m of pagina.mesi) {
          const box = h('section', 'mese-mini');
          box.append(h('h4', null, cal.MESI[m]));
          const griglia = h('div', 'griglia-mese');
          for (const iniziale of cal.GIORNI_INIZIALI) griglia.append(h('span', 'ini', iniziale));
          const primo = new Date(pagina.anno, m, 1, 12);
          for (let i = 0; i < cal.giornoSettimana(primo); i++) griglia.append(h('span'));
          const quanti = new Date(pagina.anno, m + 1, 0).getDate();
          for (let g = 1; g <= quanti; g++) {
            const d = new Date(pagina.anno, m, g, 12);
            const iso = cal.dataISO(d);
            const classi = [cal.rosso(d) && 'rosso', iso === oggi && 'oggi'].filter(Boolean).join(' ');
            const b = h('button', classi, String(g));
            const festa = cal.festivita(d);
            b.title = `${cal.GIORNI[cal.giornoSettimana(d)]} ${g} ${cal.MESI[m]}${festa ? ` · ${festa}` : ''}`;
            b.onclick = () => agenda.libro.vaiAData(iso);
            griglia.append(b);
          }
          box.append(griglia);
          mesi.append(box);
        }
        el.append(testa, mesi);
      },
    });

    agenda.voceMenu({
      id: 'calendario',
      etichetta: "Calendario dell'anno",
      ordine: 20,
      azione: () => agenda.libro.vaiAId(`anno:${agenda.libro.anno}:1`),
    });
  },
};
