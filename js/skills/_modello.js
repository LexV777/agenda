// MODELLO DI SKILL — non viene caricato (il trattino basso lo esclude).
// Per crearne una: copia questo file con un nome nuovo, cambia id/nome/descrizione,
// aggiungi il nome in indice.js e in sw.js, poi `py strumenti/controlla.py`.
//
// Tutto passa dall'oggetto `agenda` che riceve installa():
//
//   agenda.tipoPagina(tipo, { disegna(el, pagina, rec, agenda) {…} })
//        un nuovo tipo di pagina. `el` è il contenitore vuoto, `rec` il record salvato della pagina.
//   agenda.sezione('fronte' | 'settimana' | 'retro', { ordine, pagine(…) { return [ {tipo, id, titolo, …} ] } })
//        pagine da mettere nel libro: davanti, in ogni settimana (riceve la settimana) o in fondo.
//        Ogni pagina ha un `id` stabile: è la chiave con cui si salva quello che c'è scritto.
//        `date: ['2026-12-11']` + `priorita` dicono a quali giorni porta «Oggi» / «Vai a».
//   agenda.allegato(tipo, { pagine(pagina, anno) { return [ … ] } })
//        pagine da inserire subito dopo ogni pagina di quel tipo (es. le schede di un incontro dopo il suo giorno).
//        Vanno a fogli interi (numero pari): se sono dispari il piano aggiunge un retro di note «<id>:retro».
//        Una pagina-retro può dire `fronte: idDelFronte`: il titolo in alto non si ripete quando sono affiancate.
//        Se cambiano, agenda.libro.ricostruisci({ id }) rifà il libro e apre la pagina indicata.
//        Una pagina allegata a un giorno può dire `giorno: iso` e `titoloBreve` (titolo quando il giorno è in vista).
//   agenda.fascia({ ordine, voci(iso) { return [ {segno, testo, nota, vai, fatto, avviso, titolo} ] }, azioni(iso) { return [ {etichetta, titolo, fai()} ] } })
//        promemoria e bottoni nella fascia sotto la testata del giorno; nella settimana solo i segni contati.
//        `vai` è l'id di una pagina o una funzione. Dopo un cambiamento: agenda.aggiornaFasce().
//   agenda.disegnaFascia(iso, { compatta })   per chi disegna pagine-giorno: mette la fascia di quel giorno
//   agenda.riquadro(posto, { ordine, async disegna(el, contesto) {…} })
//        un riquadro su cui si scrive, dentro le pagine che offrono quel posto. Posti delle pagine di base:
//        'giorno' (sotto la fascia; contesto { iso, pagina }) e 'settimana' (casella delle note; { settimana, pagina }).
//        La rubrica offre 'persona' (dentro la scheda di una persona; { nome, record }), i progetti 'progetto'
//        (dentro la scheda di un progetto; { nome, record }, nome senza #).
//        I dati li tiene la skill, meglio in un record suo: agenda.testo({ id: 'mio:…' }, rec, campo).
//   agenda.disegnaRiquadri(posto, contesto)     per chi disegna pagine: await, dà il contenitore da mettere dove si vuole
//   agenda.elenco(nome, { ordine, async voci(contesto) { return [ {testo, nota, segno, gruppo, iso, ora, avviso, fatto,
//        pagina, record, campo, posizione, vai} ] } })
//        voci che la skill dà a chi le chiede per nome. Nomi in uso (contesto { settimana }, da agenda.settimana()):
//        'aperte' = cosa è rimasto aperto in quella settimana (con `gruppo`: «Priorità», «Da fare», …);
//        'in-arrivo' = cosa c'è già scritto per quella settimana (con `iso` del giorno, senza = tutta la settimana).
//        Con pagina + record + campo chi le mostra porta a quel campo e lo fa lampeggiare; `vai` come nella fascia.
//   agenda.leggiElenco(nome, contesto)        → tutte le voci di quel nome, in ordine; ognuna sa la sua `skill`
//   agenda.destinazione({ id, etichetta, descrizione, ordine, conOra, async scrivi({ iso, ora, testo }) { return { pagina, record, campo, posizione, nota } } })
//        un posto dove si può scrivere una riga in un giorno (lo usano l'annotazione veloce e il messaggio vocale).
//        conOra: vuole un'ora 'hh:mm' (un appuntamento). descrizione: cosa ci va, detto per il modello linguistico
//        del messaggio vocale. Le pagine di base offrono appuntamento, da fare, nota e la casella della settimana;
//        le priorità offrono «priorità».
//   agenda.destinazioni()                     → i posti, in ordine
//   agenda.scheda({ id, etichetta, descrizione, ordine, campi: [{ id, etichetta, spiega, elenco }], esistenti(), titolo(valori),
//        prepara({ rif, valori }), async scrivi({ rif, valori }) { return { id, titolo, apri() } } })
//        una scheda che la skill sa compilare da fuori (la usa il messaggio vocale): rubrica, progetti, incontri.
//        esistenti() → [{ rif, titolo, nota }] quelle già scritte; prepara → { rif, valori } quello che scriverà
//        davvero (per mostrarlo prima); scrivi crea (rif null) o aggiorna. Un valore vuoto non cambia niente; come
//        unire il resto (aggiungere alle note, non cambiare un nome…) lo decide la skill.
//   agenda.schede()                           → le schede, in ordine
//   agenda.vociFascia(iso)                    → le voci della fascia di quel giorno, senza disegnarle
//   agenda.settimana(data)                    → { lunedi, giorni, iso, anno, numero, chiave, intervallo } della settimana
//   agenda.esisteTipo(tipo)                     c'è una skill che disegna quel tipo di pagina?
//   agenda.cercabile(prefisso, { pagina(id, rec), etichetta(campo, rec), persone(campo, rec), apri(id, campo), titolo(rec), persona(rec), nome(rec) })
//        come si leggono i record il cui id comincia così: su che pagina stanno (se non è l'id stesso) e come si
//        chiama un campo nei risultati della ricerca (null = non è testo da cercare). Es. le priorità:
//        'priorita:2026-12-12' sta sulla pagina 'giorno:2026-12-12', il campo 'voce-1' si chiama «priorità 1».
//        persone → true se nel campo ci sono nomi di persone anche senza @ (il «con chi» degli incontri).
//        Record fuori dal libro (una scheda in una finestra, come la rubrica): apri(id, campo) la apre al posto della
//        pagina, titolo(rec) la nomina nei risultati («Rubrica · Neri Laura»), persona(rec) è il nome di cui parla.
//        nome(rec) è un nome che non è una persona («#cucina» per i progetti): anche lui si trova cercando.
//   agenda.descriviCampo(id, campo, rec)        → { pagina, etichetta, persone, apri, titolo, persona, nome }
//   agenda.testi.raccogli()     → tutti i campi di testo scritti, i più recenti per primi:
//                                 { record, campo, testo, pagina, etichetta, persone, anno, indice, titolo, data, apri }
//                                 (le schede fuori dal libro: pagina null, indice -1, apri(campo))
//   agenda.testi.mostra(voce, posizione)   va alla pagina di una voce e fa lampeggiare il campo (o apre la scheda)
//   agenda.testi.nomi(testo, persone)      → [{ tipo: '@' | '#', nome, inizio }]  ·  .chiave(nome) per confrontarli
//   agenda.testi.piega(testo) · .evidenzia(testo, parole) · .estratto(testo, posizione)
//                                 testo senza accenti e maiuscole · nodi con <mark> · pezzo su una riga
//   agenda.strumento({ id, titolo, icona, tipo: 'selezionabile' | 'azione', azione(), opzioni(box, chiudi), colore(), ordine })
//   agenda.voceMenu({ id, gruppo, etichetta, azione(), ordine })
//   agenda.impostazione({ id, etichetta, tipo: 'testo' | 'numero' | 'sìno' | 'data', predefinito, min, max, ridisegna })
//   agenda.aggancia(evento, fn)   eventi: avvio · pagina:montata (el, pagina, rec) · pagina:smontata (el, pagina)
//                                  libro:girato (stato) · libro:anno (anno) · strumento:cambiato (id)
//                                  impostazioni:cambiate (id, valore) · pagina:eliminata (id)
//                                  dati:modificati (a ogni modifica, anche una lettera: per chi riassume altre pagine)
//                                  pagina:arrivata (id, rec) · dati:arrivati ({ arrivate, tolte, impostazioni }):
//                                  pagine giunte da un altro dispositivo (sincronizzazione). Chi all'avvio si fa un
//                                  elenco in memoria ascolta anche questi; il libro si ridisegna da solo
//
//   agenda.testo(pagina, rec, campo, { multiriga, classe })   campo di testo che si salva da solo
//   agenda.spunta(pagina, rec, campo)                         casella da spuntare che si salva da sola
//   agenda.dati.leggi(id) · .modifica(id, fn) · .aggiorna(id, fn) · .inMemoria(id)
//              .elenca(prefisso)   tutte le pagine scritte il cui id comincia così
//              .elimina(id)        cancella una pagina (avvisa le altre skill con «pagina:eliminata»)
//              .scriviCampo(id, campo, valore)   scrive da fuori e aggiorna i campi già disegnati di quel record
//                                  (anche nelle pagine pronte ma non in vista): da usare al posto di aggiorna
//                                  quando si scrive in un campo che una pagina mostra
//              .perSincronizzare() · .unisci(dati)   per chi allinea più dispositivi: vince la modifica più recente
//   agenda.impostazioni.leggi(id) · .scrivi(id, valore)   (le chiavi «locale.…» restano sul dispositivo, fuori dal backup)
//   agenda.libro.gira(±1) · .vaiAData(iso) · .vaiAId(id) · .apriAnno(anno, { id | data }) · .anno · .piano
//              .visibili() · .ridisegnaTutto() · .ricostruisci({ id | data }) · .pianoDi(anno) (senza aprirla)
//   agenda.ui.avviso(testo, { azione: { etichetta, fn } }) · .conferma(testo) · .finestra({ titolo, corpo, pulsanti })
//   agenda.cal (date in italiano, feste) · agenda.h(tag, classe, testo) per creare elementi

export default {
  id: 'mia-skill',
  nome: 'La mia skill',
  descrizione: 'Cosa fa, in una riga.',
  versione: '0.1.0',

  installa(agenda) {
    agenda.voceMenu({
      id: 'saluta',
      etichetta: 'Prova della skill',
      azione: () => agenda.ui.avviso('La skill funziona.'),
    });
  },
};
