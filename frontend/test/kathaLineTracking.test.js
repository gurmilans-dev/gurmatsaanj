import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react-test-renderer';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import useKathaLineTracking from '../src/hooks/useKathaLineTracking';
import { cases } from './fixtures/katha-tracking.cases';
import { flushPromises, renderHook } from './helpers/renderHook';

const observations = [];
const root = fileURLToPath(new URL('../../', import.meta.url));
const hash = file => createHash('sha256').update(readFileSync(resolve(root, file))).digest('hex');

describe('Katha transcript-to-tracker contracts', () => {
  let hook;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-08T00:00:00Z'));
    vi.stubGlobal('localStorage', { getItem: () => null });
  });
  afterEach(() => { hook?.unmount(); hook = null; vi.unstubAllGlobals(); vi.useRealTimers(); });

  for (const fixture of cases) it(fixture.id, async () => {
    const navigate = vi.fn();
    hook = renderHook(useKathaLineTracking, { active: true, transcript: '', groups: fixture.groups,
      currentGroupId: fixture.currentGroupId, currentLineIndex: fixture.currentLineIndex, stayInCurrentGroup: fixture.stayInCurrentGroup,
      onNavigate: navigate });
    const steps = [];
    for (const step of fixture.steps) {
      await act(async () => { await vi.advanceTimersByTimeAsync(step.elapsed ?? 100); });
      hook.rerender({ transcript: step.text, ...(step.rerenderGroups ? { groups: [...fixture.groups] } : {}) });
      await flushPromises();
      await act(async () => { await vi.advanceTimersByTimeAsync(60); });
      const result = hook.result;
      const navigation = navigate.mock.lastCall;
      const actual = { displayedLine: result.lineIndex >= 0 ? result.lineIndex : fixture.currentLineIndex,
        tracked: result.tracked, confidence: result.confidence, status: result.status, reason: result.debug?.reason || null,
        navigation: navigation ? { groupId: navigation[0].id, lineIndex: navigation[1] } : null };
      const passed = actual.displayedLine === step.expectedLine && (step.tracked == null || actual.tracked === step.tracked) &&
        JSON.stringify(actual.navigation) === JSON.stringify(step.expectedNavigation || null);
      steps.push({ text: step.text, expected: { displayedLine: step.expectedLine, ...(step.tracked == null ? {} : { tracked: step.tracked }), navigation: step.expectedNavigation || null }, actual, passed });
    }
    observations.push({ id: fixture.id, passed: steps.every(step => step.passed), steps });
    for (const step of steps) expect(step.actual, fixture.id).toMatchObject(step.expected);
  });

  async function mountAmbiguous(recognitionObservation = null) {
    const fixture = cases.find(item => item.id === 'one-observation-cannot-confirm-itself');
    hook = renderHook(useKathaLineTracking, { active: true, transcript: fixture.steps[0].text, groups: fixture.groups,
      currentGroupId: fixture.currentGroupId, currentLineIndex: fixture.currentLineIndex, onNavigate: vi.fn(), recognitionObservation });
    await flushPromises();
    return fixture;
  }

  it('does not renew the far-confirmation window by replaying stale words', async () => {
    const fixture = await mountAmbiguous();
    expect(hook.result.tracked).toBe(false);
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    hook.rerender({ groups: [...fixture.groups] });
    await flushPromises();
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    hook.rerender({ transcript: 'regular strange another blue clever dark' });
    await flushPromises();
    expect(hook.result.tracked).toBe(false);
    expect(hook.result.lineIndex).toBe(-1);
  });

  it('clears pending far evidence when the mic stops', async () => {
    await mountAmbiguous();
    hook.rerender({ active: false });
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    hook.rerender({ active: true, transcript: 'regular strange another blue clever dark' });
    await flushPromises();
    expect(hook.result.tracked).toBe(false);
    expect(hook.result.lineIndex).toBe(-1);
  });

  it('a manual anchor clears pending movement and keeps its existing cooldown', async () => {
    await mountAmbiguous();
    hook.rerender({ anchorLineIndex: 3, anchorVersion: 1, currentLineIndex: 3 });
    await flushPromises();
    expect(hook.result.lineIndex).toBe(3);
    expect(hook.result.tracked).toBe(false);
    hook.rerender({ transcript: 'regular strange another blue clever dark' });
    await flushPromises();
    expect(hook.result.lineIndex).toBe(3);
    expect(hook.result.tracked).toBe(false);
  });

  const observation = (id, utteranceId, scope = 'voice:epoch-1:reset-0') => ({ id, utteranceId, scope, hasChangedResult: true });

  it('does not count changing interim/final revisions of one spoken segment twice', async () => {
    await mountAmbiguous(observation('revision-1', 'segment-0'));
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    hook.rerender({ transcript: 'regular strange another blue clever dark', recognitionObservation: observation('revision-2', 'segment-0') });
    await flushPromises();
    expect(hook.result.tracked).toBe(false);
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    hook.rerender({ recognitionObservation: { ...observation('revision-3', 'segment-0'), final: true } });
    await flushPromises();
    expect(hook.result.tracked).toBe(false);
  });

  it('counts a genuinely repeated phrase in a new recognition segment', async () => {
    await mountAmbiguous(observation('revision-1', 'segment-0'));
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    hook.rerender({ recognitionObservation: observation('revision-2', 'segment-1') });
    await flushPromises();
    expect(hook.result.tracked).toBe(true);
    expect(hook.result.lineIndex).toBe(6);
  });

  it('does not confirm a pending jump with evidence from a restarted recognizer', async () => {
    await mountAmbiguous(observation('revision-1', 'segment-0'));
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    hook.rerender({ transcript: 'regular strange another blue clever dark', recognitionObservation: observation('revision-2', 'segment-0', 'voice:epoch-2:reset-0') });
    await flushPromises();
    expect(hook.result.tracked).toBe(false);
  });

  it('withdraws pending evidence when an interim result is removed', async () => {
    await mountAmbiguous(observation('revision-1', 'segment-0'));
    hook.rerender({ recognitionObservation: { ...observation('revision-2', 'segment-0'), hasChangedResult: false } });
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    hook.rerender({ recognitionObservation: observation('revision-3', 'segment-1') });
    await flushPromises();
    expect(hook.result.tracked).toBe(false);
  });
});

afterAll(() => {
  if (!process.env.KATHA_EVAL_REPORT) return;
  const report = { kind: 'constructed-katha-tracking', createdAt: new Date().toISOString(),
    limitations: 'Constructed text/verse and React-timer contracts. No audio, ASR accuracy, real-time latency, or production false-switch rate measured.',
    fixturesSha256: hash('frontend/test/fixtures/katha-tracking.cases.js'),
    trackingSourceSha256: hash('frontend/src/hooks/useKathaLineTracking.js'),
    normalizationSourceSha256: existsSync(resolve(root, 'frontend/src/utils/transliterateDevanagari.js')) ? hash('frontend/src/utils/transliterateDevanagari.js') : null,
    recognitionSourceSha256: hash('frontend/src/hooks/useVoiceRecognition.js'),
    summary: { cases: observations.length, casesPassed: observations.filter(row => row.passed).length,
      steps: observations.reduce((sum, row) => sum + row.steps.length, 0),
      stepsPassed: observations.reduce((sum, row) => sum + row.steps.filter(step => step.passed).length, 0) }, observations };
  if (process.env.KATHA_EVAL_COMPARE) {
    const baseline = JSON.parse(readFileSync(resolve(process.env.KATHA_EVAL_COMPARE), 'utf8'));
    if (baseline.kind !== report.kind || baseline.fixturesSha256 !== report.fixturesSha256 ||
      JSON.stringify(baseline.observations.map(row => row.id)) !== JSON.stringify(observations.map(row => row.id))) {
      throw new Error('Cannot compare Katha results from different fixtures or case selections.');
    }
    report.comparison = {
      baselineTrackingSourceSha256: baseline.trackingSourceSha256,
      before: baseline.summary, after: report.summary,
      changedCases: observations.filter((row, i) => row.passed !== baseline.observations[i].passed).map(row => row.id),
    };
  }
  const output = resolve(process.env.KATHA_EVAL_REPORT);
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
});
