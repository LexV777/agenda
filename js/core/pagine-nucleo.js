// Le pagine che il libro ha sempre: copertina, retrocopertina e pagina di note
// (le note riempiono anche i buchi, così le doppie pagine restano affiancate).

import { h } from './ui.js';

export function registraPagineNucleo(agenda) {
  agenda.tipoPagina('copertina', {
    disegna(el, pagina) {
      const nome = agenda.impostazioni.leggi('proprietario');
      el.append(h('div', 'cornice'), h('div', 'elastico'), h('div', 'cop-titolo', 'Agenda'), h('div', 'cop-anno', String(pagina.anno)));
      if (nome) el.append(h('div', 'cop-nome', nome));
      const apri = h('button', 'cop-apri', 'Apri');
      apri.onclick = () => agenda.libro.gira(1);
      el.append(apri);
    },
  });

  agenda.tipoPagina('retrocopertina', {
    disegna(el) {
      el.append(h('div', 'cornice'), h('div', 'elastico'));
    },
  });

  agenda.cercabile('note:', { etichetta: campo => (campo === 'testo' ? 'note' : '') });

  agenda.tipoPagina('note', {
    disegna(el, pagina, rec) {
      const testa = h('header', 'testata-note');
      testa.append(h('span', 'titolo-note', 'Note'));
      if (pagina.sottotitolo) testa.append(h('span', 'sottotitolo-note', pagina.sottotitolo));
      el.append(testa, agenda.testo(pagina, rec, 'testo', { multiriga: true, classe: 'righe' }));
    },
  });
}
