// Il libro: impagina, sfoglia e anima le pagine.
//
// In orizzontale si vede la doppia pagina (come un libro aperto): la copertina sta da sola a destra,
// poi le aperture sono (1|2), (3|4), … In verticale si vede una pagina sola.
// Si sfoglia trascinando col dito (o col mouse), toccando gli angoli in basso o con le frecce della tastiera.
// Le pagine si costruiscono solo quando servono e le ultime usate restano pronte.

import { registro, emetti, emettiAsync, segnalaErrore } from './registro.js';
import { costruisciPiano, annataPer, inizioAgenda, primoAnno } from './piano.js';
import * as store from './store.js';
import * as cal from './calendario.js';

const RAPPORTO = 1.414; // altezza / larghezza della pagina (come un A5)
// Sul telefono in verticale la pagina, larga quanto lo schermo, può allungarsi fino a questo rapporto: le misure
// dentro la pagina sono in cqh, quindi righe e caratteri crescono e si leggono. Il tablet resta un A5.
const RAPPORTO_TELEFONO = 1.85;
const LARGHEZZA_TELEFONO = 600;
const MAX_ELEMENTI = 18;
const DURATA_GIRO = 560;

function div(classe) {
  const d = document.createElement('div');
  if (classe) d.className = classe;
  return d;
}

export function creaLibro(agenda, tavolo) {
  const radice = div('');
  radice.id = 'libro';
  const slotSx = div('slot slot-sx');
  const slotDx = div('slot slot-dx');
  const angoloIndietro = div('angolo angolo-indietro');
  const angoloAvanti = div('angolo angolo-avanti');
  angoloIndietro.setAttribute('role', 'button');
  angoloIndietro.setAttribute('aria-label', 'Pagina precedente');
  angoloAvanti.setAttribute('role', 'button');
  angoloAvanti.setAttribute('aria-label', 'Pagina successiva');
  radice.append(slotSx, slotDx, angoloIndietro, angoloAvanti);
  tavolo.append(radice);

  let piano = null;
  let corrente = 0;
  let modo = null;
  let pw = 0;
  let animando = false;
  let foglioAttivo = null;
  let gettone = 0;
  const elementi = new Map(); // indice -> { pagina, promessa }

  // ---------- misure e aperture ----------

  function misura() {
    const W = tavolo.clientWidth || innerWidth;
    const H = tavolo.clientHeight || innerHeight;
    const margine = Math.max(10, Math.min(W, H) * 0.025);
    const doppia = W > H * 1.05;
    let w = (W - 2 * margine) / (doppia ? 2 : 1);
    const alta = H - 2 * margine;
    let h;
    if (w * RAPPORTO > alta) {
      h = alta;
      w = h / RAPPORTO;
    } else {
      const massimo = !doppia && W < LARGHEZZA_TELEFONO ? RAPPORTO_TELEFONO : RAPPORTO;
      h = Math.min(w * massimo, alta);
    }
    pw = Math.floor(w);
    radice.style.setProperty('--pw', `${pw}px`);
    radice.style.setProperty('--ph', `${Math.floor(h)}px`);
    modo = doppia ? 'doppia' : 'singola';
    radice.className = modo;
  }

  const aperturaDi = i => (modo === 'doppia' ? Math.ceil(i / 2) : i);
  const pagineApertura = s => (modo === 'doppia' ? [2 * s - 1, 2 * s] : [null, s]);
  const primaDiApertura = s => (modo === 'doppia' ? Math.max(0, 2 * s - 1) : s);
  const ultimaApertura = () => aperturaDi(piano.pagine.length - 1);
  const esiste = i => i != null && i >= 0 && i < piano.pagine.length;
  const indiciVisibili = () => pagineApertura(aperturaDi(corrente)).filter(esiste);

  function indiciVicini() {
    const s = aperturaDi(corrente);
    return [s - 1, s, s + 1].flatMap(pagineApertura).filter(i => i != null);
  }

  function lato(i) {
    if (modo !== 'doppia') return 'unica';
    return i % 2 === 1 ? 'sx' : 'dx';
  }

  function applicaLato(el, i) {
    el.classList.remove('lato-sx', 'lato-dx', 'lato-unica');
    el.classList.add(`lato-${lato(i)}`);
  }

  // ---------- costruzione delle pagine ----------

  async function crea(i, pagina) {
    const el = div('pagina');
    el.dataset.tipo = pagina.tipo;
    el.dataset.id = pagina.id;
    el.classList.add(`tipo-${pagina.tipo}`);
    applicaLato(el, i);
    const contenuto = div('contenuto');
    el.append(contenuto);
    const tipo = registro.tipi.get(pagina.tipo);
    try {
      const rec = await store.leggiPagina(pagina.id);
      if (!tipo) throw new Error(`nessuna skill disegna le pagine di tipo «${pagina.tipo}»`);
      await tipo.disegna(contenuto, pagina, rec, agenda);
      await emettiAsync('pagina:montata', el, pagina, rec);
    } catch (e) {
      segnalaErrore(tipo?.skill, `pagina ${pagina.id}`, e);
      contenuto.replaceChildren(div('pagina-guasta'));
      contenuto.firstChild.textContent = `Questa pagina non si è potuta disegnare: ${e.message}`;
    }
    return el;
  }

  function prendi(i) {
    if (!piano || !esiste(i)) return Promise.resolve(null);
    let v = elementi.get(i);
    if (v) {
      elementi.delete(i); // in fondo alla coda: è la più recente
      elementi.set(i, v);
      return v.promessa;
    }
    const pagina = piano.pagine[i];
    v = { pagina, promessa: crea(i, pagina) };
    elementi.set(i, v);
    pota();
    return v.promessa;
  }

  function scarta(v) {
    v.promessa.then(el => {
      if (!el) return;
      el.remove();
      emetti('pagina:smontata', el, v.pagina);
    });
  }

  function pota() {
    if (elementi.size <= MAX_ELEMENTI) return;
    const vicini = new Set(indiciVicini());
    for (const [i, v] of elementi) {
      if (elementi.size <= MAX_ELEMENTI) break;
      if (vicini.has(i)) continue;
      elementi.delete(i);
      scarta(v);
    }
  }

  function svuota() {
    for (const v of elementi.values()) scarta(v);
    elementi.clear();
    togliFoglio();
    slotSx.replaceChildren();
    slotDx.replaceChildren();
  }

  // ---------- mostrare l'apertura corrente ----------

  function stato() {
    return {
      anno: piano.anno,
      indice: corrente,
      modo,
      pagine: indiciVisibili().map(i => piano.pagine[i]),
    };
  }

  async function mostra() {
    const mio = ++gettone;
    const s = aperturaDi(corrente);
    const [a, b] = pagineApertura(s);
    const [ea, eb] = await Promise.all([prendi(a), prendi(b)]);
    if (mio !== gettone) return;
    slotSx.replaceChildren(...(ea ? [ea] : []));
    slotDx.replaceChildren(...(eb ? [eb] : []));
    togliFoglio();
    aggiornaAngoli();
    emetti('libro:girato', stato());
    for (const t of [s + 1, s - 1]) for (const i of pagineApertura(t)) prendi(i);
  }

  function aggiornaAngoli() {
    const s = aperturaDi(corrente);
    angoloIndietro.hidden = s <= 0;
    angoloAvanti.hidden = s >= ultimaApertura();
    const [a, b] = pagineApertura(s).map(i => (esiste(i) ? piano.pagine[i].tipo : ''));
    radice.dataset.sinistra = a;
    radice.dataset.destra = b;
  }

  function sfoca() {
    const a = document.activeElement;
    if (a && radice.contains(a)) a.blur();
  }

  function rimbalzo(dir) {
    radice.animate(
      [{ transform: 'translateX(0)' }, { transform: `translateX(${-dir * 12}px)` }, { transform: 'translateX(0)' }],
      { duration: 260, easing: 'ease-out' },
    );
  }

  // ---------- il foglio che gira ----------
  //
  // Doppia, avanti:   il foglio destro ruota sul dorso verso sinistra. Fronte = pagina destra attuale,
  //                   retro = pagina sinistra successiva; sotto compare la pagina destra successiva.
  // Doppia, indietro: il foglio sinistro ruota verso destra. Fronte = sinistra attuale, retro = destra precedente.
  // Singola:          la pagina ruota sul bordo sinistro e scopre quella sotto (indietro: il contrario).

  async function preparaFoglio(dir) {
    animando = true;
    sfoca();
    radice.classList.add('in-movimento');
    const s = aperturaDi(corrente);
    const t = s + dir;
    let fronte;
    let retro = null;
    let sotto;
    let slotSotto = slotDx;
    let posizione;
    let da;
    let a;
    if (modo === 'doppia') {
      const [cs, cd] = pagineApertura(s);
      const [ns, nd] = pagineApertura(t);
      if (dir > 0) {
        [fronte, retro, sotto] = await Promise.all([prendi(cd), prendi(ns), prendi(nd)]);
        posizione = 'dx';
        da = 0;
        a = -180;
      } else {
        [fronte, retro, sotto] = await Promise.all([prendi(cs), prendi(nd), prendi(ns)]);
        posizione = 'sx';
        slotSotto = slotSx;
        da = 0;
        a = 180;
      }
    } else {
      posizione = 'unica';
      if (dir > 0) {
        [fronte, sotto] = await Promise.all([prendi(s), prendi(t)]);
        da = 0;
        a = -180;
      } else {
        [fronte, sotto] = await Promise.all([prendi(t), prendi(s)]);
        da = -180;
        a = 0;
      }
    }
    const foglio = div(`foglio foglio-${posizione}`);
    const f1 = div('faccia faccia-fronte');
    const f2 = div('faccia faccia-retro');
    const o1 = div('ombra');
    const o2 = div('ombra');
    if (fronte) f1.append(fronte);
    if (retro) f2.append(retro);
    f1.append(o1);
    f2.append(o2);
    foglio.append(f1, f2);
    slotSotto.replaceChildren(...(sotto ? [sotto] : []));
    radice.append(foglio);
    const f = { foglio, o1, o2, dir, t, da, a, angolo: da };
    foglioAttivo = f;
    angolo(f, da);
    return f;
  }

  function togliFoglio() {
    foglioAttivo?.foglio.remove();
    foglioAttivo = null;
  }

  function angolo(f, gradi) {
    f.angolo = gradi;
    f.foglio.style.transform = `rotateY(${gradi}deg)`;
    const k = Math.sin((Math.abs(gradi) * Math.PI) / 180);
    f.o1.style.opacity = String(k * 0.55);
    f.o2.style.opacity = String(k * 0.55);
  }

  const morbido = x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const frenato = x => 1 - Math.pow(1 - x, 3);

  function anima(f, da, a, durata, curva = morbido) {
    return new Promise(ok => {
      const t0 = performance.now();
      const passo = ora => {
        const x = Math.min(1, (ora - t0) / durata);
        angolo(f, da + (a - da) * curva(x));
        if (x < 1) requestAnimationFrame(passo);
        else ok();
      };
      requestAnimationFrame(passo);
    });
  }

  async function concludi(f, fatto) {
    try {
      if (fatto) corrente = primaDiApertura(f.t);
      await mostra();
    } finally {
      radice.classList.remove('in-movimento');
      animando = false;
    }
  }

  async function gira(dir) {
    if (animando || !piano) return false;
    const t = aperturaDi(corrente) + dir;
    if (t < 0 || t > ultimaApertura()) {
      rimbalzo(dir);
      return false;
    }
    const f = await preparaFoglio(dir);
    await anima(f, f.da, f.a, DURATA_GIRO);
    await concludi(f, true);
    return true;
  }

  /** Dissolvenza verso un'altra apertura. `intanto` gira a pagine nascoste (es. per rifare il piano). */
  async function salto(intanto) {
    animando = true;
    sfoca();
    try {
      const via = radice.animate(
        [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.985)' }],
        { duration: 120, fill: 'forwards' },
      );
      await via.finished;
      intanto?.();
      await mostra();
      const torna = radice.animate(
        [{ opacity: 0, transform: 'scale(.985)' }, { opacity: 1, transform: 'scale(1)' }],
        { duration: 200, easing: 'ease-out' },
      );
      via.cancel();
      await torna.finished;
    } finally {
      animando = false;
    }
  }

  // ---------- trascinare per sfogliare ----------

  let tocco = null;

  function progresso(t) {
    const corsa = modo === 'doppia' ? pw * 1.6 : pw * 0.95;
    return Math.max(0, Math.min(1, (-t.dir * t.dx) / corsa));
  }

  function segui(t) {
    if (!t.foglio) return;
    angolo(t.foglio, t.foglio.da + (t.foglio.a - t.foglio.da) * progresso(t));
  }

  radice.addEventListener('pointerdown', e => {
    if (animando || tocco || !piano) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    tocco = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, tracce: [], trascina: false };
  });

  /** Velocità (px/ms) negli ultimi 100 ms del gesto: conta come si lascia la pagina, non come si è partiti. */
  function velocita(t) {
    const tr = t.tracce;
    if (tr.length < 2) return 0;
    const ultima = tr[tr.length - 1];
    let prima = tr[0];
    for (const p of tr) if (ultima.t - p.t <= 100) { prima = p; break; }
    const dt = ultima.t - prima.t;
    return dt >= 16 ? (ultima.x - prima.x) / dt : 0;
  }

  radice.addEventListener('pointermove', e => {
    const t = tocco;
    if (!t || e.pointerId !== t.id) return;
    const dx = e.clientX - t.x0;
    const dy = e.clientY - t.y0;
    if (!t.trascina) {
      if (Math.abs(dy) > 18 && Math.abs(dy) > Math.abs(dx)) {
        tocco = null; // gesto verticale: è uno scorrimento, non una sfogliata
        return;
      }
      if (Math.abs(dx) < 14 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
      const dir = dx < 0 ? 1 : -1;
      const destinazione = aperturaDi(corrente) + dir;
      if (destinazione < 0 || destinazione > ultimaApertura()) {
        tocco = null;
        rimbalzo(dir);
        return;
      }
      t.trascina = true;
      t.dir = dir;
      try {
        radice.setPointerCapture(e.pointerId);
      } catch {
        /* il puntatore è già stato rilasciato */
      }
      radice.classList.add('trascinando');
      getSelection()?.removeAllRanges();
      t.pronto = preparaFoglio(dir).then(f => {
        t.foglio = f;
        segui(t);
        return f;
      });
    }
    e.preventDefault();
    t.tracce.push({ x: e.clientX, t: e.timeStamp });
    if (t.tracce.length > 30) t.tracce.shift();
    t.dx = dx;
    segui(t);
  });

  async function rilascia(e) {
    const t = tocco;
    if (!t || e.pointerId !== t.id) return;
    tocco = null;
    radice.classList.remove('trascinando');
    if (!t.trascina) return;
    const f = await t.pronto;
    const p = progresso(t);
    const lancio = -t.dir * velocita(t); // px/ms nel verso della sfogliata
    const completa = e.type !== 'pointercancel' && lancio > -0.3 && (p > 0.33 || lancio > 0.35);
    const fine = completa ? f.a : f.da;
    const resto = Math.abs(fine - f.angolo) / 180;
    await anima(f, f.angolo, fine, 140 + 380 * resto, frenato);
    await concludi(f, completa);
  }
  radice.addEventListener('pointerup', rilascia);
  radice.addEventListener('pointercancel', rilascia);

  angoloAvanti.addEventListener('click', () => gira(1));
  angoloIndietro.addEventListener('click', () => gira(-1));

  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (document.querySelector('dialog[open], .cassetto')) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') {
      e.preventDefault();
      gira(1);
    } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
      e.preventDefault();
      gira(-1);
    }
  });

  // ---------- rotazione dello schermo ----------

  let attesaMisura = null;
  function adatta() {
    if (animando) {
      attesaMisura = setTimeout(adatta, 200);
      return;
    }
    const prima = modo;
    misura();
    if (prima !== modo && piano) {
      for (const [i, v] of elementi) v.promessa.then(el => el && applicaLato(el, i));
      mostra();
    }
  }
  new ResizeObserver(() => {
    clearTimeout(attesaMisura);
    attesaMisura = setTimeout(adatta, 100);
  }).observe(tavolo);
  misura();

  // ---------- navigazione ----------

  function risolvi(dove = {}) {
    if (dove.data && piano.perData.has(dove.data)) return piano.perData.get(dove.data);
    if (dove.id && piano.perId.has(dove.id)) return piano.perId.get(dove.id);
    if (Number.isInteger(dove.indice)) return Math.max(0, Math.min(dove.indice, piano.pagine.length - 1));
    return 0;
  }

  async function apriAnno(anno, dove = {}) {
    if (animando) return;
    anno = annataPer(anno);
    // l'annata è già aperta (es. una pagina di dicembre nell'agenda dell'anno dopo): basta andarci
    if (piano && piano.anno === anno) {
      const i = dove.data ? piano.perData.get(dove.data) : dove.id ? piano.perId.get(dove.id) : dove.indice;
      if (Number.isInteger(i)) await vaiA(Math.max(0, Math.min(i, piano.pagine.length - 1)));
      return;
    }
    await store.salvaOra();
    svuota();
    piano = costruisciPiano(anno);
    corrente = risolvi(dove);
    emetti('libro:anno', anno);
    await mostra();
  }

  async function vaiA(i) {
    if (!piano || animando || !esiste(i)) return;
    const s = aperturaDi(corrente);
    const t = aperturaDi(i);
    if (t === s) {
      corrente = i;
      return;
    }
    if (Math.abs(t - s) === 1) {
      await gira(Math.sign(t - s));
      corrente = i;
      return;
    }
    corrente = i;
    await salto();
  }

  async function vaiAData(iso) {
    if (!piano) return;
    const i = piano.perData.get(iso);
    if (i !== undefined) return vaiA(i);
    const inizio = inizioAgenda();
    const primoLunedi = inizio && cal.lunediDi(cal.daISO(inizio));
    if (primoLunedi && iso < cal.dataISO(primoLunedi)) {
      agenda.ui?.avviso(`L'agenda comincia dalla settimana di ${cal.titoloGiorno(primoLunedi)}.`);
      return;
    }
    const anno = Number(iso.slice(0, 4));
    if (anno && anno !== piano.anno) return apriAnno(anno, { data: iso });
  }

  async function vaiAId(id) {
    const i = piano?.perId.get(id);
    if (i !== undefined) return vaiA(i);
  }

  /** Ricostruisce tutte le pagine (dopo un cambio d'impostazioni o un ripristino). */
  async function ridisegnaTutto() {
    if (!piano) return;
    await store.salvaOra();
    const id = piano.pagine[corrente]?.id;
    svuota();
    store.svuotaCache();
    // se è cambiato l'inizio dell'agenda la pagina aperta può stare in un'altra annata: si va a cercarla
    const anno = annataPer(piano.anno);
    piano = costruisciPiano(anno);
    const suo = annataPer(Number(/\d{4}/.exec(id || '')?.[0]) || anno);
    if (!piano.perId.has(id) && suo !== anno) piano = costruisciPiano(suo);
    corrente = piano.perId.has(id) ? risolvi({ id }) : risolvi({ data: cal.oggiISO() });
    emetti('libro:anno', piano.anno);
    await mostra();
  }

  /**
   * Rifà il piano dell'annata quando una skill aggiunge o toglie pagine, e apre `dove`
   * ({ id } o { data }); se lì non c'è nulla resta sulla pagina di prima.
   */
  async function ricostruisci(dove = {}) {
    if (!piano) return;
    while (animando) await new Promise(ok => setTimeout(ok, 40));
    await store.salvaOra();
    const prima = piano.pagine[corrente]?.id;
    const indicePrima = corrente;
    await salto(() => {
      svuota();
      piano = costruisciPiano(piano.anno);
      corrente =
        piano.perId.get(dove.id) ??
        (dove.data ? piano.perData.get(dove.data) : undefined) ??
        piano.perId.get(prima) ??
        Math.min(indicePrima, piano.pagine.length - 1);
    });
  }

  return {
    get anno() {
      return piano?.anno;
    },
    get piano() {
      return piano;
    },
    /** Il piano di un'annata qualsiasi, senza aprirla (quello aperto se è la stessa). */
    pianoDi: anno => {
      anno = annataPer(anno);
      return piano && piano.anno === anno ? piano : costruisciPiano(anno);
    },
    /** La prima annata dell'agenda (se ha un giorno d'inizio), o null. */
    get primoAnno() {
      return primoAnno();
    },
    get modo() {
      return modo;
    },
    apriAnno,
    gira,
    vaiA,
    vaiAData,
    vaiAId,
    ridisegnaTutto,
    ricostruisci,
    visibili: () => (piano ? indiciVisibili().map(i => piano.pagine[i]) : []),
    visibile: id => !!piano && indiciVisibili().some(i => piano.pagine[i].id === id),
  };
}
