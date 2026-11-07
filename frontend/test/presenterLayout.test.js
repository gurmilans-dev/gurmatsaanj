import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Layout from '../src/components/common/Layout/Layout';

const fixture = vi.hoisted(() => ({ path: '/shabad/1', app: {} }));
vi.mock('react-router-dom', () => ({ useLocation: () => ({ pathname: fixture.path }) }));
vi.mock('../src/context/AppContext', () => ({ useApp: () => fixture.app }));
vi.mock('../src/components/common/Header/Header', () => ({ default: () => null }));
vi.mock('../src/components/common/Footer/Footer', () => ({ default: () => null }));
vi.mock('../src/components/common/Toasts/Toasts', () => ({ default: () => null }));
vi.mock('../src/features/session/LibraryDrawer', () => ({ default: () => null }));
vi.mock('../src/features/session/CrashRecoveryManager', () => ({ default: () => null }));
vi.mock('../src/features/session/LiveKeyboardShortcuts', () => ({ default: () => null }));

describe('laptop presenter layout', () => {
  let renderer;
  const render = () => createElement(Layout, null, createElement('h1', null, 'Full reader and controls'));
  beforeEach(() => {
    fixture.path = '/shabad/1';
    fixture.app = { openProjector: vi.fn(), projectorWindowOpen: false, projectorWindowState: { phase: 'idle' } };
    vi.stubGlobal('window', { innerWidth: 1366 });
  });
  afterEach(() => { if (renderer) act(() => renderer.unmount()); renderer = null; vi.unstubAllGlobals(); });
  it('keeps the reader and one persistent preview across Shabad and Katha Ang routes', () => {
    act(() => { renderer = create(render()); });
    const frame = renderer.root.findByType('iframe');
    expect(renderer.root.findByType('h1').children).toEqual(['Full reader and controls']);
    expect(renderer.root.findByType('main').props.className).toContain('site-main-presenter');
    fixture.path = '/ang/5';
    act(() => renderer.update(render()));
    expect(renderer.root.findByType('iframe')).toBe(frame);
    expect(fixture.app.openProjector).not.toHaveBeenCalled();
    act(() => renderer.root.findByProps({ 'aria-label': 'Minimize projector preview' }).props.onClick());
    expect(renderer.root.findByType('main').props.className).toBe('site-main');
    expect(renderer.root.findAllByType('iframe')).toHaveLength(0);
  });
  it('shows the small preview on Katha search and leaves setup pages without an overlay', () => {
    fixture.path = '/katha';
    act(() => { renderer = create(render()); });
    expect(renderer.root.findByType('iframe')).toBeTruthy();
    fixture.path = '/setup';
    act(() => renderer.update(render()));
    expect(renderer.root.findAllByType('iframe')).toHaveLength(0);
  });
});
