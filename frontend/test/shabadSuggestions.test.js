import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ShabadSuggestions from '../src/features/voiceRecognition/ShabadSuggestions';
import ConfidenceBadge from '../src/components/common/ConfidenceBadge/ConfidenceBadge';
import useShabadMatching from '../src/hooks/useShabadMatching';
import { api } from '../src/services/api';
import { flushPromises } from './helpers/renderHook';

vi.mock('react-router-dom', () => ({ Link: ({ children, to, ...props }) => createElement('a', { ...props, href: to }, children) }));
vi.mock('../src/context/AppContext', () => ({ useApp: () => ({
  display: { showTransliteration: true, showEnglish: true },
  voice: { stop: vi.fn(), reset: vi.fn() },
}) }));
vi.mock('../src/services/api', () => ({ api: { suggestShabads: vi.fn() } }));

describe('suggestion phrase provenance', () => {
  let renderer;
  beforeEach(() => { api.suggestShabads.mockReset().mockResolvedValue({ suggestions: [] }); });
  afterEach(() => { if (renderer) act(() => renderer.unmount()); renderer = null; vi.useRealTimers(); });
  const suggestion = { shabadId: 'first', gurmukhi: 'alpha beta gamma', confidence: 94, matchedTranscript: 'alpha beta', stale: false };
  function mount(suggestions, transcript = 'alpha beta') {
    act(() => { renderer = create(createElement(ShabadSuggestions, { suggestions, transcript })); });
  }
  const text = () => JSON.stringify(renderer.toJSON());

  it('shows a score only for the phrase that produced it', () => {
    mount([suggestion]);
    expect(renderer.root.findAllByType(ConfidenceBadge)).toHaveLength(1);
    expect(text()).toContain('Live matches');
    expect(text()).not.toContain('Previous phrase');
  });

  it('keeps Katha mode and the canonical matched verse when opening a voice result', () => {
    act(() => { renderer = create(createElement(ShabadSuggestions, {
      suggestions: [{ ...suggestion, shabadId: '12794', verseId: '140042' }], transcript: 'alpha beta', sessionId: 'katha',
    })); });
    expect(renderer.root.findByType('a').props.href).toBe('/shabad/12794?katha=1&verse=140042');
  });

  it('opens the matched Ang with its source, seed Shabad and verse identity in Katha', () => {
    act(() => { renderer = create(createElement(ShabadSuggestions, {
      suggestions: [{ ...suggestion, shabadId: '12794', verseId: '140042', pageNo: 1386, sourceId: 'D' }],
      transcript: 'alpha beta', sessionId: 'katha', openAs: 'ang',
    })); });
    expect(renderer.root.findByType('a').props.href).toBe('/ang/1386?katha=1&source=D&seed=12794&verse=140042');
  });

  it('keeps ordinary Kirtan voice-result links unchanged', () => {
    mount([{ ...suggestion, verseId: '140042', pageNo: 1386, sourceId: 'D' }]);
    expect(renderer.root.findByType('a').props.href).toBe('/shabad/first');
  });

  it('forwards an explicit Katha source filter to the Ang reader', () => {
    act(() => { renderer = create(createElement(ShabadSuggestions, {
      suggestions: [{ ...suggestion, pageNo: 100, sourceId: 'D' }],
      transcript: 'alpha beta', sessionId: 'katha', openAs: 'ang', source: 'G',
    })); });
    expect(renderer.root.findByType('a').props.href).toBe('/ang/100?katha=1&source=G&seed=first');
  });

  it('falls back to the Katha Shabad when an Ang number is unavailable', () => {
    act(() => { renderer = create(createElement(ShabadSuggestions, {
      suggestions: [{ ...suggestion, verseId: '140042' }],
      transcript: 'alpha beta', sessionId: 'katha', openAs: 'ang',
    })); });
    expect(renderer.root.findByType('a').props.href).toBe('/shabad/first?katha=1&verse=140042');
  });

  it('hides the entire confidence badge for a retained result and shows its earlier phrase', () => {
    mount([{ ...suggestion, stale: true }], 'gamma delta');
    expect(renderer.root.findAllByType(ConfidenceBadge)).toHaveLength(0);
    expect(text()).toContain('Previous phrase');
    expect(text()).toContain('Earlier suggestions');
    expect(text()).toContain('Matched phrase: ');
    expect(text()).not.toContain('Live matches');
    expect(text()).not.toContain('Very likely');
    const highlighted = renderer.root.findAllByType('strong').map(node => node.children.join('')).join(' ');
    expect(highlighted).toContain('alpha');
    expect(highlighted).toContain('beta');
    expect(highlighted).not.toContain('gamma');
  });

  it('defensively hides a badge when a frozen result belongs to a different transcript', () => {
    mount([suggestion], 'gamma delta');
    expect(renderer.root.findAllByType(ConfidenceBadge)).toHaveLength(0);
    expect(text()).toContain('Previous phrase');
  });

  it('does not claim a current match when provenance is missing', () => {
    mount([{ ...suggestion, matchedTranscript: undefined }]);
    expect(renderer.root.findAllByType(ConfidenceBadge)).toHaveLength(0);
    expect(text()).toContain('Previous phrase');
  });

  it('keeps current and previous suggestions distinguishable in a mixed list', () => {
    mount([
      { ...suggestion, shabadId: 'current', confidence: 78, matchedTranscript: 'gamma delta' },
      { ...suggestion, stale: true },
    ], 'gamma delta');
    const badges = renderer.root.findAllByType(ConfidenceBadge);
    expect(badges).toHaveLength(1);
    expect(badges[0].props.value).toBe(78);
    expect(text()).toContain('Live matches');
    expect(text()).toContain('Previous phrase');
  });

  it('covers the screenshot sequence through the actual hook and rendered cards', async () => {
    vi.useFakeTimers();
    const oldPhrase = 'ਤਾ ਮਨੁ ਖੀਵਾ ਜਾਣੀਐ';
    const currentPhrase = 'ਮਨ ਤੂੰ ਜੋਤਿ ਸਰੂਪ ਹੈ ਆਪਣਾ ਮੂਲ ਪਛਾਣ';
    api.suggestShabads.mockResolvedValueOnce({ suggestions: [
      { shabadId: 'first', gurmukhi: 'ਤਾ ਮਨੁ ਖੀਵਾ ਜਾਣੀਐ ਜਾ ਮਹਲੀ ਪਾਏ ਥਾਉ', confidence: 100 },
      { shabadId: 'second', gurmukhi: 'ਮਨ ਤੂੰ ਜੋਤਿ ਸਰੂਪੁ ਹੈ ਆਪਣਾ ਮੂਲੁ ਪਛਾਣੁ', confidence: 84 },
    ] });
    function Harness({ transcript }) {
      const matching = useShabadMatching(transcript, {});
      return createElement(ShabadSuggestions, { ...matching, transcript });
    }
    act(() => { renderer = create(createElement(Harness, { transcript: oldPhrase })); });
    await flushPromises();
    expect(renderer.root.findAllByType(ConfidenceBadge)).toHaveLength(2);
    act(() => renderer.update(createElement(Harness, { transcript: currentPhrase })));
    // Even before the next network round, old badges must disappear.
    expect(renderer.root.findAllByType(ConfidenceBadge)).toHaveLength(0);
    await act(async () => { await vi.advanceTimersByTimeAsync(450); });
    expect(renderer.root.findAllByType(ConfidenceBadge)).toHaveLength(0);
    expect(text()).toContain('Previous phrase');
    expect(text()).not.toContain('94%');
    expect(text()).not.toContain('78%');
    await act(async () => { await vi.advanceTimersByTimeAsync(6000); });
    expect(text()).not.toContain('Previous phrase');
    expect(api.suggestShabads).toHaveBeenCalledTimes(2);
  });
});
