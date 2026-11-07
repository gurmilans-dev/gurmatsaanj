**Gurmat Saanj voice audit, 7 November 2026.** Reviewed revision: `8ada3fdccdeee14e256f553ddcf9f89fa284fd24`. The requested focus is slow line following and slow Shabad changes in both Kirtan and Katha. This is a source audit, deterministic reproduction, and primary-source research review. No live-service accuracy, user-device latency, or recognizer ranking was measured.

The highest-value first step is to remove retrieval and loading delays, repair how fresh observations are counted, and preserve the identified line through navigation. Then compare recognizers on the same recordings. Lowering every confidence threshold would leave several demonstrated correctness problems in place.

The existing foundations are useful: Kirtan line matching is local; Katha caches per-verse features and prioritizes nearby content; automatic Shabad navigation checks candidate margins, freshness and request generations; manual navigation and lock controls exist; recording, synchronized capture, annotation, and evaluation tools already exist. Extend these rather than introduce another independent benchmark stack.

**Verification performed.** The existing frontend suite passed 184 tests in 16 files; the backend passed 64 tests. The frontend production build passed with a large-chunk warning. Nine additional, isolated characterization checks reproduced the behaviors described below. They use real hooks/matchers with controlled transcripts, fake clocks, and stubbed network completions; two hook checks deliberately supply matcher decisions to isolate cursor policy. They establish code behavior, not its frequency in real performances. No inference model was installed, no authentic audio was uploaded, and runtime source files were left unchanged.

The local audit harness is retained in ignored `frontend/.cache/voice-audit/`. From `frontend/`, rerun it with:

```powershell
npm exec -- vitest run --config .cache/voice-audit/vitest.config.mjs
```

Its assertions describe the audited implementation, including undesirable behavior. It is outside the normal test suite and should be converted into desired-behavior regression tests when implementing fixes.

The current path introduces the following waits. They can overlap; their durations should not simply be added.

| Stage | Current behavior | Consequence |
| --- | --- | --- |
| Recognition | Browser Web Speech, `pa-IN`, interim results, one alternative | Transcript timing and engine behavior depend on the browser/service. |
| Kirtan line matching | Last five words; 190 ms scheduling interval | Local scheduling is relatively small; transcript availability and evidence policy can dominate. |
| Kirtan Shabad discovery | Five initials, two misses, candidate margins, two observations separated by at least 1,200 ms | Slow singing and short repeated phrases can delay or prevent confirmation. |
| Global retrieval | Up to 18 upstream searches; wait for all results or each 3,500 ms wrapper | A slow variant delays useful results already available. |
| Katha matching | Local three/four/six-word tails; 55 ms scheduling; limited loaded neighborhood | Reducing the interval further cannot solve blocked loading or unavailable candidates. |
| Navigation | Clear reader/transcript; load content; Kirtan warmup after an ID change | Evidence that found the new Shabad can be lost before its line is displayed. |

**1. High priority: Shabad deduplication discards evidence before scoring.** In [matching.service.js](../backend/src/services/matching.service.js), `dedupe()` at line 223 keeps the first result for each Shabad, while fuzzy ranking starts at line 250. A later returned verse from the same Shabad can be the exact line being sung and is discarded. The controlled reproduction returned a weak verse followed by an exact verse: the resulting Shabad score was **31**. Reversing those same two records produced **100**. This directly affects which candidate clears the switching threshold.

Score verse-level hits first, then aggregate by canonical Shabad ID using the best matching verse. Retain that verse ID/local index and supporting distinct lines. Deduplicate duplicate verse hits without discarding different verses. Add a regression asserting candidate-order invariance and correct behavior for identical text in different canonical locations.

**2. High priority: the word-search budget can omit the newest word.** `searchWindows()` in the same file builds older, longer windows and their deletion variants before newer suffixes. Line 201 takes only its first eight entries. For `ਮਨ ਤੂੰ ਜੋਤਿ ਸਰੂਪੁ ਹੈ ਆਪਣਾ ਮੂਲੁ ਪਛਾਣੁ`, all eight word queries excluded the newest word, `ਪਛਾਣੁ`. Initials searches still run and may rescue retrieval; the finding is specifically about the full-word path.

Reserve budget for the newest two-, three-, four-, and six-word suffixes before adding deletion variants. Weight distinctiveness using corpus word frequency, so common words contribute less evidence. Test corruption at the first, middle, and last word and verify the newest distinctive words actually reach retrieval.

**3. High priority: global search waits for the slowest variant.** Lines 198–217 use individual 3,500 ms races followed by nested `Promise.all()`. An isolated test supplied one immediate exact candidate while all other searches stalled. The exact candidate was withheld until **3,500 ms**. The query generated **18** upstream calls. This is a synthetic scheduling result, not a measured BaniDB response time.

The timeout wrapper does not cancel the underlying request. `banidb.service.js` separately permits upstream retries, so work can continue after the live decision has expired. The frontend discovery lifetime is only four seconds, leaving little room when retrieval spends most of it waiting.

Prefer local lexical retrieval for live recognition. As an intermediate change, use a small staged query plan with one overall deadline, cancellation, in-flight query deduplication, and explicit completion/coverage metadata. Useful candidates can be shown early, but an incomplete result set must not be treated as proof that there is no competing Shabad. Separate early preparation from automatic commitment.

**4. High priority: preloaded queued Shabads still require network line matching.** [useAutoShabadAdvance.js](../frontend/src/hooks/useAutoShabadAdvance.js), line 312, posts every queued candidate's already-loaded verses to `api.trackLine()`. The hook already imports the equivalent local `matchLine()` function. Global discovery begins only after queue evaluation completes. The reproduction fully preloaded a candidate, stalled its backend match, and observed no global fallback or advance during the wait.

Run queued matching locally against cached features. Use one consistent score representation for current and alternative candidates, retain actual scores, and prefetch a bounded number of upcoming items regardless of total queue length. Currently, automatic preload is disabled once the queue contains more than five unique items; on-demand matching then loads all other queue candidates concurrently. The hook's cache is separate from AppContext's reader cache, and queued candidates are returned with a hard-coded confidence of 88 at line 120. Share the data cache and preserve measured evidence instead of manufacturing a display score.

**5. High priority: Katha readiness depends on optional neighbors.** [ShabadPage.jsx](../frontend/src/pages/ShabadPage/ShabadPage.jsx), lines 322–360, follows two previous and two next Shabads in sequential chains, then publishes all groups together. Katha tracking at line 401 stays inactive while `nearbyGroups` is empty, even if the current Shabad is available. [AngPage.jsx](../frontend/src/pages/AngPage/AngPage.jsx), line 155, waits for previous/current/next Ang together before displaying the current Ang. Catching a neighbor's error does not make a slow pending request settle quickly.

Display and track the current group immediately. Add neighbors independently as each arrives, prioritizing the next boundary. Reuse prefetched data when navigating. This improvement can reduce waiting without relaxing a matching threshold. This finding is verified from source; the audit did not time real upstream page loads.

**6. High priority: evidence freshness is inconsistent between modes.** In [useAutoShabadAdvance.js](../frontend/src/hooks/useAutoShabadAdvance.js), line 244, observations are deduplicated by their last-five-initials string. The reproduction appended a genuinely new occurrence of the same five-word phrase twice, 1.5 seconds apart. Neither occurrence generated a new retrieval or confirmed the pending Shabad. A changed recognition observation can contain the same words and still be new evidence.

Katha has the opposite problem. [useKathaLineTracking.js](../frontend/src/hooks/useKathaLineTracking.js), lines 873–893, mutates far-confirmation state inside candidate-quality evaluation. Lines 1077–1111 call that evaluation for several text windows derived from one recognition observation. An actual-hook reproduction with identical candidate lines at indexes 8 and 9 committed index 8 with reason `far-confirmed` on its first transcript observation: the four-word and five-word evaluations confirmed each other.

Introduce a production observation ID containing recognizer epoch, result/utterance identity, revision, monotonic arrival time, and finalized/stable status. Recording IDs currently exposed through `inputEventId` are diagnostics and can be null when recording is off; they are unsuitable as the sole production identity. Score all windows without mutating policy state, then update evidence once per observation. Count a fresh repeated utterance; do not count multiple windows or rapid revisions of one utterance as independent confirmations.

**7. Medium priority: Kirtan warmup can extend beyond its intended duration.** [useLineTracking.js](../frontend/src/hooks/useLineTracking.js), lines 51–63 and 107–113, suppresses matching for 1.5 seconds after a Shabad ID change, or 450 ms after a manual anchor. The warmup return schedules no wakeup. The reproduction delivered the new transcript during warmup, advanced time by two seconds, and observed no matching until another transcript change arrived.

Schedule a bounded retry for the newest still-valid observation, or replace the blanket delay with an explicit context/epoch boundary that rejects old evidence while admitting confirmed new-Shabad evidence. Avoid reusing arbitrary pre-navigation words. Use monotonic elapsed time for these intervals.

**8. High priority for Katha robustness: normalization differs across paths.** `cleanText()` at line 60 of [useKathaLineTracking.js](../frontend/src/hooks/useKathaLineTracking.js) removes characters outside Gurmukhi, Latin, digits, and spaces. It does not transliterate Devanagari first. The same-hook reproduction accepted `ਮਨ ਤੂੰ ਜੋਤਿ ਸਰੂਪੁ ਹੈ` and rejected `मन तूं जोति सरूपु है` as `transcript-too-short`. The Kirtan matcher does transliterate Devanagari. Kirtan's separate initials gate also uses raw characters, causing unnecessary discovery when the equivalent current line arrives in another script.

Create a shared, deterministic normalization contract used by frontend and backend scoring and initials extraction. Preserve separate full-script, tolerant/diacritic, and transliteration channels. Keep BaniDB Unicode selection intact and retain canonical text unchanged for display. Add fixtures for Devanagari, Gurmukhi composition, matra drift, nasal marks, punctuation, and first-letter shorthand. Tolerant normalization should contribute evidence rather than erase all spelling distinctions.

**9. High priority before making jumps faster: stale far-line evidence survives misses.** In [useLineTracking.js](../frontend/src/hooks/useLineTracking.js), lines 175–201, a nontracked result does not clear an existing pending far jump once a current line is known. Pending far evidence has no timestamp. The controlled hook reproduction observed a far candidate, an unrelated miss, a ten-second gap, then the far candidate again; the second hit committed. That differs from the comment's requirement for consecutive wins.

Clear or decay pending evidence after contradictory/no-match input and expiry. Confirm with distinct fresh observations, explicitly handle Rahao returns, and keep proposed candidate quality separate from the quality of the committed cursor. The hook currently publishes `tracked`, `confidence`, and freshness before deciding whether a far candidate is allowed to move the cursor.

**10. Medium priority: handoff loses the matched line and Katha discovery has limited reach.** `handleAutoAdvance()` in [ShabadPage.jsx](../frontend/src/pages/ShabadPage/ShabadPage.jsx), line 445, navigates using only the Shabad ID. Loading resets the transcript at line 245, and initial selection uses the main verse unless a route line is supplied. Carry the verified candidate verse ID/index, data-cache handle, and evidence context into navigation. Revalidate canonical identity before displaying it.

Katha deliberately searches loaded reading-order neighbors: up to two Shabads each way on the Shabad page, and previous/current/next on the Ang page. There is no general global Katha discovery path; the Anand Sahib watcher is a special exception. An unrelated quotation cannot be found by lowering a local threshold. Add background global candidate suggestions after sustained local failure, while retaining different policies for a temporary quotation and a move to another passage. Locality gates and manual lock must continue to control commitment.

**11. Medium priority: heuristic scores conceal missing evidence.** The global transition branch at lines 368–383 of [useAutoShabadAdvance.js](../frontend/src/hooks/useAutoShabadAdvance.js) treats the current Shabad as confidence zero when it is absent from the returned candidate list. Failure to retrieve the current Shabad does not establish that its text is incompatible. Local, queue, and global scores also have different transformations. Evaluate the current Shabad explicitly with the same scorer as alternatives, retain runner-up and coverage information, and describe scores as match strength until calibrated against labeled outcomes.

**12. Medium priority: recognition and audio health need production visibility.** [useVoiceRecognition.js](../frontend/src/hooks/useVoiceRecognition.js) hard-codes one alternative, ignores recoverable network errors in the user-visible state, restarts immediately on end, and swallows restart exceptions. `isListening` is set when `start()` is requested, without an `onstart` acknowledgment. Normal operation uses the browser-selected microphone; explicit-track input is reserved for test capture. `/setup` checks the meter against the default device, but cannot establish that browser processing matches the meter's stream.

Expose starting, receiving, reconnecting, stalled, and denied states, together with time since the last actual result and restart counts. Add bounded recovery/backoff and an actionable persistent failure state. Keep a bounded matching text buffer rather than repeatedly splitting an entire service's transcript. If supporting explicit production capture, test `start(audioTrack)` capabilities and own one selected stream for both metering and recognition. Compare room-mic and vocal mixer feeds, and compare audio-processing settings on the actual setup; neither the meter nor a synthetic English control proves Kirtan recognition quality.

The research supports a modular, canonical-output system and a measured recognizer comparison.

| Primary source reviewed | Relevant evidence | Implication for this repository |
| --- | --- | --- |
| [Singh, Live Gurbani Tracking, 2026](https://arxiv.org/html/2607.13457v1) | A Kirtan-specific pipeline separates ASR, canonical matching, and state decisions. The study reports 57.9% frame accuracy on 12 cases derived from four performances; its simple benchmark excludes Katha and cross-Shabad transitions. | Strong domain relevance, limited coverage. Borrow the decomposition and evaluation discipline; those results do not establish expected Gurmat Saanj accuracy. |
| [Author's prototype and model description](https://www.karanbirsingh.com/gurbani-captioning/) | A roughly 120M Punjabi Conformer was adapted to Kirtan and quantized. The author reports about 490 ms computation for a ten-second window on an Apple Silicon CPU core. | Benchmark a small domain model locally. Compute time for an existing window is not end-to-end recognition or display latency, and Windows hardware must be measured separately. |
| [AI4Bharat Punjabi model card](https://huggingface.co/ai4bharat/indicconformer_stt_pa_hybrid_ctc_rnnt_large) | Punjabi hybrid CTC/RNNT, 120M encoder, MIT label; artifact access requires accepting the repository's conditions. | A relevant base-model candidate, without a promise of singing accuracy or plug-and-play streaming. |
| [Reference implementation and license](https://github.com/karanbirsingh/kirtan-captioning) | Independent ASR backend interface, optional CTC support, and local ONNX path. Its current repository license is CC BY-NC-SA 4.0. | Study its interfaces and benchmark method; check the specific code/model artifact's terms separately before reuse. |
| [Google Chirp 3 documentation](https://docs.cloud.google.com/speech-to-text/docs/models/chirp-3) and [language table](https://docs.cloud.google.com/speech-to-text/docs/speech-to-text-supported-languages) | Streaming and phrase biasing are documented; Punjabi Gurmukhi uses `pa-Guru-IN` and is currently listed as Preview for Chirp 3. | A cloud comparison candidate with explicit locale/region handling. Browser `pa-IN` and Cloud API locale values are separate configurations. No superiority on this application's Kirtan or Katha is established. |
| [Web Speech API draft](https://webaudio.github.io/web-speech-api/) | Describes audio-track input, contextual phrases, local-language availability checks, and unsupported-phrase errors. Interim results can be revised or removed. | Feature-test contextual biasing and local Punjabi availability; do not assume that property presence means the engine supports them. Revisions must not fabricate independent evidence. |
| [Whisper-Streaming, IJCNLP 2023](https://aclanthology.org/2023.ijcnlp-demo.3/) | Uses local agreement and adaptive latency for streaming transcription; reports about 3.3-second latency on its long-form speech task. | A Whisper wrapper can add buffering/confirmation delay. Evaluate it as a challenger; generic speech results do not prove it will follow Kirtan faster. |
| [Gong et al., Interspeech 2015](https://www.isca-archive.org/interspeech_2015/gong15_interspeech.html) | Real-time singing alignment combines lyric and musical observations in a hidden semi-Markov model. | Supports investigating temporal alignment beyond independent text scores. Its experiment is not a Gurbani deployment benchmark. |
| [Khalis Foundation GurbaniAutopilotBench card](https://huggingface.co/datasets/khalisfoundation/GurbaniAutopilotBench) | Describes broader styles, multi-Shabad sessions, session splits, and separate human versus model-derived timing labels. Access/audio sharing is restricted; training overlap is unresolved. | A possible collaboration/evaluation source if access is available. Do not assume the downloadable audio or reported performance is available or comparable here. |

AI4Bharat's [600M multilingual card](https://huggingface.co/ai4bharat/indic-conformer-600m-multilingual) now directs readers to [Indic-Transcribe](https://huggingface.co/bodhan-ai/indic-transcribe-core). That newer card reports Punjabi speech results and uses different license terms. It provides no evidence here of lower Kirtan streaming latency. A newer or larger general-purpose model should remain an experiment until it wins the actual display task.

My proposed architecture keeps fast line following independent of global search:

```text
Selected audio input
  -> recognizer adapter
  -> timestamped, revision-aware observations
  -> shared script normalization
  -> current-line / Rahao / nearby candidate scoring
  -> temporal policy
  -> canonical verse ID + reader/projector commit

The same observations, at a slower bounded cadence
  -> queued and local-corpus retrieval
  -> candidate prefetch and verification
  -> mode-specific Shabad transition policy
```

Build a compact lexical corpus index containing canonical source/Shabad/verse IDs, full Unicode Gurmukhi, transliteration, word frequencies, initials, and character n-grams. Search current content and queued items first; query the wider local index in the background. Existing semantic artifacts represent Shabad-level meaning and display metadata, rather than a complete verse-level lexical index. They can support human topic search; semantic similarity alone does not establish which literal Pangti was performed. Generate a separate versioned index rather than hand-editing semantic artifacts.

Use a small temporal beam or graph with explicit transitions for staying on a line, moving nearby, repeating, returning to Rahao, skipping a verse, crossing a known boundary, and reacquiring after uncertainty. Make observation scoring pure and apply the state update once. Give Kirtan and Katha different transition priors while sharing normalization, identity, freshness, and cache contracts. Continue displaying only verified canonical text. An initial implementation can improve the existing policy incrementally before introducing an HMM or semi-Markov decoder.

For a CTC-based recognizer, softly bias local decoding toward the current/queued vocabulary and compare constrained line scores. Keep an unconstrained discovery path alive so that an incorrectly locked Shabad cannot explain every new sound as its own vocabulary. Explicit hold/uncertain states must remain available during instruments, silence, or Katha explanations. Ordinary speech VAD alone does not identify Gurbani quotation or sung phrase boundaries; tune it against sustained vowels and musical passages if introduced.

I would implement the work in this order:

1. **Correct retrieval and observation bookkeeping.** Score before Shabad aggregation, prioritize recent suffixes, normalize scripts consistently, update confirmation once per fresh observation, expire far-line evidence, and add focused regression tests. Preserve existing operator and request-generation safeguards.
2. **Remove waiting that does not add evidence.** Match queued verses locally, progressively load Katha neighbors, share caches, preserve the verified line through navigation, and wake tracking correctly after warmup. Add monotonic timings for observation arrival, candidate preparation, policy commitment, page readiness, and projector acknowledgment.
3. **Add a local lexical index and explicit candidate state.** Prepare likely next Shabads without switching early. Measure short distinctive cues versus the current five-initial requirement. Tune the confirmation rule only on development recordings.
4. **Benchmark interchangeable recognizers.** Start with the current browser engine, a small Punjabi/Kirtan Conformer candidate, and an optional streaming cloud candidate. Include browser/hardware, model revision, chunking/cadence, processing settings, and actual audio route in each run's metadata. Add a Whisper-family comparison if it is viable on the host. Avoid coupling any provider to projector/navigation code.
5. **Pilot temporal alignment on held-out sessions.** Compare against the repaired existing matcher. Accept additional complexity only if it improves both delay and reliable display behavior.

Use the existing audio-plus-trace capture and review workflow for a real baseline. [recognition-capture-and-accuracy.md](recognition-capture-and-accuracy.md), lines 103–109, explicitly records zero authentic application recordings scored against synchronized independent performance labels. This audit did not change that denominator. Existing deterministic replay and synthetic evaluation establish compatibility and arithmetic, not live recognition accuracy.

For the first useful development set, collect multiple singers/readers and both room and mixer feeds, covering slow/fast Kirtan, repeated Pangtis, Rahao returns, skipped verses, silence, instruments, Katha explanation followed by quotation, nearby Ang/Shabad boundaries, unrelated quotations, and genuine multi-Shabad changes. Include cases where listening begins mid-performance. Separate development and test by whole performance/session, avoiding overlapping excerpts and reserving unseen performers where feasible. Public annotation IDs must be reconciled to this BaniDB version; matching text does not establish a valid audio timebase.

Annotate independently: canonical Shabad/verse identity, audible transition boundary, activity, uncertainty, and optionally verbatim recognized speech for ASR diagnosis. Keep the same audio and annotations across candidate systems. Score each stage separately: retrieval recall at K, wrong-Shabad seconds, time on the correct Pangti, false automatic switches/hour, missed transitions, recovery, intervention frequency, and coverage while held/uncertain. Report audio-to-display latency separately from transcript-to-commit processing time. Keep Kirtan and Katha results separate, and count slow or missed transitions rather than reporting latency only for successful ones.

The current evaluator deliberately withholds exact latency when annotation timing uncertainty is nonzero (`recognition-evaluation.mjs`, line 207). Preserve that honesty: report bounded latency intervals or extend the evaluator to do so, rather than labeling uncertain boundaries as exact. Projector acknowledgment is a round-trip upper bound, not a physical screen-paint measurement.

Provisional engineering budgets are **p95 transcript-to-local-line-commit at or below 200 ms** and **p95 confirmed-transition-to-reader-ready at or below 200 ms for already-prefetched content**, under a defined host workload. These are proposed budgets, not measured achievements or audio-to-display promises. Set end-to-end targets from the first labeled baseline. Select a faster policy on a delay-versus-false-switch tradeoff, and require held-out evidence before claiming an accuracy improvement. With few Shabad transitions, a run containing zero false switches still does not establish a production false-switch rate.

The main unresolved inputs are the user's actual audio route, host hardware/browser, and synchronized examples of delayed transitions. The repository already provides a practical way to capture those. The immediate source-backed fixes above can be prepared before committing to an inference provider or collecting a large training corpus.
