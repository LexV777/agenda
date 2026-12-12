// Campi di scrittura legati alla memoria: quello che si digita resta sulla pagina.
// Le skill li usano per non dover pensare al salvataggio.

import * as store from './store.js';

// I campi disegnati, per record: anche quelli delle pagine pronte ma non in vista, che il libro tiene da parte.
// Riferimenti deboli, così una pagina chiusa per sempre non resta in memoria per colpa di questo elenco.
const disegnati = new Map(); // id del record -> Set di WeakRef ai campi

function ricorda(el) {
  const id = el.dataset.record;
  let insieme = disegnati.get(id);
  if (!insieme) disegnati.set(id, (insieme = new Set()));
  if (insieme.size > 40) for (const r of insieme) if (!r.deref()) insieme.delete(r);
  insieme.add(new WeakRef(el));
}

/**
 * Una riga (input) o un blocco a righe (textarea) che salva in rec.campi[campo].
 * Nelle righe singole «Invio» porta alla riga successiva della stessa pagina, come andare a capo sulla carta.
 */
export function campoTesto(pagina, rec, campo, { multiriga = false, classe = '', segnaposto = '' } = {}) {
  const el = document.createElement(multiriga ? 'textarea' : 'input');
  if (!multiriga) {
    el.type = 'text';
    el.enterKeyHint = 'next';
  }
  if (classe) el.className = classe;
  if (segnaposto) el.placeholder = segnaposto;
  el.autocomplete = 'off';
  el.setAttribute('autocapitalize', 'sentences');
  el.dataset.record = pagina.id;
  el.dataset.campo = campo;
  el.value = rec.campi?.[campo] ?? '';
  ricorda(el);
  el.addEventListener('input', () => {
    const v = el.value;
    store.modificaPagina(pagina.id, r => {
      r.campi ??= {};
      if (v) r.campi[campo] = v;
      else delete r.campi[campo];
    });
  });
  if (!multiriga) {
    el.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      const righe = [...(el.closest('.pagina')?.querySelectorAll('input.riga-testo') ?? [])];
      const prossima = righe[righe.indexOf(el) + 1];
      if (prossima) prossima.focus();
      else el.blur();
    });
  }
  return el;
}

/**
 * Scrive un campo da fuori (es. un'annotazione veloce): salva e aggiorna i campi già disegnati di quel record,
 * così chi poi scrive sulla pagina aperta non riporta indietro il testo vecchio.
 */
export async function scriviCampo(id, campo, valore) {
  await store.aggiornaPagina(id, r => {
    r.campi ??= {};
    if (valore === '' || valore === false || valore == null) delete r.campi[campo];
    else r.campi[campo] = valore;
  });
  const insieme = disegnati.get(id);
  for (const r of insieme || []) {
    const el = r.deref();
    if (!el) {
      insieme.delete(r);
      continue;
    }
    if (el.dataset.campo !== campo) continue;
    if (el.type === 'checkbox') el.checked = !!valore;
    else el.value = valore ?? '';
  }
}

/** Una casella da spuntare che salva true/assente in rec.campi[campo]. */
export function campoSpunta(pagina, rec, campo, { classe = 'spunta' } = {}) {
  const el = document.createElement('input');
  el.type = 'checkbox';
  el.className = classe;
  el.dataset.record = pagina.id;
  el.dataset.campo = campo;
  el.checked = !!rec.campi?.[campo];
  ricorda(el);
  el.addEventListener('change', () => {
    store.modificaPagina(pagina.id, r => {
      r.campi ??= {};
      if (el.checked) r.campi[campo] = true;
      else delete r.campi[campo];
    });
  });
  return el;
}
