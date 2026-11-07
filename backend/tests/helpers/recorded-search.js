const http = require('node:http');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const fixture = require('../fixtures/chaupai-recorded-search.json');

const execute = promisify(execFile);
const backend = path.resolve(__dirname, '../..');
const hash = file => createHash('sha256').update(readFileSync(path.join(backend, file))).digest('hex');

// Exercise the actual HTTP adapter, response shaping and matcher in a child.
// Both sides use loopback ephemeral ports; no test contacts BaniDB. Returning
// recorded rows even with filters also exercises the matcher's safety filter.
async function replayRecordedSearch({ filters = {}, forcePageSize, pageSizes } = {}) {
  const requests = [];
  const unknownRequests = [];
  const upstream = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const query = decodeURIComponent(url.pathname.slice('/search/'.length));
    const searchType = Number(url.searchParams.get('searchtype'));
    const pageSize = forcePageSize ?? Number(url.searchParams.get('results') || fixture.defaultResults);
    const route = fixture.responses.find(row => row.query === query && row.searchType === searchType);
    const rows = route?.verses.slice(0, pageSize) || [];
    requests.push({ query, searchType, params: Object.fromEntries(url.searchParams), returned: rows.length });
    if (!route) unknownRequests.push({ query, searchType });
    res.writeHead(route ? 200 : 400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ resultsInfo: { totalResults: route?.totalResults || 0 }, verses: rows }));
  });
  await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
  try {
    const code = `
      (async () => {
        const input = JSON.parse(process.argv[1]);
        let output;
        if (input.pageSizes) {
          const banidb = require('./src/services/banidb.service');
          output = [];
          for (const results of input.pageSizes) {
            output.push((await banidb.rawSearch('ਸਸਸਕ', { searchType: 0, results })).length);
          }
        } else {
          output = await require('./src/services/matching.service').matchShabads(input.transcript, input.filters);
        }
        process.stdout.write(JSON.stringify(output));
      })().catch(error => { console.error(error.message); process.exitCode = 1; });
    `;
    const { stdout } = await execute(process.execPath, ['-e', code, JSON.stringify({ transcript: fixture.transcript, filters, pageSizes })], {
      cwd: backend, windowsHide: true, timeout: 15000,
      env: { ...process.env, BANIDB_BASE_URL: `http://127.0.0.1:${upstream.address().port}`, BANIDB_TIMEOUT_MS: '2000', NO_PROXY: '127.0.0.1,localhost' },
    });
    if (pageSizes) return { pageSizes: JSON.parse(stdout), requests, unknownRequests };
    const suggestions = JSON.parse(stdout);
    const index = suggestions.findIndex(row => String(row.shabadId) === String(fixture.expected.shabadId));
    return {
      kind: 'recorded-banidb-search-replay', transcript: fixture.transcript, filters,
      limitations: 'Recorded upstream responses with controlled pagination; not microphone, browser, live recall, or latency verification.',
      createdAt: new Date().toISOString(),
      fixtureSha256: hash('tests/fixtures/chaupai-recorded-search.json'),
      matchingSourceSha256: hash('src/services/matching.service.js'),
      banidbSourceSha256: hash('src/services/banidb.service.js'),
      targetRank: index < 0 ? null : index + 1,
      targetScore: index < 0 ? null : suggestions[index].confidence,
      targetVerseId: index < 0 ? null : suggestions[index].verseId,
      requests, unknownRequests, suggestions,
    };
  } finally {
    upstream.closeAllConnections?.();
    await new Promise(resolve => upstream.close(resolve));
  }
}

module.exports = { replayRecordedSearch, fixture };
