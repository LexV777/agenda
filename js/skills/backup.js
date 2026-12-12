// Skill «Backup»: tutta l'agenda in un file, cifrato, e ritorno.
// I dati vivono sui dispositivi: il backup è una copia di sicurezza in più. Ogni 14 giorni l'agenda lo ricorda.
//
// Il file è cifrato come quello su Drive (AES-GCM 256, chiave da una frase segreta con PBKDF2-SHA256): chi lo trova
// in Download o in una mail non lo legge. Con la sincronizzazione collegata si usa la sua chiave, quindi la stessa
// frase di Drive e nessuna domanda; senza, la frase si sceglie al momento. Il ripristino chiede la frase (se non è
// quella di Drive) e apre anche i backup vecchi, in chiaro.

import { cifra, decifra, chiaveDa, intestazione, FraseSbagliata } from './sincronizzazione.js';

const GIORNI_PROMEMORIA = 14;
const ITERAZIONI = 600000; // come la sincronizzazione

export default {
  id: 'backup',
  nome: 'Backup',
  descrizione: "Salva tutta l'agenda in un file cifrato e la ripristina. Ogni due settimane ricorda di farlo.",
  versione: '1.1.0',

  installa(agenda) {
    const { h } = agenda;
    const uguali = (a, b) => a?.length === b?.length && a.every((x, i) => x === b[i]);
    const pagine = n => (n === 1 ? '1 pagina scritta' : `${n} pagine scritte`);

    /** La chiave della sincronizzazione (stessa frase di Drive), se è collegata: si usa, ma resta chiusa. */
    async function chiaveDiDrive() {
      const [k] = await agenda.leggiElenco('chiave-cifratura');
      return k?.chiave instanceof CryptoKey ? { chiave: k.chiave, sale: k.sale, iterazioni: k.iterazioni, diDrive: true } : null;
    }

    function campoFrase(segnaposto, completamento) {
      const c = h('input', 'campo-sincro');
      c.type = 'password';
      c.autocomplete = completamento;
      c.spellcheck = false;
      c.setAttribute('autocapitalize', 'off');
      c.placeholder = segnaposto;
      return c;
    }

    function riga(etichetta, campo) {
      const l = h('label', 'campo-impostazione');
      l.append(h('span', 'etichetta', etichetta), campo);
      return l;
    }

    /** Chiede una frase: nuova (due volte) per chiudere un backup, o quella di un backup da aprire. */
    async function chiediFrase({ nuova, errore = '', perche = '' }) {
      const corpo = h('div', 'modulo sincro');
      const prima = campoFrase(nuova ? 'almeno 12 caratteri' : 'la frase del backup', nuova ? 'new-password' : 'current-password');
      const seconda = nuova ? campoFrase('di nuovo', 'new-password') : null;
      const mostra = h('input');
      mostra.type = 'checkbox';
      const rigaMostra = h('label', 'mostra-sincro');
      rigaMostra.append(mostra, h('span', null, 'Mostra la frase'));
      const resa = h('p', 'resa-sincro');
      if (nuova) {
        corpo.append(
          h('p', null, `${perche}Il backup si chiude con una frase segreta: almeno 12 caratteri, meglio quattro o cinque parole a caso.`),
          h('p', 'nota-sincro', 'Con la sincronizzazione con Drive collegata, i backup usano da soli la sua frase e non la chiedono.'),
          h(
            'p',
            'avvertenza-sincro',
            'Senza la frase il backup non si apre e nessuno lo può recuperare. Scrivila in un posto sicuro, non in questa agenda.',
          ),
          riga('Frase segreta', prima),
          riga('Ripetila', seconda),
        );
      } else {
        corpo.append(
          h('p', null, 'Il backup è cifrato: scrivi la sua frase segreta (quella di Drive, se era collegata quando lo hai fatto).'),
          riga('Frase segreta', prima),
        );
      }
      corpo.append(rigaMostra, resa);
      if (errore) {
        resa.textContent = errore;
        resa.classList.add('errore-sincro');
      }

      const esito = agenda.ui.finestra({
        titolo: nuova ? 'Frase del backup' : 'Apri il backup',
        corpo,
        pulsanti: [
          { etichetta: 'Annulla', valore: false },
          { etichetta: 'Continua', valore: true, primario: true },
        ],
      });
      const continua = corpo.closest('dialog')?.querySelector('footer .primario');
      const valida = () => (nuova ? prima.value.trim().length >= 12 && prima.value === seconda.value : prima.value.length > 0);
      const aggiorna = () => {
        if (continua) continua.disabled = !valida();
        if (!nuova) return;
        if (prima.value && prima.value.trim().length < 12) resa.textContent = `Ancora ${12 - prima.value.trim().length} caratteri.`;
        else if (seconda.value && prima.value !== seconda.value) resa.textContent = 'Le due frasi non sono uguali.';
        else resa.textContent = '';
        resa.classList.remove('errore-sincro');
      };
      for (const c of [prima, seconda].filter(Boolean)) {
        c.addEventListener('input', aggiorna);
        c.addEventListener('keydown', e => {
          if (e.key !== 'Enter' || e.isComposing) return;
          e.preventDefault();
          if (valida()) continua?.click();
          else if (c === prima && seconda) seconda.focus();
        });
      }
      mostra.addEventListener('change', () => {
        for (const c of [prima, seconda].filter(Boolean)) c.type = mostra.checked ? 'text' : 'password';
      });
      if (continua) continua.disabled = true;
      setTimeout(() => prima.focus(), 0);
      return (await esito) ? prima.value : null;
    }

    /** La chiave per chiudere un backup: quella di Drive o una frase nuova. null se si annulla. */
    async function chiavePerCifrare(perche = '') {
      const diDrive = await chiaveDiDrive();
      if (diDrive) return diDrive;
      const frase = await chiediFrase({ nuova: true, perche });
      if (frase == null) return null;
      agenda.ui.avviso('Preparo la chiave…', { durata: 2500 });
      const sale = crypto.getRandomValues(new Uint8Array(16));
      return { chiave: await chiaveDa(frase, sale, ITERAZIONI), sale, iterazioni: ITERAZIONI, diDrive: false };
    }

    async function creaFile(k, suffisso = '') {
      const dati = await agenda.dati.esporta();
      const nome = `agenda-backup-${agenda.cal.oggiISO()}${suffisso}-cifrato.json`;
      const testo = await cifra(dati, k.chiave, k.sale, k.iterazioni);
      return { dati, file: new File([testo], nome, { type: 'application/json' }) };
    }

    const conQualeFrase = k => (k.diDrive ? 'Si apre con la frase segreta di Drive.' : 'Si apre con la frase che hai scelto ora.');

    function scarica(file) {
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 20000);
    }

    async function esporta() {
      const k = await chiavePerCifrare();
      if (!k) return;
      const { dati, file } = await creaFile(k);
      scarica(file);
      await agenda.impostazioni.scrivi('backup.ultimo', Date.now());
      agenda.ui.avviso(`Backup cifrato salvato in Download: ${file.name} (${pagine(dati.pagine.length)}). ${conQualeFrase(k)}`, { durata: 9000 });
    }

    async function invia() {
      const k = await chiavePerCifrare();
      if (!k) return;
      const { file } = await creaFile(k);
      try {
        await navigator.share({ files: [file], title: 'Backup agenda (cifrato)' });
        await agenda.impostazioni.scrivi('backup.ultimo', Date.now());
      } catch (e) {
        if (e.name !== 'AbortError') throw e;
      }
    }

    function scegliFile() {
      return new Promise(ok => {
        const campo = document.createElement('input');
        campo.type = 'file';
        campo.accept = '.json,application/json';
        campo.onchange = () => ok(campo.files[0] || null);
        campo.oncancel = () => ok(null);
        campo.click();
      });
    }

    /** Apre un backup cifrato: prima con la chiave di Drive (se è la stessa), poi chiede la frase finché lo apre. */
    async function apriCifrato(contenuto) {
      const { sale, iterazioni } = intestazione(contenuto);
      const diDrive = await chiaveDiDrive();
      if (diDrive && diDrive.iterazioni === iterazioni && uguali(diDrive.sale, sale)) {
        try {
          return { dati: await decifra(contenuto, diDrive.chiave), chiave: diDrive };
        } catch (e) {
          if (!(e instanceof FraseSbagliata)) throw e;
        }
      }
      let errore = '';
      for (;;) {
        const frase = await chiediFrase({ nuova: false, errore });
        if (frase == null) return null;
        agenda.ui.avviso('Apro il backup…', { durata: 2500 });
        const chiave = await chiaveDa(frase, sale, iterazioni);
        try {
          return { dati: await decifra(contenuto, chiave), chiave: { chiave, sale, iterazioni, diDrive: false } };
        } catch (e) {
          if (!(e instanceof FraseSbagliata)) throw e;
          errore = 'Questa frase non apre il backup. Riprova (attenzione a maiuscole e spazi).';
        }
      }
    }

    async function importa() {
      const f = await scegliFile();
      if (!f) return;
      const contenuto = await f.text();
      let dati;
      try {
        dati = JSON.parse(contenuto);
      } catch {
        agenda.ui.avviso('Questo file non è un backup leggibile.');
        return;
      }
      let chiaveDelFile = null;
      if (dati?.formato === 'agenda-cifrata') {
        let aperto;
        try {
          aperto = await apriCifrato(contenuto);
        } catch {
          agenda.ui.avviso('Questo file cifrato non è un backup che si può aprire.');
          return;
        }
        if (!aperto) return;
        ({ dati, chiave: chiaveDelFile } = aperto);
      }
      if (dati?.formato !== 'agenda-tablet' || !Array.isArray(dati.pagine)) {
        agenda.ui.avviso('Questo file non è un backup di questa agenda.');
        return;
      }
      const quando = dati.esportato ? new Date(dati.esportato).toLocaleString('it-IT', { dateStyle: 'long', timeStyle: 'short' }) : 'data sconosciuta';
      const attuali = await agenda.dati.conta();
      const ok = await agenda.ui.conferma(
        `Il backup del ${quando} contiene ${pagine(dati.pagine.length)} e sostituisce tutto quello che c'è adesso (${pagine(attuali)}). ` +
          (attuali ? "Prima scarico una copia di sicurezza dell'agenda attuale, cifrata." : ''),
        { titolo: 'Importa backup', si: 'Importa' },
      );
      if (!ok) return;
      if (attuali) {
        // la copia di quello che c'è si chiude con la chiave di Drive, o con quella del backup appena aperto
        const k = (await chiaveDiDrive()) || chiaveDelFile || (await chiavePerCifrare("Prima di importare scarico una copia dell'agenda attuale. "));
        if (!k) {
          agenda.ui.avviso('Import annullato: senza la copia di sicurezza non sostituisco niente.');
          return;
        }
        scarica((await creaFile(k, '-prima-di-importare')).file);
      }
      const n = await agenda.dati.importa(dati);
      sessionStorage.setItem('agenda-avviso', `Backup importato: ${pagine(n)}.`);
      location.reload();
    }

    agenda.voceMenu({ id: 'esporta', gruppo: 'Backup', etichetta: 'Esporta backup (file cifrato)', ordine: 10, azione: esporta });
    const prova = new File(['{}'], 'prova.json', { type: 'application/json' });
    if (navigator.canShare?.({ files: [prova] })) {
      agenda.voceMenu({ id: 'invia', gruppo: 'Backup', etichetta: 'Invia backup… (Drive, mail)', ordine: 11, azione: invia });
    }
    agenda.voceMenu({ id: 'importa', gruppo: 'Backup', etichetta: 'Importa backup…', ordine: 12, azione: importa });

    agenda.aggancia('avvio', async () => {
      const ultimo = agenda.impostazioni.leggi('backup.ultimo') || 0;
      if (Date.now() - ultimo < GIORNI_PROMEMORIA * 864e5) return;
      if (!(await agenda.dati.conta())) return;
      const testo = ultimo ? `L'ultimo backup è di ${Math.floor((Date.now() - ultimo) / 864e5)} giorni fa.` : "Non hai ancora fatto un backup dell'agenda.";
      agenda.ui.avviso(testo, { azione: { etichetta: 'Fallo ora', fn: esporta }, durata: 12000 });
    });
  },
};
