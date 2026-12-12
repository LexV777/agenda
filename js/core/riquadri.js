// I riquadri: spazi che una pagina lascia alle skill per scriverci dentro (es. le priorità in testa al giorno).
// Chi disegna la pagina decide dove stanno con disegnaRiquadri(posto, contesto); chi li riempie si registra
// con agenda.riquadro(posto, { ordine, disegna(el, contesto) }).
//
// La differenza con la fascia: la fascia mostra promemoria che vengono da altre pagine, un riquadro è un pezzo
// di pagina su cui si scrive. I suoi dati li tiene la skill che lo disegna, di solito in un record suo.
//
// Posti offerti dalle pagine di base:
//   'giorno'     pagina del giorno, sotto la fascia             contesto { iso, pagina }
//   'settimana'  doppia pagina, in cima alla casella delle note   contesto { settimana, pagina }
// Posti offerti da altre skill:
//   'persona'    scheda di una persona nella rubrica (finestra)  contesto { nome, record }

import { registro, segnalaErrore } from './registro.js';

/** Disegna tutti i riquadri di un posto; risolve col contenitore (nascosto se nessuno ha messo niente). */
export async function disegnaRiquadri(agenda, posto, contesto = {}) {
  const box = document.createElement('div');
  box.className = `riquadri riquadri-${posto}`;
  const scelti = registro.riquadri.filter(r => r.posto === posto).sort((a, b) => a.ordine - b.ordine);
  await Promise.all(
    scelti.map(async r => {
      const el = document.createElement('div');
      el.className = 'riquadro';
      box.append(el);
      try {
        await r.disegna(el, contesto);
      } catch (e) {
        el.replaceChildren();
        segnalaErrore(r.skill, `riquadro «${posto}»`, e);
      }
      if (!el.childElementCount) el.remove();
    }),
  );
  box.hidden = box.childElementCount === 0;
  return box;
}
