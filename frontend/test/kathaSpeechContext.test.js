import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react-test-renderer';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import useKathaLineTracking from '../src/hooks/useKathaLineTracking';
import { cases } from './fixtures/katha-context.cases';
import { flushPromises, renderHook } from './helpers/renderHook';

const rows = [];
const root = fileURLToPath(new URL('../../', import.meta.url));
const hash = path => createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex');
describe('automatic Katha reading and explanation', () => {
  let hook;
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-09T00:00:00Z')); vi.stubGlobal('localStorage', { getItem: () => null }); });
  afterEach(() => { hook?.unmount(); hook = null; vi.unstubAllGlobals(); vi.useRealTimers(); });
  for (const fixture of cases) it(fixture.id, async () => {
    const navigate = vi.fn();
    let currentLine = fixture.currentLineIndex;
    hook = renderHook(useKathaLineTracking, { active: true, transcript: '', groups: fixture.groups,
      currentGroupId: fixture.currentGroupId, currentLineIndex: currentLine, stayInCurrentGroup: fixture.stayInCurrentGroup, onNavigate: navigate });
    const steps = [];
    let accumulated = '';
    for (const [index, step] of fixture.steps.entries()) {
      await act(async () => { await vi.advanceTimersByTimeAsync(step.elapsed ?? 1100); });
      accumulated = step.accumulated ?? `${accumulated} ${step.text}`.trim();
      hook.rerender({ transcript: accumulated, currentLineIndex: currentLine, recognitionObservation: {
        id: `revision-${index}`, scope: step.scope || 'voice:1', utteranceId: `${step.scope || 'voice:1'}:${step.segment || index}`,
        text: step.text, hasChangedResult: step.changed !== false, final: step.final !== false,
      } });
      await flushPromises();
      await act(async () => { await vi.advanceTimersByTimeAsync(100); });
      currentLine = hook.result.lineIndex >= 0 ? hook.result.lineIndex : currentLine;
      const actual = { line: currentLine, navigation: navigate.mock.lastCall?.[0]?.id || null,
        mode: hook.result.speechActivity?.mode || null, reason: hook.result.debug?.reason || null };
      const expected = { line: step.line, navigation: step.navigation || null, mode: step.mode };
      const passed = actual.line === expected.line && actual.navigation === expected.navigation;
      steps.push({ text: step.text, expected, actual, passed, phasePassed: actual.mode === expected.mode });
    }
    rows.push({ id: fixture.id, passed: steps.every(step => step.passed), steps });
    for (const step of steps) {
      expect({ line: step.actual.line, navigation: step.actual.navigation }, fixture.id).toEqual({ line: step.expected.line, navigation: step.expected.navigation });
      if (!process.env.KATHA_CONTEXT_BASELINE) expect(step.actual.mode, fixture.id).toBe(step.expected.mode);
    }
  });
});

afterAll(() => {
  if (!process.env.KATHA_CONTEXT_REPORT) return;
  const report = { kind: 'constructed-katha-context', createdAt: new Date().toISOString(),
    limitations: 'Constructed transcript segments with synthetic verse IDs. No audio, ASR accuracy, real latency or real-world intent accuracy measured.',
    fixturesSha256: hash('frontend/test/fixtures/katha-context.cases.js'), trackingSourceSha256: hash('frontend/src/hooks/useKathaLineTracking.js'),
    recognitionSourceSha256: hash('frontend/src/hooks/useVoiceRecognition.js'),
    ...(process.env.KATHA_CONTEXT_BASELINE ? {} : { contextSourceSha256: hash('frontend/src/utils/kathaSpeechContext.js'), watcherSourceSha256: hash('frontend/src/hooks/useAnandSahibWatch.js') }),
    summary: { cases: rows.length, casesPassed: rows.filter(row => row.passed).length,
      steps: rows.reduce((n, row) => n + row.steps.length, 0), stepsPassed: rows.reduce((n, row) => n + row.steps.filter(step => step.passed).length, 0),
      phaseStepsPassed: process.env.KATHA_CONTEXT_BASELINE ? null : rows.reduce((n, row) => n + row.steps.filter(step => step.phasePassed).length, 0) }, observations: rows };
  if (process.env.KATHA_CONTEXT_COMPARE) {
    const baseline = JSON.parse(readFileSync(resolve(process.env.KATHA_CONTEXT_COMPARE), 'utf8'));
    if (baseline.kind !== report.kind || baseline.fixturesSha256 !== report.fixturesSha256 || JSON.stringify(baseline.observations.map(row => row.id)) !== JSON.stringify(rows.map(row => row.id))) throw Error('Katha context fixtures differ from baseline');
    report.comparison = { before: baseline.summary, after: report.summary };
  }
  const path = resolve(process.env.KATHA_CONTEXT_REPORT);
  mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, `${JSON.stringify(report, null, 2)}\n`);
});
