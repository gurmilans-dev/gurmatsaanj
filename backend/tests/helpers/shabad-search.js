const assert = require('node:assert/strict');
const banidb = require('../../src/services/banidb.service');
const matching = require('../../src/services/matching.service');

// Run serially. Only rawSearch is replaced; script detection, normalization,
// scoring, filters, and response fields use the actual implementation.
async function withSearchFixture(fixture, callback) {
  const original = banidb.rawSearch;
  const requests = [];
  banidb.rawSearch = async (query, options) => {
    const batch = fixture.batches[requests.length] || [];
    requests.push({ query, ...options });
    return structuredClone(batch);
  };
  try {
    return await callback({ matching, requests });
  } finally {
    banidb.rawSearch = original;
  }
}

function inspectResult(fixture, results, requests) {
  const ids = results.map(row => String(row.shabadId));
  const expected = fixture.expectedTarget;
  const targetIndex = expected ? ids.indexOf(String(expected.shabadId)) : -1;
  const target = targetIndex < 0 ? null : results[targetIndex];
  const checks = {
    expectedCount: results.length === fixture.expectedCount,
    uniqueShabads: new Set(ids).size === ids.length,
  };
  if (expected) {
    checks.top1Shabad = ids[0] === String(expected.shabadId);
    checks.bestVerse = target != null && String(target.verseId) === String(expected.verseId);
  }
  if (fixture.minimumConfidence != null) checks.targetScore = target?.confidence >= fixture.minimumConfidence;
  if (fixture.expectedIds) checks.orderedIds = JSON.stringify(ids) === JSON.stringify(fixture.expectedIds);
  if (fixture.expectedRequests != null) checks.requestCount = requests.length === fixture.expectedRequests;
  return {
    id: fixture.id, checks, passed: Object.values(checks).every(Boolean),
    targetRank: targetIndex < 0 ? null : targetIndex + 1,
    targetScore: target?.confidence ?? null,
    targetVerseId: target?.verseId ?? null,
    requestCount: requests.length,
    results,
  };
}

function assertResult(fixture, observation) {
  for (const [name, passed] of Object.entries(observation.checks)) {
    assert.equal(passed, true, `${fixture.id}: ${name}; received ${JSON.stringify(observation.results)}`);
  }
}

module.exports = { withSearchFixture, inspectResult, assertResult };
