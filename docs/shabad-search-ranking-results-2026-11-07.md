**Shabad search ranking: before and after, 7 November 2026.** The first ranking correction is implemented in [matching.service.js](../backend/src/services/matching.service.js). Every eligible retrieved verse is now scored before results are grouped by Shabad. The best verse's ID, canonical text, and metadata remain in the existing response. Exact duplicate hits are removed before scoring, numeric/string representations of a Shabad share one result, and equal scores have deterministic ID/text tie-breaking. Repeated hits add no confidence bonus.

The measurement uses the same 24 constructed cases before and after the change. Twenty cases have a designated target Shabad/verse; the other four cover ambiguity/order, result limits, empty results, and insufficient input. These are problem-focused regression fixtures, including closely related variations. They are not independent live performances, and their pass rates are not estimates of production recognition accuracy.

| Measurement | Before | After |
| --- | ---: | ---: |
| Cases satisfying every ranking contract | 6 / 24 | 24 / 24 |
| Designated target Shabad ranked first | 7 / 20 | 20 / 20 |
| Designated best verse retained | 6 / 20 | 20 / 20 |
| Original audit example: target match score | 31 | 100 |
| Original audit example: target rank | 2 | 1 |
| Already-correct exact-first control: match score | 100 | 100 |
| Weak-suggestion control: match score | 31 | 31 |

For the original example, the query is `ਮਨ ਤੂੰ ਜੋਤਿ ਸਰੂਪੁ ਹੈ ਆਪਣਾ ਮੂਲੁ ਪਛਾਣੁ`. Controlled retrieval returns a weak verse from the target Shabad, a competing Shabad, and then the exact verse from the target. Previously the exact verse was discarded when the first target verse was encountered. The correction retains and scores it. The score increase comes from selecting the matching verse under the original scoring formula; 100 is a heuristic match score, not a recognition probability.

The cases cover exact-first/exact-last results, hits arriving in different query batches, repeated hits, Gurmukhi/Roman/Devanagari input, matra drift, Rahao and Anand phrases, source/writer/raag filters, missing filter metadata, mixed ID representations, tied verses, missing IDs, result limits, and weak suggestions. All Shabad and verse IDs in these fixtures are synthetic, including the numeric-ID example. The tests also preserve a valid filtered hit when another hit from the same Shabad has excluded metadata.

The [fixture definitions](../backend/tests/fixtures/shabad-search.cases.js) were created before editing runtime scoring/aggregation code. A baseline report was generated from the original implementation, and the new regression tests initially failed on 18 of the 24 cases. The comparison rejects changed fixture hashes, so the saved before/after results use an identical test set.

The raw evidence is in [the before report](examples/shabad-search-ranking-before.json) and [the after report](examples/shabad-search-ranking-after.json). Both record fixture SHA-256, matching-source SHA-256, Git revision, Node version, per-case scores/ranks, request counts, and returned suggestions. The Git revision is the same because the implementation is an uncommitted working-tree change; the matching-source hashes distinguish the two implementations. The after report includes the per-case comparison.

The original matching-source SHA-256 is `5aedd208269cf5b24867476023bbb3c1beea841ad8e88398387b618560445b3f`. The fixture hash agrees in both reports. Upstream request counts are identical before/after in all 24 cases. Retrieval query generation, network deadlines, score weights, and automatic switching thresholds were outside this first correction.

Recheck the current implementation from the repository root:

```powershell
node tools/evaluate-shabad-search.mjs --compare docs/examples/shabad-search-ranking-before.json --out .cache/shabad-search/recheck.json --check
```

The evaluator stubs BaniDB retrieval and runs the actual search-type detection, normalization, filters, and ranking. It makes no upstream network requests and processes no audio. `--check` exits unsuccessfully if any fixture contract fails. A comparison with changed fixture contents is rejected. Omitting `--check` permits a baseline report to be collected from a faulty implementation.

The permanent [backend regression tests](../backend/tests/shabad-search.test.js) include the 24 fixtures plus four checks for all six result-order permutations, duplicate-hit invariance, canonical metadata preservation, and the actual HTTP `/api/voice/suggest` response. They use local ephemeral ports and controlled retrieval only.

Verification after the change:

- Backend `npm test`: **92 passed**, including 28 new ranking/API tests.
- Frontend `npm test`: **184 passed**, including existing Shabad-transition safeguards.
- Frontend `npm run build`: passed, with the large-chunk warning.
- `npm run dev`: started on a temporary port; `/health` and `/api/health` both returned HTTP 200 with `status: ok`. The temporary development process was stopped afterward.
- Actual HTTP suggestion test: the target Shabad's best verse is first, with the existing `{ transcript, suggestions }` response structure.

This measurement establishes corrected selection among supplied candidates. BaniDB retrieval recall, microphone transcription accuracy, authentic Kirtan/Katha display accuracy, browser/projector behavior, and end-to-end latency were not measured. The existing 3.5-second search-wait behavior remains a separate speed improvement. The next search change should prioritize the newest words in query generation, using a separately captured baseline and the same regression checks.

A subsequent live screenshot exposed a separate frontend freshness issue. `useShabadMatching.js` retains suggestions missing from a new response and subtracts six from their prior scores. A controlled hook test reproduced an earlier 100/84 pair becoming 94/78 after a new empty response, with both rows marked `stale`. `ShabadSuggestions.jsx` does not distinguish those retained rows visually. In a direct two-candidate test of the full displayed phrase, the matching Pangti scored 100 and the unrelated displayed line scored 48. The screenshot's exact request history was not captured, so the retained-score path is a reproduced explanation rather than a verified reconstruction of that run. This commit does not fix frontend result freshness. That should be addressed next so displayed scores and highlighting refer to the same recognized phrase.
