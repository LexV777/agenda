// Skill «Backup»: tutta l'agenda in un file .json, e ritorno.
// I dati vivono solo sul tablet: il backup è l'unica copia di sicurezza. Ogni 14 giorni l'agenda lo ricorda.

const GIORNI_PROMEMORIA = 14;

export default {
  id: 'backup',
  nome: 'Backup',
  descrizione: "Salva tutta l'agenda in un file e la ripristina. Ogni due settimane ricorda di farlo.",
  versione: '1.0.0',

  installa(agenda) {
    async function creaFile(suffisso = '') {
      const dati = await agenda.dati.esporta();
      const nome = `agenda-backup-${agenda.cal.oggiISO()}${suffisso}.json`;
      return { dati, file: new File([JSON.stringify(dati)], nome, { type: 'application/json' }) };
    }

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
      const { dati, file } = await creaFile();
      scarica(file);
      await agenda.impostazioni.scrivi('backup.ultimo', Date.now());
      agenda.ui.avviso(`Backup salvato in Download: ${file.name} (${dati.pagine.length} pagine scritte).`, { durata: 7000 });
    }

    async function invia() {
      const { file } = await creaFile();
      try {
        await navigator.share({ files: [file], title: 'Backup agenda' });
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

    async function importa() {
      const f = await scegliFile();
      if (!f) return;
      let dati;
      try {
        dati = JSON.parse(await f.text());
      } catch {
        agenda.ui.avviso('Questo file non è un backup leggibile.');
        return;
      }
      if (dati?.formato !== 'agenda-tablet' || !Array.isArray(dati.pagine)) {
        agenda.ui.avviso('Questo file non è un backup di questa agenda.');
        return;
      }
      const quando = dati.esportato ? new Date(dati.esportato).toLocaleString('it-IT', { dateStyle: 'long', timeStyle: 'short' }) : 'data sconosciuta';
      const attuali = await agenda.dati.conta();
      const ok = await agenda.ui.conferma(
        `Il backup del ${quando} contiene ${dati.pagine.length} pagine scritte e sostituisce tutto quello che c'è adesso (${attuali} pagine). ` +
          (attuali ? "Prima scarico una copia di sicurezza dell'agenda attuale." : ''),
        { titolo: 'Importa backup', si: 'Importa' },
      );
      if (!ok) return;
      if (attuali) scarica((await creaFile('-prima-di-importare')).file);
      const n = await agenda.dati.importa(dati);
      sessionStorage.setItem('agenda-avviso', `Backup importato: ${n} pagine.`);
      location.reload();
    }

    agenda.voceMenu({ id: 'esporta', gruppo: 'Backup', etichetta: 'Esporta backup (file)', ordine: 10, azione: esporta });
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
