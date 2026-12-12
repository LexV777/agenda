// Skill «Priorità»: le poche cose che contano, in testa alla pagina del giorno e nella doppia pagina della settimana.
// Tre righe numerate, ognuna con la sua casella da spuntare.
//
// Le priorità rimaste aperte si riportano avanti con un tocco, come quando sulla carta si ricopiano:
// sulla pagina di oggi e di domani compare «↪ riporta…» se l'ultimo giorno con delle priorità (fino a una
// settimana prima) ne ha lasciate di aperte; lo stesso per la settimana in corso e la prossima.
// Sull'originale, al posto della casella resta «› 12 dic»: dice dov'è andata e tocca per andarci.
//
// I dati stanno in record propri, non in quelli delle pagine: «priorita:<data>» per il giorno e
// «priorita:<anno>-W<nn>» per la settimana. Campi: voce-N (testo), fatta-N (true), spostata-N (data o
// settimana di arrivo). Così la skill si spegne e si riaccende senza toccare quello che è scritto nelle pagine.

const RIGHE = [1, 2, 3];
const FORMA_DATA = /^\d{4}-\d{2}-\d{2}$/;
const FORMA_SETTIMANA = /^(\d{4})-W(\d{2})$/;
const INDIETRO_GIORNI = 7;
const INDIETRO_SETTIMANE = 4;

export default {
  id: 'priorita',
  nome: 'Priorità',
  descrizione: 'Tre priorità in testa a ogni giorno e nella settimana, da spuntare; quelle rimaste aperte si riportano avanti con un tocco.',
  versione: '1.2.0',

  installa(agenda) {
    const { cal, h } = agenda;
    const vivi = new Set(); // i riquadri sulle pagine aperte: { el, testa, periodo, ctx, chiave }
    let attesa = null;

    const idDi = chiave => `priorita:${chiave}`;
    const leggi = async chiave => agenda.dati.inMemoria(idDi(chiave)) || agenda.dati.leggi(idDi(chiave));
    const campi = rec => rec?.campi || {};
    const testoDi = (rec, n) => String(campi(rec)[`voce-${n}`] ?? '').trim();
    const aperte = rec => RIGHE.filter(n => testoDi(rec, n) && !campi(rec)[`fatta-${n}`] && !campi(rec)[`spostata-${n}`]);
    const libere = rec => RIGHE.filter(n => !testoDi(rec, n));
    const usato = rec => RIGHE.some(n => testoDi(rec, n));

    // ---------- giorno e settimana: cosa cambia fra i due ----------

    const isoPiu = (iso, n) => cal.dataISO(cal.piuGiorni(cal.daISO(iso), n));
    const chiaveSettimana = d => cal.settimanaISO(d).chiave;

    const GIORNO = {
      titolo: 'Priorità',
      chiave: ctx => ctx.iso,
      riceve: ctx => ctx.iso === cal.oggiISO() || ctx.iso === isoPiu(cal.oggiISO(), 1),
      precedenti: ctx => Array.from({ length: INDIETRO_GIORNI }, (_, i) => isoPiu(ctx.iso, -(i + 1))),
    };
    const SETTIMANA = {
      titolo: 'Priorità della settimana',
      chiave: ctx => ctx.settimana.chiave,
      riceve: ctx => [chiaveSettimana(cal.oggi()), chiaveSettimana(cal.piuGiorni(cal.oggi(), 7))].includes(ctx.settimana.chiave),
      precedenti: ctx => Array.from({ length: INDIETRO_SETTIMANE }, (_, i) => chiaveSettimana(cal.piuGiorni(ctx.settimana.lunedi, -7 * (i + 1)))),
    };

    function breve(k) {
      if (FORMA_DATA.test(k)) {
        const d = cal.daISO(k);
        return `${d.getDate()} ${cal.MESI[d.getMonth()].slice(0, 3)}`;
      }
      const m = FORMA_SETTIMANA.exec(k);
      return m ? `sett. ${Number(m[2])}` : k;
    }

    function daDove(k) {
      if (FORMA_DATA.test(k)) {
        const d = cal.daISO(k);
        return `di ${cal.GIORNI[cal.giornoSettimana(d)]} ${d.getDate()}`;
      }
      const m = FORMA_SETTIMANA.exec(k);
      return m ? `della settimana ${Number(m[2])}` : '';
    }

    function aDove(k) {
      if (FORMA_DATA.test(k)) return `a ${cal.titoloGiorno(cal.daISO(k))}`;
      const m = FORMA_SETTIMANA.exec(k);
      return m ? `alla settimana ${Number(m[2])} del ${m[1]}` : k;
    }

    async function vai(k) {
      if (FORMA_DATA.test(k)) return agenda.libro.vaiAData(k);
      const id = `settimana:${k}:dx`; // la pagina della settimana che ospita il riquadro
      if (agenda.libro.piano?.perId.has(id)) return agenda.libro.vaiAId(id);
      const m = FORMA_SETTIMANA.exec(k);
      if (m) return agenda.libro.apriAnno(Number(m[1]), { id });
    }

    /** L'ultimo giorno (o settimana) prima di questo in cui sono state scritte delle priorità. */
    async function ultimaUsata(periodo, ctx) {
      for (const chiave of periodo.precedenti(ctx)) {
        const rec = await leggi(chiave);
        if (usato(rec)) return { chiave, rec };
      }
      return null;
    }

    // ---------- il riquadro ----------

    /** In fondo alla riga: la casella da spuntare, oppure il segno di dove è stata riportata. */
    function coda(pagina, rec, n) {
      const arrivo = campi(rec)[`spostata-${n}`];
      if (arrivo && testoDi(rec, n) && !campi(rec)[`fatta-${n}`]) {
        const b = h('button', 'segno-spostata', `› ${breve(arrivo)}`);
        b.title = `Riportata ${aDove(arrivo)}: tocca per andarci`;
        b.onclick = () => vai(arrivo);
        return b;
      }
      return agenda.spunta(pagina, rec, `fatta-${n}`);
    }

    async function riempi(vivo) {
      const { el, periodo, chiave } = vivo;
      const rec = await leggi(chiave);
      const pagina = { id: idDi(chiave) };
      const testa = h('div', 'testa-riquadro');
      testa.append(h('h3', null, periodo.titolo));
      const righe = RIGHE.map(n => {
        const riga = h('div', 'riga-priorita');
        const campo = agenda.testo(pagina, rec, `voce-${n}`, { classe: 'riga-testo' });
        let fondo = coda(pagina, rec, n);
        riga.classList.toggle('spostata', fondo.tagName === 'BUTTON');
        // una riga svuotata torna libera: via anche la spunta e il segno di riportata
        campo.addEventListener('input', () => {
          if (campo.value.trim()) return;
          const c = campi(rec);
          if (!c[`fatta-${n}`] && !c[`spostata-${n}`]) return;
          agenda.dati.modifica(pagina.id, r => {
            delete r.campi[`fatta-${n}`];
            delete r.campi[`spostata-${n}`];
          });
          const nuovo = coda(pagina, rec, n);
          fondo.replaceWith(nuovo);
          fondo = nuovo;
          riga.classList.remove('spostata');
        });
        riga.append(h('span', 'num-priorita', String(n)), campo, fondo);
        return riga;
      });
      el.replaceChildren(testa, ...righe);
      vivo.testa = testa;
      await aggiornaRiporta(vivo);
    }

    /** Il bottone «↪ riporta…»: c'è solo dove si può riportare, se ci sono righe libere e qualcosa da riportare. */
    async function aggiornaRiporta(vivo) {
      const { periodo, ctx, chiave, testa } = vivo;
      let quante = 0;
      let fonte = null;
      if (periodo.riceve(ctx)) {
        const posti = libere(await leggi(chiave)).length;
        if (posti) {
          fonte = await ultimaUsata(periodo, ctx);
          quante = fonte ? Math.min(aperte(fonte.rec).length, posti) : 0;
        }
      }
      testa.querySelector('.riporta')?.remove();
      if (!quante || vivo.testa !== testa) return;
      const b = h('button', 'azione-riquadro riporta', `↪ riporta ${quante} ${quante === 1 ? 'aperta' : 'aperte'} ${daDove(fonte.chiave)}`);
      b.title = aperte(fonte.rec)
        .slice(0, quante)
        .map(n => `${n}. ${testoDi(fonte.rec, n)}`)
        .join('\n');
      b.onclick = () => riporta(vivo);
      testa.append(b);
    }

    async function riporta(vivo) {
      const { periodo, ctx, chiave } = vivo;
      const arrivo = await leggi(chiave);
      const fonte = await ultimaUsata(periodo, ctx);
      const posti = libere(arrivo);
      const coppie = (fonte ? aperte(fonte.rec) : []).slice(0, posti.length).map((n, i) => [n, posti[i]]);
      if (!coppie.length) return aggiornaRiporta(vivo);

      const prima = { [chiave]: structuredClone(campi(arrivo)), [fonte.chiave]: structuredClone(campi(fonte.rec)) };
      agenda.dati.modifica(idDi(chiave), r => {
        r.campi ??= {};
        for (const [da, a] of coppie) {
          r.campi[`voce-${a}`] = testoDi(fonte.rec, da);
          delete r.campi[`fatta-${a}`];
          delete r.campi[`spostata-${a}`];
        }
      });
      agenda.dati.modifica(idDi(fonte.chiave), r => {
        for (const [da] of coppie) r.campi[`spostata-${da}`] = chiave;
      });
      await ridisegna([chiave, fonte.chiave]);

      const n = coppie.length;
      agenda.ui.avviso(`${n === 1 ? 'Riportata una priorità' : `Riportate ${n} priorità`} ${daDove(fonte.chiave)}.`, {
        durata: 8000,
        azione: {
          etichetta: 'Annulla',
          fn: async () => {
            for (const [k, c] of Object.entries(prima)) {
              await agenda.dati.aggiorna(idDi(k), r => {
                r.campi = c;
              });
            }
            await ridisegna(Object.keys(prima));
          },
        },
      });
    }

    /** Rifà i riquadri di queste chiavi e ricontrolla i bottoni «riporta» di tutti gli altri. */
    async function ridisegna(chiavi) {
      await Promise.all(
        [...vivi].map(v => (chiavi.includes(v.chiave) ? riempi(v) : aggiornaRiporta(v))),
      );
    }

    function disegnaPer(periodo) {
      return async (el, ctx) => {
        const vivo = { el, periodo, ctx, chiave: periodo.chiave(ctx), testa: null };
        el.classList.add('riquadro-priorita');
        // scrivendo o spuntando cambia cosa c'è da riportare: si ricontrollano i bottoni, senza toccare le righe
        const ricontrolla = () => {
          clearTimeout(attesa);
          attesa = setTimeout(() => ridisegna([]), 400);
        };
        el.addEventListener('input', ricontrolla);
        el.addEventListener('change', ricontrolla);
        await riempi(vivo);
        vivi.add(vivo);
      };
    }

    // per la ricerca: le priorità si trovano sulla pagina del giorno o sulla destra della doppia pagina
    agenda.cercabile('priorita:', {
      pagina(id) {
        const k = id.slice('priorita:'.length);
        return FORMA_DATA.test(k) ? `giorno:${k}` : `settimana:${k}:dx`;
      },
      etichetta: campo => {
        const n = /^voce-(\d)$/.exec(campo);
        return n ? `priorità ${n[1]}` : '';
      },
    });

    // un posto per l'annotazione veloce e il messaggio vocale: la prima delle tre righe libere di quel giorno.
    // Se sono già scritte tutte e tre, la riga va nel primo altro posto senza ora (di solito «da fare») e lo dice.
    agenda.destinazione({
      id: 'priorita',
      etichetta: 'Priorità',
      descrizione: 'una delle tre priorità di quel giorno: solo per una cosa detta «priorità» o «la più importante»',
      ordine: 25,
      async scrivi({ iso, ora, testo }) {
        const riga = ora ? `${ora} ${testo}` : testo;
        const n = libere(await leggi(iso))[0];
        if (n) {
          await agenda.dati.scriviCampo(idDi(iso), `voce-${n}`, riga);
          return { pagina: `giorno:${iso}`, record: idDi(iso), campo: `voce-${n}` };
        }
        const altro = agenda.destinazioni().find(d => d.id !== 'priorita' && !d.conOra);
        if (!altro) throw new Error('le tre priorità di quel giorno sono già scritte');
        const r = await altro.scrivi({ iso, ora, testo });
        return { ...r, nota: `le tre priorità erano già scritte: è in «${altro.etichetta.toLowerCase()}»` };
      },
    });

    // per la revisione della settimana: le priorità aperte della settimana e dei suoi giorni
    const giornoBreve = iso => {
      const d = cal.daISO(iso);
      return `${cal.GIORNI[cal.giornoSettimana(d)].slice(0, 3)} ${d.getDate()}`;
    };
    async function vociAperte(settimana, inArrivo) {
      const voci = [];
      for (const k of [settimana.chiave, ...settimana.iso]) {
        const rec = await leggi(k);
        const giorno = FORMA_DATA.test(k);
        for (const n of aperte(rec)) {
          voci.push({
            gruppo: 'Priorità',
            segno: '!',
            testo: testoDi(rec, n),
            nota: inArrivo ? 'priorità' : giorno ? giornoBreve(k) : 'della settimana',
            iso: giorno ? k : undefined,
            pagina: giorno ? `giorno:${k}` : `settimana:${k}:dx`,
            record: idDi(k),
            campo: `voce-${n}`,
          });
        }
      }
      return voci;
    }
    agenda.elenco('aperte', { ordine: 10, voci: ({ settimana }) => vociAperte(settimana, false) });
    agenda.elenco('in-arrivo', { ordine: 10, voci: ({ settimana }) => vociAperte(settimana, true) });

    agenda.riquadro('giorno', { ordine: 10, disegna: disegnaPer(GIORNO) });
    agenda.riquadro('settimana', { ordine: 10, disegna: disegnaPer(SETTIMANA) });

    agenda.aggancia('pagina:smontata', el => {
      for (const v of vivi) if (el.contains(v.el)) vivi.delete(v);
    });
  },
};
