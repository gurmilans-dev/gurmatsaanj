const test = require('node:test');
const assert = require('node:assert/strict');
const { cases } = require('./fixtures/shabad-search.cases');
const { withSearchFixture, inspectResult, assertResult } = require('./helpers/shabad-search');
const { startTestServer, makeClient } = require('./helpers/server');

for (const fixture of cases) {
  test(`Shabad ranking: ${fixture.id}`, async () => {
    await withSearchFixture(fixture, async ({ matching, requests }) => {
      const results = await matching.matchShabads(fixture.transcript, fixture.filters);
      assertResult(fixture, inspectResult(fixture, results, requests));
    });
  });
}

test('Shabad ranking is invariant across all orders of the same three verse hits', async () => {
  const fixture = cases.find(item => item.id === 'audit-exact-verse-last');
  const [a, b, c] = fixture.batches[0];
  const permutations = [[a, b, c], [a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a]];
  let expected;
  for (const rows of permutations) {
    await withSearchFixture({ ...fixture, batches: [rows] }, async ({ matching, requests }) => {
      const result = await matching.matchShabads(fixture.transcript);
      assertResult(fixture, inspectResult(fixture, result, requests));
      if (expected) assert.deepEqual(result, expected);
      else expected = result;
    });
  }
});

test('duplicate hits across query variants do not boost or change a suggestion', async () => {
  const fixture = cases.find(item => item.id === 'exact-verse-first-control');
  const run = batches => withSearchFixture({ ...fixture, batches }, ({ matching }) => matching.matchShabads(fixture.transcript));
  const single = await run(fixture.batches);
  const repeated = await run(Array.from({ length: 18 }, () => fixture.batches[0]));
  assert.deepEqual(repeated, single);
});

test('the winning verse retains its original canonical text, IDs, and display metadata', async () => {
  const fixture = cases.find(item => item.id === 'audit-exact-verse-last');
  const original = structuredClone(fixture.batches);
  const best = fixture.batches[0].find(row => row.verseId === 'target-best');
  await withSearchFixture(fixture, async ({ matching }) => {
    const [winner] = await matching.matchShabads(fixture.transcript);
    assert.deepEqual(winner, { ...best, confidence: 100 });
    assert.deepEqual(fixture.batches, original);
  });
});

test('voice suggestion API returns the best verse and keeps its response contract', async (t) => {
  const server = await startTestServer();
  t.after(() => server.close());
  const call = makeClient(server.baseUrl);
  const fixture = cases.find(item => item.id === 'audit-exact-verse-last');
  await withSearchFixture(fixture, async () => {
    const response = await call('POST', '/api/voice/suggest', { body: { transcript: fixture.transcript } });
    assert.equal(response.status, 200);
    assert.equal(response.data.transcript, fixture.transcript);
    assert.deepEqual(Object.keys(response.data).sort(), ['suggestions', 'transcript']);
    assert.equal(response.data.suggestions[0].shabadId, 'fixture-target');
    assert.equal(response.data.suggestions[0].verseId, 'target-best');
    assert.equal(response.data.suggestions[0].confidence, 100);
    const health = await call('GET', '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.status, 'ok');
  });
});
