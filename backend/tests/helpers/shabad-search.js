const assert = require('node:assert/strict');
const banidb = require('../../src/services/banidb.service');
const matching = require('../../src/services/matching.service');

// Run serially. Only rawSearch is replaced; script detection, normalization,
// scoring, filters, and response fields use the actual implementation.
async function withSearchFixture(fixture, callback) {
  const original = banidb.rawSearch;
  const requests = [];
  banidb.rawSearch = async (query, options) => {
    const request = { query, ...options };
    const batch = fixture.responses
      ? fixture.responses.filter(route => route.query === query && route.searchType === options.searchType &&
        Object.entries(route.filters || {}).every(([key, value]) => String(options[key]) === String(value)))
        .flatMap(route => route.results)
      : fixture.batches[requests.length] || [];
    requests.push(request);
    if (fixture.responses) {
      request.resultCount = batch.length;
      request.resultShabadIds = batch.map(row => String(row.shabadId));
    }
    return structuredClone(batch);
  };
  try {
    return await callback({ matching, requests });
  } finally {
    banidb.rawSearch = original;
  }
}

function inspectRetrievalResult(fixture, results, requests) {
  const observation = inspectResult(fixture, results, requests);
  const identity = ({ query, searchType }) => JSON.stringify([query, searchType]);
  const sent = new Set(requests.map(identity));
  const required = fixture.requiredSuffixes || [];
  const wordRequests = requests.filter(request => [2, 4].includes(request.searchType));
  const prefix = fixture.expectedWordPrefix || [];
  const covered = required.filter(request => sent.has(identity(request))).length;
  Object.assign(observation.checks, {
    suffixCoverage: covered === required.length,
    suffixPriority: JSON.stringify(wordRequests.slice(0, prefix.length).map(identity)) === JSON.stringify(prefix.map(identity)),
    wordBudget: wordRequests.length <= 8,
    requestBudget: requests.length <= 18,
    uniqueRequests: sent.size === requests.length,
    noAngSearch: requests.every(request => request.searchType !== 5),
    filtersForwarded: requests.every(request => Object.entries(fixture.filters || {}).every(([key, value]) => String(request[key]) === String(value))),
  });
  if (fixture.expectedInitials) {
    observation.checks.initialsPreserved = JSON.stringify(requests.filter(request => [0, 7].includes(request.searchType)).map(identity)) ===
      JSON.stringify(fixture.expectedInitials.map(identity));
  }
  if (fixture.forbiddenQueryFragment) {
    observation.checks.oldContextExcluded = requests.every(request => !request.query.includes(fixture.forbiddenQueryFragment));
  }
  return {
    ...observation,
    passed: Object.values(observation.checks).every(Boolean),
    suffixesCovered: covered, requiredSuffixCount: required.length,
    targetRetrieved: fixture.expectedTarget ? observation.targetRank != null : null,
    requests,
  };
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

module.exports = { withSearchFixture, inspectResult, inspectRetrievalResult, assertResult };
