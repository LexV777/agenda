// Skill «Revisione della settimana»: la pagina che chiude ogni settimana, accanto alla domenica, diventa la
// pagina della revisione, come nelle agende di carta.
//  - in alto, cosa è rimasto aperto in quella settimana (priorità, cose da fare, prossime azioni, progetti);
//  - poi cosa arriva nella settimana dopo, giorno per giorno (appuntamenti, cose già scritte, scadenze,
//    compleanni, azioni fissate);
//  - in fondo le note.
// Un tocco su una riga porta alla pagina dove è scritta, e la riga lampeggia.
// Il venerdì la fascia del giorno ricorda la revisione, e un tocco la apre.
//
// La revisione non legge i dati delle altre skill: chiede le voci per nome (agenda.leggiElenco 'aperte' e
// 'in-arrivo') e prende la fascia dei giorni della settimana dopo (agenda.vociFascia). Una skill nuova che vuole
// comparire qui registra le sue voci con agenda.elenco(…).
//
// La pagina ha lo stesso id della pagina di note che chiude la settimana (`note:<anno>-W<nn>`), e le note stanno
// nello stesso campo (`testo`): quello che c'era scritto resta, e spegnendo la skill la pagina torna di note.

const VENERDI = 4;
const SEGNO = '◎';
const RITARDO_RILETTURA = 700;

export default {
  id: 'revisione',
  nome: 'Revisione della settimana',
  descrizione: "La pagina accanto alla domenica: cosa è rimasto aperto nella settimana e cosa arriva in quella dopo, con le note. Il venerdì te la ricorda.",
  versione: '1.0.0',

  installa(agenda) {
    const { cal, h } = agenda;
    const vive = new Set(); // le pagine di revisione montate: { el, aperte, dopo, sett, seguente, giro }
    const idDi = chiave => `note:${chiave}`;

    agenda.sezione('settimana', {
      ordine: 90,
      pagine(sett) {
        return [
          {
            tipo: 'revisione',
            id: idDi(sett.chiave),
            titolo: `Revisione · settimana ${sett.numero}`,
            sottotitolo: sett.intervallo,
            settimana: sett,
            date: sett.iso,
            priorita: -1,
          },
        ];
      },
    });

    // ---------- il promemoria del venerdì ----------

    agenda.fascia({
      ordine: 90,
      voci(iso) {
        const d = cal.daISO(iso);
        if (cal.giornoSettimana(d) !== VENERDI) return [];
        const chiave = cal.settimanaISO(d).chiave;
        return [{ segno: SEGNO, testo: 'Revisione della settimana', nota: 'accanto alla domenica', vai: () => vaiAllaRevisione(chiave), titolo: 'Apri la revisione' }];
      },
    });

    async function vaiAllaRevisione(chiave) {
      const libro = agenda.libro;
      const id = idDi(chiave);
      if (libro.piano?.perId.has(id)) return libro.vaiAId(id);
      await libro.apriAnno(Number(chiave.slice(0, 4)), { id });
      if (!libro.piano?.perId.has(id)) agenda.ui.avviso('Questa settimana non è in questa agenda.');
    }

    // ---------- la pagina ----------

    const titoloGiorno = iso => {
      const d = cal.daISO(iso);
      return `${cal.GIORNI[cal.giornoSettimana(d)]} ${d.getDate()}`;
    };
    /** L'ora per metterle in fila: 9 → 540, «10:30» → 630; senza ora, in fondo. */
    function minuti(ora) {
      if (typeof ora === 'number') return ora * 60;
      const m = /^(\d{1,2})(?:[:.](\d{2}))?/.exec(String(ora ?? '').trim());
      return m ? Number(m[1]) * 60 + Number(m[2] || 0) : Infinity;
    }

    async function apriVoce(v) {
      try {
        if (typeof v.vai === 'function') return await v.vai();
        const libro = agenda.libro;
        const pagina = v.pagina || (typeof v.vai === 'string' ? v.vai : null);
        const nelLibro = pagina && libro.piano?.perId.has(pagina);
        if (pagina && v.campo) {
          const anno = nelLibro ? libro.anno : Number(String(v.iso || '').slice(0, 4)) || libro.anno;
          return await agenda.testi.mostra({ record: v.record || pagina, campo: v.campo, pagina, anno }, v.posizione || 0);
        }
        if (nelLibro) return await libro.vaiAId(pagina);
        if (v.iso) return await libro.vaiAData(v.iso);
      } catch (e) {
        console.error('[skill revisione] apertura di una voce:', e);
        agenda.ui.avviso(`Non riesco ad aprire «${v.testo}».`);
      }
    }

    function riga(v) {
      const b = h('button', ['riga-revisione', v.avviso && 'in-ritardo', v.fatto && 'fatta'].filter(Boolean).join(' '));
      b.append(h('span', 'segno-revisione', v.segno || ''));
      if (v.ora !== undefined && v.ora !== '') b.append(h('span', 'ora-revisione', String(v.ora)));
      b.append(h('span', 'testo-revisione', v.testo || ''));
      if (v.nota) b.append(h('span', 'nota-revisione', v.nota));
      b.title = v.titolo || 'Vai alla pagina';
      b.onclick = () => apriVoce(v);
      return b;
    }

    function titolo(testo, accanto) {
      const t = h('h3', 'titolo-revisione', testo);
      if (accanto) t.append(h('span', 'conta-revisione', accanto));
      return t;
    }

    function disegnaAperte(sezione, voci) {
      sezione.replaceChildren(titolo('Rimasto aperto', voci.length ? String(voci.length) : ''));
      if (!voci.length) {
        sezione.append(h('p', 'vuoto-revisione', 'Niente di aperto: è tutto spuntato.'));
        return;
      }
      const gruppi = new Map();
      for (const v of voci) {
        const g = v.gruppo || 'Altro';
        if (!gruppi.has(g)) gruppi.set(g, []);
        gruppi.get(g).push(v);
      }
      for (const [g, lista] of gruppi) sezione.append(h('h4', 'gruppo-revisione', g), ...lista.map(riga));
    }

    function disegnaDopo(sezione, voci, seguente) {
      sezione.replaceChildren(titolo('La settimana dopo', `settimana ${seguente.numero} · ${seguente.intervallo}`));
      if (!voci.length) {
        sezione.append(h('p', 'vuoto-revisione', 'Niente di scritto o fissato, per ora.'));
        return;
      }
      const tutta = voci.filter(v => !v.iso);
      if (tutta.length) sezione.append(h('h4', 'gruppo-revisione', 'Tutta la settimana'), ...tutta.map(riga));
      for (const iso of seguente.iso) {
        const delGiorno = voci
          .map((v, i) => ({ v, i }))
          .filter(x => x.v.iso === iso)
          .sort((a, b) => minuti(a.v.ora) - minuti(b.v.ora) || a.i - b.i)
          .map(x => x.v);
        if (delGiorno.length) sezione.append(h('h4', 'gruppo-revisione', titoloGiorno(iso)), ...delGiorno.map(riga));
      }
    }

    async function inArrivo(seguente) {
      const voci = await agenda.leggiElenco('in-arrivo', { settimana: seguente });
      for (const iso of seguente.iso) {
        // dalla fascia: scadenze, compleanni, azioni fissate… (non i richiami di oggi per le cose in ritardo,
        // che stanno già in «rimasto aperto», e non il promemoria della revisione stessa)
        for (const v of agenda.vociFascia(iso)) if (v.skill !== 'revisione' && !v.avviso) voci.push({ ...v, iso });
      }
      return voci;
    }

    async function riempi(vivo) {
      const mio = ++vivo.giro;
      const [aperte, dopo] = await Promise.all([agenda.leggiElenco('aperte', { settimana: vivo.sett }), inArrivo(vivo.seguente)]);
      if (mio !== vivo.giro || !vive.has(vivo)) return;
      disegnaAperte(vivo.aperte, aperte);
      disegnaDopo(vivo.dopo, dopo, vivo.seguente);
      vivo.segnaSeguito();
    }

    agenda.tipoPagina('revisione', {
      async disegna(el, pagina, rec) {
        const sett = pagina.settimana;
        const seguente = agenda.settimana(cal.piuGiorni(sett.lunedi, 7));
        const testa = h('header', 'testata-note');
        testa.append(h('span', 'titolo-note', 'Revisione'), h('span', 'sottotitolo-note', `settimana ${sett.numero} · ${sett.intervallo}`));
        const aperte = h('section', 'sezione-revisione');
        const dopo = h('section', 'sezione-revisione');
        const corpo = h('div', 'corpo-revisione');
        corpo.append(aperte, dopo);
        const note = h('section', 'note-revisione');
        note.append(h('h3', null, 'Note'), agenda.testo(pagina, rec, 'testo', { multiriga: true, classe: 'righe' }));
        el.append(testa, corpo, note);
        // la barra di scorrimento non si vede: se sotto c'è altro, il fondo dell'elenco sfuma
        const segnaSeguito = () => corpo.classList.toggle('continua', corpo.scrollTop + corpo.clientHeight < corpo.scrollHeight - 2);
        corpo.addEventListener('scroll', segnaSeguito, { passive: true });
        const vivo = { el, aperte, dopo, sett, seguente, giro: 0, segnaSeguito };
        vive.add(vivo);
        await riempi(vivo);
      },
    });

    // quando si scrive o si spunta altrove (anche sulla domenica qui accanto) la revisione si rilegge
    let attesa = null;
    const rileggi = () => {
      if (!vive.size) return;
      clearTimeout(attesa);
      attesa = setTimeout(() => vive.forEach(riempi), RITARDO_RILETTURA);
    };
    agenda.aggancia('dati:modificati', rileggi);
    agenda.aggancia('pagina:eliminata', rileggi);
    agenda.aggancia('pagina:smontata', el => {
      for (const v of vive) if (el.contains(v.el)) vive.delete(v);
    });

    agenda.voceMenu({
      id: 'revisione',
      etichetta: 'Revisione della settimana',
      ordine: 9,
      azione: () => vaiAllaRevisione(cal.settimanaISO(cal.oggi()).chiave),
    });
  },
};
