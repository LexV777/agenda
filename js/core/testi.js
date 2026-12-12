// I testi dell'agenda: tutto quello che è scritto a tastiera, campo per campo, con la pagina dove si trova.
// Lo usano la ricerca e i collegamenti (@persone, #progetti); le skill lo raggiungono da agenda.testi.
//
// Su quale pagina sta un campo e come si chiama lo dicono le skill che lo salvano, con agenda.cercabile():
// qui non si conoscono i loro dati, si chiede ad agenda.descriviCampo(). Un record la cui pagina non è nel
// libro della sua annata (per esempio perché la sua skill è spenta) non compare.

const LAMPEGGIO = 2500;

// I nomi nei testi: «@Laura Neri» per le persone, «#cucina» per i progetti. Le parole che seguono con l'iniziale
// maiuscola fanno parte del nome, fino a tre in tutto; per il resto si usa il trattino (#trasloco-2027).
const PAROLA = String.raw`\p{L}[\p{L}\p{N}]*(?:['’_\-][\p{L}\p{N}]+)*`;
const SEGUITO = String.raw`\p{Lu}[\p{L}\p{N}]*(?:['’_\-][\p{L}\p{N}]+)*`;
const MENZIONE = new RegExp(String.raw`(^|[^\p{L}\p{N}_@#])([@#])(${PAROLA}(?: ${SEGUITO}){0,2})`, 'gu');
/** Nei campi «di persone» (il «con chi» di un incontro) i nomi si separano con virgole, punti e virgola o «e». */
export const separaPersone = /\s*(?:[,;/+&\n]|\s(?:e|ed)\s)\s*/;

/** Testo in minuscolo e senza accenti, con la posizione nel testo originale di ogni carattere. */
export function piega(testo) {
  let piegato = '';
  const da = [];
  for (let i = 0; i < testo.length; i++) {
    const p = testo[i].normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    piegato += p;
    for (let k = 0; k < p.length; k++) da.push(i);
  }
  da.push(testo.length);
  return { piegato, da };
}

/** La chiave di un nome: senza accenti e maiuscole, con gli spazi in ordine («Laura  Neri» = «laura neri»). */
export const chiave = nome => piega(String(nome ?? '')).piegato.replace(/\s+/g, ' ').trim();

/**
 * I nomi in un testo: [{ tipo: '@' | '#', nome, inizio }], `inizio` è dove sta la @ o la # (o il nome, se non c'è).
 * Con `persone` vero (campo di persone) contano anche i nomi senza @, separati da virgole o «e».
 */
export function nomi(testo, persone = false) {
  const trovati = [];
  const visti = new Set();
  for (const m of testo.matchAll(MENZIONE)) {
    trovati.push({ tipo: m[2], nome: m[3], inizio: m.index + m[1].length });
    visti.add(m.index + m[1].length + 1); // dove comincia il nome, dopo la @
  }
  if (persone) {
    let pos = 0;
    for (const pezzo of testo.split(separaPersone)) {
      const inizio = testo.indexOf(pezzo, pos);
      pos = inizio + pezzo.length;
      const nome = pezzo.replace(/\s*\(.*?\)\s*/g, ' ').replace(/^@/, '').replace(/[.:!?]+$/, '').replace(/\s+/g, ' ').trim();
      const da = inizio + Math.max(0, pezzo.search(/[^\s@]/));
      if (!nome || nome.length > 40 || !/\p{L}/u.test(nome) || /[@#]/.test(nome) || visti.has(da)) continue;
      trovati.push({ tipo: '@', nome, inizio: da });
    }
  }
  return trovati;
}

/** Nodi di testo con le parole (già piegate) dentro <mark>. Niente innerHTML: il testo è di chi scrive. */
export function evidenzia(testo, parole) {
  const { piegato, da } = piega(testo);
  const tratti = [];
  for (const p of parole) {
    if (!p) continue;
    for (let i = piegato.indexOf(p); i !== -1; i = piegato.indexOf(p, i + 1)) tratti.push([da[i], da[i + p.length - 1] + 1]);
  }
  tratti.sort((a, b) => a[0] - b[0]);
  const nodi = [];
  let pos = 0;
  for (const [inizio, fine] of tratti) {
    if (fine <= pos) continue;
    const s = Math.max(inizio, pos);
    if (s > pos) nodi.push(document.createTextNode(testo.slice(pos, s)));
    const m = document.createElement('mark');
    m.textContent = testo.slice(s, fine);
    nodi.push(m);
    pos = fine;
  }
  if (pos < testo.length) nodi.push(document.createTextNode(testo.slice(pos)));
  return nodi;
}

/** Un pezzo di testo attorno a `posizione` (nel testo originale), su una riga sola. */
export function estratto(testo, posizione) {
  let a = Math.max(0, posizione - 40);
  if (a > 0) {
    const spazio = testo.indexOf(' ', a);
    if (spazio !== -1 && spazio < posizione) a = spazio + 1;
  }
  let b = Math.min(testo.length, a + 160);
  if (b < testo.length) {
    const spazio = testo.lastIndexOf(' ', b);
    if (spazio > posizione) b = spazio;
  }
  const pezzo = testo.slice(a, b).replace(/\s*\n\s*/g, ' · ').trim();
  return `${a > 0 ? '…' : ''}${pezzo}${b < testo.length ? '…' : ''}`;
}

/** Porta una textarea a mostrare il punto `posizione`, senza darle il focus (sul tablet aprirebbe la tastiera). */
function scorriA(area, posizione) {
  if (area.scrollHeight <= area.clientHeight) return;
  const st = getComputedStyle(area);
  const specchio = document.createElement('div');
  for (const k of ['boxSizing', 'width', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'wordSpacing', 'lineHeight', 'textTransform', 'tabSize']) {
    specchio.style[k] = st[k];
  }
  Object.assign(specchio.style, { position: 'absolute', top: '0', left: '-9999px', visibility: 'hidden', whiteSpace: 'pre-wrap', overflowWrap: 'break-word' });
  specchio.textContent = area.value.slice(0, posizione);
  const segno = document.createElement('span');
  segno.textContent = '|';
  specchio.append(segno);
  document.body.append(specchio);
  const y = segno.offsetTop;
  specchio.remove();
  area.scrollTop = Math.max(0, y - area.clientHeight / 3);
}

/**
 * Tutti i campi di testo scritti, i più recenti per primi:
 * { record, campo, testo, piegato, da, pagina, etichetta, persone, anno, indice, titolo, data, apri }.
 * `data` è il giorno della pagina (ISO), o null per le pagine che non ne hanno uno (note dell'anno).
 * `persone` è vero se la skill dice che il campo contiene nomi di persone (es. «con chi» di un incontro).
 * I record che non stanno su una pagina ma si aprono in una scheda (es. la rubrica) hanno `pagina` null,
 * `indice` -1 e `apri(campo)`; se la skill dice di che persona parla il record (`persona`), o di che cosa
 * con @ o # (`nome`, es. «#cucina»), c'è in più una voce con `campo` '' ed etichetta «nome» che lo porta.
 */
export async function raccogli(agenda) {
  const { cal } = agenda;
  const piani = new Map();
  const pianoDi = anno => {
    if (!piani.has(anno)) piani.set(anno, agenda.libro.pianoDi(anno));
    return piani.get(anno);
  };
  /** Dove sta un record: la sua pagina nel libro della sua annata, o la scheda che lo apre; null se non c'è. */
  function dove(rec) {
    const d = agenda.descriviCampo(rec.id, '', rec);
    if (d.apri) return { pagina: null, anno: agenda.libro.anno, indice: -1, titolo: d.titolo || '', data: null, apri: d.apri, persona: d.persona, nome: d.nome };
    const anno = Number(/(\d{4})/.exec(d.pagina)?.[1]) || agenda.libro.anno;
    const piano = pianoDi(anno);
    const indice = piano.perId.get(d.pagina);
    if (indice === undefined) return null;
    const p = piano.pagine[indice];
    let titolo = cal.maiuscola(p.titolo || '');
    if (p.sottotitolo) titolo += ` · ${p.sottotitolo}`;
    if (anno !== agenda.libro.anno && !/\d{4}/.test(titolo)) titolo += ` · ${anno}`;
    const data = p.data || p.giorno || p.date?.[0] || null;
    return { pagina: d.pagina, anno, indice, titolo, data, apri: null, persona: d.persona, nome: d.nome };
  }

  const voci = [];
  for (const rec of await agenda.dati.elenca('')) {
    const qui = dove(rec);
    if (!qui) continue;
    const { persona, nome, ...posto } = qui;
    if (persona || nome) {
      const testo = persona || nome;
      const { piegato, da } = piega(testo);
      voci.push({ record: rec.id, campo: '', testo, piegato, da, etichetta: 'nome', persone: !!persona, ...posto });
    }
    for (const [campo, valore] of Object.entries(rec.campi || {})) {
      if (typeof valore !== 'string' || !valore.trim()) continue;
      const { etichetta, persone } = agenda.descriviCampo(rec.id, campo, rec);
      if (etichetta === null) continue;
      const { piegato, da } = piega(valore);
      voci.push({ record: rec.id, campo, testo: valore, piegato, da, etichetta, persone: !!persone, ...posto });
    }
  }
  return voci.sort((a, b) => b.anno - a.anno || b.indice - a.indice);
}

/**
 * Va alla pagina di una voce di raccogli() e fa lampeggiare il campo; una textarea scorre fino a `posizione`.
 * Una voce senza pagina apre la sua scheda (chi l'ha descritta con apri() decide come).
 */
export async function mostra(agenda, voce, posizione = 0) {
  if (voce.apri) {
    await voce.apri(voce.campo, posizione);
    return;
  }
  const libro = agenda.libro;
  if (libro.anno === voce.anno) await libro.vaiAId(voce.pagina);
  else await libro.apriAnno(voce.anno, { id: voce.pagina });
  // la pagina si disegna in un attimo: si aspetta che il campo ci sia, poi lo si fa vedere
  const selettore = `.pagina[data-id="${CSS.escape(voce.pagina)}"] [data-record="${CSS.escape(voce.record)}"][data-campo="${CSS.escape(voce.campo)}"]`;
  for (let i = 0; i < 20; i++) {
    const el = document.querySelector(selettore);
    if (el) {
      if (el.tagName === 'TEXTAREA') scorriA(el, posizione);
      el.classList.remove('trovato');
      void el.offsetWidth; // fa ripartire il lampeggio se c'era già
      el.classList.add('trovato');
      setTimeout(() => el.classList.remove('trovato'), LAMPEGGIO);
      return;
    }
    await new Promise(ok => setTimeout(ok, 100));
  }
}
