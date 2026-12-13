# Agenda per tablet Android

Agenda sfogliabile come quella di carta: copertina, calendario dell'anno, ogni settimana su due
pagine affiancate seguita dai sette giorni (un giorno per pagina) e da una pagina di note.
Si scrive a tastiera sulle righe e a mano (dito o stilo) sopra la pagina. Tutto resta sul tablet; chi vuole
la stessa agenda su tablet e PC la allinea con una copia cifrata nel proprio Google Drive.

È un software generico e autonomo: non contiene dati, nomi o collegamenti a nessun altro sistema.
Arriva vuoto e lo riempie chi lo usa.

Versione **0.12.2** — 13/12/2026: infrastruttura di base, diario degli incontri, priorità, ricerca, persone e progetti, rubrica, progetti,
revisione della settimana, annotazione veloce, sincronizzazione cifrata con Google Drive, adattamento al telefono,
messaggio vocale letto da un'AI, backup cifrati.

## Provarla

Sul PC, dalla cartella dell'agenda (serve Python 3):

```powershell
py strumenti\server.py
```

poi apri `http://localhost:8765` (meglio in Chrome, finestra stretta o con gli strumenti di sviluppo in modalità tablet).

Dal tablet, sulla stessa Wi-Fi del PC:

```powershell
py strumenti\server.py --rete
```

e apri dal Chrome del tablet l'indirizzo che stampa (tipo `http://192.168.1.20:8765`). Windows può chiedere
di permettere Python nella rete privata. **Così si prova soltanto**: da un indirizzo `http://` non si installa
e non funziona senza rete, e i dati scritti restano legati a quell'indirizzo.

## Installarla sul tablet

È pubblicata con GitHub Pages: **https://lexv777.github.io/agenda/** (repository pubblico `LexV777/agenda`).
Dal Chrome del tablet apri l'indirizzo e scegli ⋮ → **Installa app** (o «Aggiungi a schermata Home»): avrai
l'icona, lo schermo intero e l'agenda funziona anche senza rete. Online c'è solo il codice, che è generico;
i tuoi appunti restano nella memoria del dispositivo e, se la colleghi, nel file cifrato del tuo Drive.
**I dati sono legati all'indirizzo**: quelli scritti nelle prove da `http://192.168.…` o `localhost` non passano
da soli all'indirizzo nuovo. Per portarli: Esporta backup lì, Importa backup qui (oppure la sincronizzazione).

**Sul telefono (anche iPhone).** Su iPhone si apre l'indirizzo in **Safari** → Condividi → **Aggiungi alla schermata
Home**. Meglio dall'icona che da Safari: Safari cancella i dati dei siti non aperti per 7 giorni, le app sulla
schermata Home no. Poi nuvola → Collega, con lo stesso account e la stessa frase. Quando lo schermo è stretto
(i bottoni non stanno in una riga) la barra va su **due righe**: sopra menu, Oggi, titolo e l'ultimo gruppo
(annulla, ripeti, nuvola); sotto gli altri. In verticale, sotto i 600 px di larghezza, la pagina si allunga fino a
1,85 volte la larghezza invece di 1,41 (A5): righe e caratteri crescono di circa un terzo. Effetto collaterale:
la scrittura a mano, salvata in proporzione alla pagina, sul telefono appare più alta e stretta (sul tablet
resta com'era). Il tablet non cambia: barra a una riga e pagina A5.

**Pubblicare una versione nuova**, dopo le modifiche in questa cartella (alza prima `VERSIONE` in `js/app.js`
e `sw.js`, così i dispositivi prendono la versione nuova):

```powershell
py strumenti\pubblica.py --invia
```

Lo script fa i controlli, prepara la copia in `Desktop\Agenda-pubblica` (il repository git: qui non c'è git),
registra e manda su GitHub; Pages la mette online in un paio di minuti. Le pubblicazioni sono firmate con
l'indirizzo anonimo di GitHub, non con un'email.

**I caratteri.** Montserrat è libero (licenza OFL). Eina03, in `css/caratteri/` per lo stile Ravenna, è un carattere
commerciale: `strumenti/pubblica.py` lo lascia fuori dalla copia pubblicata, dove lo stile Ravenna usa Montserrat.
Se un giorno la licenza lo permette, basta toglierlo da `ESCLUSI` nello script.

## Come si usa

- **Sfogliare**: trascina la pagina col dito, oppure tocca l'angolo in basso a destra/sinistra; sul PC anche le frecce.
- **Oggi** porta alla pagina di oggi; il titolo in alto apre «Vai a una data»; nel calendario dell'anno si tocca un giorno.
- **Mano** (primo strumento): sfogli e scrivi a tastiera. Invio passa alla riga sotto.
- **Penna / evidenziatore / gomma**: si scrive a mano. Tocca di nuovo la penna per colore e tratto.
  La gomma cancella i tratti interi che tocca; c'è anche il gommino dello stilo.
- **Stilo**: la prima volta che lo usi l'agenda passa a «solo lo stilo scrive»: il dito sfoglia e il palmo non sporca.
- Il pallino in alto a destra è verde quando tutto è salvato.
- In orizzontale vedi la doppia pagina, in verticale una pagina sola.
- **Da quando comincia**: ☰ → Impostazioni → **L'agenda comincia dal** (vuoto: ogni annata dal 1° gennaio).
  Come le agende di carta comprate a dicembre, la prima annata parte dalla settimana di quel giorno: scegliendo il
  12 dicembre 2026 si apre l'agenda **2027**, che comincia con la settimana del 7 dicembre 2026 e prosegue fino a
  fine 2027. Un giorno da settembre in poi apre l'annata dopo; prima di settembre, quella dell'anno stesso dalla
  settimana scelta. Le annate precedenti non ci sono più (la freccia indietro si ferma); quello che è scritto
  resta salvato, e svuotando l'impostazione torna tutto come prima.
- **Incontri**: sulla pagina di un giorno tocca **+ incontro**. Subito dopo quel giorno compare una scheda,
  un foglio intero come quelli che si infilano in un'agenda di carta: sul fronte con chi, dove, ora, di cosa
  si è parlato, cosa si è deciso, la prossima azione con la sua data; sul retro righe libere per continuare.
  L'azione ricompare sulla pagina del giorno fissato, e finché non la spunti come fatta la pagina di oggi
  la ricorda in rosso. Nella settimana, accanto al giorno, ◆ conta gli incontri e → le azioni.
  Dal menu ☰: **Nuovo incontro oggi** ed **Elenco degli incontri** (con ricerca e filtro sulle azioni da fare).
- **Priorità**: in testa a ogni giorno tre righe numerate da spuntare; altre tre per la settimana, nella casella
  delle note della doppia pagina. Se l'ultimo giorno con delle priorità ne ha lasciate di aperte, sulla pagina
  di oggi (e di domani) compare **↪ riporta…**: un tocco le ricopia nelle righe libere e sull'originale resta
  «› 12 dic», che porta dove sono andate. Lo stesso fra una settimana e la successiva. Subito dopo si può annullare.
- **Cerca**: la lente in alto (oppure ☰ → **Cerca…**, o Ctrl+F con la tastiera) cerca in tutto quello che è scritto
  a tastiera, in tutte le annate, senza badare a maiuscole e accenti («perche» trova «perché»). Con più parole trova
  i punti dove ci sono tutte. I risultati sono in ordine dal più recente; toccandone uno l'agenda va alla pagina
  e il punto trovato si illumina per un attimo (le note lunghe scorrono fino a lì). La scrittura a mano non si cerca.
- **Persone e progetti**: in qualsiasi riga scritta a tastiera metti **@** davanti a un nome (`@Laura Neri`) e **#**
  davanti a un progetto (`#cucina`, `#trasloco-2027`). Le parole che seguono con l'iniziale maiuscola fanno parte del
  nome, fino a tre; per il resto si usa il trattino. Nel «con chi» degli incontri i nomi contano anche senza @,
  separati da virgole o da «e». Mentre scrivi @ o # l'agenda propone i nomi già usati: un tocco (o Invio) li
  completa, così si scrivono sempre uguali. L'icona con la persona in alto (oppure ☰ → **Persone e progetti**)
  apre l'elenco, dal nome toccato più di recente: per ognuno quante pagine lo nominano, l'ultima volta e la prossima.
  Toccandone uno si legge la sua cronologia, pagina per pagina; degli incontri fatti con quella persona si vede
  tutta la scheda. Un tocco su una riga porta alla pagina. Non salva niente di suo: se cancelli un nome dal testo,
  sparisce anche dall'elenco.
- **Rubrica**: l'icona con il libretto in alto (oppure ☰ → **Rubrica**) apre una finestra con le persone in ordine di
  cognome, divise per lettera, con un campo per cercare (nome, azienda, email o un pezzo di numero). **+ Nuovo** apre
  una scheda vuota: nome, cognome, azienda, ruolo, telefono, email, indirizzo, compleanno e note, che si salvano mentre
  scrivi. Accanto al telefono compare **Chiama**, accanto all'email **Scrivi**. Il **compleanno** (giorno e mese,
  l'anno se lo sai) ricompare ogni anno nella fascia di quel giorno, con gli anni compiuti; toccandolo si apre la
  scheda. La scheda e l'agenda si parlano col nome: «Laura Neri» in rubrica è @Laura Neri nelle pagine. In fondo alla
  scheda ci sono le pagine dell'agenda che la nominano (se è accesa Persone e progetti), e un tocco porta lì; in fondo
  all'elenco ci sono le persone nominate con @ che non hanno ancora una scheda, con **+ aggiungi**. La ricerca trova
  anche le schede. **Elimina contatto** chiede conferma e non tocca le pagine che la nominano.
- **Progetti**: l'icona con la cartella in alto (oppure ☰ → **Progetti**) apre una finestra con i progetti divisi in
  **In corso** (dalla scadenza più vicina), **In attesa** e **Chiusi**; per ognuno la scadenza (in rosso se è passata),
  quante cose restano da fare e l'obiettivo. **+ Nuovo** apre una scheda: nome, obiettivo, scadenza, stato, persone
  coinvolte, cose da fare con la spunta (sotto l'ultima c'è sempre una riga libera; Invio passa alla successiva) e
  note. Il nome è quello che scrivi dopo # nelle pagine: «cucina» in scheda è #cucina nell'agenda; quando lasci il
  campo si mette da solo nella forma giusta («trasloco casa» diventa «trasloco-casa»). Le persone coinvolte si scrivono
  separate da virgole, senza @; un tocco sul nome apre la sua scheda in rubrica. La **scadenza** compare nella fascia
  di quel giorno con il segno ⚑, e finché il progetto non è chiuso la pagina di oggi la ricorda in rosso se è passata.
  In fondo alla scheda ci sono le pagine dell'agenda che lo nominano (se è accesa Persone e progetti); in fondo
  all'elenco i #progetti già scritti nelle pagine che non hanno una scheda, con **+ aggiungi**. La ricerca trova anche
  le schede. **Elimina progetto** chiede conferma e non tocca le pagine che lo nominano.
- **Revisione della settimana**: la pagina che chiude ogni settimana, accanto alla domenica, è la pagina della
  revisione (ci si arriva sfogliando, da ☰ → **Revisione della settimana**, o dal promemoria ◎ che compare il
  **venerdì** nella fascia del giorno). In alto **Rimasto aperto**: le priorità, le cose da fare non spuntate, le
  prossime azioni degli incontri non fatte e i progetti con la scadenza passata, divisi per tipo. Sotto **La settimana
  dopo**, giorno per giorno: appuntamenti e cose da fare già scritti, righe della doppia pagina, scadenze, compleanni,
  azioni fissate e le priorità della settimana. Un tocco su una riga porta alla pagina dove è scritta. Si aggiorna da
  sola mentre scrivi o spunti (anche sulla domenica accanto). In fondo le **note**: sono quelle della pagina di note
  della settimana, quindi quello che c'era scritto resta, e spegnendo la skill la pagina torna di note.
- **Annotazione veloce**: il bottone tondo **+** nell'angolo in basso a destra apre una riga dove scrivere una frase
  come la diresti: «domani alle 10 dentista», «venerdì comprare il pane», «consegnare entro il 15», «nota: chiamare
  il tecnico». Capisce il giorno (oggi, domani, dopodomani, i giorni della settimana, «il 15», «15 gennaio», «20/12»,
  «fra 3 giorni», «la prossima settimana») e l'ora («alle 10», «alle 9:30», «alle 18 e mezza», «stasera alle 9»,
  «a mezzogiorno»; «alle 3» vuol dire le 15), toglie quelle parole e mostra giorno, ora, posto e testo. Con un'ora va
  negli **appuntamenti** della pagina del giorno, senza nelle **cose da fare**; «nota:» all'inizio la mette nelle
  **note**. Giorno, ora e posto si cambiano con un tocco (c'è anche **Nella settimana**, la casella del giorno nella
  doppia pagina). **Invio** o **Metti in agenda** salva; l'avviso dice dove è andata e **Vai** porta lì. Se a
  quell'ora c'è già scritto qualcosa si aggiunge dopo un « · »; un'ora fuori da quelle della pagina e le righe da fare
  piene finiscono nelle note, e l'avviso lo dice.
- **Messaggio vocale**: il bottone tondo con il **microfono**, sopra il «+» (o ☰ → **Messaggio vocale**). Si tocca
  **Parla** e si dice tutto di seguito, anche più cose insieme: «domani alle 10 dentista, giovedì chiamare Mario
  Bianchi per il preventivo, la priorità di lunedì è chiudere il preventivo, il compleanno di Laura Neri è il 3
  maggio, oggi ho visto Mario: abbiamo deciso di aspettare la banca, lo richiamo entro il 21». Si può anche
  scrivere o correggere il testo nella casella. **Capisci** lo manda all'AI (Claude Haiku 5.5 di Anthropic), che
  lo divide in voci e sceglie per ognuna il posto: **appuntamento** (con l'ora), **da fare**, **priorità** del
  giorno, **nota**, casella **nella settimana**, oppure una scheda di **rubrica** (nuova o da aggiornare),
  **progetti** o **incontro**. Prima di scrivere mostra tutto: ogni voce si corregge (testo, posto, giorno, ora) o
  si toglie con la spunta; una voce in rosso ha bisogno di te (es. un appuntamento senza l'ora); le schede mostrano
  solo quello che cambia. In alto, se c'è, quello che l'AI non ha capito. **Scrivi in agenda** mette tutto al suo
  posto; l'avviso dice quante cose e **Vai** porta alla prima. Le regole sono quelle delle pagine: un'ora già
  scritta si allunga con « · », la quarta priorità di un giorno va nelle cose da fare (e l'avviso lo dice), in una
  scheda di rubrica il nome di chi c'è già non cambia e le note si aggiungono, un progetto con lo stesso nome si
  aggiorna invece di rifarlo.
  - **La chiave**: per parlare con l'AI serve una chiave API di Anthropic, che si fa una volta sola su
    **platform.claude.com** → API Keys (serve un account Anthropic con un po' di credito; conviene una chiave
    solo per l'agenda, con un limite di spesa). La prima volta l'agenda la chiede; resta **solo su quel
    dispositivo** (fuori dal backup e da Drive), quindi va messa su ognuno: tablet, telefono, PC. **Cambia**,
    sotto la casella, la sostituisce o la toglie.
  - **Cosa esce dall'agenda**: solo quello che hai detto, la data di oggi, i nomi (e l'azienda) delle persone in
    rubrica e i nomi dei progetti, perché l'AI possa aggiornare le schede giuste invece di farne di nuove. Il resto
    dell'agenda non parte. Costa una frazione di centesimo a messaggio.
  - **La voce**: la trascrive il dispositivo stesso (su Android il riconoscimento di Google in Chrome, su iPhone
    quello di Apple), non l'AI. Dove il bottone Parla non c'è (alcune app sulla schermata Home dell'iPhone) si
    tocca la casella e si usa il **microfono della tastiera**: il risultato è lo stesso. Serve la rete.
- **Aspetto**: con la skill **Stile Ravenna** l'agenda prende colori e caratteri dello stile Ravenna (verde, arancio,
  lime e ardesia; Eina per titoli e scrittura, Montserrat per le etichette), copertina compresa. Dal menu ☰ →
  Aspetto → **Carta ↔ Ravenna** si passa dall'uno all'altro al volo. Cambiano solo colori e caratteri: righe,
  dati e scrittura a mano restano dove sono. Con la skill spenta resta l'agenda di carta.

## I dati e il backup

I dati stanno in IndexedDB, nella memoria del browser sul tablet. Nessun server, nessun account.
Una volta installata l'app, Chrome non li cancella da solo; ma se si disinstalla l'app o si cancellano
i dati di Chrome, si perdono. Per questo c'è la skill **Backup** (menu ☰): esporta un file `.json`
in Download e lo reimporta; ogni 14 giorni l'agenda lo ricorda. Prima di un ripristino scarica
da sola una copia di quello che c'è.

Il file del backup è **cifrato** come quello su Drive (AES-GCM 256, chiave dalla frase segreta): chi lo trova in
Download, in una mail o in una cartella condivisa non lo legge. Con la sincronizzazione collegata usa la frase di Drive
e non chiede niente; senza, la frase si sceglie al momento (almeno 12 caratteri, due volte). Per riaprirlo, su un
dispositivo collegato a Drive con la stessa frase non serve scriverla; altrimenti si scrive quella con cui è stato
fatto. **Senza la frase un backup non si apre e nessuno lo può recuperare.** I backup vecchi, in chiaro (fino alla
0.12.0), si riaprono ancora: conviene farne uno nuovo e cancellare quelli vecchi da Download.

## Sincronizzazione con Google Drive

La skill **Sincronizzazione** tiene una copia di tutta l'agenda (pagine, inchiostro, schede, impostazioni) in un
file del tuo Google Drive, `Agenda — dati cifrati.agenda`, e allinea da sola i dispositivi collegati.

**Chi può leggerla: nessuno.** Il file si cifra nel browser prima di partire (AES-GCM 256; la chiave viene
dalla tua frase segreta con PBKDF2-SHA256 e 600.000 passaggi). Su Drive arriva solo il cifrato: né Google né chi
entrasse nel tuo account può leggerlo; scaricarlo non serve a niente senza la frase. La frase non viaggia e non
si salva: su ogni dispositivo resta solo la chiave, che il browser non lascia estrarre. L'agenda chiede a Google
il permesso più stretto (`drive.file`): vede solo il file che crea lei, non il resto del tuo Drive.
Gratis: un'agenda occupa pochi kilobyte dello spazio gratuito di Drive.

**Se dimentichi la frase** il file su Drive non si apre più e nessuno lo può recuperare. I dati sui dispositivi
restano: per ripartire cancella il file da Drive, scollega (☰ → Sincronizzazione con Drive… → Scollega) e
ricollega con una frase nuova. Scrivila in un posto sicuro, non dentro l'agenda.

### Collegarla, la prima volta (una volta sola)

Serve un **ID client** di Google: un codice che dice a Google quale app chiede il permesso. Si crea gratis con il
tuo account, in 10 minuti:

1. Apri [console.cloud.google.com](https://console.cloud.google.com) con il tuo account Google (la prima volta
   chiede di accettare i termini). In alto **Seleziona un progetto → Nuovo progetto**, nome `Agenda`, **Crea**.
2. Menu ☰ → **API e servizi → Libreria** → cerca **Google Drive API** → **Abilita**.
3. Menu ☰ → **Google Auth Platform** (nelle versioni vecchie: «Schermata consenso OAuth») → **Inizia**:
   nome app `Agenda`, email di assistenza la tua, pubblico **Esterno**, contatto la tua email → **Crea**.
4. **Pubblico** → **Utenti di test → Aggiungi utenti**: la tua email Google. Lo stato resta «In test»: va bene così.
5. **Accesso ai dati → Aggiungi o rimuovi ambiti**: spunta `…/auth/drive.file` («solo i file di Google Drive
   specifici che utilizzi con questa app») → **Aggiorna** → **Salva**.
6. **Client → Crea client**: tipo **Applicazione web**, nome `Agenda`. In **Origini JavaScript autorizzate**
   metti gli indirizzi da cui apri l'agenda: **`https://lexv777.github.io`** (quella pubblicata: solo questo, senza
   `/agenda` né «/» finale) e, se la usi anche sul PC dalla cartella, `http://localhost:8765`. In **URI di
   reindirizzamento autorizzati** gli indirizzi completi, con la «/» finale: **`https://lexv777.github.io/agenda/`**
   e `http://localhost:8765/` (servono all'iPhone, vedi sotto). **Crea** e copia l'**ID client**,
   quello che finisce con `.apps.googleusercontent.com`. Il «client secret» non serve: non metterlo da nessuna parte.
7. Nell'agenda tocca la **nuvola** in alto (o ☰ → **Sincronizzazione con Drive…**), incolla l'ID client →
   **Collega Google Drive** → scegli il tuo account. Google avvisa che l'app non è verificata (è la tua, in prova):
   **Continua**, lascia spuntato il permesso sui file → scegli la **frase segreta** (almeno 12 caratteri; meglio
   quattro o cinque parole a caso) e ripetila.
8. Sull'altro dispositivo: stessa voce, stesso ID client, e la frase già scelta. Le due agende si uniscono.

L'ID client non è un segreto (ogni sito che usa l'accesso con Google lo mostra), la frase sì. Per non doverlo
incollare su ogni dispositivo sta in **`config.json`**, accanto a `index.html`: `{ "googleClientId": "…" }`. Chi apre
l'agenda da quell'indirizzo preme solo **Collega Google Drive**. Quello dell'agenda pubblicata è nel progetto
Google Cloud «Agenda» (`agenda-517519`), con origini `https://lexv777.github.io` e `http://localhost:8765` e
reindirizzamenti `https://lexv777.github.io/agenda/` e `http://localhost:8765/`.

**Su iPhone** (app aggiunta alla schermata Home) la finestra di Google non torna all'agenda, e a volte la libreria
di Google non arriva (rete lenta, un blocco contenuti di Safari). In questi casi l'agenda stessa va da Google e
torna indietro con il permesso: la pagina si ricarica e il collegamento riprende da solo (scelta della frase,
oppure allineamento). Il permesso torna nell'indirizzo e l'agenda lo toglie subito; un controllo casuale
(`state`) scarta le risposte che non ha chiesto lei.

### Come si allinea

- Mentre scrivi, 20 secondi dopo l'ultima modifica le novità partono; all'apertura, ogni 5 minuti e quando torna
  la rete l'agenda guarda se sull'altro dispositivo è cambiato qualcosa.
- Si unisce **pagina per pagina**: vince la modifica più recente, le pagine cancellate restano cancellate.
  La riga che stai scrivendo non viene mai toccata da quello che arriva. Tieni l'ora dei dispositivi automatica.
- Il **puntino sulla nuvola**: verde allineata; chiaro (lime nello stile Ravenna) modifiche in partenza o
  allineamento in corso; arancio serve un tocco; grigio senza rete; rosso qualcosa non va (toccala: l'avviso dice cosa; sul PC basta
  passarci sopra col mouse).
- **Google dà il permesso per un'ora, e l'agenda lo rinnova da sola.** Aprendola (o tornandoci, in linea) dopo
  l'ora, passa un attimo da Google e torna col permesso nuovo, senza domande, poi si allinea: serve che in quel
  browser tu sia entrato in Google (la prima volta lo fai collegandola). Non parte con una finestra aperta (es. un
  messaggio vocale da confermare): ci riprova al ritorno successivo. Se Google vuole qualcosa (accedere di nuovo,
  scegliere fra più account), l'agenda torna a chiedere il tocco: la nuvola è arancio e compare **Allinea** (un
  tocco, la finestra di Google si apre e si richiude; su iPhone l'agenda passa da Google e torna). Dopo un tentativo
  non riuscito aspetta 6 ore prima di riprovare da sola; dopo tre di fila su quel dispositivo smette e resta il
  tocco (ricollegando la sincronizzazione riprova). Senza permesso l'agenda funziona lo stesso: le modifiche
  restano lì e partono al primo allineamento.
- Le impostazioni viaggiano con i dati (aspetto, ore della pagina, inizio dell'agenda, skill spente), tranne quelle
  del singolo dispositivo: la pagina dove eri, il «solo lo stilo scrive», la data dell'ultimo backup.
- Il **backup** resta: è la fotografia di un giorno, da tenere fuori da Drive.

Limiti: da un indirizzo `http://192.168.…` (la prova dal tablet sulla Wi-Fi) non si può collegare, perché la
cifratura del browser e Google chiedono `https://` o `localhost`. I dati di un'agenda sono legati all'indirizzo da
cui la apri: su tablet e PC usa `https://lexv777.github.io/agenda/`.

## Com'è fatta

```
index.html, manifest.webmanifest, sw.js   pagina, dati per l'installazione, funzionamento offline
css/agenda.css                            aspetto (dentro la pagina tutto in cqh/cqw: identica a ogni dimensione)
css/tema-ravenna.css, css/caratteri/      stile Ravenna (vale solo con la skill accesa) e i suoi caratteri
js/app.js                                 avvio e oggetto `agenda`, l'unica porta per le skill
js/core/                                  il nucleo
   libro.js        impaginazione, sfogliata 3D, trascinamento, navigazione
   piano.js        l'elenco delle pagine di un'annata
   store.js        memoria (IndexedDB), salvataggio automatico, export/import
   registro.js     cosa hanno aggiunto le skill, eventi, errori
   ui.js           barra, menu, finestre, avvisi
   campi.js        righe e caselle che si salvano da sole
   fascia.js       la fascia del giorno: promemoria e bottoni che le skill mettono sotto la testata
   riquadri.js     i riquadri: spazi delle pagine dove le skill fanno scrivere (es. le priorità)
   testi.js        tutto il testo scritto, campo per campo, con la sua pagina (o la sua scheda); i nomi @ e #
   calendario.js   date in italiano, settimane ISO, feste nazionali (anche il 4 ottobre dal 2026)
   pagine-nucleo.js copertina, retrocopertina, pagina di note
js/skills/                                le skill (una per file) + indice.js + _modello.js
js/vendor/                                l'SDK di Anthropic per il messaggio vocale, già impacchettato (vedi il suo LEGGIMI)
strumenti/                                server di prova, controlli, generatore delle icone
```

Nessuna compilazione: i file si modificano e si ricarica la pagina. L'unica libreria è l'SDK ufficiale di
Anthropic in `js/vendor/`, già pronto, che il messaggio vocale carica solo quando serve.

## Le skill

Ogni funzione dell'agenda è una **skill**: un file in `js/skills/` che riceve l'oggetto `agenda` e ci aggiunge
tipi di pagina, pagine nel libro, strumenti nella barra, voci di menu, impostazioni, reazioni a eventi.
Anche le pagine di base sono skill, così l'impianto è provato fin dal primo giorno.
Dal menu ☰ → **Skill** si accendono e spengono (l'agenda si riapre). Se una skill si rompe,
compare un avviso col suo nome e il resto dell'agenda continua a funzionare.

| Skill | Cosa fa |
|---|---|
| `calendario-annuale` | due pagine in apertura con i 12 mesi; tocchi un giorno e ci vai |
| `pagina-settimanale` | settimana su doppia pagina: lun–gio a sinistra, ven–dom + note a destra |
| `pagina-giornaliera` | un giorno per pagina: appuntamenti per ora, da fare con spunta, note |
| `scrittura-a-mano` | penna, evidenziatore, gomma, annulla/ripeti; riconosce lo stilo |
| `diario-incontri` | una scheda per incontro dopo il suo giorno; la prossima azione torna nel giorno fissato |
| `priorita` | tre priorità in testa al giorno e nella settimana; le aperte si riportano avanti con un tocco |
| `ricerca` | cerca in tutto il testo scritto a tastiera e porta alla pagina; lente, menu o Ctrl+F |
| `collegamenti` | **Persone e progetti**: raccoglie @nomi e #progetti, con la cronologia di ognuno; li propone mentre scrivi |
| `rubrica` | una scheda per persona in una finestra: recapiti, compleanno nella fascia del giorno, note, pagine che la nominano |
| `progetti` | una scheda per #progetto in una finestra: obiettivo, scadenza nella fascia del giorno, stato, persone, cose da fare, pagine che lo nominano |
| `revisione` | la pagina accanto alla domenica: cosa è rimasto aperto e cosa arriva la settimana dopo, con le note; promemoria il venerdì |
| `annotazione` | bottone «+»: una frase come «domani alle 10 dentista» va da sola nel giorno e nel posto giusti |
| `messaggio-vocale` | bottone col microfono: un messaggio detto a voce, letto da un'AI, diviso nei posti e nelle schede giusti; mostra e poi scrive |
| `tema-ravenna` | colori e caratteri dello stile Ravenna; dal menu si torna alla carta |
| `backup` | esporta/importa tutta l'agenda in un file cifrato con la frase segreta; promemoria ogni 14 giorni |
| `sincronizzazione` | la stessa agenda su tablet e PC attraverso un file cifrato con la tua frase nel tuo Google Drive |

### Aggiungere una skill

1. copia `js/skills/_modello.js` con un nome nuovo (in testa c'è l'elenco completo di cosa si può fare);
2. aggiungi il nome del file in `js/skills/indice.js`;
3. aggiungi `./js/skills/<nome>.js` all'elenco `NUCLEO` in `sw.js`;
4. lancia i controlli:

```powershell
py strumenti\controlla.py
```

Il controllo verifica la sintassi di tutti i file, che indice e `sw.js` siano completi e che la versione
in `js/app.js` e `sw.js` sia la stessa. Quando si pubblica una versione nuova si alza `VERSIONE` in entrambi.

### Regole per non perdere dati

- Una pagina che vuole ricevere le annotazioni veloci e il messaggio vocale dichiara i suoi posti con
  `agenda.destinazione(…)`, con una `descrizione` che dice all'AI cosa ci va; chi scrive da fuori in un campo che
  una pagina mostra usa `agenda.dati.scriviCampo`, che aggiorna anche le pagine già pronte.
- Una skill con schede proprie (rubrica, progetti, incontri) le fa compilare al messaggio vocale con
  `agenda.scheda(…)`: dichiara i campi, le schede già scritte, `prepara` (quello che scriverà davvero, per
  l'anteprima) e `scrivi`. Scrive sempre la skill padrona, con le sue regole: il messaggio vocale non tocca i
  suoi record.
- Chi vuole comparire nella revisione della settimana dà le sue voci con `agenda.elenco('aperte', …)` o
  `agenda.elenco('in-arrivo', …)`: la revisione le chiede per nome e non legge i dati delle altre skill.
- Una skill che salva dati suoi li descrive con `agenda.cercabile(prefisso, …)`: su che pagina stanno e come si
  chiamano i campi. Così la ricerca li trova e porta al posto giusto; senza descrizione la ricerca cerca il record
  come se fosse una pagina, e se nel libro non c'è lo salta. Con `persone(campo, rec)` dice quali campi contengono
  nomi di persone anche senza @ (come il «con chi» degli incontri). Chi tiene record fuori dal libro, in una finestra
  (come la rubrica), al posto della pagina dà `apri(id, campo)` e `titolo(rec)`, e con `persona(rec)` il nome della
  persona di cui parla il record (con `nome(rec)` un nome qualsiasi, es. «#cucina» per i progetti): così ricerca e
  Persone e progetti li trovano e li aprono.
- Ogni pagina ha un `id` stabile (es. `giorno:2026-12-11`, `settimana:2026-W50:sx`): è la chiave con cui
  si salva quello che c'è scritto. **Non cambiare gli id esistenti**, o le pagine scritte resterebbero orfane.
- La settimana a cavallo dell'anno compare in entrambe le annate con gli stessi id: è la stessa pagina.
  Lo stesso vale per le settimane che la prima annata prende dall'anno prima quando c'è un inizio
  (`inizioAgenda`): `giorno:2026-12-12` sta nell'agenda 2027. Per aprire una pagina in un'annata si usa
  `libro.apriAnno(anno, { id })`, che porta all'annata giusta (e, se è già aperta, alla pagina e basta).
- Le pagine che si aggiungono e tolgono (es. le schede degli incontri, `incontro:2026-12-11:<chiave>`)
  hanno una chiave che non si riusa: togliere una scheda non sposta gli id delle altre.
- L'inchiostro è salvato in coordinate di pagina: se si cambia l'impaginazione di un tipo di pagina già usato
  (es. le ore della pagina del giorno), i tratti a mano non si spostano con le righe. Vale anche per accendere
  o spegnere una skill che mette un riquadro nella pagina (es. **Priorità**): il testo a tastiera segue le righe,
  i tratti a mano no. Meglio decidere quali riquadri tenere prima di scrivere molto a mano.
- Le priorità stanno in record propri (`priorita:2026-12-12`, `priorita:2026-W50`), non in quelli delle pagine:
  spegnere la skill le nasconde, non le cancella.
- **Le pagine possono arrivare da un altro dispositivo** mentre l'agenda è aperta. Una skill che all'avvio si fa un
  elenco in memoria (come rubrica, progetti, incontri) ascolta anche `pagina:arrivata` (id, record) e
  `pagina:eliminata` (id); il libro si ridisegna da solo.
- La sincronizzazione presta la sua chiave a chi cifra con la stessa frase (oggi il backup) con
  `agenda.leggiElenco('chiave-cifratura')` → `[{ chiave, sale, iterazioni }]`: la chiave si usa ma non si legge
  (non estraibile). Le funzioni di cifratura sono quelle esportate da `js/skills/sincronizzazione.js`. Per cancellare si usa `agenda.dati.elimina`, così la
  cancellazione si ricorda e non torna indietro da un altro dispositivo.
- Le impostazioni che cominciano con `locale.` restano su quel dispositivo e fuori dal backup (es. il collegamento
  a Drive e la sua chiave, la chiave API del messaggio vocale); le altre viaggiano con i dati.

## Idee per le prossime skill

Da impostare insieme, una alla volta:

- segnalibro a nastro che resta dove l'hai lasciato; sfogliata veloce trascinando il bordo
- pagina mensile (vista del mese su doppia pagina) e planning annuale
- santo del giorno, fasi lunari, alba e tramonto
- riconoscimento della scrittura a mano (anche per poterla cercare)
- appuntamenti ricorrenti, promemoria con notifica
- leggere gli appuntamenti di Google Calendar dentro le pagine
- modelli di pagina che costruisce chi la usa (es. verbale di una riunione, lista)
- zoom con due dita per scrivere fine; inserire una foto in una pagina
- pagina di fine anno con gli obiettivi per area e quanto sono avanzati, calcolato (somma, media, settimane fatte)
  dai numeri scritti a fine settimana; più i numeri contati dall'agenda (proposta del 12/12/2026, rimandata)
- messaggio vocale anche da fuori dell'agenda (es. un bot Telegram che lo mette in coda per il prossimo avvio);
  la versione dentro l'agenda c'è dalla 0.12.0
