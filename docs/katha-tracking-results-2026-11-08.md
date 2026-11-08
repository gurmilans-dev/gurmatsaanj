# Katha recognition and line-following reliability — 8 November 2026

This pass fixes four Katha failures found in the code. The intended live setup is a direct sound-mixer feed into the laptop. No mixer recording or microphone accuracy measurement was performed.

## Behavior changes

1. **Voice search opens the selected Katha passage.** Voice suggestions previously linked to the ordinary Shabad reader, losing Katha mode and the matched line. Links now preserve Katha mode and canonical `verseId`. Full Ang selection also carries the source and seed Shabad. The reader resolves the verse ID against the returned passage; an absent ID falls back to the existing explicit line/default selection. Kirtan suggestion links retain their existing destination.
2. **Hindi-script recognition can follow Gurmukhi lines.** The Katha matcher now converts common Devanagari characters before normalization, using the same character mapping already used by the backend and existing line matcher. Previously it discarded these characters. This handles script differences; it does not correct arbitrary recognition errors or paraphrases.
3. **An ambiguous distant match cannot confirm itself.** Previously the four-word and six-word searches within one evaluation could satisfy the two-observation gate. Production recognition now exposes a segment identity independently of diagnostic recording. Interim/final revisions, repeated evaluation, and neighbor arrivals do not become new evidence. A new result segment can confirm the same spoken words within the existing 3.5-second window. Restart/reset scopes remain separate; removed or empty interim hypotheses withdraw pending evidence. Text-only callers use normalized words as a fallback.
4. **Current passage tracking becomes available independently of neighbors.** The current Shabad is published immediately; each neighboring Shabad joins in reading order as it arrives. Ang requests still run in parallel, but the current Ang no longer waits for both neighbors. Old responses are ignored after navigation.

The native identity follows result-list indexes and recognition-session scope. The [Web Speech specification](https://webaudio.github.io/web-speech-api/#speechrecognitionevent) describes final/interim result updates; [MDN documents `resultIndex`](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognitionEvent/resultIndex) as the lowest changed index. A browser result segment is a software boundary, not proof of an acoustically independent utterance.

The ASR engine/language, live audio routing, matching scores and thresholds, strong-match bypass, locality/boundary gates, manual anchoring and its cooldown remain in place. No backend calls were added to the tracking loop. The deterministic Kirtan matcher and semantic artifacts were not edited.

## Recorded comparison

The same fixture file was used before and after the implementation. The baseline was captured with the runtime from commit `04a002a`; its source hash records the original working-file bytes. The updated source files and fixture have LF rules for reproducible subsequent hashes.

| Constructed text contracts | Before | After |
| --- | ---: | ---: |
| Complete scenarios passing | 14/20 | 20/20 |
| Individual steps passing | 15/23 | 23/23 |

The six changed outcomes cover Devanagari/mixed-script input and four distant-confirmation scenarios. Other cases cover Gurmukhi, Roman text, matra drift, opening/Rahao selection, commentary and filler holds, previous/next Ang movement, and staying on the current Ang.

These are small constructed React/timer contracts, **not an ASR accuracy percentage, real BaniDB recall, measured latency improvement, or production false-switch rate**. The confirmation fixtures deliberately use artificial Latin words with ambiguous initials; these are not Gurbani transliterations. Verse/group IDs in these fixtures are synthetic.

- [Baseline observations](examples/katha-tracking-before.json)
- [Updated observations and comparison](examples/katha-tracking-after.json)
- Fixture SHA-256: `c117afb9d5a0db6952bdff27a9ad06d3eda7c6e084842d4cd8875a1bfe12fbe2`

Each JSON report includes per-step inputs, expected/actual line selection, tracking status, confidence, reason and navigation, plus the fixture and tracker hashes. The updated report also identifies the recognizer and normalization sources. Comparison rejects a different fixture hash or case selection. Seven additional Katha safety tests exercise expiration, stop/manual anchors, native revisions/repetition, restart scopes and interim withdrawal; those are outside the 20-case score.

## Verification

- `cd frontend; npm test`: **266/266 passed** across 23 files.
- `npm run build`: passed; the existing large-chunk warning remains.
- Focused tests: 27 Katha tracking, 10 reader loading/verse-selection, 4 production observation, and 11 suggestion/freshness tests passed. Loading tests control deferred requests; they do not time real BaniDB.
- Both `http://localhost:5000/health` and `/api/health` returned `status: ok` from the running API.
- `https://localhost:5173/katha` returned HTTP 200. This is a route reachability check only.
- Browser visual checks and real mixer recognition remain incomplete: the computer-use browser host was unavailable. No live microphone session was started.

Reproduce the constructed comparison from `frontend/` in PowerShell:

```powershell
$env:KATHA_EVAL_REPORT = '../docs/examples/katha-tracking-after.json'
$env:KATHA_EVAL_COMPARE = '../docs/examples/katha-tracking-before.json'
npm test -- test/kathaLineTracking.test.js
Remove-Item Env:KATHA_EVAL_REPORT, Env:KATHA_EVAL_COMPARE
```

## Next check with the mixer

1. Make the mixer/USB interface the Windows or browser recognition input. In `/setup`, run **Test recognition** and confirm that the displayed words come from the mixer. The audio-meter device selector alone does not route the live recognition engine; the setup panel already explains this distinction.
2. Refresh `/katha`, speak a distinctive Pangti, and select its suggestion. Confirm that Katha mode remains active and the selected Pangti is highlighted. Repeat with full Ang selection, including a Dasam source result if available.
3. Start the reader mic, recite adjacent lines, then explain them in ordinary speech. Check that line movement follows recitation and commentary leaves the passage in place. Repeat the same Pangti, return to Rahao, manually choose a line, and read across an Ang boundary. Check **Stay on current Ang** separately.
4. Record incorrect recognized words separately from correct words that selected the wrong line. A representative, independently reviewed mixer session is needed before changing recognizers or tuning thresholds. Existing opt-in session capture/evaluation tools can support that next measurement.
