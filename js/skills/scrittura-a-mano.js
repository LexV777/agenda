// Skill «Scrittura a mano»: uno strato d'inchiostro sopra ogni pagina.
//
// I tratti sono vettoriali, in coordinate di pagina (0–1): restano al loro posto a qualsiasi dimensione
// e in entrambi gli orientamenti. Si salvano nel record della pagina, in `inchiostro`.
// Formato di un tratto: { s: 'penna' | 'evidenziatore', c: colore, w: spessore (frazione dell'altezza), p: [x, y, pressione, x, y, pressione, …] }
//
// Con lo stilo: appena lo si usa, l'agenda passa a «solo lo stilo scrive», così il dito sfoglia e il palmo non sporca.

const SCRIVONO = new Set(['penna', 'evidenziatore', 'gomma']);
const COLORI = {
  penna: [['#1f3a68', 'Blu'], ['#1c1c1e', 'Nero'], ['#b3261e', 'Rosso'], ['#2f6b3b', 'Verde']],
  evidenziatore: [['#f5d63d', 'Giallo'], ['#97e08a', 'Verde'], ['#ff9fc8', 'Rosa'], ['#8fd0ff', 'Azzurro']],
};
const SPESSORI = [[0.0019, 'Fine'], [0.0029, 'Media'], [0.0044, 'Grossa']];
const LARGHEZZA_EVIDENZIATORE = 0.019;

const ICONE = {
  penna: '<svg viewBox="0 0 24 24"><path d="M4 20l1.3-4.6L15.6 5.1a2.1 2.1 0 0 1 3 0l.3.3a2.1 2.1 0 0 1 0 3L8.6 18.7 4 20z"/><path d="M13.6 7.1l3.3 3.3"/></svg>',
  evidenziatore: '<svg viewBox="0 0 24 24"><path d="M3.5 20.5h17" stroke-width="3" opacity=".45"/><path d="M8.5 16.5l-2.5-2.5 9-9a2 2 0 0 1 2.8 0l.2.2a2 2 0 0 1 0 2.8l-9 9z"/><path d="M6 14l-2 4h3.5l1-1.5"/></svg>',
  gomma: '<svg viewBox="0 0 24 24"><path d="M9 20h11"/><path d="M4.7 14.7l9.6-9.6a2 2 0 0 1 2.8 0l2.8 2.8a2 2 0 0 1 0 2.8L12 18.6a4.5 4.5 0 0 1-3.2 1.4H8.6a2 2 0 0 1-1.4-.6l-2.5-2.5a1.6 1.6 0 0 1 0-2.2z"/><path d="M9.6 9.8l5.6 5.6"/></svg>',
  annulla: '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
  ripeti: '<svg viewBox="0 0 24 24"><path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg>',
};

const larghezza = (base, pressione) => Math.max(0.6, base * (0.55 + 0.9 * pressione));
const arrotonda = v => Math.round(v * 10000) / 10000;

function disegnaTratto(g, t, W, H) {
  const p = t.p;
  const n = p.length / 3;
  if (!n) return;
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = t.c;
  g.fillStyle = t.c;
  const base = t.w * H;
  if (t.s === 'evidenziatore') {
    g.globalAlpha = 0.4;
    g.globalCompositeOperation = 'multiply';
    g.lineWidth = base;
    g.beginPath();
    g.moveTo(p[0] * W, p[1] * H);
    for (let i = 1; i < n; i++) g.lineTo(p[3 * i] * W, p[3 * i + 1] * H);
    if (n === 1) g.lineTo(p[0] * W + 0.1, p[1] * H);
    g.stroke();
  } else if (n === 1) {
    g.beginPath();
    g.arc(p[0] * W, p[1] * H, larghezza(base, p[2]) / 2, 0, Math.PI * 2);
    g.fill();
  } else {
    // curve morbide da un punto medio al successivo, spessore secondo la pressione
    let mx = p[0] * W;
    let my = p[1] * H;
    for (let i = 1; i < n; i++) {
      const x = p[3 * i] * W;
      const y = p[3 * i + 1] * H;
      const ultimo = i === n - 1;
      const nx = ultimo ? x : (x + p[3 * (i + 1)] * W) / 2;
      const ny = ultimo ? y : (y + p[3 * (i + 1) + 1] * H) / 2;
      g.lineWidth = larghezza(base, (p[3 * (i - 1) + 2] + p[3 * i + 2]) / 2);
      g.beginPath();
      g.moveTo(mx, my);
      g.quadraticCurveTo(x, y, nx, ny);
      g.stroke();
      mx = nx;
      my = ny;
    }
  }
  g.restore();
}

function distanzaSegmento(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function toccato(t, px, py, raggio, W, H) {
  const p = t.p;
  const n = p.length / 3;
  const r = raggio + (t.w * H) / 2;
  let ax = p[0] * W;
  let ay = p[1] * H;
  if (n === 1) return Math.hypot(px - ax, py - ay) <= r;
  for (let i = 1; i < n; i++) {
    const bx = p[3 * i] * W;
    const by = p[3 * i + 1] * H;
    if (distanzaSegmento(px, py, ax, ay, bx, by) <= r) return true;
    ax = bx;
    ay = by;
  }
  return false;
}

export default {
  id: 'scrittura-a-mano',
  nome: 'Scrittura a mano',
  descrizione: 'Penna, evidenziatore e gomma su ogni pagina, col dito o con lo stilo. Con lo stilo il dito resta libero di sfogliare.',
  versione: '1.0.0',

  installa(agenda) {
    const imp = agenda.impostazioni;
    const scelta = {
      penna: { colore: imp.leggi('penna.colore') || COLORI.penna[0][0], spessore: imp.leggi('penna.spessore') || SPESSORI[1][0] },
      evidenziatore: { colore: imp.leggi('evidenziatore.colore') || COLORI.evidenziatore[0][0] },
    };
    const montate = new Map(); // id pagina -> superficie d'inchiostro
    const storia = [];
    const rifare = [];
    const tratti = id => agenda.dati.inMemoria(id)?.inchiostro || [];

    agenda.impostazione({ id: 'soloStilo', etichetta: 'Solo lo stilo scrive (il dito sfoglia)', tipo: 'sìno', predefinito: false });

    agenda.strumento({ id: 'penna', titolo: 'Penna (toccala di nuovo per colore e tratto)', icona: ICONE.penna, ordine: 10, colore: () => scelta.penna.colore, opzioni: (box, chiudi) => tavolozza(box, 'penna', chiudi) });
    agenda.strumento({ id: 'evidenziatore', titolo: 'Evidenziatore (toccalo di nuovo per il colore)', icona: ICONE.evidenziatore, ordine: 11, colore: () => scelta.evidenziatore.colore, opzioni: (box, chiudi) => tavolozza(box, 'evidenziatore', chiudi) });
    agenda.strumento({ id: 'gomma', titolo: 'Gomma: cancella i tratti che tocca', icona: ICONE.gomma, ordine: 12 });
    agenda.strumento({ id: 'annulla', titolo: 'Annulla', icona: ICONE.annulla, tipo: 'azione', ordine: 20, azione: annulla });
    agenda.strumento({ id: 'ripeti', titolo: 'Ripeti', icona: ICONE.ripeti, tipo: 'azione', ordine: 21, azione: ripeti });

    agenda.aggancia('strumento:cambiato', id => document.body.classList.toggle('modo-inchiostro', SCRIVONO.has(id)));
    agenda.aggancia('pagina:montata', (el, pagina) => montate.set(pagina.id, superficie(el, pagina)));
    agenda.aggancia('pagina:smontata', (el, pagina) => {
      const s = montate.get(pagina.id);
      if (s?.el === el) {
        s.distruggi();
        montate.delete(pagina.id);
      }
    });
    // una pagina cancellata (es. una scheda) o riscritta su un altro dispositivo esce anche da «annulla»:
    // annullare non deve farla risorgere né rimetterci sopra il disegno vecchio
    const dimenticaStoria = id => {
      for (const lista of [storia, rifare]) {
        for (let i = lista.length - 1; i >= 0; i--) if (lista[i].id === id) lista.splice(i, 1);
      }
    };
    agenda.aggancia('pagina:eliminata', dimenticaStoria);
    agenda.aggancia('pagina:arrivata', dimenticaStoria);

    addEventListener('keydown', e => {
      if (!(e.ctrlKey || e.metaKey) || e.target.closest?.('input, textarea')) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        annulla();
      } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
        e.preventDefault();
        ripeti();
      }
    });

    // ---------- annulla / ripeti ----------

    function registra(id, prima, dopo) {
      storia.push({ id, prima, dopo });
      if (storia.length > 300) storia.shift();
      rifare.length = 0;
    }

    async function applica(id, lista) {
      if (!agenda.libro.visibile(id)) await agenda.libro.vaiAId(id);
      await agenda.dati.aggiorna(id, r => {
        r.inchiostro = lista;
      });
      montate.get(id)?.ridisegna();
    }

    async function annulla() {
      const op = storia.pop();
      if (!op) return agenda.ui.avviso('Niente da annullare', { durata: 1800 });
      await applica(op.id, op.prima);
      rifare.push(op);
    }

    async function ripeti() {
      const op = rifare.pop();
      if (!op) return agenda.ui.avviso('Niente da ripetere', { durata: 1800 });
      await applica(op.id, op.dopo);
      storia.push(op);
    }

    // ---------- colori e tratto ----------

    function tavolozza(box, quale, chiudi) {
      const fila = agenda.h('div', 'fila');
      for (const [colore, nome] of COLORI[quale]) {
        const b = agenda.h('button', scelta[quale].colore === colore ? 'campione scelto' : 'campione');
        b.style.background = colore;
        b.title = nome;
        b.setAttribute('aria-label', nome);
        b.onclick = () => {
          scelta[quale].colore = colore;
          imp.scrivi(`${quale}.colore`, colore);
          agenda.ui.aggiornaStrumenti();
          chiudi();
        };
        fila.append(b);
      }
      box.append(fila);
      if (quale !== 'penna') return;
      const spessori = agenda.h('div', 'fila');
      for (const [w, nome] of SPESSORI) {
        const b = agenda.h('button', scelta.penna.spessore === w ? 'spessore scelto' : 'spessore');
        const linea = agenda.h('span');
        linea.style.height = `${Math.max(1.5, w * 900)}px`;
        linea.style.color = scelta.penna.colore;
        b.append(linea);
        b.title = `Tratto ${nome.toLowerCase()}`;
        b.setAttribute('aria-label', b.title);
        b.onclick = () => {
          scelta.penna.spessore = w;
          imp.scrivi('penna.spessore', w);
          chiudi();
        };
        spessori.append(b);
      }
      box.append(spessori);
    }

    // ---------- la superficie d'inchiostro di una pagina ----------

    function superficie(el, pagina) {
      const tela = document.createElement('canvas');
      tela.className = 'inchiostro';
      el.append(tela);
      const g = tela.getContext('2d');
      let W = 0;
      let H = 0;
      let dpr = 1;
      let vivo = null;
      let gv = null;
      let raf = 0;
      let attivo = null;

      function dimensiona() {
        const w = el.clientWidth;
        const h = el.clientHeight;
        if (!w || !h) return;
        const d = Math.min(devicePixelRatio || 1, 3);
        if (w === W && h === H && d === dpr) return;
        W = w;
        H = h;
        dpr = d;
        tela.width = Math.round(W * dpr);
        tela.height = Math.round(H * dpr);
        ridisegna();
      }

      function ridisegna() {
        if (!W) return;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, W, H);
        for (const t of tratti(pagina.id)) disegnaTratto(g, t, W, H);
      }

      const ro = new ResizeObserver(dimensiona);
      ro.observe(el);

      // il tratto in corso si disegna su una tela a parte, ridisegnata a ogni fotogramma
      function apriVivo() {
        vivo = document.createElement('canvas');
        vivo.className = 'inchiostro vivo';
        vivo.width = tela.width;
        vivo.height = tela.height;
        el.append(vivo);
        gv = vivo.getContext('2d');
        gv.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      function disegnaVivo() {
        raf = 0;
        if (!gv || !attivo?.tratto) return;
        gv.clearRect(0, 0, W, H);
        disegnaTratto(gv, attivo.tratto, W, H);
      }
      function chiudiVivo() {
        cancelAnimationFrame(raf);
        raf = 0;
        vivo?.remove();
        vivo = null;
        gv = null;
      }

      function cancella(x, y) {
        const raggio = Math.max(9, H * 0.013);
        const lista = tratti(pagina.id);
        const resto = lista.filter(t => !toccato(t, x * W, y * H, raggio, W, H));
        if (resto.length === lista.length) return;
        agenda.dati.modifica(pagina.id, r => {
          r.inchiostro = resto;
        });
        attivo.cambiato = true;
        ridisegna();
      }

      function punto(ev) {
        const r = tela.getBoundingClientRect();
        if (!r.width) return;
        const x = (ev.clientX - r.left) / r.width;
        const y = (ev.clientY - r.top) / r.height;
        if (attivo.gomma) {
          cancella(x, y);
          return;
        }
        const p = attivo.tratto.p;
        const n = p.length;
        if (n) {
          const dx = (x - p[n - 3]) * W;
          const dy = (y - p[n - 2]) * H;
          if (dx * dx + dy * dy < 0.8) return;
        }
        const pressione = ev.pointerType === 'pen' && ev.pressure > 0 ? ev.pressure : 0.5;
        p.push(arrotonda(x), arrotonda(y), Math.round(pressione * 100) / 100);
        if (!raf) raf = requestAnimationFrame(disegnaVivo);
      }

      tela.addEventListener('pointerdown', e => {
        const strumento = agenda.strumentoAttivo;
        if (!SCRIVONO.has(strumento)) return;
        if (attivo) {
          e.stopPropagation(); // un secondo dito o il palmo mentre si scrive: si ignora
          return;
        }
        const soloStilo = !!imp.leggi('soloStilo');
        if (e.pointerType === 'touch' && soloStilo) return; // il dito sfoglia: l'evento passa al libro
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (e.pointerType === 'pen' && !soloStilo) {
          imp.scrivi('soloStilo', true);
          agenda.ui.avviso('Ho riconosciuto lo stilo: da ora scrive lo stilo e il dito sfoglia. Si cambia in Impostazioni.', { durata: 7000 });
        }
        e.stopPropagation();
        e.preventDefault();
        try {
          tela.setPointerCapture(e.pointerId);
        } catch {
          /* puntatore già rilasciato */
        }
        dimensiona();
        const gomma = strumento === 'gomma' || (e.buttons & 32) === 32; // 32 = gommino dello stilo
        attivo = { id: e.pointerId, gomma, prima: tratti(pagina.id), cambiato: false, tratto: null };
        if (!gomma) {
          attivo.tratto =
            strumento === 'evidenziatore'
              ? { s: 'evidenziatore', c: scelta.evidenziatore.colore, w: LARGHEZZA_EVIDENZIATORE, p: [] }
              : { s: 'penna', c: scelta.penna.colore, w: scelta.penna.spessore, p: [] };
          apriVivo();
        }
        punto(e);
      });

      tela.addEventListener('pointermove', e => {
        if (!attivo || e.pointerId !== attivo.id) return;
        e.preventDefault();
        const eventi = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
        for (const ev of eventi.length ? eventi : [e]) punto(ev);
      });

      function fine(e) {
        if (!attivo || e.pointerId !== attivo.id) return;
        const a = attivo;
        attivo = null;
        chiudiVivo();
        if (a.gomma) {
          if (a.cambiato) registra(pagina.id, a.prima, tratti(pagina.id));
          return;
        }
        if (!a.tratto.p.length) return;
        const dopo = [...tratti(pagina.id), a.tratto];
        agenda.dati.modifica(pagina.id, r => {
          r.inchiostro = dopo;
        });
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        disegnaTratto(g, a.tratto, W, H);
        registra(pagina.id, a.prima, dopo);
      }
      tela.addEventListener('pointerup', fine);
      tela.addEventListener('pointercancel', fine);

      return {
        el,
        ridisegna,
        distruggi() {
          ro.disconnect();
        },
      };
    }
  },
};
