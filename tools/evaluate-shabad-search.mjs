#!/usr/bin/env node
/** Deterministic verse-ranking check; no network or audio processing. */
import { createRequire } from 'node:module';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../', import.meta.url));
const { cases } = require('../backend/tests/fixtures/shabad-search.cases.js');
const { withSearchFixture, inspectResult } = require('../backend/tests/helpers/shabad-search.js');
const args = process.argv.slice(2);
let outputPath;
let comparePath;
let enforce = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--out' && args[i + 1]) outputPath = resolve(args[++i]);
  else if (args[i] === '--compare' && args[i + 1]) comparePath = resolve(args[++i]);
  else if (args[i] === '--check') enforce = true;
  else throw new Error(`Unknown or incomplete argument: ${args[i]}`);
}
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const observations = [];
for (const fixture of cases) {
  observations.push(await withSearchFixture(fixture, async ({ matching, requests }) => {
    const results = await matching.matchShabads(fixture.transcript, fixture.filters);
    return inspectResult(fixture, results, requests);
  }));
}
const positive = observations.filter(row => 'top1Shabad' in row.checks);
const summary = {
  cases: observations.length,
  contractCasesPassed: observations.filter(row => row.passed).length,
  positiveCases: positive.length,
  top1Correct: positive.filter(row => row.checks.top1Shabad).length,
  bestVerseCorrect: positive.filter(row => row.checks.bestVerse).length,
};
let revision = null;
try { revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(); } catch { /* optional provenance */ }
const report = {
  version: 1, kind: 'constructed-shabad-ranking', createdAt: new Date().toISOString(),
  limitations: 'Fixed stubbed retrieval results; measures ranking contracts, not BaniDB recall, ASR accuracy, live switching safety, or latency.',
  revision, runtime: process.version,
  fixturesSha256: hash(await readFile(resolve(root, 'backend/tests/fixtures/shabad-search.cases.js'))),
  matchingSourceSha256: hash(await readFile(resolve(root, 'backend/src/services/matching.service.js'))),
  summary, observations,
};
if (comparePath) {
  const before = JSON.parse(await readFile(comparePath, 'utf8'));
  if (before.version !== report.version || before.kind !== report.kind || before.fixturesSha256 !== report.fixturesSha256) {
    throw new Error('Comparison requires the same benchmark version and unchanged fixtures');
  }
  report.comparison = {
    beforeSourceSha256: before.matchingSourceSha256, before: before.summary, after: summary,
    cases: observations.map((row, i) => {
      const prior = before.observations[i];
      if (prior?.id !== row.id) throw new Error('Comparison case order mismatch');
      return { id: row.id, beforePassed: prior.passed, afterPassed: row.passed,
        beforeTargetScore: prior.targetScore, afterTargetScore: row.targetScore,
        beforeTargetRank: prior.targetRank, afterTargetRank: row.targetRank };
    }),
  };
}
if (outputPath) {
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`);
}
console.log(JSON.stringify({ summary, before: report.comparison?.before, outputPath }, null, 2));
if (enforce && summary.contractCasesPassed !== summary.cases) process.exitCode = 1;
