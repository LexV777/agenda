// Skill «Rubrica»: le persone con i loro recapiti, in una finestra (non sono pagine del libro).
// Si apre dall'icona in alto o dal menu; ogni persona ha una scheda con nome, cognome, azienda, ruolo, telefono,
// email, indirizzo, compleanno e note, che si salvano mentre si scrive.
//
// La rubrica parla col resto dell'agenda attraverso il nome: «Laura Neri» in rubrica è la stessa persona di
// @Laura Neri scritto in una pagina. Così:
//  - nella scheda c'è il posto 'persona', dove altre skill (Persone e progetti) mettono le pagine che la nominano;
//  - in fondo all'elenco ci sono le persone nominate con @ nell'agenda che non hanno ancora una scheda;
//  - la ricerca trova anche le schede, e toccandone una la apre (agenda.cercabile con apri()).
// Il compleanno ricompare ogni anno nella fascia di quel giorno.
//
// I record sono `contatto:<chiave>`: la chiave nasce con la scheda e non cambia se cambia il nome.

const PREFISSO = 'contatto:';
const ETICHETTE = { nome: null, cognome: null, compleanno: null, azienda: 'azienda', ruolo: 'ruolo', telefono: 'telefono', email: 'email', indirizzo: 'indirizzo', note: 'note' };
const FORMA_COMPLEANNO = /^(?:(\d{4})-)?(\d{2})-(\d{2})$/;
const SEGNO = '✱';
const ICONA = '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="13" height="18" rx="1.5"/><path d="M18 7h2M18 11h2M18 15h2"/><circle cx="11.5" cy="9.8" r="2.3"/><path d="M8 16.2c.5-1.9 1.9-2.9 3.5-2.9s3 1 3.5 2.9"/></svg>';

const t = (c, k) => String(c?.[k] ?? '').trim();
/** Il nome come lo si scrive nell'agenda: «Laura Neri». */
const completo = c => [t(c, 'nome'), t(c, 'cognome')].filter(Boolean).join(' ');
/** Il nome come sta in rubrica: «Neri Laura», o l'azienda se non c'è un nome. */
const inElenco = c => [t(c, 'cognome'), t(c, 'nome')].filter(Boolean).join(' ') || t(c, 'azienda') || 'Senza nome';
const due = n => String(n).padStart(2, '0');

export default {
  id: 'rubrica',
  nome: 'Rubrica',
  descrizione: "Una scheda per persona, in una finestra: recapiti, compleanno (che torna ogni anno nel suo giorno), note e le pagine dell'agenda che la nominano.",
  versione: '1.0.0',

  installa(agenda) {
    const { cal, h } = agenda;
    const { chiave, nomi } = agenda.testi;
    const contatti = new Map(); // id -> campi della scheda (quello che serve a elenco e fascia)

    function ricorda(rec) {
      if (rec && Object.values(rec.campi || {}).some(v => String(v ?? '').trim())) contatti.set(rec.id, { ...rec.campi });
      else if (rec) contatti.delete(rec.id);
    }
    const nuovoId = () => `${PREFISSO}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

    agenda.aggancia('avvio', async () => {
      for (const rec of await agenda.dati.elenca(PREFISSO)) ricorda(rec);
    });
    agenda.aggancia('pagina:eliminata', id => {
      if (contatti.delete(id)) agenda.aggiornaFasce();
    });
    // scritta su un altro dispositivo e arrivata con la sincronizzazione
    agenda.aggancia('pagina:arrivata', (id, rec) => {
      if (id.startsWith(PREFISSO)) ricorda(rec);
    });

    // ---------- il compleanno nella fascia del giorno ----------

    agenda.fascia({
      ordine: 10,
      voci(iso) {
        const [a, m, g] = iso.split('-').map(Number);
        const bisestile = (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;
        const voci = [];
        for (const [id, c] of contatti) {
          const x = FORMA_COMPLEANNO.exec(c.compleanno || '');
          if (!x) continue;
          const mese = Number(x[2]);
          let giorno = Number(x[3]);
          if (mese === 2 && giorno === 29 && !bisestile) giorno = 28; // chi è nato il 29 febbraio
          if (mese !== m || giorno !== g) continue;
          const anni = x[1] ? a - Number(x[1]) : 0;
          voci.push({
            segno: SEGNO,
            testo: `Compleanno di ${completo(c) || inElenco(c)}`,
            nota: anni > 0 ? `${anni} ${anni === 1 ? 'anno' : 'anni'}` : '',
            vai: () => apri({ id }),
            titolo: 'Apri la scheda in rubrica',
          });
        }
        return voci;
      },
    });

    // ---------- la finestra: elenco e schede ----------

    let filtro = '';

    async function apri({ id = null, campo = null } = {}) {
      if (document.querySelector('dialog[open]')) return;
      const corpo = h('div', 'rubrica');
      const finestra = agenda.ui.finestra({ titolo: 'Rubrica', corpo });
      const testata = corpo.closest('dialog')?.querySelector('header');
      let giro = 0; // un disegno più recente rende inutile quello in corso

      async function elenco() {
        const mio = ++giro;
        if (testata) testata.textContent = 'Rubrica';
        corpo.replaceChildren(h('p', 'stato-rubrica', 'Apro la rubrica…'));
        const voci = await agenda.testi.raccogli();
        if (mio !== giro) return;

        // chi è nominato con @ nell'agenda e non ha ancora una scheda, dal più recente
        const inRubrica = new Set([...contatti.values()].map(c => chiave(completo(c))).filter(Boolean));
        const nominati = new Map(); // chiave -> { forme, quante, ordine }
        for (const v of voci) {
          if (v.record.startsWith(PREFISSO)) continue;
          for (const n of nomi(v.testo, v.persone)) {
            const k = chiave(n.nome);
            if (n.tipo !== '@' || !k || inRubrica.has(k)) continue;
            const x = nominati.get(k) || { forme: new Map(), quante: 0, ordine: nominati.size };
            x.forme.set(n.nome, (x.forme.get(n.nome) || 0) + 1);
            x.quante++;
            nominati.set(k, x);
          }
        }

        corpo.replaceChildren();
        const fila = h('div', 'fila-rubrica');
        const cerca = h('input', 'campo-ricerca');
        cerca.type = 'search';
        cerca.placeholder = "Cerca un nome, un'azienda, un numero";
        cerca.autocomplete = 'off';
        cerca.value = filtro;
        const nuovo = h('button', 'bottone primario nuovo-contatto', '+ Nuovo');
        nuovo.onclick = () => scheda(nuovoId(), { fuoco: 'nome' });
        fila.append(cerca, nuovo);
        const lista = h('div', 'lista-rubrica');
        corpo.append(fila, lista);

        const riempi = () => {
          filtro = cerca.value;
          const f = chiave(filtro);
          const cifre = filtro.replace(/\D/g, '');
          lista.replaceChildren();
          const scelti = [...contatti]
            .map(([cid, c]) => ({ id: cid, c, nome: inElenco(c), k: chiave(inElenco(c)) }))
            .filter(x => {
              if (!f) return true;
              const tutto = chiave([x.nome, completo(x.c), ...['azienda', 'ruolo', 'email', 'indirizzo'].map(k => t(x.c, k))].join(' '));
              return tutto.includes(f) || (cifre.length >= 3 && t(x.c, 'telefono').replace(/\D/g, '').includes(cifre));
            })
            .sort((a, b) => a.k.localeCompare(b.k, 'it'));
          if (!contatti.size) {
            lista.append(h('p', 'stato-rubrica', "La rubrica è vuota. Tocca «+ Nuovo» per aggiungere una persona, oppure aggiungi qui sotto chi hai già nominato con @ nell'agenda."));
          } else if (!scelti.length) {
            lista.append(h('p', 'stato-rubrica', 'Nessun contatto così.'));
          }
          let lettera = '';
          for (const x of scelti) {
            const prima = (x.k[0] || '').toUpperCase();
            const l = /\p{L}/u.test(prima) ? prima : '#';
            if (l !== lettera) {
              lettera = l;
              lista.append(h('div', 'lettera-rubrica', l));
            }
            const b = h('button', 'voce-rubrica');
            b.append(h('span', 'nome-rubrica', x.nome));
            const azienda = t(x.c, 'azienda') !== x.nome ? t(x.c, 'azienda') : '';
            const meta = [azienda, t(x.c, 'telefono'), t(x.c, 'email')].filter(Boolean).join(' · ');
            if (meta) b.append(h('span', 'meta-rubrica', meta));
            b.onclick = () => scheda(x.id);
            lista.append(b);
          }

          const daAggiungere = [...nominati]
            .map(([k, x]) => ({ k, nome: [...x.forme].sort((a, b) => b[1] - a[1])[0][0], quante: x.quante, ordine: x.ordine }))
            .filter(x => !f || x.k.includes(f))
            .sort((a, b) => a.ordine - b.ordine)
            .slice(0, 30);
          if (daAggiungere.length) {
            lista.append(h('h4', 'testa-nominati', "Nominati nell'agenda, non in rubrica"));
            for (const x of daAggiungere) {
              const r = h('div', 'nominato-rubrica');
              const chi = h('span', 'chi-nominato');
              chi.append(h('span', 'nome-nominato', `@${x.nome}`), h('span', 'meta-rubrica', x.quante === 1 ? '1 volta' : `${x.quante} volte`));
              const b = h('button', 'aggiungi-rubrica', '+ aggiungi');
              b.onclick = async () => {
                const nid = nuovoId();
                const [primo, ...resto] = x.nome.split(' ');
                await agenda.dati.aggiorna(nid, rec => {
                  rec.campi = resto.length ? { nome: primo, cognome: resto.join(' ') } : { nome: primo };
                });
                ricorda(await agenda.dati.leggi(nid));
                await scheda(nid);
              };
              r.append(chi, b);
              lista.append(r);
            }
          }
        };
        cerca.addEventListener('input', riempi);
        riempi();
      }

      async function scheda(sid, { campo: evidenziato = null, fuoco = null } = {}) {
        const mio = ++giro;
        const rec = await agenda.dati.leggi(sid);
        if (mio !== giro) return;
        const titolo = () => completo(rec.campi) || t(rec.campi, 'azienda') || 'Nuovo contatto';
        if (testata) testata.textContent = titolo();
        corpo.replaceChildren();

        const indietro = h('button', 'indietro-collegamenti', '‹ Rubrica');
        indietro.onclick = () => elenco();
        const modulo = h('div', 'scheda-rubrica');
        const azioni = []; // link di chiamata e email, da aggiornare mentre si scrive

        function campo(nome, etichetta, { tipo = 'text', maiuscole = 'sentences', largo = false, link = null } = {}) {
          const box = h('label', largo ? 'campo-rubrica largo' : 'campo-rubrica');
          box.append(h('span', 'etichetta-rubrica', etichetta));
          const el = agenda.testo({ id: sid }, rec, nome, { classe: 'testo-rubrica' });
          el.setAttribute('autocapitalize', maiuscole);
          if (tipo !== 'text') {
            el.type = tipo;
            el.spellcheck = false;
          }
          box.append(el);
          if (link) {
            const a = h('a', 'azione-rubrica', link.etichetta);
            const aggiorna = () => {
              const v = el.value.trim();
              a.hidden = !v;
              a.href = link.href(v);
            };
            aggiorna();
            azioni.push(aggiorna);
            box.append(a);
          }
          return box;
        }

        modulo.append(
          campo('nome', 'Nome', { maiuscole: 'words' }),
          campo('cognome', 'Cognome', { maiuscole: 'words' }),
          campo('azienda', 'Azienda', { maiuscole: 'words' }),
          campo('ruolo', 'Ruolo'),
          campo('telefono', 'Telefono', { tipo: 'tel', maiuscole: 'off', link: { etichetta: 'Chiama', href: v => `tel:${v.replace(/[^\d+]/g, '')}` } }),
          campo('email', 'Email', { tipo: 'email', maiuscole: 'off', link: { etichetta: 'Scrivi', href: v => `mailto:${v}` } }),
          campo('indirizzo', 'Indirizzo', { largo: true }),
        );

        // compleanno: giorno e mese, l'anno se lo si sa
        const compleanno = h('div', 'campo-rubrica largo');
        compleanno.append(h('span', 'etichetta-rubrica', 'Compleanno'));
        const scelte = h('div', 'compleanno-rubrica');
        const giorno = h('select');
        giorno.setAttribute('aria-label', 'Giorno');
        giorno.append(new Option('giorno', ''), ...Array.from({ length: 31 }, (_, i) => new Option(String(i + 1), String(i + 1))));
        const mese = h('select');
        mese.setAttribute('aria-label', 'Mese');
        mese.append(new Option('mese', ''), ...cal.MESI.map((m, i) => new Option(m, String(i + 1))));
        const anno = h('input');
        anno.type = 'number';
        anno.inputMode = 'numeric';
        anno.placeholder = 'anno';
        anno.min = '1900';
        anno.max = String(cal.oggi().getFullYear());
        anno.setAttribute('aria-label', "Anno (se lo sai)");
        const x = FORMA_COMPLEANNO.exec(rec.campi?.compleanno || '');
        if (x) {
          giorno.value = String(Number(x[3]));
          mese.value = String(Number(x[2]));
          anno.value = x[1] || '';
        }
        const salvaCompleanno = () => {
          const g = Number(giorno.value);
          const m = Number(mese.value);
          const a = /^\d{4}$/.test(anno.value.trim()) ? `${anno.value.trim()}-` : '';
          agenda.dati.modifica(sid, r => {
            r.campi ??= {};
            if (g && m) r.campi.compleanno = `${a}${due(m)}-${due(g)}`;
            else delete r.campi.compleanno;
          });
          cambiato();
          agenda.aggiornaFasce();
        };
        for (const el of [giorno, mese, anno]) el.addEventListener('change', salvaCompleanno);
        scelte.append(giorno, mese, anno);
        compleanno.append(scelte);

        const note = h('label', 'campo-rubrica largo');
        note.append(h('span', 'etichetta-rubrica', 'Note'), agenda.testo({ id: sid }, rec, 'note', { multiriga: true, classe: 'note-rubrica' }));
        modulo.append(compleanno, note);

        // Invio porta al campo successivo, come sulle righe di una pagina
        const ordine = [...modulo.querySelectorAll('input.testo-rubrica')];
        ordine.forEach((el, i) =>
          el.addEventListener('keydown', e => {
            if (e.key !== 'Enter' || e.isComposing) return;
            ordine[i + 1]?.focus();
          }),
        );

        // le pagine dell'agenda che la nominano: le disegna chi sa leggerle (posto 'persona')
        const cronologia = h('div', 'cronologia-rubrica');
        let nomeDisegnato = null;
        async function disegnaCronologia() {
          const nome = completo(rec.campi);
          if (nome === nomeDisegnato) return;
          nomeDisegnato = nome;
          cronologia.replaceChildren();
          cronologia.hidden = true;
          if (!nome) return;
          const box = await agenda.disegnaRiquadri('persona', { nome, record: sid });
          if (nomeDisegnato !== nome) return;
          cronologia.replaceChildren(box);
          cronologia.hidden = box.hidden; // nessuna skill la disegna: niente filetto vuoto
        }

        const elimina = h('button', 'bottone elimina-contatto', 'Elimina contatto');
        elimina.onclick = async () => {
          const si = await agenda.ui.conferma(
            `Si cancella la scheda di ${titolo()} con tutto quello che c'è scritto dentro, e non si può annullare. Le pagine dell'agenda che la nominano restano come sono.`,
            { titolo: 'Eliminare il contatto?', si: 'Elimina' },
          );
          if (!si) return;
          await agenda.dati.elimina(sid);
          contatti.delete(sid);
          agenda.aggiornaFasce();
          await elenco();
        };

        function cambiato() {
          ricorda(rec);
          if (testata) testata.textContent = titolo();
          azioni.forEach(f => f());
        }
        modulo.addEventListener('input', cambiato);
        // il nome cambiato si guarda quando si lascia il campo, non a ogni lettera
        modulo.addEventListener('change', e => {
          if (['nome', 'cognome'].includes(e.target.dataset?.campo)) disegnaCronologia();
        });

        corpo.append(indietro, modulo, cronologia, elimina);
        corpo.scrollTop = 0;
        await disegnaCronologia();
        if (mio !== giro) return;

        if (evidenziato) {
          const el = modulo.querySelector(`[data-campo="${CSS.escape(evidenziato)}"]`);
          if (el) {
            el.scrollIntoView({ block: 'center' });
            el.classList.add('trovato');
            setTimeout(() => el.classList.remove('trovato'), 2500);
          }
        }
        if (fuoco) modulo.querySelector(`[data-campo="${fuoco}"]`)?.focus();
      }

      if (id) await scheda(id, { campo });
      else await elenco();
      await finestra;
    }

    agenda.cercabile(PREFISSO, {
      apri: (id, campo) => apri({ id, campo }),
      titolo: rec => `Rubrica · ${inElenco(rec.campi || {})}`,
      persona: rec => completo(rec.campi || {}),
      etichetta: campo => (campo in ETICHETTE ? ETICHETTE[campo] : ''),
    });

    // ---------- compilata da fuori (il messaggio vocale) ----------

    /** «0000-05-03» (anno non detto) o «1980-05-03» → «05-03» o «1980-05-03»; null se non è una data vera. */
    function compleannoDa(v) {
      const x = /^(?:(\d{4})-)?(\d{2})-(\d{2})$/.exec(String(v ?? '').trim());
      if (!x) return null;
      const anno = x[1] && x[1] !== '0000' ? x[1] : '';
      const [m, g] = [Number(x[2]), Number(x[3])];
      const d = new Date(Number(anno || 2000), m - 1, g, 12); // il 2000 è bisestile: il 29 febbraio vale
      if (d.getMonth() !== m - 1 || d.getDate() !== g) return null;
      return `${anno ? `${anno}-` : ''}${due(m)}-${due(g)}`;
    }
    const CAMPI_SCHEDA = [
      { id: 'nome', etichetta: 'nome', spiega: 'nome di battesimo' },
      { id: 'cognome', etichetta: 'cognome', spiega: 'cognome' },
      { id: 'azienda', etichetta: 'azienda', spiega: 'azienda o ente per cui lavora' },
      { id: 'ruolo', etichetta: 'ruolo', spiega: 'ruolo o mestiere' },
      { id: 'telefono', etichetta: 'telefono', spiega: 'numero di telefono, a gruppi di cifre come è stato detto' },
      { id: 'email', etichetta: 'email', spiega: 'indirizzo email in minuscolo («chiocciola» è @, «punto» è .)' },
      { id: 'indirizzo', etichetta: 'indirizzo', spiega: 'indirizzo postale' },
      { id: 'compleanno', etichetta: 'compleanno', spiega: "data di nascita AAAA-MM-GG; se l'anno non è detto, 0000 (il 3 maggio è 0000-05-03)" },
      { id: 'note', etichetta: 'nota', spiega: 'una cosa da ricordare su questa persona: si aggiunge alle sue note' },
    ];
    const conNome = v => [...contatti].find(([, c]) => completo(v) && chiave(completo(c)) === chiave(completo(v)))?.[0];
    /** Quello che si scriverà davvero: la scheda giusta (anche ritrovata per nome) e solo i valori che cambiano. */
    function prepara({ rif, valori }) {
      const id = (rif && contatti.has(rif) && rif) || conNome(valori) || null;
      const c = (id && contatti.get(id)) || {};
      const pronti = {};
      for (const { id: k } of CAMPI_SCHEDA) {
        let v = t(valori, k);
        if (!v) continue;
        if (k === 'compleanno' && !(v = compleannoDa(v))) continue;
        if ((k === 'nome' || k === 'cognome') && t(c, k)) continue; // il nome di chi c'è già non cambia a voce
        if (k !== 'note' && t(c, k) === v) continue;
        pronti[k] = v;
      }
      return { rif: id, valori: pronti };
    }
    agenda.scheda({
      id: 'rubrica',
      etichetta: 'Rubrica',
      descrizione: 'una persona in rubrica: recapiti, compleanno, cose da ricordare su di lei. Solo dati sulla persona: un impegno con lei è una riga del giorno',
      ordine: 10,
      campi: CAMPI_SCHEDA,
      esistenti: () => [...contatti].map(([rif, c]) => ({ rif, titolo: inElenco(c), nota: t(c, 'azienda') })),
      titolo: v => completo(v) || t(v, 'azienda') || 'Nuovo contatto',
      prepara,
      async scrivi({ rif, valori }) {
        const p = prepara({ rif, valori });
        const id = p.rif || nuovoId();
        await agenda.dati.aggiorna(id, r => {
          const c = (r.campi ??= {});
          for (const [k, v] of Object.entries(p.valori)) c[k] = k === 'note' && t(c, 'note') ? `${t(c, 'note')}\n${v}` : v;
        });
        ricorda(await agenda.dati.leggi(id));
        agenda.aggiornaFasce();
        const c = contatti.get(id) || {};
        return { id, titolo: completo(c) || t(c, 'azienda') || 'Contatto', apri: () => apri({ id }) };
      },
    });

    agenda.strumento({ id: 'rubrica', titolo: 'Rubrica', icona: ICONA, tipo: 'azione', ordine: -8, azione: () => apri() });
    agenda.voceMenu({ id: 'rubrica', etichetta: 'Rubrica', ordine: 7, azione: () => apri() });
  },
};
