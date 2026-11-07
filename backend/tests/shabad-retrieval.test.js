const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { readFileSync, mkdtempSync, rmSync } = require('node:fs');
const { createHash } = require('node:crypto');
const { tmpdir } = require('node:os');
const path = require('node:path');
const banidb = require('../src/services/banidb.service');
const { cases, MAN } = require('./fixtures/shabad-retrieval.cases');
const { withSearchFixture, inspectRetrievalResult, assertResult } = require('./helpers/shabad-search');

const root = path.resolve(__dirname, '../..');
const evaluator = path.join(root, 'tools/evaluate-shabad-search.mjs');
const runEvaluator = (...args) => spawnSync(process.execPath, [evaluator, ...args], { cwd: root, encoding: 'utf8', windowsHide: true });

for (const fixture of cases) {
  test(`Shabad retrieval: ${fixture.id}`, async () => {
    await withSearchFixture(fixture, async ({ matching, requests }) => {
      const results = await matching.matchShabads(fixture.transcript, fixture.filters);
      assertResult(fixture, inspectRetrievalResult(fixture, results, requests));
    });
  });
}

test('query-aware routes reject a wrong phrase, search type, or filter', async () => {
  const fixture = cases.find(item => item.id === 'all-filters-forwarded');
  const route = fixture.responses[0];
  await withSearchFixture(fixture, async () => {
    const options = { ...fixture.filters, searchType: route.searchType };
    assert.deepEqual(await banidb.rawSearch('unlisted phrase', options), []);
    assert.deepEqual(await banidb.rawSearch(route.query, { ...options, searchType: 5 }), []);
    assert.deepEqual(await banidb.rawSearch(route.query, { ...options, writer: '99' }), []);
    assert.deepEqual(await banidb.rawSearch(route.query, options), route.results);
  });
});

test('older than fourteen words changes neither requests nor scores', async () => {
  const tail = `${'ਗੁਰੂ '.repeat(6)}${MAN}`; // Exactly fourteen normalized words.
  const fixture = cases.find(item => item.id === 'gurmukhi-suffix-2');
  const run = transcript => withSearchFixture(fixture, async ({ matching, requests }) => ({
    results: await matching.matchShabads(transcript), requests,
  }));
  const bounded = await run(tail);
  assert.deepEqual(await run(`${'ਸਤਿਗੁਰ '.repeat(20)}${tail}`), bounded);
  assert.notDeepEqual(bounded.results, (await run(MAN)).results, 'scoring still uses the fourteen-word window');
});

test('stalled upstream requests retain the 3500 ms search timeout', async () => {
  const originalSearch = banidb.rawSearch;
  const originalSetTimeout = global.setTimeout;
  const originalClearTimeout = global.clearTimeout;
  const timers = new Map();
  banidb.rawSearch = () => new Promise(() => {});
  global.setTimeout = (callback, ms) => {
    const id = Symbol('search timeout');
    timers.set(id, { callback, ms });
    return id;
  };
  global.clearTimeout = id => timers.delete(id);
  try {
    const matching = require('../src/services/matching.service');
    let settled = false;
    const pending = matching.matchShabads(MAN).then(results => { settled = true; return results; });
    await Promise.resolve();
    assert.equal(settled, false);
    assert.equal(timers.size, 18);
    assert.ok([...timers.values()].every(timer => timer.ms === 3500));
    for (const { callback } of [...timers.values()]) callback();
    assert.deepEqual(await pending, []);
    assert.equal(timers.size, 0, 'every timeout is cleaned up');
  } finally {
    banidb.rawSearch = originalSearch;
    global.setTimeout = originalSetTimeout;
    global.clearTimeout = originalClearTimeout;
  }
});

test('evaluator keeps default ranking and saves comparable retrieval evidence', () => {
  const ranking = runEvaluator('--check');
  assert.equal(ranking.status, 0, ranking.stderr || ranking.stdout);
  assert.equal(JSON.parse(ranking.stdout).summary.contractCasesPassed, 24);

  const directory = mkdtempSync(path.join(tmpdir(), 'gurmatsaanj-retrieval-'));
  try {
    const output = path.join(directory, 'after.json');
    const retrieval = runEvaluator('--suite', 'retrieval', '--compare', 'docs/examples/shabad-retrieval-before.json', '--out', output, '--check');
    assert.equal(retrieval.status, 0, retrieval.stderr || retrieval.stdout);
    const report = JSON.parse(readFileSync(output, 'utf8'));
    const hash = file => createHash('sha256').update(readFileSync(path.join(root, file))).digest('hex');
    assert.equal(report.kind, 'constructed-shabad-retrieval');
    assert.equal(report.fixturesSha256, hash('backend/tests/fixtures/shabad-retrieval.cases.js'));
    assert.equal(report.matchingSourceSha256, hash('backend/src/services/matching.service.js'));
    assert.equal(report.summary.contractCasesPassed, cases.length);
    assert.equal(report.comparison.before.suffixesCovered, 9);
    const example = report.observations.find(item => item.id === 'gurmukhi-suffix-2');
    assert.equal(example.targetRank, 1);
    assert.equal(example.targetScore, 100);
    assert.equal(example.requests.length, example.requestCount);
    assert.ok(example.requests.every(request => Number.isInteger(request.resultCount)));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('evaluator rejects unknown suites and comparisons against another suite', () => {
  const invalid = runEvaluator('--suite', 'unknown');
  assert.notEqual(invalid.status, 0);
  assert.match(invalid.stderr, /Unknown suite/);
  const incompatible = runEvaluator('--suite', 'retrieval', '--compare', 'docs/examples/shabad-search-ranking-before.json');
  assert.notEqual(incompatible.status, 0);
  assert.match(incompatible.stderr, /same benchmark version and unchanged fixtures/);
});
