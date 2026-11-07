import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProjectorPage from '../src/pages/ProjectorPage/ProjectorPage';
import useWakeLock from '../src/hooks/useWakeLock';
import { projectorAcknowledge, projectorPost, projectorSubscribe } from '../src/services/projector';
import { getTrace, startRecording, stopRecording } from '../src/utils/sessionRecorder';
import { validateTrace } from '../src/utils/recognitionTrace';

vi.mock('../src/hooks/useWakeLock', () => ({ default: vi.fn() }));
const messages = [];
const listeners = new Set();
class FixtureChannel {
  postMessage(message) { messages.push(message); }
  addEventListener(_, listener) { listeners.add(listener); }
  removeEventListener(_, listener) { listeners.delete(listener); }
}
const emit = (message) => { for (const listener of [...listeners]) listener({ data: message }); };

describe('optional projector observability without cross-clock subtraction', () => {
  let renderer;
  let unsubscribe;
  const payload = {
    mode: 'shabad', shabad: { meta: { shabadId: 'fixture' }, verses: [{ gurmukhi: 'ਮਨ ਤੂੰ ਜੋਤਿ ਸਰੂਪੁ ਹੈ', verseId: 'fixture-0' }] },
    activeLine: { index: -1, tracked: false },
  };
  beforeEach(() => {
    stopRecording(); messages.length = 0; listeners.clear();
    vi.stubGlobal('BroadcastChannel', FixtureChannel);
    vi.stubGlobal('window', { BroadcastChannel: FixtureChannel, addEventListener: vi.fn(), removeEventListener: vi.fn(), innerWidth: 1200, navigator: {} });
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn() });
    vi.stubGlobal('document', { body: { classList: { add: vi.fn(), remove: vi.fn() } } });
  });
  afterEach(() => {
    if (renderer) act(() => { renderer.unmount(); }); renderer = null;
    unsubscribe?.(); unsubscribe = null;
    stopRecording(); vi.unstubAllGlobals();
  });
  it('sends the exact existing state message and no acknowledgements when disabled', () => {
    const original = { type: 'state', payload };
    projectorPost(original);
    expect(messages).toEqual([original]);
    expect(messages[0]).toBe(original);
    projectorAcknowledge(original, 'committed', payload);
    expect(messages).toHaveLength(1);
  });
  it('separates publication, receipt, and actual React commit acknowledgement', () => {
    unsubscribe = projectorSubscribe(() => {});
    act(() => { renderer = create(createElement(ProjectorPage)); });
    startRecording({ synthetic: true });
    projectorPost({ type: 'state', payload: { ...payload, backgroundDataUrl: 'private-image', sangatShareUrl: '' } });
    const publication = messages.at(-1);
    expect(publication.diagnostics.publicationId).toBeTruthy();
    act(() => { emit(publication); });
    const acks = messages.filter((m) => m.type === 'trace-ack');
    expect(acks.map((m) => m.payload.phase)).toEqual(['received', 'committed']);
    const opening = renderer.root.findByProps({ className: 'projector-line projector-line-opening gurmukhi' });
    expect(opening.findAllByType('span').map((word) => word.children.join('')).join(' ')).toBe('ਮਨ ਤੂੰ ਜੋਤਿ ਸਰੂਪੁ ਹੈ');
    for (const ack of acks) emit(ack);
    const trace = getTrace();
    expect(trace.events.filter((e) => e.type === 'projector.ack')).toHaveLength(2);
    expect(trace.events.find((e) => e.type === 'projector.publish').data.position).toMatchObject({ verseId: 'fixture-0', lineIndex: 0 });
    expect(JSON.stringify(trace)).not.toContain('private-image');
    expect(validateTrace(trace)).toBe(trace);
  });

  it('renders a passive preview without reporting audience-display acknowledgements', () => {
    window.location = { search: '?preview=1' };
    act(() => { renderer = create(createElement(ProjectorPage)); });
    startRecording({ synthetic: true });
    projectorPost({ type: 'state', payload });
    act(() => { emit(messages.at(-1)); });
    expect(messages.filter(message => message.type === 'trace-ack')).toHaveLength(0);
    expect(useWakeLock).toHaveBeenLastCalledWith(false);
    expect(renderer.root.findAllByProps({ className: 'projector-window-tools' })).toHaveLength(0);
    expect(JSON.stringify(renderer.toJSON())).toContain('projector-line-opening');
  });

  it('keeps the same output renderer for blank, emergency, image, QR and missing state', () => {
    window.location = { search: '?preview=1' };
    act(() => { renderer = create(createElement(ProjectorPage)); });
    act(() => emit({ type: 'state', payload: { mode: 'blank' } }));
    expect(renderer.root.findByProps({ 'aria-label': 'Blank projector screen' })).toBeTruthy();
    act(() => emit({ type: 'state', payload: { mode: 'emergency', emergency: { gurmukhi: 'ਵਾਹਿਗੁਰੂ' } } }));
    expect(JSON.stringify(renderer.toJSON())).toContain('projector-emergency-line');
    act(() => emit({ type: 'state', payload: { mode: 'image', imageDataUrl: 'data:image/png;base64,fixture' } }));
    expect(renderer.root.findByType('img').props.src).toBe('data:image/png;base64,fixture');
    act(() => emit({ type: 'state', payload: { mode: 'idle', sangatShareUrl: 'https://example.test/follow/code', sangatQrFullscreen: true } }));
    expect(renderer.root.findByProps({ 'aria-label': 'Sangat View QR' })).toBeTruthy();
    act(() => emit({ type: 'state', payload: null }));
    expect(JSON.stringify(renderer.toJSON())).toContain('projector-idle-onkar');
  });

  it('requires a click in the output window for fullscreen and hides tools afterward', async () => {
    const listeners = new Map();
    document.addEventListener = (type, listener) => listeners.set(type, listener);
    document.removeEventListener = (type) => listeners.delete(type);
    document.documentElement = { requestFullscreen: vi.fn(async () => {}) };
    window.opener = { focus: vi.fn() };
    act(() => { renderer = create(createElement(ProjectorPage)); });
    expect(document.documentElement.requestFullscreen).not.toHaveBeenCalled();
    const button = renderer.root.findAllByType('button').find(item => item.children.includes('Full screen'));
    await act(async () => button.props.onClick());
    expect(document.documentElement.requestFullscreen).toHaveBeenCalledWith({ navigationUI: 'hide' });
    expect(window.opener.focus).toHaveBeenCalledOnce();
    const back = renderer.root.findAllByType('button').find(item => item.children.includes('Return to laptop'));
    act(() => back.props.onClick());
    expect(window.opener.focus).toHaveBeenCalledTimes(2);
    act(() => { document.fullscreenElement = {}; listeners.get('fullscreenchange')(); });
    expect(renderer.root.findAllByProps({ className: 'projector-window-tools' })).toHaveLength(0);
  });
});
