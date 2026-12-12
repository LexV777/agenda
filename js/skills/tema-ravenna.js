// Skill «Stile Ravenna»: un altro aspetto per l'agenda, con colori e caratteri dello stile Ravenna
// (verde, arancio, lime e ardesia; Eina per titoli e scrittura, Montserrat per le etichette).
//
// Non tocca le pagine né i dati: carica css/tema-ravenna.css, che vale quando <html data-tema="ravenna">.
// Cambia solo colori e caratteri, mai le misure, quindi righe e inchiostro a mano restano al loro posto.
// Dal menu ☰ → Aspetto si passa da carta a Ravenna e ritorno; con la skill spenta resta l'agenda di carta.

const FOGLIO = 'css/tema-ravenna.css';
const CARATTERI = ['400 1em Eina03', '600 1em Eina03', '700 1em Eina03', '800 1em Montserrat'];

export default {
  id: 'tema-ravenna',
  nome: 'Stile Ravenna',
  descrizione: 'Colori e caratteri dello stile Ravenna: verde, arancio e ardesia, Eina e Montserrat. Dal menu si torna alla carta.',
  versione: '1.0.0',

  installa(agenda) {
    const radice = document.documentElement;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = FOGLIO;
    const caricato = new Promise(ok => {
      link.onload = ok;
      link.onerror = () => {
        console.warn(`Stile Ravenna: ${FOGLIO} non si carica`);
        ok();
      };
    });
    document.head.append(link);

    agenda.impostazione({ id: 'temaRavenna', etichetta: 'Stile Ravenna (colori e caratteri)', tipo: 'sìno', predefinito: true });
    const attivo = () => agenda.impostazioni.leggi('temaRavenna') !== false;
    const applica = () => {
      if (attivo()) radice.dataset.tema = 'ravenna';
      else delete radice.dataset.tema;
    };
    applica();

    agenda.aggancia('impostazioni:cambiate', id => {
      if (id === 'temaRavenna') applica();
    });

    agenda.voceMenu({
      id: 'cambia-aspetto',
      gruppo: 'Aspetto',
      etichetta: 'Carta ↔ Ravenna',
      azione: () => agenda.impostazioni.scrivi('temaRavenna', !attivo()),
    });

    // prima di aprire il libro: foglio di stile e caratteri pronti, così la prima pagina non cambia sotto gli occhi
    agenda.aggancia('avvio', async () => {
      await caricato;
      if (attivo()) await Promise.all(CARATTERI.map(f => document.fonts.load(f).catch(() => null)));
    });
  },
};
