// Skill «Progetti»: una scheda per ogni #progetto, in una finestra (non sono pagine del libro).
// Si apre dall'icona in alto o dal menu; ogni progetto ha nome, obiettivo, scadenza, stato, persone coinvolte,
// cose da fare da spuntare e note, che si salvano mentre si scrive.
//
// Il progetto parla col resto dell'agenda attraverso il nome: la scheda «cucina» è #cucina scritto nelle pagine.
//  - nella scheda c'è il posto 'progetto', dove altre skill (Persone e progetti) mettono le pagine che lo nominano;
//  - in fondo all'elenco ci sono i #progetti nominati nell'agenda che non hanno ancora una scheda;
//  - le persone coinvolte contano come nomi anche senza @, e un tocco apre la loro scheda in rubrica, se c'è;
//  - la ricerca trova anche le schede (agenda.cercabile con apri()).
// La scadenza compare nella fascia di quel giorno e, finché il progetto non è chiuso, la pagina di oggi la ricorda
// in rosso quando è passata.
//
// I record sono `progetto:<chiave>`: la chiave nasce con la scheda e non cambia se cambia il nome.
// Le cose da fare sono i campi `fare-N` (testo) e `fatto-N` (spunta).

const PREFISSO = 'progetto:';
const STATI = [
  ['', 'In corso'],
  ['attesa', 'In attesa'],
  ['chiuso', 'Chiusi'],
];
const ETICHETTE = { nome: null, scadenza: null, stato: null, obiettivo: 'obiettivo', persone: 'persone coinvolte', note: 'note' };
const FORMA_DATA = /^\d{4}-\d{2}-\d{2}$/;
const PASSO = /^fare-(\d+)$/;
const SEGNO = '⚑';
const ICONA = '<svg viewBox="0 0 24 24"><path d="M3.5 7.5V18a1.5 1.5 0 0 0 1.5 1.5h14a1.5 1.5 0 0 0 1.5-1.5V9a1.5 1.5 0 0 0-1.5-1.5h-7l-2-2.5H5a1.5 1.5 0 0 0-1.5 1.5z"/><path d="M9.5 12h5M9.5 15.5h3"/></svg>';

const t = (c, k) => String(c?.[k] ?? '').trim();

/**
 * Il nome come lo legge l'agenda dopo #: le parole con l'iniziale maiuscola (fino a due dopo la prima) restano
 * separate da uno spazio, le altre si uniscono col trattino. «trasloco 2027» → «trasloco-2027», «Casa Nuova» resta.
 */
export function canonico(v) {
  const parole = String(v ?? '')
    .replace(/^#+/, '')
    .trim()
    .split(/\s+/)
    .map(p => p.replace(/[^\p{L}\p{N}'’_-]+/gu, '-').replace(/-{2,}/g, '-').replace(/^-+|-+$/g, ''))
    .filter(Boolean);
  if (!parole.length) return '';
  let nome = parole[0];
  let staccate = 0;
  for (const p of parole.slice(1)) {
    if (/^\p{Lu}/u.test(p) && staccate < 2) {
      nome += ` ${p}`;
      staccate++;
    } else nome += `-${p}`;
  }
  return nome;
}

/** Le cose da fare scritte: [{ n, testo, fatto }] in ordine. */
function passi(c) {
  return Object.keys(c || {})
    .map(k => PASSO.exec(k))
    .filter(Boolean)
    .map(m => ({ n: Number(m[1]), testo: t(c, m[0]), fatto: !!c[`fatto-${m[1]}`] }))
    .filter(p => p.testo)
    .sort((a, b) => a.n - b.n);
}

export default {
  id: 'progetti',
  nome: 'Progetti',
  descrizione: "Una scheda per ogni #progetto, in una finestra: obiettivo, scadenza (che torna nel suo giorno), stato, persone, cose da fare e le pagine dell'agenda che lo nominano.",
  versione: '1.1.0',

  installa(agenda) {
    const { cal, h } = agenda;
    const { chiave, nomi } = agenda.testi;
    const progetti = new Map(); // id -> campi della scheda (quello che serve a elenco e fascia)

    function ricorda(rec) {
      if (rec && Object.values(rec.campi || {}).some(v => v === true || String(v ?? '').trim())) progetti.set(rec.id, { ...rec.campi });
      else if (rec) progetti.delete(rec.id);
    }
    const nuovoId = () => `${PREFISSO}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const nomeDi = c => (t(c, 'nome') ? `#${t(c, 'nome')}` : 'Progetto senza nome');

    agenda.aggancia('avvio', async () => {
      for (const rec of await agenda.dati.elenca(PREFISSO)) ricorda(rec);
    });
    agenda.aggancia('pagina:eliminata', id => {
      if (progetti.delete(id)) agenda.aggiornaFasce();
    });
    // scritta su un altro dispositivo e arrivata con la sincronizzazione
    agenda.aggancia('pagina:arrivata', (id, rec) => {
      if (id.startsWith(PREFISSO)) ricorda(rec);
    });

    // ---------- date dette a parole ----------

    const breve = iso => {
      const d = cal.daISO(iso);
      const s = `${d.getDate()} ${cal.MESI[d.getMonth()].slice(0, 3)}`;
      return d.getFullYear() === cal.oggi().getFullYear() ? s : `${s} ${d.getFullYear()}`;
    };
    const giorniDa = iso => Math.round((cal.daISO(iso) - cal.daISO(cal.oggiISO())) / 864e5);
    /** «entro 31 gen (fra 50 giorni)», «scade oggi», «scaduto il 3 dic»; e se è in ritardo. */
    function scadenza(c) {
      const s = t(c, 'scadenza');
      if (!FORMA_DATA.test(s)) return null;
      const n = giorniDa(s);
      if (c.stato === 'chiuso') return { testo: `scadenza ${breve(s)}`, ritardo: false };
      if (n < 0) return { testo: `scaduto il ${breve(s)}`, ritardo: true };
      if (n === 0) return { testo: 'scade oggi', ritardo: false };
      return { testo: `entro ${breve(s)} (${n === 1 ? 'domani' : `fra ${n} giorni`})`, ritardo: false };
    }

    // ---------- la scadenza nella fascia del giorno ----------

    agenda.fascia({
      ordine: 25,
      voci(iso) {
        const oggi = cal.oggiISO();
        const voci = [];
        for (const [id, c] of progetti) {
          const s = t(c, 'scadenza');
          if (!FORMA_DATA.test(s)) continue;
          const chiuso = c.stato === 'chiuso';
          const ritardo = iso === oggi && s < oggi && !chiuso;
          if (s !== iso && !ritardo) continue;
          const resta = passi(c).filter(p => !p.fatto).length;
          voci.push({
            segno: SEGNO,
            testo: nomeDi(c),
            nota: ritardo ? `scadenza era il ${breve(s)}` : chiuso ? 'scadenza · chiuso' : resta ? `scadenza · ${resta} da fare` : 'scadenza',
            vai: () => apri({ id }),
            fatto: chiuso,
            avviso: ritardo,
            titolo: 'Apri il progetto',
          });
        }
        return voci;
      },
    });

    // per la revisione della settimana: i progetti non chiusi con la scadenza entro la domenica
    agenda.elenco('aperte', {
      ordine: 40,
      voci({ settimana }) {
        const domenica = settimana.iso[6];
        const oggi = cal.oggiISO();
        return [...progetti]
          .filter(([, c]) => FORMA_DATA.test(t(c, 'scadenza')) && t(c, 'scadenza') <= domenica && c.stato !== 'chiuso')
          .sort(([, a], [, b]) => t(a, 'scadenza').localeCompare(t(b, 'scadenza')))
          .map(([id, c]) => {
            const resta = passi(c).filter(p => !p.fatto).length;
            return {
              gruppo: 'Progetti',
              segno: SEGNO,
              testo: nomeDi(c),
              nota: [`scadenza ${breve(t(c, 'scadenza'))}`, c.stato === 'attesa' && 'in attesa', resta && `${resta} da fare`].filter(Boolean).join(' · '),
              avviso: t(c, 'scadenza') < oggi,
              vai: () => apri({ id }),
            };
          });
      },
    });

    // ---------- la finestra: elenco e schede ----------

    let filtro = '';

    async function apri({ id = null, campo = null } = {}) {
      if (document.querySelector('dialog[open]')) return;
      const corpo = h('div', 'rubrica progetti');
      const finestra = agenda.ui.finestra({ titolo: 'Progetti', corpo });
      const dialogo = corpo.closest('dialog');
      const testata = dialogo?.querySelector('header');
      let giro = 0; // un disegno più recente rende inutile quello in corso

      /** Chiude la finestra e poi fa `fn` (un'altra finestra non si apre sopra questa). */
      async function dopoAverChiuso(fn) {
        if (dialogo?.open) {
          const chiusa = new Promise(ok => dialogo.addEventListener('close', ok, { once: true }));
          dialogo.close();
          await chiusa;
        }
        await fn();
      }

      async function elenco() {
        const mio = ++giro;
        if (testata) testata.textContent = 'Progetti';
        corpo.replaceChildren(h('p', 'stato-rubrica', 'Apro i progetti…'));
        const voci = await agenda.testi.raccogli();
        if (mio !== giro) return;

        // i #progetti nominati nell'agenda che non hanno ancora una scheda, dal più recente
        const conScheda = new Set([...progetti.values()].map(c => chiave(t(c, 'nome'))).filter(Boolean));
        const nominati = new Map(); // chiave -> { forme, quante, ordine }
        for (const v of voci) {
          if (v.record.startsWith(PREFISSO)) continue;
          for (const n of nomi(v.testo, v.persone)) {
            const k = chiave(n.nome);
            if (n.tipo !== '#' || !k || conScheda.has(k)) continue;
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
        cerca.placeholder = 'Cerca un progetto';
        cerca.autocomplete = 'off';
        cerca.value = filtro;
        const nuovo = h('button', 'bottone primario nuovo-contatto', '+ Nuovo');
        nuovo.onclick = () => scheda(nuovoId(), { fuoco: 'nome' });
        fila.append(cerca, nuovo);
        const lista = h('div', 'lista-rubrica');
        corpo.append(fila, lista);

        const riempi = () => {
          filtro = cerca.value;
          const f = chiave(filtro.replace(/^#/, ''));
          lista.replaceChildren();
          const scelti = [...progetti]
            .map(([pid, c]) => ({ id: pid, c, k: chiave(t(c, 'nome')) }))
            .filter(x => !f || chiave([t(x.c, 'nome'), t(x.c, 'obiettivo'), t(x.c, 'persone'), t(x.c, 'note'), ...passi(x.c).map(p => p.testo)].join(' ')).includes(f));
          if (!progetti.size) {
            lista.append(h('p', 'stato-rubrica', "Nessun progetto ancora. Tocca «+ Nuovo», oppure aggiungi qui sotto un #progetto che hai già scritto nell'agenda."));
          } else if (!scelti.length) {
            lista.append(h('p', 'stato-rubrica', 'Nessun progetto così.'));
          }
          // per stato; dentro, dalla scadenza più vicina (senza scadenza in fondo), poi per nome
          for (const [stato, titolo] of STATI) {
            const questi = scelti
              .filter(x => (x.c.stato || '') === stato)
              .sort((a, b) => (t(a.c, 'scadenza') || '9999').localeCompare(t(b.c, 'scadenza') || '9999') || a.k.localeCompare(b.k, 'it'));
            if (!questi.length) continue;
            lista.append(h('div', 'lettera-rubrica', `${titolo} · ${questi.length}`));
            for (const x of questi) {
              const b = h('button', 'voce-rubrica');
              b.append(h('span', 'nome-rubrica', nomeDi(x.c)));
              const meta = h('span', 'meta-rubrica');
              const sc = scadenza(x.c);
              const parti = [];
              if (sc) parti.push(h('span', sc.ritardo ? 'in-ritardo-progetto' : '', sc.testo));
              const tutti = passi(x.c);
              if (tutti.length) {
                const resta = tutti.filter(p => !p.fatto).length;
                parti.push(h('span', '', resta ? `${resta} da fare su ${tutti.length}` : 'tutto fatto'));
              }
              if (t(x.c, 'obiettivo')) parti.push(h('span', '', t(x.c, 'obiettivo')));
              parti.forEach((p, i) => meta.append(...(i ? [' · ', p] : [p])));
              if (parti.length) b.append(meta);
              b.onclick = () => scheda(x.id);
              lista.append(b);
            }
          }

          const daAggiungere = [...nominati]
            .map(([k, x]) => ({ k, nome: [...x.forme].sort((a, b) => b[1] - a[1])[0][0], quante: x.quante, ordine: x.ordine }))
            .filter(x => !f || x.k.includes(f))
            .sort((a, b) => a.ordine - b.ordine)
            .slice(0, 30);
          if (daAggiungere.length) {
            lista.append(h('h4', 'testa-nominati', "Nominati nell'agenda, senza scheda"));
            for (const x of daAggiungere) {
              const r = h('div', 'nominato-rubrica');
              const chi = h('span', 'chi-nominato');
              chi.append(h('span', 'nome-nominato', `#${x.nome}`), h('span', 'meta-rubrica', x.quante === 1 ? '1 volta' : `${x.quante} volte`));
              const b = h('button', 'aggiungi-rubrica', '+ aggiungi');
              b.onclick = async () => {
                const nid = nuovoId();
                await agenda.dati.aggiorna(nid, rec => {
                  rec.campi = { nome: x.nome };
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
        const titolo = () => (t(rec.campi, 'nome') ? `#${t(rec.campi, 'nome')}` : 'Nuovo progetto');
        if (testata) testata.textContent = titolo();
        corpo.replaceChildren();

        const indietro = h('button', 'indietro-collegamenti', '‹ Progetti');
        indietro.onclick = () => elenco();
        const modulo = h('div', 'scheda-rubrica scheda-progetto');

        function etichettato(testo, figli, largo = false) {
          const box = h(figli.length === 1 ? 'label' : 'div', largo ? 'campo-rubrica largo' : 'campo-rubrica');
          box.append(h('span', 'etichetta-rubrica', testo), ...figli);
          return box;
        }
        const testo = (nome, { maiuscole = 'sentences', segnaposto = '' } = {}) => {
          const el = agenda.testo({ id: sid }, rec, nome, { classe: 'testo-rubrica', segnaposto });
          el.setAttribute('autocapitalize', maiuscole);
          return el;
        };

        // nome: si scrive senza #, e quando si lascia il campo si mette nella forma che l'agenda riconosce
        const nome = testo('nome', { maiuscole: 'none', segnaposto: 'cucina, trasloco-2027, Casa Nuova' });
        const conCancelletto = h('div', 'nome-progetto');
        conCancelletto.append(h('span', 'cancelletto', '#'), nome);
        const avvisoNome = h('p', 'avviso-progetto');
        const controllaNome = () => {
          const v = nome.value.trim();
          avvisoNome.textContent = v && !/^\p{L}/u.test(v) ? "Il nome deve cominciare con una lettera, se no #… nelle pagine non lo si riconosce." : '';
          avvisoNome.hidden = !avvisoNome.textContent;
        };
        controllaNome();
        nome.addEventListener('change', () => {
          const c = canonico(nome.value);
          if (c !== nome.value) {
            nome.value = c;
            nome.dispatchEvent(new Event('input', { bubbles: true }));
          }
          controllaNome();
          disegnaCronologia();
        });
        const boxNome = etichettato('Nome', [conCancelletto], true);
        boxNome.append(avvisoNome);

        const obiettivo = etichettato('Obiettivo', [testo('obiettivo', { segnaposto: 'A cosa serve, quando è finito' })], true);

        const data = testo('scadenza', { maiuscole: 'off' });
        data.type = 'date';
        data.addEventListener('change', () => agenda.aggiornaFasce());
        const stato = h('select', 'testo-rubrica');
        stato.dataset.campo = 'stato';
        for (const [v, etichetta] of STATI) stato.append(new Option(etichetta.replace(/^Chiusi$/, 'Chiuso'), v));
        stato.value = rec.campi?.stato || '';
        stato.addEventListener('change', () => {
          agenda.dati.modifica(sid, r => {
            r.campi ??= {};
            if (stato.value) r.campi.stato = stato.value;
            else delete r.campi.stato;
          });
          cambiato();
          agenda.aggiornaFasce();
        });

        // persone coinvolte: nomi separati da virgole (anche senza @); un tocco apre la loro scheda in rubrica
        const persone = testo('persone', { maiuscole: 'words', segnaposto: 'Laura Neri, Mario Bianchi' });
        const chi = h('div', 'persone-progetto');
        const disegnaPersone = () => {
          chi.replaceChildren();
          const visti = new Set();
          for (const n of nomi(persone.value, true)) {
            const k = chiave(n.nome);
            if (n.tipo !== '@' || visti.has(k)) continue;
            visti.add(k);
            const b = h('button', 'persona-progetto', `@${n.nome}`);
            b.title = 'Apri la scheda in rubrica';
            b.onclick = async () => {
              const voci = await agenda.testi.raccogli();
              const v = voci.find(x => x.apri && x.campo === '' && x.persone && chiave(x.testo) === k);
              if (!v) {
                agenda.ui.avviso(`${n.nome} non ha ancora una scheda in rubrica.`);
                return;
              }
              await dopoAverChiuso(() => agenda.testi.mostra(v));
            };
            chi.append(b);
          }
          chi.hidden = !chi.childElementCount;
        };
        disegnaPersone();
        persone.addEventListener('input', disegnaPersone);
        const boxPersone = etichettato('Persone coinvolte', [persone], true);
        boxPersone.append(chi);

        // le cose da fare: quelle scritte e sempre una riga libera in fondo
        const titoloPassi = h('span', 'etichetta-rubrica');
        const lista = h('div', 'passi-progetto');
        const contaPassi = () => {
          const tutti = passi(rec.campi);
          const resta = tutti.filter(p => !p.fatto).length;
          titoloPassi.textContent = tutti.length ? `Da fare · ${resta} su ${tutti.length}` : 'Da fare';
        };
        let prossimo = 1;
        function riga(n) {
          prossimo = Math.max(prossimo, n + 1);
          const r = h('div', 'passo-progetto');
          const spunta = agenda.spunta({ id: sid }, rec, `fatto-${n}`, { classe: 'spunta-progetto' });
          spunta.setAttribute('aria-label', 'Fatto');
          const scritto = testo(`fare-${n}`, { segnaposto: 'Una cosa da fare' });
          scritto.classList.add('testo-passo');
          scritto.addEventListener('input', () => {
            // svuotata: non resta spuntata; l'ultima riga riempita ne apre una nuova sotto
            if (!scritto.value.trim() && spunta.checked) {
              spunta.checked = false;
              spunta.dispatchEvent(new Event('change', { bubbles: true }));
            }
            if (scritto.value.trim() && r === lista.lastElementChild) lista.append(riga(prossimo));
          });
          scritto.addEventListener('keydown', e => {
            if (e.key !== 'Enter' || e.isComposing) return;
            r.nextElementSibling?.querySelector('.testo-passo')?.focus();
          });
          spunta.addEventListener('change', () => setTimeout(contaPassi));
          r.append(spunta, scritto);
          return r;
        }
        for (const p of passi(rec.campi)) lista.append(riga(p.n));
        lista.append(riga(prossimo));
        const boxPassi = h('div', 'campo-rubrica largo');
        boxPassi.append(titoloPassi, lista);

        const note = etichettato('Note', [agenda.testo({ id: sid }, rec, 'note', { multiriga: true, classe: 'note-rubrica' })], true);

        modulo.append(boxNome, obiettivo, etichettato('Scadenza', [data]), etichettato('Stato', [stato]), boxPersone, boxPassi, note);

        // Invio nelle righe singole porta al campo successivo (le cose da fare vanno di riga in riga da sole)
        const ordine = [nome, modulo.querySelector('[data-campo="obiettivo"]'), persone];
        ordine.forEach((el, i) =>
          el.addEventListener('keydown', e => {
            if (e.key !== 'Enter' || e.isComposing) return;
            (ordine[i + 1] || lista.querySelector('.testo-passo'))?.focus();
          }),
        );

        // le pagine dell'agenda che lo nominano: le disegna chi sa leggerle (posto 'progetto')
        const cronologia = h('div', 'cronologia-rubrica');
        let nomeDisegnato = null;
        async function disegnaCronologia() {
          const n = t(rec.campi, 'nome');
          if (n === nomeDisegnato) return;
          nomeDisegnato = n;
          cronologia.replaceChildren();
          cronologia.hidden = true;
          if (!n) return;
          const box = await agenda.disegnaRiquadri('progetto', { nome: n, record: sid });
          if (nomeDisegnato !== n) return;
          cronologia.replaceChildren(box);
          cronologia.hidden = box.hidden; // nessuna skill la disegna: niente filetto vuoto
        }

        const elimina = h('button', 'bottone elimina-contatto', 'Elimina progetto');
        elimina.onclick = async () => {
          const si = await agenda.ui.conferma(
            `Si cancella la scheda di ${titolo()} con tutto quello che c'è scritto dentro, e non si può annullare. Le pagine dell'agenda che lo nominano restano come sono.`,
            { titolo: 'Eliminare il progetto?', si: 'Elimina' },
          );
          if (!si) return;
          await agenda.dati.elimina(sid);
          progetti.delete(sid);
          agenda.aggiornaFasce();
          await elenco();
        };

        function cambiato() {
          ricorda(rec);
          if (testata) testata.textContent = titolo();
          contaPassi();
        }
        modulo.addEventListener('input', cambiato);
        modulo.addEventListener('change', cambiato);

        contaPassi();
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
      titolo: rec => `Progetti · ${nomeDi(rec.campi || {})}`,
      nome: rec => (t(rec.campi, 'nome') ? `#${t(rec.campi, 'nome')}` : ''),
      persone: campo => campo === 'persone',
      etichetta: campo => (campo in ETICHETTE ? ETICHETTE[campo] : PASSO.test(campo) ? 'da fare' : ''),
    });

    // ---------- compilata da fuori (il messaggio vocale) ----------

    const dataVera = s => FORMA_DATA.test(s) && cal.dataISO(cal.daISO(s)) === s;
    // lo stato detto a parole → come si salva ('' = in corso) → come si legge
    const STATO_DETTO = { 'in corso': '', aperto: '', 'in attesa': 'attesa', attesa: 'attesa', sospeso: 'attesa', chiuso: 'chiuso', finito: 'chiuso' };
    const STATO_LETTO = { '': 'in corso', attesa: 'in attesa', chiuso: 'chiuso' };
    const CAMPI_SCHEDA = [
      { id: 'nome', etichetta: 'nome', spiega: 'nome breve del progetto, senza #' },
      { id: 'obiettivo', etichetta: 'obiettivo', spiega: 'a cosa serve, cosa deve ottenere' },
      { id: 'scadenza', etichetta: 'scadenza', spiega: 'data entro cui va finito, AAAA-MM-GG' },
      { id: 'stato', etichetta: 'stato', spiega: '«in corso», «in attesa» o «chiuso», solo se il messaggio cambia lo stato' },
      { id: 'persone', etichetta: 'persone', spiega: 'persone coinvolte, nome e cognome separati da virgole: si aggiungono a quelle che ci sono' },
      { id: 'note', etichetta: 'nota', spiega: 'altro da ricordare sul progetto: si aggiunge alle sue note' },
      { id: 'fare', etichetta: 'da fare', spiega: 'cose da fare per il progetto senza un giorno preciso, una per voce', elenco: true },
    ];
    const conNome = v => [...progetti].find(([, c]) => t(v, 'nome') && chiave(t(c, 'nome')) === chiave(canonico(v.nome)))?.[0];
    const elencoPersone = s => String(s ?? '').split(',').map(x => x.trim()).filter(Boolean);
    /** Quello che si scriverà davvero: il progetto giusto (anche ritrovato per nome) e solo i valori che cambiano. */
    function prepara({ rif, valori }) {
      const id = (rif && progetti.has(rif) && rif) || conNome(valori) || null;
      const c = (id && progetti.get(id)) || {};
      const v = k => t(valori, k);
      const pronti = {};
      if (canonico(v('nome')) && !t(c, 'nome')) pronti.nome = canonico(v('nome'));
      if (v('obiettivo') && v('obiettivo') !== t(c, 'obiettivo')) pronti.obiettivo = v('obiettivo');
      if (dataVera(v('scadenza')) && v('scadenza') !== t(c, 'scadenza')) pronti.scadenza = v('scadenza');
      const stato = STATO_DETTO[v('stato').toLowerCase()];
      if (stato !== undefined && stato !== (c.stato || '')) pronti.stato = STATO_LETTO[stato];
      const gia = elencoPersone(c.persone);
      const nuove = elencoPersone(v('persone')).filter(p => !gia.some(g => chiave(g) === chiave(p)));
      if (nuove.length) pronti.persone = nuove.join(', ');
      if (v('note')) pronti.note = v('note');
      const fare = (Array.isArray(valori?.fare) ? valori.fare : []).map(f => String(f ?? '').trim()).filter(Boolean);
      if (fare.length) pronti.fare = fare;
      return { rif: id, valori: pronti };
    }
    agenda.scheda({
      id: 'progetti',
      etichetta: 'Progetti',
      descrizione: 'un #progetto: obiettivo, scadenza, stato, persone coinvolte e cose da fare senza un giorno preciso',
      ordine: 20,
      campi: CAMPI_SCHEDA,
      esistenti: () => [...progetti].map(([rif, c]) => ({ rif, titolo: nomeDi(c), nota: c.stato ? STATO_LETTO[c.stato] : '' })),
      titolo: v => (canonico(v?.nome) ? `#${canonico(v.nome)}` : 'Nuovo progetto'),
      prepara,
      async scrivi({ rif, valori }) {
        const p = prepara({ rif, valori });
        const id = p.rif || nuovoId();
        const v = p.valori;
        await agenda.dati.aggiorna(id, r => {
          const c = (r.campi ??= {});
          for (const k of ['nome', 'obiettivo', 'scadenza']) if (v[k]) c[k] = v[k];
          if (v.stato) {
            const s = STATO_DETTO[v.stato];
            if (s) c.stato = s;
            else delete c.stato;
          }
          if (v.persone) c.persone = [...elencoPersone(c.persone), ...elencoPersone(v.persone)].join(', ');
          if (v.note) c.note = t(c, 'note') ? `${t(c, 'note')}\n${v.note}` : v.note;
          const usati = Object.keys(c).map(k => /^(?:fare|fatto)-(\d+)$/.exec(k)?.[1]).filter(Boolean).map(Number);
          let n = Math.max(0, ...usati) + 1;
          for (const f of v.fare || []) c[`fare-${n++}`] = f;
        });
        ricorda(await agenda.dati.leggi(id));
        agenda.aggiornaFasce();
        return { id, titolo: nomeDi(progetti.get(id) || {}), apri: () => apri({ id }) };
      },
    });

    agenda.strumento({ id: 'progetti', titolo: 'Progetti', icona: ICONA, tipo: 'azione', ordine: -7, azione: () => apri() });
    agenda.voceMenu({ id: 'progetti', etichetta: 'Progetti', ordine: 8, azione: () => apri() });
  },
};
