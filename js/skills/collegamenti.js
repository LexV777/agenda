// Skill «Persone e progetti»: scrivi @Laura Neri o #cucina dove vuoi, a tastiera, e l'agenda li raccoglie.
// Dalla barra o dal menu si apre l'elenco; ogni persona e ogni progetto ha la sua cronologia: tutte le pagine
// che lo nominano, dalla più recente, e un tocco porta lì.
//
// Come si scrive: @ o # attaccati al nome. Le parole che seguono con l'iniziale maiuscola fanno parte del nome
// (@Laura Neri, #Casa Nuova), fino a tre in tutto; per il resto basta un trattino (#trasloco-2027).
// Nei campi che una skill dichiara «di persone» (il «con chi» degli incontri) i nomi contano anche senza @,
// separati da virgole o da «e».
// Mentre scrivi @ o # l'agenda propone i nomi già usati, e un tocco li completa.
// Non salva niente di suo: legge i testi delle altre skill con agenda.testi (i nomi li trova agenda.testi.nomi).
// Una persona o un progetto che ha una scheda fuori dal libro (la rubrica, i progetti) la mostra in testa alla
// sua cronologia; dentro quella scheda, nel posto 'persona' o 'progetto', questa skill disegna le pagine che lo nominano.

// quello che si sta scrivendo subito prima del cursore: «@», «@Lau», «@Laura N»
const IN_CORSO = new RegExp(String.raw`(?:^|[^\p{L}\p{N}_@#])([@#])((?:\p{L}[\p{L}\p{N}'’_\-]*)?(?: (?:\p{Lu}[\p{L}\p{N}'’_\-]*)?){0,2})$`, 'u');
const TIPI = {
  '@': { nome: 'Persone', una: 'persona', vuoto: 'Nessuna persona ancora. Scrivi @ seguito dal nome, per esempio @Laura Neri, in qualsiasi riga.' },
  '#': { nome: 'Progetti', una: 'progetto', vuoto: 'Nessun progetto ancora. Scrivi # seguito da una parola, per esempio #cucina, in qualsiasi riga.' },
};
const MASSIMO_SUGGERIMENTI = 6;
const ICONA = '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5"/><path d="M15.5 6.5h5M15.5 10h5M17.5 13.5h3"/></svg>';

export default {
  id: 'collegamenti',
  nome: 'Persone e progetti',
  descrizione: "Scrivi @nome o #progetto dove vuoi: l'agenda li raccoglie, con la cronologia di tutte le pagine che li nominano, e li propone mentre scrivi.",
  versione: '1.2.0',

  installa(agenda) {
    const { cal, h } = agenda;
    const { evidenzia, estratto, chiave, nomi: nomiIn, separaPersone } = agenda.testi;

    /**
     * Tutte le persone e tutti i progetti, ciascuno con le voci (di agenda.testi.raccogli) che lo nominano.
     * `salta` è il nome che si sta scrivendo in quel momento, da non contare.
     */
    async function raccogli(salta = null) {
      const voci = await agenda.testi.raccogli();
      const perRecord = new Map();
      for (const v of voci) {
        if (!perRecord.has(v.record)) perRecord.set(v.record, []);
        perRecord.get(v.record).push(v);
      }
      const elenco = new Map(); // `${tipo}${chiave}` -> scheda
      for (const v of voci) {
        for (const t of nomiIn(v.testo, v.persone)) {
          if (salta && salta.record === v.record && salta.campo === v.campo && salta.inizio === t.inizio) continue;
          const k = chiave(t.nome);
          if (!k) continue;
          const id = t.tipo + k;
          if (!elenco.has(id)) elenco.set(id, { id, tipo: t.tipo, chiave: k, forme: new Map(), voci: [], record: new Map() });
          const s = elenco.get(id);
          s.forme.set(t.nome, (s.forme.get(t.nome) || 0) + 1);
          s.voci.push({ voce: v, inizio: t.inizio });
          // la scheda di un incontro fatto con questa persona si legge tutta, non solo la riga col nome
          if (!s.record.has(v.record)) s.record.set(v.record, { tutta: false, righe: new Map() });
          const r = s.record.get(v.record);
          // …e così la scheda che parla proprio di questo nome (campo '', es. la scheda di un progetto)
          if ((v.persone && t.tipo === '@') || v.campo === '') r.tutta = true;
          if (!r.righe.has(v.campo)) r.righe.set(v.campo, { voce: v, inizio: t.inizio });
        }
      }
      const oggi = cal.oggiISO();
      for (const s of elenco.values()) {
        // il nome si mostra come lo si è scritto più spesso
        s.nome = [...s.forme].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0][0];
        s.pagine = new Set(s.voci.filter(x => x.voce.pagina).map(x => `${x.voce.anno}:${x.voce.pagina}`)).size;
        // una scheda fuori dal libro (es. «Rubrica · Neri Laura»): si dice dove sta con la prima parola del titolo
        const scheda = s.voci.find(x => x.voce.apri);
        s.scheda = scheda ? (scheda.voce.titolo.split(' · ')[0] || 'scheda').toLowerCase() : '';
        const date = s.voci.map(x => x.voce.data).filter(Boolean).sort();
        s.ultima = date.filter(d => d <= oggi).at(-1) || null;
        s.prossima = date.find(d => d > oggi) || null;
        s.ordine = date.at(-1) || '';
        for (const [rid, r] of s.record) if (r.tutta) for (const v of perRecord.get(rid)) if (!r.righe.has(v.campo)) r.righe.set(v.campo, { voce: v, inizio: -1 });
      }
      return [...elenco.values()];
    }

    // ---------- date dette a parole ----------

    const breve = iso => {
      const d = cal.daISO(iso);
      const s = `${d.getDate()} ${cal.MESI[d.getMonth()].slice(0, 3)}`;
      return d.getFullYear() === cal.oggi().getFullYear() ? s : `${s} ${d.getFullYear()}`;
    };
    const distanza = iso => {
      const n = Math.round((cal.daISO(iso) - cal.daISO(cal.oggiISO())) / 864e5);
      if (n === 0) return 'oggi';
      if (n === -1) return 'ieri';
      if (n === 1) return 'domani';
      return n < 0 ? `${-n} giorni fa` : `fra ${n} giorni`;
    };
    function riassunto(s) {
      const parti = [];
      if (s.pagine || !s.scheda) parti.push(s.pagine === 1 ? '1 pagina' : `${s.pagine} pagine`);
      if (s.scheda) parti.push(`in ${s.scheda}`);
      if (s.ultima) parti.push(`l'ultima volta ${breve(s.ultima)} (${distanza(s.ultima)})`);
      if (s.prossima) parti.push(`prossima ${breve(s.prossima)}`);
      return parti.join(' · ');
    }

    // ---------- l'elenco e la cronologia ----------

    /**
     * Le pagine che nominano `s`, una sezione per record: la scheda fuori dal libro in testa, poi dalla più recente;
     * dentro, i campi nell'ordine in cui la skill li ha salvati. `salta` è un record da lasciare fuori.
     */
    function gruppiDi(s, { vai, salta = null }) {
      const parole = [s.chiave];
      const gruppi = [...s.record]
        .filter(([rid]) => rid !== salta)
        .map(([, g]) => g)
        .sort((a, b) => {
          const x = a.righe.values().next().value.voce;
          const y = b.righe.values().next().value.voce;
          return Number(!!y.apri) - Number(!!x.apri) || y.anno - x.anno || y.indice - x.indice;
        });
      return gruppi.map(g => {
        const righe = [...g.righe.values()];
        const box = h('section', 'gruppo-collegamento');
        box.append(h('div', 'dove-collegamento', righe[0].voce.titolo));
        for (const { voce, inizio } of righe) {
          const b = h('button', 'riga-collegamento');
          if (voce.etichetta) b.append(h('span', 'etichetta-collegamento', voce.etichetta));
          const testo = h('span', 'estratto-collegamento');
          testo.append(...evidenzia(estratto(voce.testo, Math.max(0, inizio)), parole));
          b.append(testo);
          b.onclick = () => vai(voce, Math.max(0, inizio));
          box.append(b);
        }
        return box;
      });
    }

    // nella scheda di una persona o di un progetto (posti 'persona' e 'progetto', es. rubrica e progetti):
    // le pagine dell'agenda che lo nominano
    const cronologiaDi = tipo => async (el, { nome, record }) => {
      const k = chiave(String(nome || '').replace(/^[@#]/, ''));
      if (!k) return;
      const s = (await raccogli()).find(x => x.tipo === tipo && x.chiave === k);
      const altri = s ? [...s.record.keys()].filter(rid => rid !== record) : [];
      el.append(h('h4', 'testa-cronologia', "Nell'agenda"));
      if (!altri.length) {
        const scritto = `${tipo}${String(nome).replace(/^[@#]/, '')}`;
        el.append(h('p', 'stato-collegamenti', `Nessuna pagina ${tipo === '@' ? 'la' : 'lo'} nomina ancora. Scrivi ${scritto} in una riga e qui comparirà.`));
        return;
      }
      const pagine = new Set(s.voci.filter(x => x.voce.pagina && x.voce.record !== record).map(x => `${x.voce.anno}:${x.voce.pagina}`)).size;
      const parti = [pagine === 1 ? '1 pagina' : `${pagine} pagine`];
      if (s.ultima) parti.push(`l'ultima volta ${breve(s.ultima)} (${distanza(s.ultima)})`);
      if (s.prossima) parti.push(`prossima ${breve(s.prossima)}`);
      el.append(h('p', 'stato-collegamenti', parti.join(' · ')));
      const vai = async (voce, inizio) => {
        const d = el.closest('dialog');
        if (d) {
          const chiusa = new Promise(ok => d.addEventListener('close', ok, { once: true }));
          d.close();
          await chiusa;
        }
        await agenda.testi.mostra(voce, inizio);
      };
      el.append(...gruppiDi(s, { vai, salta: record }));
    };
    agenda.riquadro('persona', { disegna: cronologiaDi('@') });
    agenda.riquadro('progetto', { disegna: cronologiaDi('#') });

    let ultimoTipo = '@';

    async function apri(daAprire = null) {
      if (document.querySelector('dialog[open]')) return;
      const corpo = h('div', 'collegamenti');
      const stato = h('p', 'stato-collegamenti', 'Raccolgo i nomi…');
      corpo.append(stato);
      let scelta = null;
      const finestra = agenda.ui.finestra({ titolo: 'Persone e progetti', corpo });
      const testata = corpo.closest('dialog')?.querySelector('header');
      let schede = [];
      try {
        schede = await raccogli();
      } catch (e) {
        stato.textContent = `Non riesco a leggere i nomi: ${e.message}`;
        console.error('[skill collegamenti]', e);
        await finestra;
        return;
      }
      const vai = (voce, inizio) => {
        scelta = { voce, inizio };
        corpo.closest('dialog')?.close();
      };

      function elenco(filtro = '') {
        if (testata) testata.textContent = 'Persone e progetti';
        corpo.replaceChildren();
        const tasti = h('div', 'tipi-collegamenti');
        for (const [tipo, t] of Object.entries(TIPI)) {
          const quanti = schede.filter(s => s.tipo === tipo).length;
          const b = h('button', 'tipo-collegamento', `${tipo} ${t.nome} · ${quanti}`);
          b.setAttribute('aria-pressed', String(tipo === ultimoTipo));
          b.onclick = () => {
            ultimoTipo = tipo;
            elenco(campo.value);
          };
          tasti.append(b);
        }
        const campo = h('input', 'campo-ricerca');
        campo.type = 'search';
        campo.placeholder = ultimoTipo === '@' ? 'Filtra le persone' : 'Filtra i progetti';
        campo.autocomplete = 'off';
        campo.value = filtro;
        const lista = h('div', 'lista-collegamenti');
        corpo.append(tasti, campo, lista);

        const riempi = () => {
          lista.replaceChildren();
          const f = chiave(campo.value.replace(/^[@#]/, ''));
          const scelte = schede
            .filter(s => s.tipo === ultimoTipo && (!f || s.chiave.split(/[\s'’_-]+/).some(p => p.startsWith(f)) || s.chiave.startsWith(f)))
            .sort((a, b) => (b.ordine > a.ordine ? 1 : b.ordine < a.ordine ? -1 : a.chiave.localeCompare(b.chiave)));
          if (!scelte.length) {
            lista.append(h('p', 'stato-collegamenti', f ? 'Nessun nome così.' : TIPI[ultimoTipo].vuoto));
            return;
          }
          for (const s of scelte) {
            const b = h('button', 'voce-collegamento');
            b.append(h('span', 'nome-collegamento', `${s.tipo}${s.nome}`), h('span', 'meta-collegamento', riassunto(s)));
            b.onclick = () => cronologia(s, campo.value);
            lista.append(b);
          }
        };
        campo.addEventListener('input', riempi);
        riempi();
      }

      function cronologia(s, filtro) {
        if (testata) testata.textContent = `${s.tipo}${s.nome}`;
        corpo.replaceChildren();
        const indietro = h('button', 'indietro-collegamenti', `‹ ${TIPI[s.tipo].nome}`);
        indietro.onclick = () => elenco(filtro);
        corpo.append(indietro, h('p', 'stato-collegamenti', riassunto(s)));
        corpo.append(...gruppiDi(s, { vai }));
        corpo.scrollTop = 0;
      }

      const diretta = daAprire && schede.find(s => s.id === daAprire);
      if (diretta) {
        ultimoTipo = diretta.tipo;
        cronologia(diretta, '');
      } else elenco();
      await finestra;
      if (scelta) await agenda.testi.mostra(scelta.voce, scelta.inizio);
    }

    agenda.strumento({ id: 'persone-progetti', titolo: 'Persone e progetti (@ e #)', icona: ICONA, tipo: 'azione', ordine: -9, azione: () => apri() });
    agenda.voceMenu({ id: 'persone-progetti', etichetta: 'Persone e progetti', ordine: 6, azione: () => apri() });

    // ---------- i nomi proposti mentre si scrive ----------

    const tendina = h('div', 'suggerimenti-collegamenti');
    tendina.hidden = true;
    tendina.setAttribute('role', 'listbox');
    document.body.append(tendina);
    let conosciuti = null; // schede raccolte all'inizio del nome che si sta scrivendo
    let sporco = true; // qualcosa è cambiato da quando le si è raccolte
    let attivo = null; // { el, inizio, fine, tipo, senzaSegno, scelte, evidenziata }
    let ultimoNome = null; // { el, inizio } del nome per cui si sono raccolti i conosciuti
    let giro = 0;
    let silenzio = false; // l'input che segue un completamento non riapre la tendina

    function chiudiTendina() {
      tendina.hidden = true;
      tendina.replaceChildren();
      attivo = null;
    }

    /** Dove sta, sullo schermo, il carattere `pos` di un campo (per mettere la tendina sotto al cursore). */
    function puntoDelCursore(el, pos) {
      const st = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const specchio = document.createElement('div');
      for (const k of ['boxSizing', 'width', 'height', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'wordSpacing', 'lineHeight', 'textTransform', 'textIndent', 'tabSize']) {
        specchio.style[k] = st[k];
      }
      const riga = el.tagName !== 'TEXTAREA';
      Object.assign(specchio.style, { position: 'fixed', top: `${r.top}px`, left: `${r.left}px`, visibility: 'hidden', overflow: 'hidden', whiteSpace: riga ? 'pre' : 'pre-wrap', overflowWrap: riga ? 'normal' : 'break-word', borderStyle: 'solid', borderColor: 'transparent' });
      specchio.textContent = el.value.slice(0, pos);
      const segno = document.createElement('span');
      segno.textContent = '​';
      specchio.append(segno);
      document.body.append(specchio);
      const s = segno.getBoundingClientRect();
      specchio.remove();
      const alto = parseFloat(st.lineHeight) || parseFloat(st.fontSize) * 1.3;
      const x = Math.min(Math.max(s.left - el.scrollLeft, r.left), r.right);
      const y = Math.min(s.top - el.scrollTop + alto, r.bottom + 2);
      return { x, y, alto };
    }

    function disegnaTendina() {
      const a = attivo;
      // dentro una finestra la tendina va nella finestra, o resterebbe sotto di lei
      const casa = a.el.closest('dialog') || document.body;
      if (tendina.parentNode !== casa) casa.append(tendina);
      tendina.replaceChildren();
      a.scelte.forEach((s, i) => {
        const b = h('button', i === a.evidenziata ? 'scelto' : '', a.senzaSegno ? s.nome : `${s.tipo}${s.nome}`);
        b.setAttribute('role', 'option');
        b.tabIndex = -1;
        // pointerdown senza fuoco: il campo resta attivo e la tastiera non si chiude
        b.addEventListener('pointerdown', e => e.preventDefault());
        b.addEventListener('mousedown', e => e.preventDefault());
        b.onclick = () => completa(s);
        tendina.append(b);
      });
      tendina.hidden = false;
      const { x, y, alto } = puntoDelCursore(a.el, a.fine);
      const largo = tendina.offsetWidth;
      const altezza = tendina.offsetHeight;
      const left = Math.max(8, Math.min(x, innerWidth - largo - 8));
      const sotto = y + 4;
      const top = sotto + altezza > innerHeight - 8 ? Math.max(8, y - alto - altezza - 4) : sotto;
      tendina.style.left = `${left}px`;
      tendina.style.top = `${top}px`;
    }

    function completa(s) {
      const a = attivo;
      if (!a) return;
      const el = a.el;
      const testo = a.senzaSegno ? s.nome : `${s.tipo}${s.nome}`;
      const dopo = el.value.slice(a.fine);
      const spazio = a.senzaSegno || /^\s/.test(dopo) ? '' : ' ';
      el.value = el.value.slice(0, a.inizio) + testo + spazio + dopo;
      const cursore = a.inizio + testo.length + spazio.length;
      el.setSelectionRange(cursore, cursore);
      chiudiTendina();
      silenzio = true;
      el.dispatchEvent(new Event('input', { bubbles: true })); // così il campo si salva come se lo si fosse scritto
      silenzio = false;
      el.focus();
    }

    /** Il nome che si sta scrivendo nel campo, o null. */
    function nomeInCorso(el) {
      if (el.selectionStart !== el.selectionEnd) return null;
      const fine = el.selectionStart;
      const prima = el.value.slice(0, fine);
      const m = IN_CORSO.exec(prima);
      if (m) return { tipo: m[1], parziale: m[2], inizio: fine - m[2].length - 1, fine, senzaSegno: false };
      // nel «con chi» si propongono le persone anche senza @
      const { persone } = agenda.descriviCampo(el.dataset.record, el.dataset.campo, { id: el.dataset.record, campi: {} });
      if (!persone) return null;
      const pezzi = prima.split(separaPersone);
      const parziale = pezzi.at(-1).replace(/^\s+/, '');
      if (!parziale || !/^\p{L}/u.test(parziale)) return null;
      return { tipo: '@', parziale, inizio: fine - parziale.length, fine, senzaSegno: true };
    }

    async function suggerisci(el) {
      const n = nomeInCorso(el);
      if (!n) return chiudiTendina();
      const mio = ++giro;
      const nuovoNome = !ultimoNome || ultimoNome.el !== el || ultimoNome.inizio !== n.inizio;
      ultimoNome = { el, inizio: n.inizio };
      if (!conosciuti || (sporco && nuovoNome)) {
        sporco = false;
        try {
          conosciuti = await raccogli({ record: el.dataset.record, campo: el.dataset.campo, inizio: n.inizio });
        } catch (e) {
          console.error('[skill collegamenti] suggerimenti:', e);
          return chiudiTendina();
        }
        if (mio !== giro) return; // nel frattempo si è scritto altro
      }
      const f = chiave(n.parziale);
      const scelte = conosciuti
        .filter(s => s.tipo === n.tipo && (!f || s.chiave.startsWith(f) || s.chiave.split(/[\s'’_-]+/).some(p => p.startsWith(f))))
        .filter(s => s.chiave !== f)
        .sort((a, b) => Number(b.chiave.startsWith(f)) - Number(a.chiave.startsWith(f)) || (b.ordine > a.ordine ? 1 : b.ordine < a.ordine ? -1 : 0))
        .slice(0, MASSIMO_SUGGERIMENTI);
      if (!scelte.length) return chiudiTendina();
      attivo = { el, ...n, scelte, evidenziata: 0 };
      disegnaTendina();
    }

    const campoDiTesto = el => el instanceof HTMLElement && el.matches('input[type="text"][data-record], textarea[data-record]');

    addEventListener('input', e => {
      if (!campoDiTesto(e.target)) return;
      sporco = true;
      if (!silenzio) suggerisci(e.target);
    }, true);
    addEventListener('keydown', e => {
      if (!attivo || e.target !== attivo.el || e.isComposing) return;
      const a = attivo;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        a.evidenziata = (a.evidenziata + (e.key === 'ArrowDown' ? 1 : -1) + a.scelte.length) % a.scelte.length;
        disegnaTendina();
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        completa(a.scelte[a.evidenziata]);
      } else if (e.key === 'Escape') {
        chiudiTendina();
      } else return;
      e.preventDefault();
      e.stopPropagation();
    }, true);
    addEventListener('focusout', e => {
      if (attivo && e.target === attivo.el && !tendina.contains(e.relatedTarget)) chiudiTendina();
    }, true);
    document.addEventListener('selectionchange', () => {
      if (attivo && document.activeElement === attivo.el && !nomeInCorso(attivo.el)) chiudiTendina();
    });
    agenda.aggancia('libro:girato', chiudiTendina);
    addEventListener('resize', chiudiTendina);
  },
};
