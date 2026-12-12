// Skill «Ricerca»: cerca in tutto quello che è scritto a tastiera e porta alla pagina.
// Si apre dalla lente nella barra, dal menu o con Ctrl+F. La scrittura a mano non si legge.
//
// Le parole si cercano senza badare a maiuscole e accenti; un campo si trova se le contiene tutte.
// I testi, la loro pagina e il salto al punto trovato vengono da agenda.testi (js/core/testi.js),
// che li chiede alle skill con agenda.descriviCampo(): la ricerca non conosce i loro dati.

const MASSIMO = 200;
const ATTESA = 150;
const LENTE = '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.4 15.4L21 21"/></svg>';

/** Dove far partire l'estratto: nella riga che contiene più parole cercate, alla prima di esse (posizione piegata). */
function puntoMigliore(piegato, parole) {
  let meglio = null;
  let inizio = 0;
  for (const riga of piegato.split('\n')) {
    const dentro = parole.map(p => riga.indexOf(p)).filter(i => i >= 0);
    if (dentro.length && (!meglio || dentro.length > meglio.quante)) meglio = { quante: dentro.length, pos: inizio + Math.min(...dentro) };
    inizio += riga.length + 1;
  }
  return meglio ? meglio.pos : Math.min(...parole.map(p => piegato.indexOf(p)));
}

export default {
  id: 'ricerca',
  nome: 'Ricerca',
  descrizione: 'Cerca in tutto quello che è scritto a tastiera, senza badare ad accenti e maiuscole, e porta alla pagina.',
  versione: '1.1.0',

  installa(agenda) {
    const { cal, h } = agenda;
    let ultima = '';

    const { piega, evidenzia, estratto } = agenda.testi;

    function cerca(voci, domanda) {
      const parole = [...new Set(piega(domanda).piegato.split(/\s+/).filter(Boolean))];
      if (!parole.length) return { parole, trovate: [] };
      return { parole, trovate: voci.filter(v => parole.every(p => v.piegato.includes(p))) };
    }

    async function apri() {
      // basta guardare se c'è una finestra aperta: la si crea subito, e la chiusura arriva un attimo dopo
      if (document.querySelector('dialog[open]')) return;
      const corpo = h('div', 'ricerca');
      const campo = h('input', 'campo-ricerca');
      campo.type = 'search';
      campo.placeholder = 'Cerca una parola o un nome';
      campo.enterKeyHint = 'search';
      campo.autocomplete = 'off';
      campo.autofocus = true;
      campo.value = ultima;
      const stato = h('p', 'stato-ricerca', 'Cerco nel testo scritto a tastiera (non nella scrittura a mano).');
      const lista = h('div', 'lista-ricerca');
      corpo.append(campo, stato, lista);

      let voci = null;
      let scelta = null;
      let attesa = null;

      const mostra = () => {
        lista.replaceChildren();
        const domanda = campo.value.trim();
        ultima = domanda;
        if (!voci) return;
        if (!domanda) {
          stato.textContent = voci.length
            ? 'Cerco nel testo scritto a tastiera (non nella scrittura a mano).'
            : "Nell'agenda non c'è ancora niente di scritto a tastiera.";
          return;
        }
        const { parole, trovate } = cerca(voci, domanda);
        if (!trovate.length) {
          stato.textContent = 'Nessun risultato. Solo il testo scritto a tastiera si può cercare.';
          return;
        }
        const pagine = new Set(trovate.map(v => `${v.anno}:${v.pagina}`)).size;
        stato.textContent =
          `${trovate.length === 1 ? '1 risultato' : `${trovate.length} risultati`}` +
          (pagine > 1 ? ` in ${pagine} pagine` : '') +
          (trovate.length > MASSIMO ? ` · mostro i ${MASSIMO} più recenti: aggiungi una parola per restringere` : '');
        for (const v of trovate.slice(0, MASSIMO)) {
          const primo = puntoMigliore(v.piegato, parole);
          const b = h('button', 'voce-ricerca');
          const dove = h('span', 'dove-ricerca', v.titolo);
          if (v.etichetta) dove.append(h('span', 'etichetta-ricerca', ` · ${v.etichetta}`));
          const testo = h('span', 'estratto-ricerca');
          testo.append(...evidenzia(estratto(v.testo, v.da[primo]), parole));
          b.append(dove, testo);
          b.onclick = () => {
            scelta = { ...v, posizione: v.da[primo] };
            b.closest('dialog')?.close();
          };
          lista.append(b);
        }
      };

      campo.addEventListener('input', () => {
        clearTimeout(attesa);
        attesa = setTimeout(mostra, ATTESA);
      });
      campo.addEventListener('keydown', e => {
        if (e.key !== 'Enter' || e.isComposing) return;
        e.preventDefault();
        clearTimeout(attesa);
        mostra();
        lista.querySelector('.voce-ricerca')?.focus();
      });

      const finestra = agenda.ui.finestra({ titolo: 'Cerca', corpo });
      campo.select();
      stato.textContent = 'Preparo la ricerca…';
      agenda.testi
        .raccogli()
        .then(v => {
          voci = v;
          mostra();
        })
        .catch(e => {
          stato.textContent = `La ricerca non è riuscita: ${e.message}`;
          console.error('[skill ricerca] indice:', e);
        });
      await finestra;
      if (scelta) await agenda.testi.mostra(scelta, scelta.posizione);
    }

    agenda.strumento({ id: 'cerca', titolo: 'Cerca nel testo scritto (Ctrl+F)', icona: LENTE, tipo: 'azione', ordine: -10, azione: apri });
    agenda.voceMenu({ id: 'cerca', etichetta: 'Cerca…', ordine: 5, azione: apri });
    addEventListener('keydown', e => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'f') return;
      e.preventDefault();
      apri();
    });
  },
};
