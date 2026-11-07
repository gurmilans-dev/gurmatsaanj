import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react-test-renderer';
import useShabadMatching from '../src/hooks/useShabadMatching';
import { api } from '../src/services/api';
import { deferred, flushPromises, renderHook } from './helpers/renderHook';

vi.mock('../src/services/api', () => ({ api: { suggestShabads: vi.fn() } }));

describe('live Shabad query freshness (V1)', () => {
  let hook;

  beforeEach(() => {
    vi.useFakeTimers();
    api.suggestShabads.mockReset().mockResolvedValue({ suggestions: [] });
  });

  afterEach(() => {
    hook?.unmount();
    vi.useRealTimers();
  });

  function mount(transcript, filters = {}) {
    hook = renderHook(
      (props) => useShabadMatching(props.transcript, props.filters, { active: props.active }),
      { transcript, filters, active: true },
    );
    return hook;
  }

  async function tick() {
    await act(async () => { await vi.advanceTimersByTimeAsync(450); });
  }

  it('searches changed content even when its character count is unchanged', async () => {
    mount('alpha bravo');
    await flushPromises();
    hook.rerender({ transcript: 'delta gamma' });
    await tick();

    expect(api.suggestShabads).toHaveBeenCalledTimes(2);
    expect(api.suggestShabads).toHaveBeenLastCalledWith('delta gamma', {}, { signal: expect.any(AbortSignal) });
  });

  it('keeps refreshing after the rolling query fills its 300-character window', async () => {
    const transcripts = ['alpha bravo ', 'delta gamma ', 'theta kappa '].map((s) => s.repeat(30));
    mount(transcripts[0]);
    await flushPromises();
    for (const transcript of transcripts.slice(1)) {
      hook.rerender({ transcript });
      await tick();
    }

    expect(api.suggestShabads.mock.calls.map(([text]) => text)).toEqual(transcripts.map((s) => s.trim()));
  });

  it('refreshes equal-length filter changes', async () => {
    mount('alpha bravo', { source: 'G' });
    await flushPromises();
    hook.rerender({ filters: { source: 'D' } });
    await tick();

    expect(api.suggestShabads).toHaveBeenLastCalledWith('alpha bravo', { source: 'D' }, { signal: expect.any(AbortSignal) });
    expect(api.suggestShabads).toHaveBeenCalledTimes(2);
  });

  it('does not repeat identical queries or search fewer than two words', async () => {
    mount('alpha');
    await tick();
    expect(api.suggestShabads).not.toHaveBeenCalled();
    hook.rerender({ transcript: 'alpha bravo' });
    await tick();
    await tick();
    expect(api.suggestShabads).toHaveBeenCalledTimes(1);
  });

  it('retains the one-request limit and uses the latest text when the request completes', async () => {
    const pending = deferred();
    api.suggestShabads.mockReturnValueOnce(pending.promise);
    mount('alpha bravo');
    hook.rerender({ transcript: 'delta gamma' });
    await tick();
    expect(api.suggestShabads).toHaveBeenCalledTimes(1);

    pending.resolve({ suggestions: [] });
    await flushPromises();
    await tick();
    expect(api.suggestShabads).toHaveBeenCalledTimes(2);
    expect(api.suggestShabads).toHaveBeenLastCalledWith('delta gamma', {}, { signal: expect.any(AbortSignal) });
  });

  it('associates scores with their phrase and marks them stale immediately when text changes', async () => {
    api.suggestShabads.mockResolvedValueOnce({ suggestions: [{ shabadId: 'first', confidence: 94 }] });
    mount('alpha bravo');
    await flushPromises();
    expect(hook.result.suggestions[0]).toMatchObject({ matchedTranscript: 'alpha bravo', confidence: 94, stale: false });
    hook.rerender({ transcript: 'delta gamma' });
    expect(hook.result.suggestions[0]).toMatchObject({ matchedTranscript: 'alpha bravo', confidence: 94, stale: true });
  });

  it('retains original 100/84 scores after an empty result instead of manufacturing 94/78', async () => {
    api.suggestShabads.mockResolvedValueOnce({ suggestions: [
      { shabadId: 'first', confidence: 100 }, { shabadId: 'second', confidence: 84 },
    ] });
    mount('alpha bravo');
    await flushPromises();
    hook.rerender({ transcript: 'delta gamma' });
    await tick();
    expect(hook.result.suggestions.map(({ confidence, stale, matchedTranscript }) => ({ confidence, stale, matchedTranscript })))
      .toEqual([
        { confidence: 100, stale: true, matchedTranscript: 'alpha bravo' },
        { confidence: 84, stale: true, matchedTranscript: 'alpha bravo' },
      ]);
  });

  it('marks a delayed earlier-query response stale and then searches the newest phrase', async () => {
    const pending = deferred();
    api.suggestShabads.mockReturnValueOnce(pending.promise);
    mount('alpha bravo');
    hook.rerender({ transcript: 'delta gamma' });
    pending.resolve({ transcript: 'alpha bravo', suggestions: [{ shabadId: 'old', confidence: 100 }] });
    await flushPromises();
    expect(hook.result.suggestions[0]).toMatchObject({ matchedTranscript: 'alpha bravo', stale: true });
    api.suggestShabads.mockResolvedValueOnce({ suggestions: [{ shabadId: 'new', confidence: 78 }] });
    await tick();
    expect(hook.result.suggestions.map(({ shabadId, stale }) => ({ shabadId, stale })))
      .toEqual([{ shabadId: 'new', stale: false }, { shabadId: 'old', stale: true }]);
  });

  it('expires retained rows even when the transcript stops changing', async () => {
    api.suggestShabads.mockResolvedValueOnce({ suggestions: [{ shabadId: 'old', confidence: 100 }] });
    mount('alpha bravo');
    await flushPromises();
    hook.rerender({ transcript: 'delta gamma' });
    await tick();
    expect(hook.result.suggestions).toHaveLength(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(6000); });
    expect(hook.result.suggestions).toEqual([]);
    expect(api.suggestShabads).toHaveBeenCalledTimes(2);
  });

  it('keeps a current-phrase result after six seconds without inventing another search', async () => {
    api.suggestShabads.mockResolvedValueOnce({ suggestions: [{ shabadId: 'current', confidence: 84 }] });
    mount('alpha bravo');
    await flushPromises();
    await act(async () => { await vi.advanceTimersByTimeAsync(6500); });
    expect(hook.result.suggestions[0]).toMatchObject({ shabadId: 'current', confidence: 84, stale: false });
    expect(api.suggestShabads).toHaveBeenCalledOnce();
  });

  it('immediately removes other-filter rows and cancels an obsolete filter request', async () => {
    const pending = deferred();
    api.suggestShabads.mockReturnValueOnce(pending.promise);
    mount('alpha bravo', { source: 'G' });
    const oldSignal = api.suggestShabads.mock.calls[0][2].signal;
    api.suggestShabads.mockResolvedValueOnce({ suggestions: [{ shabadId: 'dasam', confidence: 78 }] });
    hook.rerender({ filters: { source: 'D' } });
    expect(oldSignal.aborted).toBe(true);
    await flushPromises();
    pending.resolve({ suggestions: [{ shabadId: 'obsolete', confidence: 100 }] });
    await flushPromises();
    expect(hook.result.suggestions.map(row => row.shabadId)).toEqual(['dasam']);
  });

  it('ignores old completions after stopping and restarting without clearing the new loading state', async () => {
    const old = deferred();
    const current = deferred();
    api.suggestShabads.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
    mount('alpha bravo');
    const oldSignal = api.suggestShabads.mock.calls[0][2].signal;
    hook.rerender({ active: false });
    hook.rerender({ active: true, transcript: 'delta gamma' });
    expect(oldSignal.aborted).toBe(true);
    old.resolve({ suggestions: [{ shabadId: 'obsolete', confidence: 100 }] });
    await flushPromises();
    expect(hook.result.loading).toBe(true);
    expect(hook.result.suggestions).toEqual([]);
    current.resolve({ suggestions: [{ shabadId: 'current', confidence: 78 }] });
    await flushPromises();
    expect(hook.result.loading).toBe(false);
    expect(hook.result.suggestions[0]).toMatchObject({ shabadId: 'current', stale: false });
  });

  it('does not restore old results when input is cleared during a request', async () => {
    const pending = deferred();
    api.suggestShabads.mockReturnValueOnce(pending.promise);
    mount('alpha bravo');
    hook.rerender({ transcript: '' });
    await tick();
    pending.resolve({ suggestions: [{ shabadId: 'obsolete', confidence: 100 }] });
    await flushPromises();
    expect(hook.result.suggestions).toEqual([]);
  });

  it('bounds provenance to the backend query tail and handles numeric/string IDs as one row', async () => {
    const text = 'alpha bravo '.repeat(40);
    api.suggestShabads.mockResolvedValueOnce({ transcript: text.trim().slice(-300), suggestions: [{ shabadId: 12, confidence: 90 }] });
    mount(text);
    await flushPromises();
    expect(hook.result.suggestions[0]).toMatchObject({ matchedTranscript: text.trim().slice(-300).trim(), stale: false });
    hook.rerender({ transcript: 'delta gamma' });
    api.suggestShabads.mockResolvedValueOnce({ suggestions: [{ shabadId: '12', confidence: 78 }] });
    await tick();
    expect(hook.result.suggestions).toHaveLength(1);
    expect(hook.result.suggestions[0]).toMatchObject({ shabadId: '12', confidence: 78, stale: false });
  });
});
