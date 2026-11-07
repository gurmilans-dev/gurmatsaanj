import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createProjectorWindowController, initialProjectorWindowState } from '../src/services/projectorWindow';

function display(left, top, label, internal = false) {
  return { left, top, width: 1920, height: 1080, availLeft: left, availTop: top, availWidth: 1920, availHeight: 1040, label, isInternal: internal };
}
function screenDetails(screens) {
  const listeners = new Map();
  return {
    screens, currentScreen: screens[0],
    addEventListener: vi.fn((type, fn) => listeners.set(type, fn)),
    removeEventListener: vi.fn((type) => listeners.delete(type)),
    emit(type) { listeners.get(type)?.(); },
  };
}

describe('one laptop and a separate projector output', () => {
  let controller, host, output, details, changed;
  const view = () => changed.mock.lastCall?.[0] || initialProjectorWindowState;
  beforeEach(() => {
    vi.useFakeTimers();
    const laptop = display(0, 0, 'Laptop', true);
    details = screenDetails([laptop, display(1920, 0, 'Projector')]);
    output = { closed: false, innerWidth: 1920, innerHeight: 1040, blur: vi.fn(), focus: vi.fn(), close: vi.fn(() => { output.closed = true; }) };
    host = { innerWidth: 1366, navigator: {}, screen: laptop, open: vi.fn(() => output), focus: vi.fn(), getScreenDetails: vi.fn(async () => details) };
    changed = vi.fn();
    controller = createProjectorWindowController(host, changed);
  });
  afterEach(() => { controller.dispose(); vi.useRealTimers(); });

  it('never opens or changes focus when navigating a reader before presentation starts', () => {
    expect(controller.open()).toBeNull();
    expect(host.open).not.toHaveBeenCalled();
    expect(host.getScreenDetails).not.toHaveBeenCalled();
    expect(host.focus).not.toHaveBeenCalled();
    expect(controller.open({ manual: true })).toBeNull();
    expect(view().phase).toBe('setup');
    expect(host.open).not.toHaveBeenCalled();
  });

  it('finds the external display without opening a window or fullscreening the laptop', async () => {
    await controller.findDisplays();
    expect(view().screens).toHaveLength(2);
    expect(view().screens.find(screen => screen.id === view().selectedId).label).toBe('Projector');
    expect(host.open).not.toHaveBeenCalled();
  });

  it('opens synchronously at the selected external coordinates and keeps operator focus', async () => {
    await controller.findDisplays();
    expect(controller.open({ manual: true })).toBe(output);
    expect(host.open).toHaveBeenCalledWith('/projector', 'saanj-kirtan-projector', expect.stringContaining('left=1920,top=0'));
    expect(host.getScreenDetails).toHaveBeenCalledOnce();
    expect(host.focus).toHaveBeenCalledOnce();
    expect(output.focus).not.toHaveBeenCalled();
    expect(view().windowOpen).toBe(true);
    expect(view().viewport).toEqual({ width: 1920, height: 1040 });
    controller.open();
    controller.open({ manual: true });
    expect(host.open).toHaveBeenCalledOnce();
    expect(host.focus).toHaveBeenCalledOnce();
  });

  it('preserves negative coordinates for a projector to the left or above the laptop', async () => {
    details.screens[1] = display(-1920, -1080, 'Projector');
    await controller.findDisplays();
    controller.open({ manual: true });
    expect(host.open.mock.lastCall[2]).toContain('left=-1920,top=-1080');
  });

  it('allows a different external display but never selects the operator screen', async () => {
    details.screens.push(display(3840, 0, 'Second projector'));
    await controller.findDisplays();
    const initial = view().selectedId;
    controller.selectDisplay(view().screens[0].id);
    expect(view().selectedId).toBe(initial);
    controller.selectDisplay(view().screens[2].id);
    controller.open({ manual: true });
    expect(host.open.mock.lastCall[2]).toContain('left=3840');
    controller.selectDisplay(initial);
    expect(view().selectedId).not.toBe(initial);
  });

  it('does not open a popup over the laptop when there is only one OS display', async () => {
    details.screens = [details.currentScreen];
    await controller.findDisplays();
    expect(view().phase).toBe('single-screen');
    expect(controller.open({ manual: true })).toBeNull();
    expect(host.open).not.toHaveBeenCalled();
    expect(view().message).toContain('Extend');
  });

  it('offers a deliberate manual-placement fallback after permission denial', async () => {
    host.getScreenDetails.mockRejectedValue(new Error('NotAllowedError'));
    await controller.findDisplays();
    expect(view().phase).toBe('manual');
    expect(host.open).not.toHaveBeenCalled();
    expect(controller.open({ manual: true })).toBe(output);
    expect(view().message).toContain('Drag');
  });

  it('supports manual placement when the screen API is unavailable', async () => {
    host.getScreenDetails = undefined;
    await controller.findDisplays();
    expect(view().phase).toBe('manual');
    expect(controller.open({ manual: true })).toBe(output);
  });

  it('reports blocked popups and lets a later click retry', async () => {
    await controller.findDisplays();
    host.open.mockReturnValueOnce(null);
    expect(controller.open({ manual: true })).toBeNull();
    expect(view()).toMatchObject({ phase: 'blocked', windowOpen: false });
    expect(controller.open({ manual: true })).toBe(output);
  });

  it('closes only its own output on disconnect and cannot respawn it on the laptop', async () => {
    await controller.findDisplays();
    controller.open({ manual: true });
    details.screens = [details.currentScreen];
    details.emit('screenschange');
    expect(output.close).toHaveBeenCalledOnce();
    expect(view()).toMatchObject({ windowOpen: false, phase: 'disconnected' });
    expect(controller.open({ manual: true })).toBeNull();
    expect(host.open).toHaveBeenCalledOnce();
  });

  it('tracks resized output viewports for the thumbnail and window closure', async () => {
    await controller.findDisplays();
    controller.open({ manual: true });
    output.innerWidth = 1600; output.innerHeight = 900;
    vi.advanceTimersByTime(1000);
    expect(view().viewport).toEqual({ width: 1600, height: 900 });
    output.closed = true;
    vi.advanceTimersByTime(1000);
    expect(view().windowOpen).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('detects when the browser ignores placement and recognizes a later manual move', async () => {
    output.screenX = 0; output.screenY = 0;
    output.outerWidth = 960; output.outerHeight = 640;
    output.moveTo = vi.fn(); output.resizeTo = vi.fn();
    await controller.findDisplays();
    controller.open({ manual: true });
    expect(output.moveTo).toHaveBeenCalledWith(1920, 0);
    expect(view().placement).toBe('manual');
    output.screenX = 1920;
    vi.advanceTimersByTime(1000);
    expect(view().placement).toBe('placed');
  });

  it('keeps mobile navigation safe while permitting installed desktop apps', async () => {
    host.navigator.standalone = true;
    expect(controller.open({ manual: true, fallback: true })).toBeNull();
    expect(host.open).not.toHaveBeenCalled();
    host.navigator = {};
    host.matchMedia = () => ({ matches: true }); // Desktop PWA standalone mode.
    await controller.findDisplays();
    expect(controller.open({ manual: true })).toBe(output);
  });

  it('ignores a permission response after unmount and removes screen listeners', async () => {
    let resolve;
    host.getScreenDetails.mockReturnValueOnce(new Promise(done => { resolve = done; }));
    const pending = controller.findDisplays();
    controller.dispose();
    const calls = changed.mock.calls.length;
    resolve(details);
    await pending;
    expect(changed.mock.calls).toHaveLength(calls);
    await controller.findDisplays();
    controller.dispose();
    expect(details.removeEventListener).toHaveBeenCalledWith('screenschange', expect.any(Function));
  });
});
