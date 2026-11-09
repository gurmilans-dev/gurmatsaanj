# Correzione della reattività Katha — 9 novembre 2026

Il filtro introdotto in `f8c78aa` poteva impedire o ritardare i movimenti che il matcher precedente riusciva a riconoscere. Il problema è stato riprodotto prima della correzione: nei nuovi scenari rapidi il percorso con filtro passava 1 caso su 11, mentre il percorso compatibile del matcher passava tutti gli 11.

## Cause e correzione

- Il controllo contestuale richiedeva un allineamento quasi esatto prima della ricerca fuzzy. Un errore ASR, una parola omessa o un frammento breve potevano quindi bloccare un risultato corretto. Ora il matcher valuta prima le ultime finestre da 3/4/6 parole, conservando soglie, tie-break, controlli di località, confine, ritorno e conferma dei salti lontani.
- Il solo ultimo segmento nativo perdeva il contesto quando il browser divideva una Pangti in segmenti di una parola. Il matcher usa nuovamente il contesto recente del transcript; il segmento nativo controlla che le parole nuove sostengano il candidato.
- Il recupero della citazione iniziale di un segmento lungo poteva sostituire una riga nuova con l'apertura già letta. Un candidato recente accettato e sostenuto dalle parole nuove ha ora precedenza su quel recupero.
- Un risultato fuzzy accettato, senza segnali espliciti di spiegazione e con sufficiente sostegno lessicale fresco, può seguire immediatamente. Non deve attendere parole finali o una seconda trascrizione perfetta. Durante una spiegazione esplicita rimane una richiesta di evidenza più forte per la ripresa.
- Il recupero delle citazioni iniziali evita anche la scansione ripetuta dei prefissi quando le prime parole non appartengono al testo canonico.

Il controllo della spiegazione viene applicato dopo il matching. Restano i casi di spiegazione con citazioni incorporate, riga letta e spiegata nello stesso risultato, frammenti ritirati, silenzio e rilevatore Anand Sahib. Nessuna modifica al motore di riconoscimento o ai collegamenti audio.

## Verifica

| Scenari costruiti | Prima | Dopo |
| --- | ---: | ---: |
| Reattività con segmento nativo e filtro contestuale | 1/11 | 11/11 |
| Stessi input nel percorso compatibile del matcher | 11/11 | 11/11 |
| Scenari precedenti di recitazione/spiegazione | 25/25 | 25/25 |

I nuovi casi includono avanti/indietro, due parole informative, omissioni/errori ASR, coda recente dopo un'apertura lunga, segmenti di una parola, risultati interim e ripresa dopo spiegazione. Le parole informative seguono le regole originali del matcher; due parole pronunciate non equivalgono sempre a due parole utili dopo normalizzazione.

I test verificano la selezione entro 60 ms di **tempo virtuale dopo l'arrivo del testo**, con aggiornamenti ravvicinati, senza attendere risultati finali. Non sono una misura della latenza microfono→schermo o della precisione del mixer. I test precedenti su frasi più pulite e passi ampiamente distanziati non coprivano questa regressione.

- Frontend completo: **322/322 test passati**, 26 file.
- Build di produzione: riuscita; avviso sui bundle grandi già presente.
- `/api/health`: `status: ok`; `/katha`: HTTP 200.
- Verifica visiva incompleta: host Browser Use non disponibile; il tentativo di osservare la finestra nativa Gurmat Saanj ha restituito che la finestra era minimizzata. Nessuna prova audio reale effettuata.
- [Prima](examples/katha-responsiveness-before.json), [dopo](examples/katha-responsiveness-after.json), [test di regressione](../frontend/test/kathaResponsiveness.test.js).

Il confronto verifica che testi, obiettivi e ordine dei casi siano identici. Il report aggiornato salva hash degli input e dei sorgenti. Il test sul ritiro di un frammento usa ora un frammento breve ancora in attesa e rispetta il normale intervallo di 55 ms: una citazione già sufficientemente chiara può correttamente riprendere prima.

Per ripetere da `frontend/`:

```powershell
$env:KATHA_RESPONSIVENESS_REPORT = '../docs/examples/katha-responsiveness-after.json'
$env:KATHA_RESPONSIVENESS_COMPARE = '../docs/examples/katha-responsiveness-before.json'
npm test -- test/kathaResponsiveness.test.js
Remove-Item Env:KATHA_RESPONSIVENESS_REPORT, Env:KATHA_RESPONSIVENESS_COMPARE
```

Per la prova pratica, fermare il microfono, ricaricare la pagina Katha con Ctrl+F5 e riavviare il microfono. Questo elimina lo stato del vecchio filtro rimasto nella sessione aperta.
