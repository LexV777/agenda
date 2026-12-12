// Skill «Messaggio vocale»: un bottone col microfono, sopra il «+». Si parla come a una segretaria («domani alle 10
// dentista; giovedì chiamare Mario Bianchi per il preventivo; il numero di Laura Neri è 333 1234567») e l'agenda
// mette ogni cosa al suo posto e nella sua forma: un appuntamento sulla riga della sua ora, una cosa da fare tra le
// cose da fare, un numero nella scheda della persona, un incontro nella sua scheda.
//
// Come funziona:
//  1. la voce la trascrive il dispositivo: il riconoscimento vocale del browser (bottone «Parla») o il microfono
//     della tastiera. Il testo si può correggere a mano prima di mandarlo;
//  2. il testo va a un modello linguistico (Claude di Anthropic, MODELLO qui sotto) con la data di oggi, i posti e le
//     schede che questa agenda sa riempire e i nomi già in rubrica e nei progetti. La risposta torna in una forma
//     fissa (output strutturato: uno schema JSON fatto con i posti di questa agenda) e si ricontrolla qui;
//  3. l'elenco si mostra: di ogni riga si cambiano giorno, ora, posto e testo, e ogni cosa si può togliere.
//     Si scrive solo dopo «Scrivi in agenda».
//
// I posti non li decide questa skill: sono le destinazioni che le pagine dichiarano (agenda.destinazione: ore, da
// fare, priorità, note, casella della settimana) e le schede che le altre skill sanno compilare (agenda.scheda:
// rubrica, progetti, incontri). Scrive sempre la skill padrona del dato, con le sue regole. Una skill nuova che
// dichiara un posto o una scheda entra da sola nei messaggi vocali.
//
// La chiave API di Anthropic sta solo su questo dispositivo («locale.voce.chiave»): non va nel backup, non si
// sincronizza e non è nel codice pubblicato. La chiamata va dal browser direttamente ad api.anthropic.com con l'SDK
// ufficiale (js/vendor/anthropic-sdk.js, caricato solo quando serve).

const MODELLO = 'claude-haiku-5-5';
const CHIAVE = 'locale.voce.chiave';
const SDK = '../vendor/anthropic-sdk.js';
const FORMA_DATA = /^\d{4}-\d{2}-\d{2}$/;
const FORMA_ORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const GIORNI_INDIETRO = 7; // nel calendario dato al modello: gli incontri di ieri o di lunedì scorso
const GIORNI_AVANTI = 63;
const ICONA =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5.5 10.5a6.5 6.5 0 0 0 13 0M12 17v4M8.5 21h7"/></svg>';

const STRUTTURA = `Sei l'assistente di un'agenda di carta digitale, in italiano. L'utente ti detta un messaggio a voce: il testo viene da un riconoscimento vocale, quindi può avere parole sbagliate e poca punteggiatura. Dividi il messaggio nelle singole cose che contiene e di' dove va ognuna nell'agenda, scritta come la scriverebbe lui a mano.

Come si leggono le date (usa il calendario qui sotto, non fare i conti a memoria):
- «lunedì», «venerdì», «venerdì prossimo», «questo venerdì»: il primo giorno con quel nome dopo oggi (mai oggi stesso).
- «la settimana prossima» senza un giorno: il lunedì della settimana prossima.
- «fra tre giorni», «fra due settimane»: contando da oggi. «Il 15»: il prossimo giorno 15 da oggi in poi.
- «ieri», «l'altro ieri», «lunedì scorso»: nel passato (servono per gli incontri già avvenuti).
- Ore: «alle 3», «alle 5» senza dire mattina sono del pomeriggio (15:00, 17:00); «alle 8 di sera» è 20:00; «mezzogiorno» 12:00; «e mezza» :30, «e un quarto» :15, «meno un quarto» :45 dell'ora prima.

Regole:
1. Ogni informazione va in un posto solo: non ripetere la stessa cosa in due posti. Un impegno con una persona è una riga del giorno, non una scheda della persona. La scheda di una persona serve solo per i suoi dati (telefono, email, compleanno…) o per una cosa da ricordare su di lei.
2. Il testo di una riga è breve, come scritto a mano in agenda: comincia con la maiuscola, senza le parole che dicono il giorno e l'ora (stanno in «giorno» e «ora») e senza «devo», «ricordami di», «metti in agenda».
3. Nel testo delle righe una persona si scrive con @ attaccato al nome: @Laura Neri (come è in rubrica, se c'è). Un progetto già scritto si nomina con #: #cucina.
4. Per aggiornare una scheda che c'è già metti il suo «rif» e compila solo i campi che il messaggio dice; per una scheda nuova «rif» è "". I campi non detti sono "" (o una lista vuota).
5. «giorno» è sempre AAAA-MM-GG: se il messaggio non lo dice, oggi. «ora» è HH:MM a 24 ore, o "" se non è detta. Un appuntamento senza ora non esiste: senza ora è una cosa da fare.
6. Non inventare niente. Correggi una parola trascritta male solo se sei sicuro (per esempio un nome che è in rubrica scritto in un altro modo). Quello che non capisci o che è ambiguo scrivilo in «dubbi», breve, in italiano e rivolto all'utente; se è tutto chiaro «dubbi» è "".
7. Se il messaggio non ha niente da mettere in agenda, lascia le liste vuote e spiegalo in «dubbi».`;

/**
 * Il testo detto finora, da tutti i risultati del riconoscimento vocale (si rifà a ogni evento): i pezzi finali e poi
 * quello ancora provvisorio. Su Android un risultato finale può ripetere i precedenti e aggiungere il nuovo («ciao» →
 * «ciao come stai»): allora prende il posto di quello che c'era invece di accodarsi.
 */
export function trascrizione(risultati) {
  let finale = '';
  let provvisorio = '';
  for (let i = 0; i < risultati.length; i++) {
    const pezzo = String(risultati[i][0]?.transcript ?? '').trim();
    if (!pezzo) continue;
    if (!risultati[i].isFinal) provvisorio = `${provvisorio} ${pezzo}`.trim();
    else if (finale && pezzo.toLowerCase().startsWith(finale.toLowerCase())) finale = pezzo;
    else finale = `${finale} ${pezzo}`.trim();
  }
  return [finale, provvisorio].filter(Boolean).join(' ');
}

export default {
  id: 'messaggio-vocale',
  nome: 'Messaggio vocale',
  descrizione: "Un bottone col microfono: detti un messaggio, un modello linguistico lo divide e propone dove va ogni cosa (ore, da fare, rubrica, progetti, incontri); scrivi dopo aver controllato.",
  versione: '1.0.0',

  installa(agenda) {
    const { cal, h } = agenda;
    const Riconoscitore = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;

    const chiave = () => String(agenda.impostazioni.leggi(CHIAVE) || '').trim();
    const dataVera = s => FORMA_DATA.test(s) && cal.dataISO(cal.daISO(s)) === s;

    function quandoDetto(iso) {
      const n = Math.round((cal.daISO(iso) - cal.daISO(cal.oggiISO())) / 864e5);
      const parola = { 0: 'oggi', 1: 'domani', 2: 'dopodomani', [-1]: 'ieri' }[n];
      const titolo = cal.titoloGiorno(cal.daISO(iso));
      return parola ? `${parola}, ${titolo}` : titolo;
    }
    /** Un valore di una scheda come lo si legge: le date a parole, le liste con il punto in mezzo. */
    function leggibile(v) {
      if (Array.isArray(v)) return v.join(' · ');
      const senzaAnno = /^(?:0000-)?(\d{2})-(\d{2})$/.exec(v); // un compleanno senza l'anno
      if (senzaAnno) return `${Number(senzaAnno[2])} ${cal.MESI[Number(senzaAnno[1]) - 1]}`;
      if (dataVera(v)) return quandoDetto(v);
      return v;
    }

    // ---------- che cosa si chiede al modello ----------

    /** Il calendario intorno a oggi, una riga per giorno: il modello legge le date qui invece di contarle. */
    function calendario() {
      const oggi = cal.oggi();
      const righe = [];
      for (let n = -GIORNI_INDIETRO; n <= GIORNI_AVANTI; n++) {
        const d = cal.piuGiorni(oggi, n);
        const segno = { 0: ' (oggi)', 1: ' (domani)', [-1]: ' (ieri)' }[n] || '';
        righe.push(`${cal.dataISO(d)} ${cal.GIORNI[cal.giornoSettimana(d)]}${segno}`);
      }
      return righe.join('\n');
    }

    /** Le istruzioni di sistema: la struttura fissa, poi oggi, i posti, le schede e i nomi che ci sono già. */
    function istruzioni({ destinazioni, elenchi }) {
      const adesso = new Date();
      const ora = `${String(adesso.getHours()).padStart(2, '0')}:${String(adesso.getMinutes()).padStart(2, '0')}`;
      const posti = destinazioni
        .map(d => `- ${d.id} («${d.etichetta}»): ${d.descrizione || d.etichetta}${d.conOra ? ' (serve l\'ora)' : ''}`)
        .join('\n');
      const schede = elenchi
        .map(({ s, gia }) => {
          const campi = s.campi.map(c => `  - ${c.id}: ${c.spiega}${c.elenco ? ' (lista)' : ''}`).join('\n');
          const scritte = gia.length
            ? `  Già scritte (rif: nome):\n${gia.map(x => `  ${x.ref}: ${x.titolo}${x.nota ? ` (${x.nota})` : ''}`).join('\n')}`
            : '  Non ce n\'è ancora nessuna.';
          return `- «${s.id}» (${s.etichetta}): ${s.descrizione || s.etichetta}. Campi:\n${campi}\n${scritte}`;
        })
        .join('\n');
      return [
        STRUTTURA,
        `Oggi è ${cal.titoloGiorno(cal.oggi())} (${cal.oggiISO()}), sono le ${ora}.`,
        `Calendario (data e giorno della settimana):\n${calendario()}`,
        `Righe di un giorno («righe»: posto, giorno, ora, testo). I posti:\n${posti}`,
        schede ? `Schede (una lista per tipo):\n${schede}` : 'Non ci sono schede da compilare: usa solo le righe.',
      ].join('\n\n');
    }

    /** Lo schema della risposta, fatto con i posti e le schede di questa agenda. Tutti i campi ci sono sempre. */
    function forma(destinazioni, schede) {
      const testo = spiega => ({ type: 'string', description: spiega });
      const properties = {
        righe: {
          type: 'array',
          description: 'Le righe da scrivere nei giorni',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['posto', 'giorno', 'ora', 'testo'],
            properties: {
              posto: { type: 'string', enum: destinazioni.map(d => d.id) },
              giorno: testo('AAAA-MM-GG'),
              ora: testo('HH:MM a 24 ore, o "" se non è detta'),
              testo: testo('la riga come scritta a mano in agenda'),
            },
          },
        },
      };
      for (const s of schede) {
        const campi = Object.fromEntries(
          s.campi.map(c => [c.id, c.elenco ? { type: 'array', items: { type: 'string' }, description: c.spiega } : testo(c.spiega)]),
        );
        properties[s.id] = {
          type: 'array',
          description: s.descrizione || s.etichetta,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['rif', ...s.campi.map(c => c.id)],
            properties: { rif: testo('il rif di una scheda già scritta da aggiornare, o "" per una nuova'), ...campi },
          },
        };
      }
      properties.dubbi = testo('cosa non è chiaro, rivolto all\'utente, o ""');
      return { type: 'object', additionalProperties: false, required: Object.keys(properties), properties };
    }

    /** La risposta del modello ricontrollata: posti e rif che esistono, date vere, niente righe vuote. */
    function normalizza(uscita, { destinazioni, schede, riferimenti }) {
      const voci = [];
      const senzaOra = destinazioni.find(d => !d.conOra) || destinazioni[0];
      for (const r of Array.isArray(uscita?.righe) ? uscita.righe : []) {
        const testo = String(r?.testo ?? '').trim();
        if (!testo || !senzaOra) continue;
        const giorno = String(r?.giorno ?? '').trim();
        const ora = String(r?.ora ?? '').trim();
        voci.push({
          tipo: 'riga',
          dest: destinazioni.find(d => d.id === r?.posto) || senzaOra,
          iso: dataVera(giorno) ? giorno : cal.oggiISO(),
          ora: FORMA_ORA.test(ora) ? ora : '',
          testo,
          tieni: true,
        });
      }
      for (const s of schede) {
        for (const x of Array.isArray(uscita?.[s.id]) ? uscita[s.id] : []) {
          const valori = {};
          for (const c of s.campi) {
            const v = x?.[c.id];
            if (c.elenco) {
              const lista = (Array.isArray(v) ? v : []).map(e => String(e ?? '').trim()).filter(Boolean);
              if (lista.length) valori[c.id] = lista;
            } else if (String(v ?? '').trim()) valori[c.id] = String(v).trim();
          }
          if (!Object.keys(valori).length) continue;
          const gia = riferimenti.get(String(x?.rif ?? '').trim());
          // la skill padrona dice cosa scriverà davvero: la scheda giusta (anche ritrovata per nome) e i valori che cambiano
          const pronta = s.prepara ? s.prepara({ rif: gia?.scheda === s.id ? gia.rif : null, valori }) : { rif: gia?.scheda === s.id ? gia.rif : null, valori };
          if (!pronta || !Object.keys(pronta.valori || {}).length) continue;
          const titolo = pronta.rif ? [...riferimenti.values()].find(r => r.scheda === s.id && r.rif === pronta.rif)?.titolo : null;
          voci.push({ tipo: 'scheda', scheda: s, rif: pronta.rif ?? null, titolo: titolo || s.titolo?.(pronta.valori) || s.etichetta, valori: pronta.valori, tieni: true });
        }
      }
      return { voci, dubbi: String(uscita?.dubbi ?? '').trim() };
    }

    function spiegaErrore(e, A) {
      const detto = e?.error?.error?.message; // il messaggio di Anthropic, quando c'è
      const coda = detto ? `: ${detto}` : '.';
      if (e instanceof A.AuthenticationError) return 'La chiave API non è valida, o è stata revocata: controllala o mettine una nuova.';
      if (e instanceof A.PermissionDeniedError) return `La chiave non ha il permesso di fare questa richiesta${coda}`;
      if (e instanceof A.NotFoundError) return `Il modello ${MODELLO} non risulta disponibile con questa chiave${coda}`;
      if (e instanceof A.RateLimitError) return `Troppe richieste in poco tempo, o un limite di spesa raggiunto${coda}`;
      if (e instanceof A.BadRequestError) return `Anthropic non ha accettato la richiesta${coda}`;
      if (e instanceof A.InternalServerError) return 'Il servizio di Anthropic ha un problema in questo momento: riprova fra poco.';
      if (e instanceof A.APIConnectionTimeoutError) return 'Anthropic non ha risposto in tempo: riprova.';
      if (e instanceof A.APIConnectionError) return 'Non riesco a raggiungere Anthropic: controlla la connessione.';
      if (e instanceof A.APIError) return `Errore da Anthropic (${e.status ?? '?'})${coda}`;
      return `Qualcosa non è andato: ${e?.message || e}`;
    }

    /** Manda il messaggio e torna { voci, dubbi }; null se è stato annullato. Gli errori sono già in italiano. */
    async function chiedi(testo, segnale) {
      const { Anthropic } = await import(SDK);
      const destinazioni = agenda.destinazioni();
      const schede = agenda.schede();
      const riferimenti = new Map(); // «rubrica-3» → { scheda, rif, titolo }
      const elenchi = schede.map(s => {
        const gia = (s.esistenti?.() || []).map((x, i) => {
          const ref = `${s.id}-${i + 1}`;
          riferimenti.set(ref, { ...x, scheda: s.id });
          return { ...x, ref };
        });
        return { s, gia };
      });
      const client = new Anthropic({ apiKey: chiave(), dangerouslyAllowBrowser: true, timeout: 90_000, maxRetries: 2 });
      let risposta;
      try {
        // create e non parse: parse legge il JSON prima che si possa guardare perché il modello si è fermato
        risposta = await client.messages.create(
          {
            model: MODELLO,
            max_tokens: 16000,
            output_config: { effort: 'medium', format: { type: 'json_schema', schema: forma(destinazioni, schede) } },
            system: istruzioni({ destinazioni, elenchi }),
            messages: [{ role: 'user', content: `Messaggio dettato:\n<messaggio>\n${testo}\n</messaggio>` }],
          },
          { signal: segnale },
        );
      } catch (e) {
        if (e instanceof Anthropic.APIUserAbortError || segnale.aborted) return null;
        console.error('[skill messaggio-vocale] richiesta:', e);
        throw new Error(spiegaErrore(e, Anthropic));
      }
      if (risposta.stop_reason === 'refusal') throw new Error('Il modello non ha voluto trattare questo messaggio: prova a dirlo in un altro modo.');
      if (risposta.stop_reason === 'max_tokens') throw new Error('Il messaggio è troppo lungo per una volta sola: dividilo in due.');
      let uscita;
      try {
        uscita = JSON.parse(risposta.content.filter(b => b.type === 'text').map(b => b.text).join(''));
      } catch {
        throw new Error('La risposta del modello non era nella forma attesa: riprova.');
      }
      return normalizza(uscita, { destinazioni, schede, riferimenti });
    }

    // ---------- la scrittura ----------

    async function scriviTutto(voci) {
      const fatte = [];
      const sbagliate = [];
      for (const v of voci) {
        try {
          const r = v.tipo === 'riga' ? await v.dest.scrivi({ iso: v.iso, ora: v.ora || null, testo: v.testo }) : await v.scheda.scrivi({ rif: v.rif, valori: v.valori });
          fatte.push({ v, r });
        } catch (e) {
          console.error('[skill messaggio-vocale] scrittura:', e);
          sbagliate.push({ v, e });
        }
      }
      const note = fatte.map(({ r }) => r?.nota).filter(Boolean);
      const parti = [];
      if (fatte.length) parti.push(fatte.length === 1 ? 'Messa in agenda 1 cosa' : `Messe in agenda ${fatte.length} cose`);
      if (sbagliate.length) parti.push(`${sbagliate.length} non scritt${sbagliate.length === 1 ? 'a' : 'e'}: ${sbagliate.map(x => x.e?.message || x.e).join('; ')}`);
      const primo = fatte[0];
      agenda.ui.avviso(`${parti.join(' · ')}.${note.length ? ` (${note.join('; ')})` : ''}`, {
        durata: 9000,
        azione: !primo
          ? null
          : primo.v.tipo === 'scheda'
            ? primo.r?.apri && { etichetta: 'Vai', fn: () => primo.r.apri() }
            : primo.r?.pagina && {
                etichetta: 'Vai',
                fn: () => {
                  const libro = agenda.libro;
                  const anno = libro.piano?.perId.has(primo.r.pagina) ? libro.anno : Number(primo.v.iso.slice(0, 4));
                  agenda.testi.mostra({ record: primo.r.record || primo.r.pagina, campo: primo.r.campo, pagina: primo.r.pagina, anno }, primo.r.posizione || 0);
                },
              },
      });
    }

    // ---------- la finestra ----------

    function apri() {
      if (document.querySelector('dialog[open]')) return;
      if (!agenda.destinazioni().length) {
        agenda.ui.avviso("Non c'è nessuna pagina dove scrivere: accendi la pagina giornaliera o quella settimanale.");
        return;
      }

      const d = h('dialog', 'finestra finestra-voce');
      const corpo = h('div', 'corpo');
      const piede = h('footer');
      d.append(h('header', null, 'Messaggio vocale'), corpo, piede);
      document.body.append(d);

      let testo = '';
      let ascolto = null; // il riconoscimento vocale in corso
      let richiesta = null; // l'AbortController della domanda al modello
      let esito = null; // { voci, dubbi }

      const bottoni = lista => {
        piede.replaceChildren(
          ...lista.map(p => {
            const b = h('button', p.primario ? 'bottone primario' : 'bottone', p.etichetta);
            b.type = 'button';
            b.onclick = p.fai;
            return b;
          }),
        );
        return [...piede.children];
      };
      const chiudi = () => d.close();
      d.addEventListener('close', () => {
        ascolto?.abort();
        richiesta?.abort();
        d.remove();
      });

      // -- la chiave --
      function boxChiave({ cambio = false } = {}) {
        const box = h('div', 'chiave-voce');
        box.append(
          h(
            'p',
            null,
            "Per capire il messaggio l'agenda lo manda a Claude, il modello linguistico di Anthropic. Serve una chiave API, che crei tu nella console di Anthropic (platform.claude.com, alla voce «API keys»): resta solo su questo dispositivo, fuori dal backup e dalla sincronizzazione.",
          ),
        );
        const riga = h('div', 'riga-voce');
        const campo = h('input', 'testo-rubrica campo-chiave-voce');
        campo.type = 'password';
        campo.placeholder = 'sk-ant-…';
        campo.autocomplete = 'off';
        campo.spellcheck = false;
        campo.setAttribute('aria-label', 'Chiave API di Anthropic');
        const salva = h('button', 'bottone', 'Salva la chiave');
        salva.type = 'button';
        const errore = h('p', 'errore-voce');
        salva.onclick = async () => {
          const v = campo.value.trim();
          if (!/^sk-ant-\S{10,}$/.test(v)) {
            errore.textContent = 'Non sembra una chiave di Anthropic: comincia con «sk-ant-».';
            return;
          }
          await agenda.impostazioni.scrivi(CHIAVE, v);
          faseMessaggio();
        };
        campo.addEventListener('keydown', e => {
          if (e.key === 'Enter' && !e.isComposing) salva.click();
        });
        riga.append(campo, salva);
        box.append(riga, errore);
        if (cambio && chiave()) {
          const togli = h('button', 'link-voce', 'Togli la chiave da questo dispositivo');
          togli.type = 'button';
          togli.onclick = async () => {
            await agenda.impostazioni.scrivi(CHIAVE, null);
            faseMessaggio();
          };
          box.append(togli);
        }
        setTimeout(() => campo.focus(), 0);
        return box;
      }

      // -- 1. il messaggio --
      function faseMessaggio({ errore = '', cambioChiave = false } = {}) {
        esito = null;
        const box = h('div', 'messaggio-voce');
        const area = h('textarea', 'testo-voce');
        area.value = testo;
        area.placeholder = 'Domani alle 10 dentista. Giovedì chiamare Mario Bianchi per il preventivo. Il numero di Laura Neri è 333 1234567.';
        area.setAttribute('autocapitalize', 'sentences');
        area.setAttribute('aria-label', 'Il messaggio');
        const riga = h('div', 'riga-voce');
        const stato = h('span', 'stato-voce');
        const sbaglio = h('p', 'errore-voce', errore);

        let capisci;
        const aggiorna = () => {
          testo = area.value;
          if (capisci) capisci.disabled = !testo.trim() || !chiave() || !!ascolto;
        };
        area.addEventListener('input', aggiorna);

        if (Riconoscitore) {
          const parla = h('button', 'bottone parla-voce');
          parla.type = 'button';
          parla.innerHTML = `${ICONA}<span>Parla</span>`;
          parla.setAttribute('aria-pressed', 'false');
          const smetti = () => {
            ascolto?.stop();
          };
          parla.onclick = () => {
            if (ascolto) return smetti();
            sbaglio.textContent = '';
            const r = new Riconoscitore();
            r.lang = 'it-IT';
            r.continuous = true;
            r.interimResults = true;
            const prima = area.value.replace(/\s+$/, '');
            r.onresult = e => {
              area.value = [prima, trascrizione(e.results)].filter(Boolean).join(' ');
              aggiorna();
            };
            r.onerror = e => {
              const perche = {
                'not-allowed': "Il microfono non è permesso a questa app. Puoi dettare con il microfono della tastiera.",
                'service-not-allowed': 'Qui il riconoscimento vocale non è disponibile: detta con il microfono della tastiera.',
                'no-speech': 'Non ho sentito niente: riprova, o detta con il microfono della tastiera.',
                'audio-capture': 'Non trovo un microfono.',
                network: 'Il riconoscimento vocale ha bisogno della rete.',
              }[e.error];
              if (perche) sbaglio.textContent = perche;
              else if (e.error !== 'aborted') sbaglio.textContent = `Il riconoscimento vocale si è fermato (${e.error}).`;
            };
            r.onend = () => {
              ascolto = null;
              parla.setAttribute('aria-pressed', 'false');
              parla.querySelector('span').textContent = 'Parla';
              stato.textContent = '';
              aggiorna();
            };
            try {
              r.start();
            } catch (e) {
              sbaglio.textContent = `Il riconoscimento vocale non parte: ${e.message || e}`;
              return;
            }
            ascolto = r;
            parla.setAttribute('aria-pressed', 'true');
            parla.querySelector('span').textContent = 'Basta';
            stato.textContent = 'Ti ascolto…';
            aggiorna();
          };
          riga.append(parla, stato);
        } else {
          riga.append(h('span', 'stato-voce', 'Per dettare usa il microfono della tastiera.'));
        }

        box.append(area, riga, sbaglio);
        if (!chiave() || cambioChiave) box.prepend(boxChiave({ cambio: cambioChiave }));
        else {
          const nota = h('p', 'nota-voce', `Lo legge ${MODELLO} di Anthropic, con la chiave di questo dispositivo (…${chiave().slice(-4)}). `);
          const cambia = h('button', 'link-voce', 'Cambia');
          cambia.type = 'button';
          cambia.onclick = () => faseMessaggio({ cambioChiave: true });
          nota.append(cambia);
          box.append(nota);
        }
        corpo.replaceChildren(box);

        [, capisci] = bottoni([
          { etichetta: 'Annulla', fai: chiudi },
          { etichetta: 'Capisci', primario: true, fai: () => faseAttesa() },
        ]);
        aggiorna();
        if (chiave() && !cambioChiave) setTimeout(() => area.focus(), 0);
      }

      // -- 2. la domanda al modello --
      async function faseAttesa() {
        if (!testo.trim() || !chiave()) return;
        if (navigator.onLine === false) return faseMessaggio({ errore: 'Senza connessione il messaggio non si può leggere: riprova quando c\'è la rete.' });
        corpo.replaceChildren(h('p', 'attesa-voce', 'Leggo il messaggio…'));
        bottoni([{ etichetta: 'Annulla', fai: () => richiesta?.abort() }]);
        const mia = (richiesta = new AbortController());
        try {
          const r = await chiedi(testo.trim(), mia.signal);
          if (richiesta !== mia || !d.open) return;
          richiesta = null;
          if (!r || mia.signal.aborted) return faseMessaggio(); // annullata: anche se la risposta è arrivata lo stesso
          esito = r;
          faseAnteprima();
        } catch (e) {
          if (richiesta !== mia || !d.open) return;
          richiesta = null;
          faseMessaggio(mia.signal.aborted ? {} : { errore: e.message || String(e) });
        }
      }

      // -- 3. che cosa si scriverà, da controllare --
      function faseAnteprima() {
        const { voci, dubbi } = esito;
        const box = h('div', 'anteprima-voce');
        if (dubbi) box.append(h('p', 'dubbi-voce', dubbi));
        if (!voci.length) box.append(h('p', 'stato-voce', 'Non ho trovato niente da mettere in agenda.'));
        const lista = h('ul', 'voci-voce');
        const destinazioni = agenda.destinazioni();
        let scrivi;

        const valida = v => (v.tipo === 'riga' ? !!v.testo.trim() && dataVera(v.iso) && (!v.dest.conOra || FORMA_ORA.test(v.ora)) : true);
        const perche = h('p', 'errore-voce');
        const conta = () => {
          const tenute = voci.filter(v => v.tieni);
          const sbagliate = tenute.filter(v => !valida(v)).length;
          perche.textContent = sbagliate
            ? `${sbagliate === 1 ? 'Una riga ha' : `${sbagliate} righe hanno`} bisogno di te (in rosso): completala, cambia posto o toglila.`
            : '';
          if (!scrivi) return;
          scrivi.disabled = !tenute.length || sbagliate > 0;
          scrivi.textContent = tenute.length > 1 ? `Scrivi in agenda (${tenute.length})` : 'Scrivi in agenda';
        };

        for (const v of voci) {
          const li = h('li', `voce-voce ${v.tipo === 'scheda' ? 'scheda-voce' : 'riga-voce-anteprima'}`);
          const tieni = h('input', 'tieni-voce');
          tieni.type = 'checkbox';
          tieni.checked = v.tieni;
          tieni.setAttribute('aria-label', 'Da scrivere');
          tieni.onchange = () => {
            v.tieni = tieni.checked;
            li.classList.toggle('tolta', !v.tieni);
            conta();
          };
          const dati = h('div', 'dati-voce');

          if (v.tipo === 'riga') {
            const scritta = h('input', 'testo-rubrica scritta-voce');
            scritta.value = v.testo;
            scritta.setAttribute('aria-label', 'Testo');
            const posto = h('select', 'posto-voce');
            posto.setAttribute('aria-label', 'Dove');
            for (const x of destinazioni) posto.append(new Option(x.etichetta, x.id, false, x === v.dest));
            const giorno = h('input', 'testo-rubrica giorno-voce');
            giorno.type = 'date';
            giorno.value = v.iso;
            giorno.setAttribute('aria-label', 'Giorno');
            const ora = h('input', 'testo-rubrica ora-voce');
            ora.type = 'time';
            ora.value = v.ora;
            ora.setAttribute('aria-label', 'Ora');
            const detto = h('span', 'detto-voce');
            const ridisegna = () => {
              detto.textContent = dataVera(v.iso) ? quandoDetto(v.iso) : 'Manca il giorno';
              const manca = v.dest.conOra && !FORMA_ORA.test(v.ora);
              if (manca) detto.textContent += ` · per un ${v.dest.etichetta.toLowerCase()} serve l'ora`;
              if (!v.testo.trim()) detto.textContent += ' · manca il testo';
              li.classList.toggle('manca-voce', !valida(v));
              conta();
            };
            scritta.addEventListener('input', () => {
              v.testo = scritta.value;
              ridisegna();
            });
            posto.addEventListener('change', () => {
              v.dest = destinazioni.find(x => x.id === posto.value) || v.dest;
              ridisegna();
            });
            giorno.addEventListener('change', () => {
              v.iso = giorno.value;
              ridisegna();
            });
            ora.addEventListener('change', () => {
              v.ora = ora.value;
              ridisegna();
            });
            const fila = h('div', 'fila-voce');
            fila.append(posto, giorno, ora);
            dati.append(scritta, fila, detto);
            ridisegna();
          } else {
            const testa = h('div', 'titolo-scheda-voce');
            testa.append(h('b', null, v.scheda.etichetta), ` · ${v.titolo} `, h('span', 'nuova-voce', v.rif ? 'aggiorna' : 'nuova'));
            const campi = h('ul', 'campi-scheda-voce');
            for (const c of v.scheda.campi) {
              if (!(c.id in v.valori)) continue;
              const li2 = h('li');
              li2.append(h('span', 'etichetta-voce', `${c.etichetta}: `), leggibile(v.valori[c.id]));
              campi.append(li2);
            }
            dati.append(testa, campi);
          }
          li.append(tieni, dati);
          lista.append(li);
        }
        box.append(lista, perche);
        corpo.replaceChildren(box);

        [, scrivi] = bottoni([
          { etichetta: 'Indietro', fai: () => faseMessaggio() },
          {
            etichetta: 'Scrivi in agenda',
            primario: true,
            fai: async () => {
              const tenute = voci.filter(v => v.tieni && valida(v));
              if (!tenute.length) return;
              scrivi.disabled = true;
              chiudi();
              await scriviTutto(tenute);
            },
          },
        ]);
        conta();
      }

      d.showModal();
      faseMessaggio();
    }

    // ---------- il bottone col microfono, sopra il «+» dell'annotazione veloce ----------

    agenda.aggancia('avvio', () => {
      const b = h('button', 'voce-veloce');
      b.type = 'button';
      b.innerHTML = ICONA;
      b.title = 'Messaggio vocale';
      b.setAttribute('aria-label', 'Messaggio vocale');
      b.onclick = () => apri();
      if (document.querySelector('.annota-veloce')) b.classList.add('sopra-annota');
      document.body.append(b);
    });
    agenda.voceMenu({ id: 'messaggio-vocale', etichetta: 'Messaggio vocale', ordine: 6, azione: () => apri() });
  },
};
