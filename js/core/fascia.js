// La fascia del giorno: una striscia sotto la testata della pagina di un giorno dove le skill mettono
// promemoria (voci) e bottoni (azioni). Nella doppia pagina settimanale la stessa fascia diventa una fila
// di segni con il loro numero, accanto al nome del giorno.
//
// Le fasce si aggiornano sul posto quando una skill chiama aggiornaFasce(): la pagina non si ridisegna,
// così chi sta scrivendo su un'altra riga non perde il punto.

import { registro, segnalaErrore } from './registro.js';

const vive = new Set(); // { el, iso, compatta }

function vociDi(fascia, iso, compatta) {
  try {
    return {
      voci: fascia.voci?.(iso) || [],
      azioni: compatta ? [] : fascia.azioni?.(iso) || [],
    };
  } catch (e) {
    segnalaErrore(fascia.skill, `fascia del ${iso}`, e);
    return { voci: [], azioni: [] };
  }
}

function riempi(agenda, { el, iso, compatta }) {
  const { h } = agenda;
  el.replaceChildren();
  const fasce = [...registro.fasce].sort((a, b) => a.ordine - b.ordine);

  if (compatta) {
    const conteggi = new Map(); // segno -> { quante, testi }
    for (const f of fasce) {
      for (const v of vociDi(f, iso, true).voci) {
        const segno = v.segno || '•';
        const c = conteggi.get(segno) || { quante: 0, testi: [], avviso: false };
        c.quante++;
        c.testi.push(v.testo);
        c.avviso ||= !!v.avviso;
        conteggi.set(segno, c);
      }
    }
    for (const [segno, c] of conteggi) {
      const s = h('span', c.avviso ? 'segno-fascia in-ritardo' : 'segno-fascia', c.quante > 1 ? `${segno}${c.quante}` : segno);
      s.title = c.testi.join('\n');
      el.append(s);
    }
  } else {
    for (const f of fasce) {
      const { voci, azioni } = vociDi(f, iso, false);
      for (const v of voci) {
        const b = h('button', ['voce-fascia', v.fatto && 'fatta', v.avviso && 'in-ritardo'].filter(Boolean).join(' '));
        if (v.segno) b.append(h('span', 'segno', v.segno));
        b.append(h('span', 'testo', v.testo));
        if (v.nota) b.append(h('span', 'nota', v.nota));
        if (v.titolo) b.title = v.titolo;
        b.onclick = () => apri(agenda, f, v);
        el.append(b);
      }
      for (const a of azioni) {
        const b = h('button', 'azione-fascia', a.etichetta);
        if (a.titolo) b.title = a.titolo;
        b.onclick = async () => {
          try {
            await a.fai();
          } catch (e) {
            segnalaErrore(f.skill, `«${a.etichetta}» del ${iso}`, e);
          }
        };
        el.append(b);
      }
    }
  }
  el.hidden = el.childElementCount === 0;
}

async function apri(agenda, fascia, voce) {
  try {
    if (typeof voce.vai === 'function') await voce.vai();
    else if (voce.vai) await agenda.libro.vaiAId(voce.vai);
  } catch (e) {
    segnalaErrore(fascia.skill, `apertura di «${voce.testo}»`, e);
  }
}

/** Le voci della fascia di un giorno, senza disegnarle (per chi le riassume altrove); ognuna sa di che skill è. */
export function vociFascia(iso) {
  return [...registro.fasce]
    .sort((a, b) => a.ordine - b.ordine)
    .flatMap(f => vociDi(f, iso, true).voci.map(v => ({ ...v, skill: f.skill })));
}

/** Crea la fascia di un giorno (le pagine la mettono dove vogliono). */
export function disegnaFascia(agenda, iso, { compatta = false } = {}) {
  const el = document.createElement('div');
  el.className = compatta ? 'fascia fascia-compatta' : 'fascia';
  const voce = { el, iso, compatta };
  vive.add(voce);
  riempi(agenda, voce);
  return el;
}

/** Ridisegna il contenuto di tutte le fasce (o solo di quelle dei giorni indicati). */
export function aggiornaFasce(agenda, giorni) {
  const solo = giorni ? new Set(giorni) : null;
  for (const v of vive) if (!solo || solo.has(v.iso)) riempi(agenda, v);
}

/** Quando una pagina esce dal libro, le sue fasce non vanno più aggiornate. */
export function dimenticaFasce(contenitore) {
  for (const v of vive) if (contenitore.contains(v.el)) vive.delete(v);
}
