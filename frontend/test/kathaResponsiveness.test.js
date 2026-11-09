import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react-test-renderer';
import { writeFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import useKathaLineTracking from '../src/hooks/useKathaLineTracking';
import { lines } from './fixtures/katha-context.cases';
import { renderHook, flushPromises } from './helpers/renderHook';

const groups = [{ id: 'current', type: 'shabad', verses: lines }];
const scenarios = [
  { id: 'start-with-two-words', start: 0, steps: [['ਸਤਿਗੁਰ ਬਾਣੀ', 1]] },
  { id: 'back-two-lines-with-two-words', start: 2, steps: [['ਮੂਲੁ ਪਛਾਣੁ', 0]] },
  { id: 'next-two-words', start: 1, steps: [['ਨਾਮੁ ਸਦਾ', 2]] },
  { id: 'rapid-forward-and-back', start: 0, steps: [['ਸਤਿਗੁਰ ਕੀ ਬਾਣੀ', 1], ['ਹਰਿ ਕਾ ਨਾਮੁ', 2], ['ਸਤਿਗੁਰ ਬਾਣੀ', 1], ['ਮੂਲੁ ਪਛਾਣੁ', 0]] },
  { id: 'asr-error-at-end', start: 0, steps: [['ਸਤਿਗੁਰ ਕੀ ਬਾਣੀ ਸਤਿ ਸਰੂਪੁ ਏ', 1]] },
  { id: 'asr-error-in-middle', start: 0, steps: [['ਸਤਿਗੁਰ ਕੀ ਗੱਲ ਸਤਿ ਸਰੂਪੁ ਹੈ', 1]] },
  { id: 'old-opening-must-not-replace-new-tail', start: 0, steps: [[`${lines[0].gurmukhi} ਸਤਿਗੁਰ ਕੀ ਗੱਲ ਸਤਿ ਸਰੂਪੁ ਹੈ`, 1]] },
  { id: 'single-word-native-segments', start: 1, steps: [['ਮਨ', null], ['ਤੂੰ', null], ['ਜੋਤਿ', 0]], fragments: true },
  { id: 'interim-to-final-does-not-wait-for-final', start: 0, steps: [['ਸਤਿਗੁਰ ਕੀ ਬਾਣੀ', 1], ['ਸਤਿਗੁਰ ਕੀ ਬਾਣੀ ਸਤਿ', 1]], sameSegment: true },
  { id: 'resume-three-clear-words-after-explanation', start: 0, steps: [['ਇਸ ਦਾ ਅਰਥ ਸਮਝੋ', 0], ['ਸਤਿਗੁਰ ਕੀ ਬਾਣੀ', 1]] },
  { id: 'backward-with-recognition-drift', start: 2, steps: [['ਮਨ ਤੂੰ ਜੋਤਿ ਸਰੂਪ ਹੈ ਆਪਣਾ ਮੂਲ ਪਛਾਨ', 0]] },
];
const observations = [];
describe('Katha responsiveness with native interim results', () => {
  let hooks;
  beforeEach(() => { hooks = []; vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-09T00:00:00Z')); vi.stubGlobal('localStorage', { getItem: () => null }); });
  afterEach(() => { for (const hook of hooks) hook.unmount(); vi.unstubAllGlobals(); vi.useRealTimers(); });
  for (const fixture of scenarios) it(fixture.id, async () => {
    // The compatibility path uses the same original scoring/gates without the
    // native-context prefilter. It establishes that each target is retrievable.
    const runs = [];
    for (const contextual of [false, true]) {
      const hook = renderHook(useKathaLineTracking, { active: true, transcript: '', groups,
        currentGroupId: 'current', currentLineIndex: fixture.start });
      hooks.push(hook);
      let line = fixture.start, transcript = '';
      const steps = [];
      for (const [i, [text, expected]] of fixture.steps.entries()) {
        await act(async () => { await vi.advanceTimersByTimeAsync(75); });
        transcript = fixture.fragments ? `${transcript} ${text}`.trim() : text;
        hook.rerender({ transcript, currentLineIndex: line, recognitionObservation: { id: `${i}`, scope: 'scope',
          utteranceId: fixture.sameSegment ? 'one' : `${i}`, hasChangedResult: true, final: false, at: performance.now(), ...(contextual ? { text } : {}) } });
        await flushPromises();
        await act(async () => { await vi.advanceTimersByTimeAsync(60); });
        line = hook.result.lineIndex >= 0 ? hook.result.lineIndex : line;
        steps.push({ text, expectedLine: expected, actualLine: line, passed: expected == null || line === expected,
          reason: hook.result.debug?.reason || null, speech: hook.result.speechActivity?.reason || null });
      }
      runs.push({ contextual, passed: steps.every(step => step.passed), steps });
    }
    observations.push({ id: fixture.id, runs });
    for (const run of runs) for (const step of run.steps) if (step.expectedLine != null) expect(step.actualLine, `${fixture.id}, contextual=${run.contextual}`).toBe(step.expectedLine);
  });
});
afterAll(() => {
  if (!process.env.KATHA_RESPONSIVENESS_REPORT) return;
  const fingerprint = rows => createHash('sha256').update(JSON.stringify(rows.map(row => ({ id: row.id,
    steps: row.runs[0].steps.map(step => ({ text: step.text, expectedLine: step.expectedLine })) })))).digest('hex');
  const report = { kind: 'constructed-katha-responsiveness', limitations: 'Constructed native interim events and virtual timers. Not microphone latency or real audio accuracy.',
    deadlineAfterEventMs: 60, observations,
    inputsSha256: fingerprint(observations),
    trackingSourceSha256: createHash('sha256').update(readFileSync(resolve('src/hooks/useKathaLineTracking.js'))).digest('hex'),
    contextSourceSha256: createHash('sha256').update(readFileSync(resolve('src/utils/kathaSpeechContext.js'))).digest('hex'),
    summary: { cases: observations.length, compatibilityPassed: observations.filter(row => row.runs[0].passed).length, contextualPassed: observations.filter(row => row.runs[1].passed).length } };
  if (process.env.KATHA_RESPONSIVENESS_COMPARE) {
    const before = JSON.parse(readFileSync(resolve(process.env.KATHA_RESPONSIVENESS_COMPARE), 'utf8'));
    if (before.kind !== report.kind || fingerprint(before.observations) !== report.inputsSha256) throw Error('Cannot compare different responsiveness inputs');
    report.before = before.summary;
  }
  writeFileSync(resolve(process.env.KATHA_RESPONSIVENESS_REPORT), `${JSON.stringify(report, null, 2)}\n`);
});
