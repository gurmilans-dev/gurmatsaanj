**Shabad retrieval: before and after, 7 November 2026.** Voice search now reserves its first word-query slots for the last six, four, three, and two normalized words, in that order. Short inputs use the available words; duplicates occupy one slot. Existing sliding windows and omitted-word variants follow. Required suffixes also survive the old short-word filter, so a two-word Roman phrase such as `tu hi` is searched.

The frontend freshness fix was saved independently in commit `b52a537` before this backend change. Its [verification note](voice-search-freshness-2026-11-07.md) records previous-phrase labels, hidden stale confidence badges, cancellation, expiration, and incomplete browser verification.

| Measurement | Before | After |
| --- | ---: | ---: |
| Required suffixes sent for the demonstrated eight-word phrase | 0 / 4 | 4 / 4 |
| Required suffixes sent across the retrieval fixtures | 9 / 76 | 76 / 76 |
| Constructed targets retrieved | 6 / 20 | 20 / 20 |
| Constructed targets ranked first, with the designated verse | 6 / 20 | 20 / 20 |
| Retrieval cases satisfying every contract | 3 / 22 | 22 / 22 |
| Original ranking cases satisfying every contract | 24 / 24 | 24 / 24 |
| Original ranking targets first, with the designated verse | 20 / 20 | 20 / 20 |

For `ਮਨ ਤੂੰ ਜੋਤਿ ਸਰੂਪੁ ਹੈ ਆਪਣਾ ਮੂਲੁ ਪਛਾਣੁ`, the first four word requests are now:

| Words | Query | Search type |
| ---: | --- | ---: |
| 6 | ਜੋਤਿ ਸਰੂਪੁ ਹੈ ਆਪਣਾ ਮੂਲੁ ਪਛਾਣੁ | 2 |
| 4 | ਹੈ ਆਪਣਾ ਮੂਲੁ ਪਛਾਣੁ | 2 |
| 3 | ਆਪਣਾ ਮੂਲੁ ਪਛਾਣੁ | 2 |
| 2 | ਮੂਲੁ ਪਛਾਣੁ | 2 |

Previously all eight word requests used older windows or their spelling-recovery variants. None included the final word `ਪਛਾਣੁ`. The new order retains four recovery slots for this example and preserves all ten initials requests. An explicit omitted-word fixture and initials-only fixtures still retrieve their targets.

The [retrieval fixtures](../backend/tests/fixtures/shabad-retrieval.cases.js) return a target only for its specified query, search type, and filters. They cover Gurmukhi, Roman, Devanagari, two/three/five words, short Roman words, long transcripts, repeated words, a distinctive newest word, omitted-word and initials fallbacks, filters, empty results, and insufficient input. Devanagari routes reflect the existing transliterator's bindi mapping; normalization was not changed. These are related, constructed cases, not a representative sample of live performances. The 76 suffix checks include repeated phrases across different cases.

The [before report](examples/shabad-retrieval-before.json) was collected with the original planner, and the [after report](examples/shabad-retrieval-after.json) uses the identical fixtures. During fixture validation, a Devanagari competitor route had an incorrect nasal mark; it was corrected, and both runs were collected again against the original and updated implementations. Each report saves full query/type/filter traces, returned synthetic IDs and counts, target presence/rank/score/verse, request counts, Node version, Git revision, and SHA-256 hashes. A comparison rejects a different suite or fixture hash.

- Retrieval fixture SHA-256: `46eec84d92c5920f1ac9f026da57e4bfe5c5aa834a1360088bd1f0ba67d1fa3a`.
- Before matching-source SHA-256: `3495e11723cba7a654744931a41ec99577d875f10fe936ddf1df2cb524c08518`.
- After matching-source SHA-256: `7af6d9c7c6bb2c10035d630215c829e7a40a2ff7cde7006f25d7850bc6cf8ea6`.

Both reports name revision `b52a537` because measurement preceded the backend commit. Source hashes identify the actual working-tree implementations. The [ranking recheck](examples/shabad-retrieval-ranking-recheck.json) preserves the original fixture hash; every returned suggestion row, score, winning verse, and request count is identical to the previous ranking report. The default evaluator suite and existing ranking fixtures remain unchanged. `.gitattributes` pins LF endings for the three hashed source/fixture files so Windows checkout conversion cannot invalidate the saved byte hashes.

The runtime diff is confined to query ordering and keeping required short-word suffixes. The last-fourteen-word window, score-before-grouping, deterministic tie-breaking, filter forwarding, search-type detection, `{ transcript, suggestions }` API response, and 3.5-second per-search timeout remain intact. Requests stay within eight word queries and eighteen total upstream calls. Counts are unchanged in 21 of the 22 retrieval cases; `tu hi` changes from zero to one request. No generic query uses Ang search type 5. Speech recognition, line tracking, switching thresholds, semantic search, and generated assets were not modified.

Recheck from the repository root:

```powershell
node tools/evaluate-shabad-search.mjs --suite retrieval --compare docs/examples/shabad-retrieval-before.json --out .cache/shabad-retrieval/recheck.json --check
node tools/evaluate-shabad-search.mjs --compare docs/examples/shabad-search-ranking-after.json --check
```

Verification:

- Backend `npm test`: **119 passed**, including 27 retrieval/evaluator tests. The timeout check controls timers and confirms the unchanged 3500 ms deadline without making a wall-clock latency claim. Tests use controlled retrieval and local ephemeral API ports, with no BaniDB calls.
- Frontend `npm test`: **199 passed** before the separate freshness commit; no frontend source changed afterward.
- Frontend `npm run build`: passed before the freshness commit, with the existing large-chunk warning.
- `npm run dev` on temporary port 49994: `/health` and `/api/health` returned HTTP 200 and `status: ok`. The temporary process was stopped afterward.
- Browser/microphone checks on `/kirtan` and `/katha` remain incomplete. Browser inventory returned `The browser access host is unavailable`; the earlier native-browser attempt could not safely determine the current URL. No authentic audio or browser display success is claimed.

To finish live verification, reload the app with the updated backend, enable the microphone on each page, and retry the demonstrated phrase. Confirm the recognized text, the expected Shabad, and that fresh cards refer to the current phrase. Extend to another phrase: retained cards should say “Previous phrase”, show their original text, hide confidence badges, and expire after six seconds while live matching remains active.

This milestone establishes constructed query coverage and retrieval behavior. Real BaniDB recall, microphone accuracy, and end-to-end latency are unmeasured. Request scheduling and cancellation deadlines remain the next milestone.
