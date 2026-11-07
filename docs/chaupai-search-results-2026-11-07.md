**Chaupai Sahib search failure, 7 November 2026.** The screenshot transcript was reproduced as `ਸੁਖੀ ਬਸ ਮੋਰੇ ਪਰਿਵਾਰਾ ਸੇਵਕ ਸਿਖ ਸਭੇ ਕਰਤਾਰਾ`. Before the fix, a live search returned the same first two incorrect verses shown in the screenshot: verse IDs 19909 and 19667. The expected Chaupai verse was absent from the retrieved candidates, so changing its ranking score could not help.

BaniDB contains the two canonical lines in Shabad **12794**:

- Verse **140041**: `ਸੁਖੀ ਬਸੈ ਮੋਰੋ ਪਰਿਵਾਰਾ ॥`
- Verse **140042**: `ਸੇਵਕ ਸਿੱਖ ਸਭੈ ਕਰਤਾਰਾ ॥੩੭੮॥`

The recognized text differs in spelling and spans these two stored lines. All eight full-word requests returned zero rows. The four-letter initials query `ਸਸਸਕ`, type 0, had **53 results**, but BaniDB returned only the first **20** by default. The required verse was **number 47**. The earlier suffix-priority fixtures did not model upstream pagination, which is why they passed while this real example failed.

An unfiltered canonical-word query did retrieve Dasam Bani, so a missing source filter was ruled out. The fix does not force Dasam Bani or override an operator's filters.

The matcher now requests up to **100 results per initials query**. The BaniDB adapter forwards the supported `results` parameter, bounds it to 100, and includes it in the existing parameter-based cache key. Word requests keep their existing page size. The eight word-query and eighteen total-request budgets, suffix order, 3500 ms timeout, scoring, response structure, and switching policy are unchanged. The [official API definition](https://github.com/KhalisFoundation/banidb-api/blob/dev/swagger.json) documents the `results` pagination parameter.

| Reproduction | Before | After |
| --- | --- | --- |
| Expected Shabad 12794 retrieved | No | Yes |
| Expected verse 140042 rank | Absent | **1** |
| Expected verse's heuristic match score | Unavailable | **79** |
| Upstream requests | 18 | 18 |
| Rows returned for `ਸਸਸਕ`, type 0 | 20 | 53 |

Both a fresh **live BaniDB** request and a **recorded-response replay through the actual HTTP adapter** produced the after result. A fresh API process on a loopback ephemeral port also returned HTTP 200 with verse 140042 first from `POST /api/voice/suggest`, preserving the `{ transcript, suggestions }` response. The replay uses the same recording before and after the patch; its fixture SHA-256 is `d6105624d60a5735b1320d82d6323f0165f9ea2810fe3d72c95f159538bb7e75`.

Evidence:

- [Live before](examples/chaupai-live-before.json) and [live after](examples/chaupai-live-after.json): transcript, timestamps, per-request query/type/counts, target IDs, and returned rankings.
- [Recorded replay before](examples/chaupai-retrieval-before.json) and [after](examples/chaupai-retrieval-after.json): identical fixture hash, matching/adapter hashes, request parameters, target rank/score/verse, and returned suggestions.
- [Recorded upstream fixture](../backend/tests/fixtures/chaupai-recorded-search.json): source URLs/date, raw canonical verse fields and metadata, and the first 100 rows for the two successful initials searches. It records 153 rows total; the broader three-letter query has 590 total hits and is not fully recorded. Unknown query/type combinations fail the replay rather than receiving invented candidates. The baseline was saved before changing either runtime file.

The replay runs the real `banidb.service.js` and `matching.service.js` in a child process against a loopback HTTP server. Six new tests cover the target at position 47, correct canonical verse/source, the original 20-row failure, request limits, filters, cache separation by page size, and the 100-row cap. The filter tests deliberately return unfiltered recorded rows to exercise the matcher's existing safety filter; they do not claim to replay live filtered BaniDB results.

Verification:

- Backend `npm test`: **125 passed**.
- Original ranking suite: **24/24**, designated targets **20/20**.
- Existing retrieval suite: **22/22**, suffix coverage **76/76**, targets **20/20**; the original fixtures were not changed.
- Frontend `npm test`: **199 passed**.
- Frontend production build: passed, with the existing large-chunk warning.
- Fresh `npm run dev` on temporary port 53735: `/health` and `/api/health` both HTTP 200. The temporary process was stopped afterward.

Recheck the recorded regression without contacting BaniDB:

```powershell
cd backend
node --test tests/chaupai-retrieval.test.js
```

**The already-running API on port 5000 still returned the previous incorrect results after the files changed.** Stop that backend in its terminal, restart it with `npm run dev` from `backend/`, then reload the app and retry the phrase. This runtime restart is still required; the running service was not terminated as part of the tests.

No browser microphone test was completed. This establishes one live text-query reproduction and its regression protection, not a general recognition-accuracy percentage. Queries with more than 100 initials hits can still be truncated, and larger responses can cost additional transfer/scoring work. There is no latency-improvement claim. The existing script/type routing was left unchanged; BaniDB documents type 7 as Roman initials, so Gurmukhi type-7 fallback requests remain a separate issue to address with their own regressions.
