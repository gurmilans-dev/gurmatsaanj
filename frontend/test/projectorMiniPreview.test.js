import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ProjectorMiniPreview from '../src/features/projector/ProjectorMiniPreview';

const data = vi.hoisted(() => ({ app: null }));
vi.mock('../src/context/AppContext', () => ({ useApp: () => data.app }));

describe('operator preview', () => {
  let renderer;
  const mount = (width = 1366) => {
    vi.stubGlobal('window', { innerWidth: width });
    data.app = { projectorWindowOpen: true, projectorWindowState: { viewport: { width: 1920, height: 1080 }, phase: 'ready' },
      selectedShabad: { verses: [{ gurmukhi: 'ਵਾਹਿਗੁਰੂ' }] }, activeLine: { index: 0 },
      focusProjector: vi.fn(), openProjector: vi.fn(), stopProjector: vi.fn() };
    act(() => { renderer = create(createElement(ProjectorMiniPreview, { docked: true })); });
  };
  afterEach(() => { if (renderer) act(() => renderer.unmount()); renderer = null; vi.unstubAllGlobals(); });
  it('uses the passive output route at the real output viewport without a focus action', () => {
    mount();
    const frame = renderer.root.findByType('iframe');
    expect(frame.props.src).toBe('/projector?preview=1');
    expect(frame.props.style).toMatchObject({ width: 1920, height: 1080 });
    expect(frame.props.tabIndex).toBe(-1);
    expect(frame.props.onClick).toBeUndefined();
    expect(data.app.focusProjector).not.toHaveBeenCalled();
    const button = renderer.root.findByProps({ 'aria-label': 'Minimize projector preview' });
    act(() => button.props.onClick());
    expect(renderer.root.findAllByType('iframe')).toHaveLength(0);
    expect(data.app.stopProjector).not.toHaveBeenCalled();
  });
  it('starts as a small toggle on phones without opening the output', () => {
    mount(375);
    expect(renderer.root.findAllByType('iframe')).toHaveLength(0);
    act(() => renderer.root.findByProps({ 'aria-label': 'Show projector preview' }).props.onClick());
    expect(renderer.root.findByType('iframe')).toBeTruthy();
    expect(data.app.openProjector).not.toHaveBeenCalled();
    expect(data.app.focusProjector).not.toHaveBeenCalled();
  });
});
