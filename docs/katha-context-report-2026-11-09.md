# Katha: recitazione e spiegazione automatiche — 9 novembre 2026

Questo report fotografa il commit `f8c78aa`. Il filtro descritto qui ha poi mostrato una regressione sui frammenti rapidi e sulle trascrizioni imperfette: vedere la [correzione successiva](katha-responsiveness-fix-2026-11-09.md). I risultati costruiti qui riportati non dimostravano la reattività nell'uso reale.

Il seguito di Katha ora considera il contesto del discorso prima di autorizzare un cambio di Pangti. Il comportamento si attiva con il normale microfono delle pagine Katha Shabad e Ang, senza scegliere modalità o premere un pulsante a ogni spiegazione.

All'inizio del lavoro il repository era pulito: le modifiche precedenti erano già salvate nel commit `a79ba01`. Questa implementazione è salvata separatamente.

## Comportamento finale

| Situazione | Comportamento |
| --- | --- |
| Recita una Pangti | Il tracker segue il testo riconosciuto, attraverso i controlli di confidenza e vicinanza esistenti. |
| Spiega la Pangti | Conserva la riga; sul laptop compare `Explaining - holding line …`. |
| Inserisce una breve citazione nella spiegazione | Conserva il contesto della spiegazione; il frammento non basta a riattivare il seguito. |
| Riprende una recitazione chiara | Riprende automaticamente, anche ritornando a una riga precedente o al Rahao. |
| Legge più righe consecutivamente | Segue l'ultima parte recitata, anche se il browser consegna più righe nello stesso risultato. |
| Legge tutto e poi spiega | Mantiene l'ultima riga riconosciuta durante la spiegazione. |
| Il browser consegna insieme una Pangti nuova e la spiegazione successiva | Recupera la citazione iniziale completa, la seleziona e poi la mantiene. |
| La lettura riprende nello stesso lungo segmento di spiegazione | Una nuova Pangti completa, cresciuta dopo il contesto esplicativo già osservato, può riattivare il seguito. |
| Pausa o silenzio | Il tempo trascorso da solo non provoca cambi o riprese. |

I controlli manuali esistenti restano disponibili, ma questo flusso non richiede nuovi interventi dell'operatore.

## Come prende la decisione

Il nuovo livello usa un classificatore contestuale deterministico locale: confronta le parole appena riconosciute con il testo canonico, considera il contesto precedente e riconosce segnali linguistici di spiegazione o ripresa in Punjabi, Hindi, Roman e inglese. Non è un modello addestrato di comprensione generale del significato e i suoi punteggi non sono probabilità dell'intenzione del Kathavachak.

Il riconoscitore ora espone anche il testo dell'ultimo segmento nativo. Il tracker utilizza quel testo per evitare che le parole finalizzate precedenti diventino una nuova citazione. La distinzione tra risultati finali e ipotesi intermedie segue la [specifica Web Speech](https://webaudio.github.io/web-speech-api/#speechrecognitionevent); [MDN descrive la lista cumulativa e le revisioni degli interim](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognitionEvent/results). L'interpretazione recitazione/spiegazione è una scelta dell'applicazione, non una classificazione fornita dal browser.

La ripresa dopo una spiegazione richiede normalmente almeno quattro parole canoniche allineate, oppure una Pangti breve completa e non ambigua. Segmenti finali brevi possono essere uniti se consecutivi nel testo canonico, appartenenti alla stessa sessione del riconoscitore e distanti al massimo quattro secondi. Una revisione dello stesso segmento, un riavvio, un frammento ritirato o parole semplicemente ripetute non possono costruire artificialmente questa evidenza.

Il testo analizzato e la memoria sono limitati: 64 parole recenti per segmento, finestre canoniche precalcolate, allineamenti fino a 24 parole. La stessa osservazione non viene riclassificata a ogni render o all'arrivo di un vicino. Non sono state aggiunte chiamate di rete al ciclo del tracker, dipendenze o chiavi API.

Anche il rilevatore indipendente di Anand Sahib usa questo controllo in Katha, per evitare che una citazione dentro una spiegazione cambi pagina aggirando il tracker. Il suo percorso Kirtan mantiene il comportamento precedente.

Il motore ASR, la lingua, il collegamento del mixer e le soglie originali del matcher non sono stati modificati. Restano i controlli di località, attraversamento dei confini, conferma dei salti lontani, ancoraggio manuale e `Stay on current Ang`. Le chiamate precedenti al tracker che forniscono soltanto testo, senza segmenti nativi, conservano il percorso compatibile precedente.

## Confronto misurato

I 25 scenari sono stati scritti e misurati prima delle modifiche al runtime. Il file delle fixture è rimasto identico nella misurazione finale; il confronto rifiuta fixture o selezioni di casi diverse.

| Verifica costruita | Prima (`a79ba01`) | Dopo |
| --- | ---: | ---: |
| Sequenze con tutte le posizioni/navigazioni corrette | 12/25 | 25/25 |
| Singoli passi con posizione/navigazione corretta | 62/85 | 85/85 |
| Etichette recitazione/spiegazione attese | Non disponibili | 85/85 |

Questi numeri misurano contratti su testo e timer costruiti, con ID di versi sintetici. **Non misurano l'accuratezza del mixer, l'intenzione reale del parlante, il richiamo di BaniDB, la latenza audio→proiezione o gli errori per ora.** Le frasi e le aspettative sono esempi definiti per verificare il comportamento, non annotazioni indipendenti di registrazioni reali.

- [Risultati prima](examples/katha-context-before.json)
- [Risultati dopo e confronto](examples/katha-context-after.json)
- [Fixture congelate](../frontend/test/fixtures/katha-context.cases.js)
- I report includono hash SHA-256 delle fixture e dei sorgenti, parole fornite, posizione/navigazione attesa ed effettiva, stato del discorso e motivazione.

Sono passati anche 18 test aggiuntivi per frammenti, scadenze, riavvii, revisioni, lettura+spiegazione nello stesso risultato, silenzio, ancoraggi manuali, versi lunghi e rilevatore Anand. Questi test sono separati dal confronto dei 25 scenari. I test dei componenti verificano l'indicazione di mantenimento automatico e il passaggio dei segmenti nativi sia allo Shabad reader sia all'Ang reader.

## Verifiche eseguite

- Frontend: `npm test` — **311/311 test passati**, 25 file.
- Produzione: `npm run build` — riuscita; resta l'avviso già presente sui bundle grandi.
- API in esecuzione: `/health` e `/api/health` — entrambi `status: ok`.
- `https://localhost:5173/katha` — HTTP 200; verifica di raggiungibilità, non di comportamento visivo.
- Controllo degli hash e del confronto — riuscito; nessuna modifica alle fixture tra prima e dopo.
- Verifica visiva con Browser Use — incompleta: l'host browser ha restituito `The browser access host is unavailable`.
- Nessuna registrazione o sessione microfono reale del mixer è stata avviata. Backend, ricerca, artefatti semantici e payload del proiettore non sono stati modificati.

Per ripetere il confronto da `frontend/`, in PowerShell:

```powershell
$env:KATHA_CONTEXT_REPORT = '../docs/examples/katha-context-after.json'
$env:KATHA_CONTEXT_COMPARE = '../docs/examples/katha-context-before.json'
npm test -- test/kathaSpeechContext.test.js
Remove-Item Env:KATHA_CONTEXT_REPORT, Env:KATHA_CONTEXT_COMPARE
```

## Limiti e prova con il mixer

Una citazione canonica completa pronunciata durante una spiegazione, senza alcun segnale contestuale che la distingua dalla lettura, rimane ambigua. Riconoscimento errato, traslitterazioni molto diverse o citazioni esterne ai gruppi precaricati possono far conservare la riga finché arriva un'evidenza più chiara. Il nuovo livello non esegue una ricerca globale di altri Shabad durante ogni spiegazione e non cambia automaticamente la visualizzazione in “tutto lo Shabad”.

La prossima verifica deve usare il mixer reale: impostarlo come ingresso effettivo di riconoscimento Windows/Chrome, confermarlo con **Test recognition** in `/setup`, poi provare su `/katha` lettura→spiegazione→ripresa, citazioni brevi dentro la spiegazione, lettura completa→spiegazione finale, ritorno a Rahao e un confine Ang. Nel pannello Voice debug sono visibili stato e motivo della decisione. Per una misura attendibile occorre una sessione reale con revisione indipendente, separando parole riconosciute male da decisioni sbagliate su parole corrette.
