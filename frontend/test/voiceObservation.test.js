import { act } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import useVoiceRecognition from '../src/hooks/useVoiceRecognition';
import { stopRecording } from '../src/utils/sessionRecorder';
import { renderHook } from './helpers/renderHook';

describe('production recognition observation identity', () => {
  let hook, recognizer;
  const segment = (text, isFinal = false) => Object.assign([{ transcript: text }], { isFinal });
  const observe = (resultIndex, results) => act(() => recognizer.onresult({ resultIndex, results }));
  beforeEach(() => {
    stopRecording();
    class Recognition { constructor() { recognizer = this; } start = vi.fn(); stop = vi.fn(); }
    vi.stubGlobal('window', { SpeechRecognition: Recognition });
    hook = renderHook(useVoiceRecognition, { lang: 'pa-IN', wordLimit: 0 });
    act(() => hook.result.start());
  });
  afterEach(() => { hook?.unmount(); hook = null; vi.unstubAllGlobals(); });

  it('provides segment and revision identity while diagnostics recording is off', () => {
    observe(0, [segment('ਮਨ')]);
    const first = hook.result.observation;
    expect(first.id).toBeTruthy();
    expect(first.text).toBe('ਮਨ');
    expect(hook.result.inputEventId).toBeNull();
    observe(0, [segment('ਮਨ ਤੂੰ')]);
    const revised = hook.result.observation;
    expect(revised.id).not.toBe(first.id);
    expect(revised.utteranceId).toBe(first.utteranceId);
    expect(revised.text).toBe('ਮਨ ਤੂੰ');
    observe(0, [segment('ਮਨ ਤੂੰ', true)]);
    expect(hook.result.observation.utteranceId).toBe(first.utteranceId);
    expect(hook.result.observation.final).toBe(true);
    observe(1, [segment('ਮਨ ਤੂੰ', true), segment('ਮਨ ਤੂੰ')]);
    expect(hook.result.observation.utteranceId).not.toBe(first.utteranceId);
    expect(hook.result.observation.scope).toBe(first.scope);
    expect(hook.result.transcript).toBe('ਮਨ ਤੂੰ ਮਨ ਤੂੰ');
    expect(hook.result.observation.text).toBe('ਮਨ ਤੂੰ');
  });

  it('changes scope on recognizer restart and reset, and clears identity on stop', () => {
    observe(0, [segment('ਮਨ ਤੂੰ')]);
    const first = hook.result.observation.scope;
    act(() => recognizer.onend());
    observe(0, [segment('ਮਨ ਤੂੰ')]);
    const restarted = hook.result.observation.scope;
    expect(restarted).not.toBe(first);
    act(() => hook.result.reset());
    expect(hook.result.observation).toBeNull();
    observe(0, [segment('ਮਨ ਤੂੰ')]);
    expect(hook.result.observation.scope).not.toBe(restarted);
    act(() => hook.result.stop());
    observe(0, [segment('late result')]);
    expect(hook.result.observation).toBeNull();
    expect(recognizer.start).toHaveBeenLastCalledWith();
  });

  it('marks removal of an interim result as withdrawal rather than new finalized speech', () => {
    observe(0, [segment('ਮਨ ਤੂੰ', true), segment('ਸਤਿਗੁਰ')]);
    observe(1, [segment('ਮਨ ਤੂੰ', true)]);
    expect(hook.result.observation.hasChangedResult).toBe(false);
    expect(hook.result.transcript).toBe('ਮਨ ਤੂੰ');
  });

  it('does not label an empty new segment as evidence for old finalized words', () => {
    observe(0, [segment('ਮਨ ਤੂੰ', true)]);
    observe(1, [segment('ਮਨ ਤੂੰ', true), segment('   ')]);
    expect(hook.result.observation.hasChangedResult).toBe(false);
    expect(hook.result.transcript).toBe('ਮਨ ਤੂੰ');
  });
});
