const test = require('node:test');
const assert = require('node:assert/strict');
const { replayRecordedSearch, fixture } = require('./helpers/recorded-search');

test('the recorded Chaupai hit is beyond the default upstream page', () => {
  const route = fixture.responses.find(row => row.query === 'ਸਸਸਕ' && row.searchType === 0);
  assert.equal(route.totalResults, 53);
  assert.equal(route.verses.findIndex(row => row.verseId === fixture.expected.verseId) + 1, 47);
  assert.ok(fixture.expected.position > fixture.defaultResults);
});

test('the screenshot transcript retrieves the actual Chaupai verse through HTTP', async () => {
  const result = await replayRecordedSearch();
  assert.deepEqual(result.unknownRequests, []);
  assert.equal(result.targetRank, 1);
  assert.equal(result.targetVerseId, fixture.expected.verseId);
  assert.equal(result.suggestions[0].gurmukhi, 'ਸੇਵਕ ਸਿੱਖ ਸਭੈ ਕਰਤਾਰਾ ॥੩੭੮॥');
  assert.equal(result.suggestions[0].sourceId, 'D');
  assert.equal(result.requests.length, 18);
  const initials = result.requests.filter(row => [0, 7].includes(row.searchType));
  assert.ok(initials.every(row => row.params.results === '100'));
  const words = result.requests.filter(row => [2, 4].includes(row.searchType));
  assert.equal(words.length, 8);
  assert.ok(words.every(row => row.params.results === undefined), 'word searches keep their existing page size');
  assert.ok(result.requests.every(row => row.searchType !== 5));
});

test('a twenty-result upstream page reproduces the screenshot failure', async () => {
  const result = await replayRecordedSearch({ forcePageSize: 20 });
  assert.deepEqual(result.unknownRequests, []);
  assert.equal(result.targetRank, null);
  assert.deepEqual(result.suggestions.slice(0, 2).map(row => row.verseId), [19909, 19667]);
});

test('expanded initials pages preserve filters and exclude other sources', async () => {
  const target = fixture.responses.flatMap(row => row.verses).find(row => row.verseId === fixture.expected.verseId);
  const filters = { source: 'D', writer: String(target.writer.writerId), raag: String(target.raag.raagId) };
  const result = await replayRecordedSearch({ filters });
  assert.deepEqual(result.unknownRequests, []);
  assert.equal(result.targetRank, 1);
  assert.ok(result.suggestions.every(row => row.sourceId === 'D'));
  assert.ok(result.requests.every(row => Object.entries(filters).every(([key, value]) => row.params[key] === value)));
});

test('an explicit SGGS filter still excludes Chaupai Sahib', async () => {
  const result = await replayRecordedSearch({ filters: { source: 'G' } });
  assert.deepEqual(result.unknownRequests, []);
  assert.equal(result.targetRank, null);
  assert.ok(result.suggestions.every(row => row.sourceId === 'G'));
});

test('page size is bounded, forwarded, and included in the upstream cache key', async () => {
  const result = await replayRecordedSearch({ pageSizes: [20, 100, 100, 500, 0, -1, 'invalid'] });
  assert.deepEqual(result.unknownRequests, []);
  assert.deepEqual(result.pageSizes, [20, 53, 53, 53, 20, 20, 20]);
  assert.equal(result.requests.length, 3, 'same effective page size reuses the cache');
  assert.deepEqual(result.requests.map(row => row.params.results), ['20', '100', undefined]);
});
