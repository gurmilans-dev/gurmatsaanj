import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ShabadPage from '../src/pages/ShabadPage/ShabadPage';
import AngPage from '../src/pages/AngPage/AngPage';
import { api } from '../src/services/api';
import { deferred, flushPromises } from './helpers/renderHook';

const fixture = vi.hoisted(() => ({ params: { id: 'current', ang: '10' }, search: 'katha=1', app: null, voice: null, options: null, trackingState: null, anandOptions: null }));
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn(), useParams: () => fixture.params, useSearchParams: () => [new URLSearchParams(fixture.search)] }));
vi.mock('../src/context/AppContext', () => ({ useApp: () => fixture.app }));
vi.mock('../src/services/api', () => ({ api: { getShabad: vi.fn(), getAng: vi.fn() } }));
vi.mock('../src/hooks/useVoiceRecognition', () => ({ default: () => fixture.voice }));
vi.mock('../src/hooks/useWakeLock', () => ({ default: () => {} }));
vi.mock('../src/hooks/useAnandSahibWatch', () => ({ default: options => { fixture.anandOptions = options; } }));
vi.mock('../src/hooks/useLineTracking', () => ({ default: () => ({ lineIndex: -1, confidence: 0, tracked: false }) }));
vi.mock('../src/hooks/useKathaLineTracking', () => ({ default: options => { fixture.options = options; return { lineIndex: -1, confidence: 0, tracked: false, status: 'listening', ...fixture.trackingState }; } }));
vi.mock('../src/features/shabadView/ShabadView', () => ({ default: () => null, renderGurmukhiLine: text => text }));
vi.mock('../src/features/hukam/ShabadProse', () => ({ default: () => null }));
vi.mock('../src/features/hukam/ShabadViewToggle', () => ({ default: () => null }));
vi.mock('../src/features/projector/ProjectorControls', () => ({ default: () => null }));
vi.mock('../src/features/voiceRecognition/VoiceDebugPanel', () => ({ default: () => null }));
vi.mock('../src/components/common/Loader/Loader', () => ({ default: () => null }));
vi.mock('../src/components/common/ConfidenceBadge/ConfidenceBadge', () => ({ default: () => null }));

const passage = (id, pageNo, navigation = {}) => ({ meta: { shabadId: id, pageNo }, verses: [
  { verseId: `${id}-0`, gurmukhi: 'ਮਨ ਤੂੰ ਜੋਤਿ ਸਰੂਪੁ ਹੈ ਆਪਣਾ ਮੂਲੁ ਪਛਾਣੁ' },
  { verseId: `${id}-1`, gurmukhi: 'ਸਤਿਗੁਰ ਕੀ ਬਾਣੀ ਸਤਿ ਸਰੂਪੁ ਹੈ' },
], navigation });

describe('Katha current passage readiness', () => {
  let renderer, previous, next;
  beforeEach(() => {
    fixture.params = { id: 'current', ang: '10' };
    fixture.search = 'katha=1';
    fixture.options = null;
    fixture.trackingState = null;
    fixture.anandOptions = null;
    fixture.voice = { transcript: '', isListening: true, isSupported: true, reset: vi.fn(), stop: vi.fn(), setWordLimit: vi.fn() };
    fixture.app = { voice: { stop: vi.fn(), reset: vi.fn(), setWordLimit: vi.fn() },
      display: {}, projectorDisplay: {}, shabadQueue: [], lang: 'en', tLang: english => english,
      setSelectedShabad: vi.fn(), setActiveLine: vi.fn(), setKathaBoundary: vi.fn(), pushToast: vi.fn(), pushShabadHistory: vi.fn() };
    vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn() });
    previous = deferred(); next = deferred();
    api.getShabad.mockImplementation(id => id === 'current' ? Promise.resolve(passage('current', 10, { previous: 'previous', next: 'next' })) : id === 'previous' ? previous.promise : next.promise);
    api.getAng.mockImplementation(ang => Number(ang) === 10 ? Promise.resolve(passage('current', 10)) : Number(ang) === 9 ? previous.promise : next.promise);
  });
  afterEach(() => { if (renderer) act(() => renderer.unmount()); renderer = null; vi.unstubAllGlobals(); });

  it.each([[ShabadPage, 'current', 'previous', 'next'], [AngPage, 'ang-10', 'ang-9', 'ang-11']])(
    'enables current-line tracking before neighbors and adds each side in reading order', async (Page, currentId, previousId, nextId) => {
      await act(async () => { renderer = create(createElement(Page)); });
      await flushPromises();
      expect(fixture.app.setSelectedShabad).toHaveBeenCalled();
      expect(fixture.options.active).toBe(true);
      expect(fixture.options.groups.map(group => String(group.id))).toEqual([currentId]);
      previous.resolve(passage('previous', 9));
      await flushPromises();
      expect(fixture.options.groups.map(group => String(group.id))).toEqual([previousId, currentId]);
      next.resolve(passage('next', 11));
      await flushPromises();
      expect(fixture.options.groups.map(group => String(group.id))).toEqual([previousId, currentId, nextId]);
    });

  it('keeps the current Ang usable when a neighboring fetch fails', async () => {
    await act(async () => { renderer = create(createElement(AngPage)); });
    await flushPromises();
    expect(fixture.options.active).toBe(true);
    previous.reject(new Error('neighbor unavailable'));
    await flushPromises();
    next.resolve(passage('next', 11));
    await flushPromises();
    expect(fixture.options.active).toBe(true);
    expect(fixture.options.groups.map(group => group.id)).toEqual(['ang-10', 'ang-11']);
    expect(fixture.app.pushToast.mock.calls.some(([item]) => item.kind === 'error')).toBe(false);
  });

  it('ignores old neighbor responses after navigating to another Ang', async () => {
    await act(async () => { renderer = create(createElement(AngPage)); });
    await flushPromises();
    fixture.params = { id: 'other', ang: '11' };
    api.getAng.mockImplementation(ang => Promise.resolve(passage(`new-${ang}`, Number(ang))));
    act(() => renderer.update(createElement(AngPage)));
    await flushPromises();
    previous.resolve(passage('stale-previous', 9));
    next.resolve(passage('stale-next', 11));
    await flushPromises();
    expect(fixture.app.setSelectedShabad.mock.lastCall[0].meta.shabadId).toBe('new-11');
    expect(fixture.options.groups.map(group => group.id)).toEqual(['ang-10', 'ang-11', 'ang-12']);
    expect(fixture.options.groups.some(group => group.verses[0].verseId.startsWith('stale'))).toBe(false);
  });

  it('preloads Ang neighbors in parallel without using them as the current page', async () => {
    const current = deferred();
    api.getAng.mockImplementation(ang => Number(ang) === 10 ? current.promise : Number(ang) === 9 ? previous.promise : next.promise);
    await act(async () => { renderer = create(createElement(AngPage)); });
    expect(new Set(api.getAng.mock.calls.map(([ang]) => Number(ang)))).toEqual(new Set([9, 10, 11]));
    previous.resolve(passage('previous', 9)); next.resolve(passage('next', 11));
    await flushPromises();
    expect(fixture.app.setSelectedShabad).not.toHaveBeenCalled();
    expect(fixture.options.active).toBe(false);
    current.resolve(passage('current', 10));
    await flushPromises();
    expect(fixture.options.active).toBe(true);
    expect(fixture.options.groups.map(group => group.id)).toEqual(['ang-9', 'ang-10', 'ang-11']);
  });

  it('loads each Shabad direction progressively while another direction is still pending', async () => {
    const previousSecond = deferred();
    api.getShabad.mockImplementation(id => {
      if (id === 'current') return Promise.resolve(passage('current', 10, { previous: 'previous', next: 'next' }));
      if (id === 'previous') return previous.promise;
      if (id === 'previous-second') return previousSecond.promise;
      return next.promise;
    });
    await act(async () => { renderer = create(createElement(ShabadPage)); });
    previous.resolve(passage('previous', 9, { previous: 'previous-second' }));
    await flushPromises();
    next.resolve(passage('next', 11));
    await flushPromises();
    expect(fixture.options.groups.map(group => group.id)).toEqual(['previous', 'current', 'next']);
    previousSecond.resolve(passage('previous-second', 8));
    await flushPromises();
    expect(fixture.options.groups.map(group => group.id)).toEqual(['previous-second', 'previous', 'current', 'next']);
  });

  it.each([ShabadPage, AngPage])('selects the requested canonical verse instead of the default opening line', async Page => {
    fixture.search = 'katha=1&verse=current-1';
    await act(async () => { renderer = create(createElement(Page)); });
    await flushPromises();
    expect(fixture.app.setActiveLine.mock.lastCall[0].index).toBe(1);
  });

  it.each([ShabadPage, AngPage])('shows automatic explanation hold and contextualizes independent navigation', async Page => {
    fixture.trackingState = { status: 'explaining', speechActivity: { mode: 'explaining' } };
    fixture.voice.observation = { text: 'ਇਸ ਦਾ ਅਰਥ ਸਮਝੋ', id: 'example' };
    await act(async () => { renderer = create(createElement(Page)); });
    await flushPromises();
    expect(JSON.stringify(renderer.toJSON())).toContain('Explaining - holding line 1');
    expect(fixture.options.recognitionObservation).toBe(fixture.voice.observation);
    expect(fixture.anandOptions.contextual).toBe(true);
    expect(fixture.anandOptions.recognitionObservation).toBe(fixture.voice.observation);
  });

  it.each([ShabadPage, AngPage])('falls back to the explicit line if a verse id is missing from the passage', async Page => {
    fixture.search = 'katha=1&verse=unknown&line=1';
    await act(async () => { renderer = create(createElement(Page)); });
    await flushPromises();
    expect(fixture.app.setActiveLine.mock.lastCall[0].index).toBe(1);
  });
});
