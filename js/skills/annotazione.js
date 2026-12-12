// Skill «Annotazione veloce»: un bottone tondo «+» nell'angolo, sempre a portata di pollice. Si scrive una frase
// come la si direbbe («domani alle 10 dentista», «venerdì comprare il pane», «nota: chiamare il tecnico»):
// l'annotazione capisce il giorno e l'ora, toglie quelle parole e mostra dove la mette. Giorno, ora e posto si
// cambiano con un tocco prima di salvare.
//
// I posti non li decide la skill: sono le destinazioni che le pagine dichiarano (agenda.destinazione), per
// esempio l'ora, le cose da fare e le note della pagina del giorno, o la casella del giorno nella doppia pagina.
// Con un'ora va nel primo posto che vuole un'ora (l'appuntamento), senza nel primo che non la vuole (da fare).
//
// capisci(testo, oggi) è il pezzo che legge la frase: non tocca niente, così si prova da solo.

const MESI = {
  gennaio: 1, gen: 1, febbraio: 2, feb: 2, marzo: 3, mar: 3, aprile: 4, apr: 4, maggio: 5, mag: 5, giugno: 6, giu: 6,
  luglio: 7, lug: 7, agosto: 8, ago: 8, settembre: 9, sett: 9, ottobre: 10, ott: 10, novembre: 11, nov: 11,
  dicembre: 12, dic: 12,
};
const GIORNI = { lunedi: 0, martedi: 1, mercoledi: 2, giovedi: 3, venerdi: 4, sabato: 5, domenica: 6 };
const NUMERI = { un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10 };

// confini di parola che valgono anche per le lettere accentate («lunedì»)
const P0 = '(?<![\\p{L}\\p{N}])';
const P1 = '(?![\\p{L}\\p{N}])';
const re = s => new RegExp(s, 'iu');
// la preposizione attaccata al giorno si toglie con lui: «per venerdì», «entro il 15», «da domani»
const PREP = "(?:(?:per|entro|di|da|a|dal|al|del|fino\\s+a)\\s+)?";

const NOMI_MESI = Object.keys(MESI).sort((a, b) => b.length - a.length).join('|');
const NOMI_GIORNI = '(luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica)';

const due = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`;
const giorno = (a, m, g) => {
  const d = new Date(a, m - 1, g, 12);
  return d.getFullYear() === a && d.getMonth() === m - 1 && d.getDate() === g ? d : null;
};
const piu = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
/** Il giorno g del mese che viene n mesi dopo quello di d (se quel mese non ha il giorno g, il primo che ce l'ha). */
function meseDopo(d, n, g = d.getDate()) {
  for (let k = n; k < n + 12; k++) {
    const x = new Date(d.getFullYear(), d.getMonth() + k, 1, 12);
    const giusto = giorno(x.getFullYear(), x.getMonth() + 1, g);
    if (giusto) return giusto;
  }
  return null;
}
const senzaAccento = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** La prossima data con quel giorno e mese da oggi in poi (quest'anno o il prossimo). */
function prossimaData(oggi, m, g) {
  const quest = giorno(oggi.getFullYear(), m, g);
  if (quest && iso(quest) >= iso(oggi)) return quest;
  return giorno(oggi.getFullYear() + 1, m, g);
}

/**
 * Legge una frase: { iso, ora, testo, tipo }. iso e ora (hh:mm) sono null se la frase non li dice; testo è la
 * frase senza le parole di giorno e ora; tipo è 'nota', 'da-fare' o 'appuntamento' se la frase comincia così.
 */
export function capisci(frase, oggi = new Date()) {
  oggi = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate(), 12);
  let s = ` ${String(frase ?? '').replace(/\s+/g, ' ').trim()} `;
  let data = null;
  let ora = null;
  let tipo = null;

  /** Toglie dalla frase la prima corrispondenza (se c'è) e la restituisce. */
  const prendi = espressione => {
    const m = re(espressione).exec(s);
    if (m) s = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`;
    return m;
  };

  // che cosa è, se lo dice all'inizio
  let m = prendi('^\\s*(nota|appunto)\\s*[:,\\-–]?\\s+');
  if (m) tipo = 'nota';
  else if ((m = prendi('^\\s*(da\\s+fare|fare)\\s*[:,\\-–]\\s*'))) tipo = 'da-fare';
  else if ((m = prendi('^\\s*appuntamento\\s*[:,\\-–]?\\s+'))) tipo = 'appuntamento';

  // l'ora
  let oraData = null; // { hh, mm, detta }: detta = la frase ha detto mattina/pomeriggio/sera accanto all'ora
  const sistema = (hh, mm, quando) => {
    hh = Number(hh);
    mm = Number(mm || 0);
    const q = senzaAccento(quando || '');
    if (/pomeriggio|sera|notte/.test(q) && hh < 12) hh += 12;
    else if (!q && hh >= 1 && hh <= 7) hh += 12; // «alle 3» è il pomeriggio
    if (hh > 23 || mm > 59) return null;
    oraData = { hh, mm, detta: !!q };
    return `${due(hh)}:${due(mm)}`;
  };
  const FRAZIONE = { mezza: 30, mezzo: 30, 'un quarto': 15, 'tre quarti': 45 };
  if ((m = prendi(`${P0}(?:a\\s+|alle\\s+)?(mezzogiorno|mezzanotte)${P1}`))) {
    ora = senzaAccento(m[1]) === 'mezzogiorno' ? '12:00' : '00:00';
  } else if (
    (m = prendi(
      `${P0}(?:alle|all'|ore|h|verso\\s+le|dalle|per\\s+le)\\s*(\\d{1,2})(?:[:.](\\d{2}))?(?:\\s+e\\s+(mezza|mezzo|un\\s+quarto|tre\\s+quarti))?(?:\\s+(?:di|del|della|in)\\s+(mattina|mattino|pomeriggio|sera|notte))?${P1}`,
    ))
  ) {
    const fr = m[3] ? FRAZIONE[m[3].replace(/\s+/g, ' ').toLowerCase()] : 0;
    ora = sistema(m[1], m[2] ?? fr, m[4]);
  } else if ((m = prendi(`${P0}(\\d{1,2}):(\\d{2})${P1}`))) {
    ora = sistema(m[1], m[2], 'esatta');
  }

  // il giorno
  if ((m = prendi(`${P0}(\\d{4})-(\\d{2})-(\\d{2})${P1}`))) {
    data = giorno(Number(m[1]), Number(m[2]), Number(m[3]));
  } else if ((m = prendi(`${P0}${PREP}(?:(?:il|l')\\s*)?(\\d{1,2})[/\\-](\\d{1,2})(?:[/\\-](\\d{2,4}))?${P1}`))) {
    const a = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : null;
    data = a ? giorno(a, Number(m[2]), Number(m[1])) : prossimaData(oggi, Number(m[2]), Number(m[1]));
  } else if ((m = prendi(`${P0}${PREP}(?:${NOMI_GIORNI}\\s+)?(?:(?:il|l')\\s*)?(\\d{1,2})(?:°|º)?\\s+(${NOMI_MESI})\\.?(?:\\s+(\\d{4}))?${P1}`))) {
    const mese = MESI[m[3].toLowerCase()];
    data = m[4] ? giorno(Number(m[4]), mese, Number(m[2])) : prossimaData(oggi, mese, Number(m[2]));
  } else if ((m = prendi(`${P0}${PREP}(oggi|stamattina|stamani|stasera|stanotte|dopodomani|domani|ieri)${P1}(?:\\s+(mattina|pomeriggio|sera))?`))) {
    data = piu(oggi, { dopodomani: 2, domani: 1, ieri: -1 }[m[1].toLowerCase()] ?? 0);
    // «domani sera alle 8» sono le 20, «domani mattina alle 7» le 7
    const parte = senzaAccento(`${m[1]} ${m[2] || ''}`);
    if (oraData && !oraData.detta) {
      if (/sera|pomeriggio|stanotte/.test(parte) && oraData.hh < 12) ora = `${due(oraData.hh + 12)}:${due(oraData.mm)}`;
      if (/mattin|stamani/.test(parte) && oraData.hh >= 13 && oraData.hh <= 19) ora = `${due(oraData.hh - 12)}:${due(oraData.mm)}`;
    }
  } else if ((m = prendi(`${P0}${PREP}(?:fra|tra)\\s+(\\d+|${Object.keys(NUMERI).join('|')})\\s+(giorni|giorno|settimane|settimana|mesi|mese)${P1}`))) {
    const n = NUMERI[m[1].toLowerCase()] ?? Number(m[1]);
    const u = m[2].toLowerCase();
    data = u.startsWith('giorn') ? piu(oggi, n) : u.startsWith('settiman') ? piu(oggi, 7 * n) : meseDopo(oggi, n);
  } else if ((m = prendi(`${P0}(?:la\\s+)?(?:settimana\\s+prossima|prossima\\s+settimana)${P1}`))) {
    data = piu(oggi, 7 - ((oggi.getDay() + 6) % 7));
  } else if ((m = prendi(`${P0}${PREP}(?:(?:questo|questa|prossimo|prossima)\\s+)?${NOMI_GIORNI}(?:\\s+(?:prossimo|prossima))?${P1}`))) {
    const voluto = GIORNI[senzaAccento(m[1])];
    const adesso = (oggi.getDay() + 6) % 7;
    data = piu(oggi, ((voluto - adesso + 7) % 7) || 7);
  } else if ((m = prendi(`${P0}${PREP}(?:il|l')\\s*(\\d{1,2})(?:°|º)?${P1}`))) {
    const g = Number(m[1]);
    const questo = giorno(oggi.getFullYear(), oggi.getMonth() + 1, g);
    data = questo && iso(questo) >= iso(oggi) ? questo : meseDopo(oggi, 1, g);
  }

  // quello che resta: senza spazi doppi né punteggiatura rimasta sola ai bordi
  const parole = s.replace(/\s+/g, ' ').replace(/\s+([,;:.!?])/g, '$1').trim().split(' ');
  let testo = parole.join(' ').replace(/^[\s,;:.\-–]+|[\s,;:\-–]+$/g, '').trim();
  if (testo) testo = testo[0].toLocaleUpperCase('it') + testo.slice(1);
  return { iso: data ? iso(data) : null, ora, testo, tipo };
}

export default {
  id: 'annotazione',
  nome: 'Annotazione veloce',
  descrizione: "Un bottone «+» nell'angolo: scrivi una frase come «domani alle 10 dentista» e va da sola nel giorno e nel posto giusti.",
  versione: '1.0.0',

  installa(agenda) {
    const { cal, h } = agenda;

    function quandoDetto(d) {
      const n = Math.round((cal.daISO(d) - cal.daISO(cal.oggiISO())) / 864e5);
      const parola = { 0: 'oggi', 1: 'domani', 2: 'dopodomani', [-1]: 'ieri' }[n];
      const titolo = cal.titoloGiorno(cal.daISO(d));
      return parola ? `${parola}, ${titolo}` : titolo;
    }

    async function apri() {
      if (document.querySelector('dialog[open]')) return;
      const destinazioni = agenda.destinazioni();
      if (!destinazioni.length) {
        agenda.ui.avviso("Non c'è nessuna pagina dove scrivere: accendi la pagina giornaliera o quella settimanale.");
        return;
      }

      const corpo = h('div', 'annotazione');
      const frase = h('input', 'testo-rubrica campo-annotazione');
      frase.type = 'text';
      frase.placeholder = 'domani alle 10 dentista';
      frase.autocomplete = 'off';
      frase.enterKeyHint = 'done';
      frase.setAttribute('autocapitalize', 'sentences');

      const data = h('input', 'testo-rubrica');
      data.type = 'date';
      const detto = h('span', 'detto-annotazione');
      const ora = h('input', 'testo-rubrica');
      ora.type = 'time';
      const posti = h('div', 'posti-annotazione');
      const bottoni = destinazioni.map(d => {
        const b = h('button', 'posto-annotazione', d.etichetta);
        b.type = 'button';
        b.onclick = () => {
          stato.dest = d;
          toccati.dest = true;
          aggiorna();
        };
        posti.append(b);
        return b;
      });
      const resa = h('p', 'resa-annotazione');

      const riga = (etichetta, ...figli) => {
        const r = h('div', 'riga-annotazione');
        r.append(h('span', 'etichetta-rubrica etichetta-annotazione', etichetta), ...figli);
        return r;
      };
      corpo.append(frase, riga('Giorno', data, detto), riga('Ora', ora), riga('Dove', posti), resa);

      const stato = { iso: cal.oggiISO(), ora: '', dest: null, testo: '' };
      const toccati = { iso: false, ora: false, dest: false };
      const primaConOra = destinazioni.find(d => d.conOra);
      const primaSenzaOra = destinazioni.find(d => !d.conOra) || destinazioni[0];

      const esito = agenda.ui.finestra({
        titolo: 'Annotazione veloce',
        corpo,
        pulsanti: [
          { etichetta: 'Annulla', valore: false },
          { etichetta: 'Metti in agenda', valore: true, primario: true },
        ],
      });
      const metti = corpo.closest('dialog')?.querySelector('footer .primario');

      function valida() {
        return !!stato.testo && !!stato.iso && !!stato.dest && (!stato.dest.conOra || !!stato.ora);
      }

      function aggiorna() {
        const letto = capisci(frase.value, cal.oggi());
        stato.testo = letto.testo;
        if (!toccati.iso) stato.iso = letto.iso || cal.oggiISO();
        if (!toccati.ora) stato.ora = letto.ora || '';
        if (!toccati.dest) {
          const voluto = letto.tipo && destinazioni.find(d => d.id === letto.tipo);
          stato.dest = voluto || (stato.ora && primaConOra) || primaSenzaOra;
        }
        data.value = stato.iso;
        detto.textContent = stato.iso ? quandoDetto(stato.iso) : '';
        ora.value = stato.ora;
        bottoni.forEach((b, i) => b.setAttribute('aria-pressed', String(destinazioni[i] === stato.dest)));
        if (!stato.testo) resa.textContent = 'Scrivi cosa annotare: il giorno e l\'ora li capisco dalla frase.';
        else if (stato.dest.conOra && !stato.ora) resa.textContent = `Per un ${stato.dest.etichetta.toLowerCase()} serve l'ora.`;
        else resa.textContent = `«${stato.testo}»`;
        resa.classList.toggle('manca-annotazione', !valida() && !!stato.testo);
        if (metti) metti.disabled = !valida();
      }

      frase.addEventListener('input', aggiorna);
      frase.addEventListener('keydown', e => {
        if (e.key !== 'Enter' || e.isComposing) return;
        e.preventDefault();
        if (valida()) metti?.click();
      });
      data.addEventListener('change', () => {
        if (!data.value) return;
        stato.iso = data.value;
        toccati.iso = true;
        aggiorna();
      });
      ora.addEventListener('change', () => {
        stato.ora = ora.value;
        toccati.ora = true;
        aggiorna();
      });
      aggiorna();
      setTimeout(() => frase.focus(), 0);

      if (!(await esito) || !valida()) return;
      const { iso: giorno, ora: alle, dest, testo } = stato;
      try {
        const r = await dest.scrivi({ iso: giorno, ora: alle || null, testo });
        const dove = `${quandoDetto(giorno)}${alle && dest.conOra ? `, alle ${alle}` : ''} · ${dest.etichetta.toLowerCase()}`;
        agenda.ui.avviso(`Messa in agenda: ${dove}.${r?.nota ? ` (${r.nota})` : ''}`, {
          durata: 8000,
          azione: r?.pagina
            ? {
                etichetta: 'Vai',
                fn: () => {
                  const libro = agenda.libro;
                  const anno = libro.piano?.perId.has(r.pagina) ? libro.anno : Number(giorno.slice(0, 4));
                  agenda.testi.mostra({ record: r.record || r.pagina, campo: r.campo, pagina: r.pagina, anno }, r.posizione || 0);
                },
              }
            : null,
        });
      } catch (e) {
        console.error('[skill annotazione] scrittura:', e);
        agenda.ui.avviso(`Non è stato possibile metterla in agenda: ${e.message || e}`);
      }
    }

    // il bottone tondo nell'angolo
    agenda.aggancia('avvio', () => {
      const b = h('button', 'annota-veloce', '+');
      b.type = 'button';
      b.title = 'Annotazione veloce';
      b.setAttribute('aria-label', 'Annotazione veloce');
      b.onclick = () => apri();
      document.body.append(b);
    });
  },
};
