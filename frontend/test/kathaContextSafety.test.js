import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react-test-renderer';
import { assessKathaSpeech, buildKathaSpeechIndex, createKathaSpeechContext } from '../src/utils/kathaSpeechContext';
import useAnandSahibWatch from '../src/hooks/useAnandSahibWatch';
import useKathaLineTracking from '../src/hooks/useKathaLineTracking';
import { renderHook, flushPromises } from './helpers/renderHook';
import { lines } from './fixtures/katha-context.cases';

const groups = [{ id: 'current', type: 'shabad', verses: lines }];
const index = buildKathaSpeechIndex(groups);
const current = { groupId: 'current', lineIndex: 0 };
const observation = (text, id, extra = {}) => ({ text, id, utteranceId: id, scope: 'scope', hasChangedResult: true, final: true, at: 100, ...extra });
const explain = () => assessKathaSpeech(createKathaSpeechContext(), observation('ਇਸ ਦਾ ਅਰਥ ਸਮਝੋ', 'explain'), index, current);

describe('Katha contextual evidence safety', () => {
  it('joins three-word final fragments into a fresh recitation', () => {
    const first = assessKathaSpeech(explain(), observation('ਸਤਿਗੁਰ ਕੀ ਬਾਣੀ', 'part-1'), index, current);
    expect(first.allowMatch).toBe(false);
    const next = assessKathaSpeech(first, observation('ਸਤਿ ਸਰੂਪੁ ਹੈ', 'part-2'), index, current);
    expect(next.mode).toBe('reciting');
    expect(next.allowMatch).toBe(true);
  });
  it.each([
    ['expired fragments', { at: 5000 }],
    ['recognizer restart', { scope: 'restart' }],
    ['same segment', { utteranceId: 'part-1' }],
  ])('does not combine %s', (_, extra) => {
    const first = assessKathaSpeech(explain(), observation('ਸਤਿਗੁਰ ਕੀ ਬਾਣੀ', 'part-1'), index, current);
    const next = assessKathaSpeech(first, observation('ਸਤਿ ਸਰੂਪੁ ਹੈ', 'part-2', extra), index, current);
    expect(next.allowMatch).toBe(false);
  });
  it('repeating a short fragment does not manufacture a complete Pangti', () => {
    const first = assessKathaSpeech(explain(), observation('ਸਤਿਗੁਰ ਕੀ ਬਾਣੀ', 'part-1'), index, current);
    expect(assessKathaSpeech(first, observation('ਸਤਿਗੁਰ ਕੀ ਬਾਣੀ', 'part-2'), index, current).allowMatch).toBe(false);
  });
  it('resumes after a long explanation grows into a new whole Pangti in the same result segment', () => {
    const text = 'ਇਸ ਦਾ ਅਰਥ ਆਪਣੇ ਘਰ ਪਰਿਵਾਰ ਦੇ ਜੀਵਨ ਵਿੱਚ ਸਮਝਣਾ ਚਾਹੀਦਾ ਹੈ';
    const first = assessKathaSpeech(createKathaSpeechContext(), observation(text, 'v1', { utteranceId: 'one' }), index, current);
    const partial = assessKathaSpeech(first, observation(`${text} ਸਤਿਗੁਰ ਕੀ ਬਾਣੀ`, 'v2', { utteranceId: 'one' }), index, current);
    expect(partial.allowMatch).toBe(false);
    const whole = assessKathaSpeech(partial, observation(`${text} ${lines[1].gurmukhi}`, 'v3', { utteranceId: 'one' }), index, current);
    expect(whole.allowMatch).toBe(true);
    expect(whole.reason).toBe('recitation-resumed');
  });
  it('does not replace explanation framing with a later short citation', () => {
    const first = assessKathaSpeech(createKathaSpeechContext(), observation(`ਇਸ ਦਾ ਅਰਥ ਹੈ ਸਤਿਗੁਰ ਕੀ`, 'v1', { utteranceId: 'one' }), index, current);
    const next = assessKathaSpeech(first, observation(`ਇਸ ਦਾ ਅਰਥ ਹੈ ${lines[1].gurmukhi}`, 'v2', { utteranceId: 'one' }), index, current);
    expect(next.allowMatch).toBe(false);
  });
  it('does not reclassify the same observation when neighbors arrive', () => {
    const first = assessKathaSpeech(explain(), observation('ਸਤਿਗੁਰ ਕੀ', 'short'), index, current);
    expect(assessKathaSpeech(first, observation('ਸਤਿਗੁਰ ਕੀ', 'short'), [...index], current)).toBe(first);
  });
  it('canonical text containing an explanation cue remains recitation', () => {
    const canonical = 'ਇਸ ਦਾ ਅਰਥ ਆਪਣੇ ਮੂਲ ਨੂੰ ਪਛਾਣੁ';
    const ownIndex = buildKathaSpeechIndex([{ id: 'current', verses: [{ gurmukhi: canonical }] }]);
    expect(assessKathaSpeech(explain(), observation(canonical, 'quote'), ownIndex, current).allowMatch).toBe(true);
  });
  it.each([
    `${lines[1].gurmukhi} ਇਸ ਦਾ ਅਰਥ ਆਪਣੇ ਜੀਵਨ ਵਿੱਚ ਸਮਝਣਾ ਚਾਹੀਦਾ ਹੈ`,
    `${lines[1].gurmukhi} ਅਸੀਂ ਆਪਣੇ ਘਰ ਪਰਿਵਾਰ ਵਿੱਚ ਇਹ ਗੱਲ ਯਾਦ ਰੱਖੀਏ`,
  ])('recovers a recited Pangti followed by explanation inside one result', text => {
    const result = assessKathaSpeech(explain(), observation(text, 'combined'), index, current);
    expect(result.mode).toBe('explaining');
    expect(result.allowMatch).toBe(true);
    expect(result.matchText).toBe(lines[1].gurmukhi);
  });
  it('does not treat a long canonical line as commentary because the alignment window is bounded', () => {
    const long = Array.from({ length: 36 }, (_, i) => `word${String.fromCharCode(97 + Math.floor(i / 26))}${String.fromCharCode(97 + i % 26)}`).join(' ');
    const ownIndex = buildKathaSpeechIndex([{ id: 'current', verses: [{ transliteration: long }] }]);
    expect(assessKathaSpeech(explain(), observation(long, 'long'), ownIndex, current).allowMatch).toBe(true);
  });
});

describe('Katha independent navigation watcher and lifecycle', () => {
  let hook;
  const anand = 'ਅਨੰਦੁ ਭਇਆ ਮੇਰੀ ਮਾਏ ਸਤਿਗੁਰੂ ਮੈ ਪਾਇਆ';
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('localStorage', { getItem: () => null }); });
  afterEach(() => { hook?.unmount(); hook = null; vi.unstubAllGlobals(); vi.useRealTimers(); });
  it('holds an Anand quote in explanation and detects a new clear recitation', () => {
    const detect = vi.fn();
    hook = renderHook(useAnandSahibWatch, { active: true, contextual: true, transcript: `ਇਸ ਦਾ ਅਰਥ ਹੈ ${anand}`,
      recognitionObservation: observation(`ਇਸ ਦਾ ਅਰਥ ਹੈ ${anand}`, 'explain'), currentShabadId: '123', onDetect: detect });
    expect(detect).not.toHaveBeenCalled();
    hook.rerender({ transcript: anand, recognitionObservation: observation(anand, 'reading') });
    expect(detect).toHaveBeenCalledTimes(1);
  });
  it('retains the Kirtan watcher behavior', () => {
    const detect = vi.fn();
    hook = renderHook(useAnandSahibWatch, { active: true, transcript: anand, currentShabadId: '123', onDetect: detect });
    expect(detect).toHaveBeenCalledTimes(1);
  });
  it('silence and elapsed time retain explanation until new speech arrives', async () => {
    hook = renderHook(useKathaLineTracking, { active: true, transcript: 'ਇਸ ਦਾ ਅਰਥ ਸਮਝੋ',
      recognitionObservation: observation('ਇਸ ਦਾ ਅਰਥ ਸਮਝੋ', 'explain'), groups, currentGroupId: 'current', currentLineIndex: 0 });
    await flushPromises();
    expect(hook.result.speechActivity.mode).toBe('explaining');
    await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
    hook.rerender({ groups: [...groups] });
    expect(hook.result.speechActivity.mode).toBe('explaining');
    expect(hook.result.lineIndex).toBe(-1);
  });
  it('the real tracker selects a newly recited line before holding its explanation', async () => {
    const text = `${lines[1].gurmukhi} ਇਸ ਦਾ ਅਰਥ ਆਪਣੇ ਜੀਵਨ ਵਿੱਚ ਸਮਝਣਾ ਚਾਹੀਦਾ ਹੈ`;
    hook = renderHook(useKathaLineTracking, { active: true, transcript: text,
      recognitionObservation: observation(text, 'combined'), groups, currentGroupId: 'current', currentLineIndex: 0 });
    await flushPromises();
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(hook.result.lineIndex).toBe(1);
    expect(hook.result.speechActivity.mode).toBe('explaining');
  });
  it('manual anchoring and microphone stop clear the contextual evidence', async () => {
    hook = renderHook(useKathaLineTracking, { active: true, transcript: 'ਇਸ ਦਾ ਅਰਥ ਸਮਝੋ',
      recognitionObservation: observation('ਇਸ ਦਾ ਅਰਥ ਸਮਝੋ', 'explain'), groups, currentGroupId: 'current', currentLineIndex: 0 });
    await flushPromises();
    hook.rerender({ anchorLineIndex: 1, anchorVersion: 1, currentLineIndex: 1 });
    expect(hook.result.lineIndex).toBe(1);
    expect(hook.result.speechActivity.mode).toBe('listening');
    hook.rerender({ active: false });
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(hook.result.lineIndex).toBe(1);
    expect(hook.result.speechActivity.allowMatch).toBe(false);
  });

  it('withdrawal in the real tracker clears a pending short fragment', async () => {
    hook = renderHook(useKathaLineTracking, { active: true, transcript: 'ਇਸ ਦਾ ਅਰਥ ਸਮਝੋ',
      recognitionObservation: observation('ਇਸ ਦਾ ਅਰਥ ਸਮਝੋ', 'explain'), groups, currentGroupId: 'current', currentLineIndex: 0 });
    await flushPromises();
    hook.rerender({ transcript: 'ਸਤਿਗੁਰ ਕੀ', recognitionObservation: observation('ਸਤਿਗੁਰ ਕੀ', 'part-1') });
    await flushPromises();
    await act(async () => { await vi.advanceTimersByTimeAsync(60); });
    expect(hook.result.speechActivity.pending).toBeTruthy();
    hook.rerender({ recognitionObservation: observation('', 'withdrawal', { hasChangedResult: false }) });
    expect(hook.result.speechActivity.pending).toBeNull();
    hook.rerender({ transcript: 'ਬਾਣੀ ਸਤਿ', recognitionObservation: observation('ਬਾਣੀ ਸਤਿ', 'part-2') });
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(hook.result.speechActivity.allowMatch).toBe(false);
    expect(hook.result.lineIndex).toBe(-1);
  });
});
